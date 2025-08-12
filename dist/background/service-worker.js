"use strict";
(() => {
  // src/background/offscreen-lifecycle.ts
  var offscreenCreated = false;
  async function ensureOffscreen() {
    if (offscreenCreated) {
      return;
    }
    try {
      const existingContexts = await chrome.runtime.getContexts({
        contextTypes: ["OFFSCREEN_DOCUMENT"]
      });
      if (existingContexts.length > 0) {
        offscreenCreated = true;
        return;
      }
      await chrome.offscreen.createDocument({
        url: "offscreen/offscreen.html",
        reasons: ["BLOBS"],
        justification: "Image processing and resizing"
      });
      offscreenCreated = true;
      console.log("Offscreen document created");
    } catch (error) {
      console.error("Failed to create offscreen document:", error);
      throw error;
    }
  }
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name === "offscreen-check") {
      port.onDisconnect.addListener(() => {
        offscreenCreated = false;
      });
    }
  });

  // src/shared/types.ts
  var DEFAULT_SETTINGS = {
    format: "png",
    quality: 0.9,
    filenameTemplate: "{hostname}_{yyyy-mm-dd_HHMMss}_700x700",
    batchMode: false
  };

  // src/shared/image.ts
  function buildFilename(params) {
    const { hostname, timestamp, template, extension } = params;
    const year = timestamp.getFullYear();
    const month = String(timestamp.getMonth() + 1).padStart(2, "0");
    const day = String(timestamp.getDate()).padStart(2, "0");
    const hours = String(timestamp.getHours()).padStart(2, "0");
    const minutes = String(timestamp.getMinutes()).padStart(2, "0");
    const seconds = String(timestamp.getSeconds()).padStart(2, "0");
    return template.replace("{hostname}", hostname).replace("{yyyy}", String(year)).replace("{mm}", month).replace("{dd}", day).replace("{yyyy-mm-dd}", `${year}-${month}-${day}`).replace("{HHMMss}", `${hours}${minutes}${seconds}`).replace("{HHMMSS}", `${hours}${minutes}${seconds}`) + "." + extension;
  }

  // src/background/service-worker.ts
  var batchCount = 0;
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === "pick_image") {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.id)
          return;
        const settings = await getSettings();
        await injectContentScript(tab.id);
        await chrome.tabs.sendMessage(tab.id, {
          type: "START_PICK",
          batchMode: settings.batchMode
        });
        if (settings.batchMode) {
          batchCount = 0;
        }
      } catch (error) {
        console.error("Failed to start pick mode:", error);
      }
    }
  });
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "IMAGE_SELECTED") {
      console.log("[BG] Received IMAGE_SELECTED:", {
        fromTabId: sender.tab?.id,
        kind: message.kind,
        url: message.url,
        hasDataUrl: Boolean(message.dataUrl),
        canvasBytes: message.canvasBuffer?.byteLength,
        element: message.element
      });
      handleImageSelection(message, sender.tab?.id);
      sendResponse({ success: true });
    }
    return true;
  });
  async function injectContentScript(tabId) {
    try {
      await chrome.scripting.insertCSS({
        target: { tabId },
        files: ["content/overlay.css"]
      });
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"]
      });
    } catch (error) {
      if (error.message.includes("Cannot access a chrome:// URL")) {
        console.warn("Cannot inject scripts into chrome:// pages.");
        return;
      }
      if (error.message.includes("Cannot access contents of the page. Extension manifest must request permission")) {
        console.warn("Cannot inject scripts into this page due to permissions.");
        return;
      }
      console.error("Failed to inject content script:", error);
      throw error;
    }
  }
  async function handleImageSelection(selection, tabId) {
    try {
      const settings = await getSettings();
      let arrayBuffer;
      const tab = tabId ? await chrome.tabs.get(tabId) : null;
      const baseUrl = tab?.url || void 0;
      const resolveUrl = (u) => {
        try {
          const abs = new URL(u, baseUrl);
          return abs.toString();
        } catch {
          return u;
        }
      };
      if (selection.kind === "url" && selection.url) {
        const absUrl = resolveUrl(selection.url);
        console.log("[BG] Fetching from URL:", absUrl);
        if (absUrl.startsWith("blob:")) {
          if (!tabId) {
            throw new Error("Cannot fetch blob: URL without tab context");
          }
          console.log("[BG] Detected blob URL, delegating fetch to content script");
          const blobResp = await fetchBlobViaContentScript(tabId, absUrl);
          if (!blobResp || !blobResp.ok) {
            throw new Error("Blob fetch failed in content script: " + (blobResp?.error || "Unknown error"));
          }
          arrayBuffer = blobResp.arrayBuffer;
        } else if (absUrl.startsWith("data:")) {
          console.log("[BG] URL is data: scheme, converting directly");
          arrayBuffer = dataUrlToArrayBuffer(absUrl);
        } else {
          arrayBuffer = await fetchAndValidateImage(absUrl);
        }
      } else if (selection.kind === "dataUrl" && selection.dataUrl) {
        console.log("[BG] Converting dataUrl of length:", selection.dataUrl.length);
        arrayBuffer = dataUrlToArrayBuffer(selection.dataUrl);
      } else if (selection.kind === "canvasBuffer" && selection.canvasBuffer) {
        console.log("[BG] Using canvas buffer bytes:", selection.canvasBuffer.byteLength);
        arrayBuffer = selection.canvasBuffer;
      } else {
        throw new Error("Invalid image selection");
      }
      let processedBuffer;
      try {
        processedBuffer = await processImageOffscreen(arrayBuffer, settings);
      } catch (e) {
        console.warn("[BG] Offscreen processing failed, falling back to worker processing:", e?.message || e);
        processedBuffer = await processImageInWorker(arrayBuffer, settings);
      }
      const tabForName = tabId ? await chrome.tabs.get(tabId) : null;
      const hostname = tabForName?.url ? new URL(tabForName.url).hostname : "unknown";
      const filename = buildFilename({
        hostname,
        timestamp: /* @__PURE__ */ new Date(),
        template: settings.filenameTemplate,
        extension: settings.format === "jpg" ? "jpg" : settings.format
      });
      const mime = settings.format === "jpg" ? "image/jpeg" : `image/${settings.format}`;
      const dataUrl = await arrayBufferToDataUrl(processedBuffer, mime);
      await chrome.downloads.download({
        url: dataUrl,
        filename,
        saveAs: false
      });
      if (settings.batchMode) {
        batchCount++;
        if (tabId) {
          chrome.tabs.sendMessage(tabId, {
            type: "BATCH_UPDATE",
            count: batchCount
          });
        }
      }
      if (tabId) {
        chrome.tabs.sendMessage(tabId, {
          type: "SHOW_TOAST",
          message: `Image saved as ${filename}`,
          success: true
        });
      }
    } catch (error) {
      console.error("Failed to process image:", error);
      if (tabId) {
        chrome.tabs.sendMessage(tabId, {
          type: "SHOW_TOAST",
          message: `Failed to save image: ${error.message}`,
          success: false
        });
      }
    }
  }
  async function fetchAndValidateImage(url) {
    try {
      console.log("Fetching and validating image from URL:", url);
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.status}`);
      }
      const contentType = response.headers.get("content-type");
      console.log("Image content type:", contentType);
      if (!contentType || !contentType.startsWith("image/")) {
        throw new Error("Fetched content is not an image");
      }
      const arrayBuffer = await response.arrayBuffer();
      console.log("Fetched ArrayBuffer size:", arrayBuffer.byteLength);
      if (arrayBuffer.byteLength === 0) {
        throw new Error("Received empty image data");
      }
      try {
        const blob = new Blob([arrayBuffer], { type: contentType });
        await createImageBitmap(blob);
        console.log("Image validation successful");
      } catch (validationError) {
        console.warn("Image validation failed, but continuing:", validationError);
      }
      return arrayBuffer;
    } catch (error) {
      console.error("Error fetching/validating image:", error);
      throw new Error("Could not fetch or validate image: " + error.message);
    }
  }
  function dataUrlToArrayBuffer(dataUrl) {
    const base64 = dataUrl.split(",")[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
  async function arrayBufferToDataUrl(buffer, mimeType) {
    const blob = new Blob([buffer], { type: mimeType });
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
  async function processImageOffscreen(arrayBuffer, settings) {
    await ensureOffscreen();
    return new Promise((resolve, reject) => {
      const port = chrome.runtime.connect({ name: "resize" });
      const timeout = setTimeout(() => {
        port.disconnect();
        reject(new Error("Image processing timeout"));
      }, 3e4);
      port.onMessage.addListener((message) => {
        clearTimeout(timeout);
        if (message.type === "RESIZED") {
          resolve(message.arrayBuffer);
          port.disconnect();
        } else if (message.type === "ERROR") {
          reject(new Error(`Offscreen processing error: ${message.error}`));
          port.disconnect();
        } else {
          reject(new Error("Unexpected message from offscreen"));
          port.disconnect();
        }
      });
      port.onDisconnect.addListener(() => {
        clearTimeout(timeout);
        reject(new Error("Offscreen connection lost"));
      });
      const copy = new Uint8Array(arrayBuffer.byteLength);
      copy.set(new Uint8Array(arrayBuffer));
      const resizeMessage = {
        type: "RESIZE",
        arrayBuffer: copy.buffer,
        outType: settings.format === "jpg" ? "image/jpeg" : `image/${settings.format}`,
        quality: settings.quality
      };
      port.postMessage(resizeMessage, [copy.buffer]);
    });
  }
  async function getSettings() {
    const result = await chrome.storage.sync.get("settings");
    return { ...DEFAULT_SETTINGS, ...result.settings };
  }
  async function processImageInWorker(arrayBuffer, settings) {
    console.log("[BG] Fallback worker processing start. Bytes:", arrayBuffer.byteLength);
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error("Empty buffer in worker processing");
    }
    const blob = new Blob([arrayBuffer]);
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } catch (e) {
      console.error("[BG] createImageBitmap failed in worker:", e?.message || e);
      const tryTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
      let lastErr = e;
      for (const t of tryTypes) {
        try {
          bitmap = await createImageBitmap(new Blob([arrayBuffer], { type: t }));
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!bitmap) {
        throw new Error("Worker decode failed: " + (lastErr?.message || String(lastErr)));
      }
    }
    const canvas = new OffscreenCanvas(700, 700);
    const ctx = canvas.getContext("2d");
    if (!ctx)
      throw new Error("No 2D context in worker");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 700, 700);
    const outerSize = 700;
    const innerSize = 520;
    const outerOffset = (outerSize - innerSize) / 2;
    const iw = bitmap.width;
    const ih = bitmap.height;
    const scale = Math.min(innerSize / iw, innerSize / ih);
    const dw = Math.floor(iw * scale);
    const dh = Math.floor(ih * scale);
    const dx = Math.floor(outerOffset + (innerSize - dw) / 2);
    const dy = Math.floor(outerOffset + (innerSize - dh) / 2);
    ctx.drawImage(bitmap, dx, dy, dw, dh);
    bitmap.close();
    const type = settings.format === "jpg" ? "image/jpeg" : `image/${settings.format}`;
    const outBlob = await canvas.convertToBlob({ type, quality: type === "image/jpeg" ? settings.quality : void 0 });
    const outBuf = await outBlob.arrayBuffer();
    console.log("[BG] Fallback worker processing done. Bytes:", outBuf.byteLength);
    return outBuf;
  }
  async function fetchBlobViaContentScript(tabId, url) {
    return new Promise((resolve) => {
      try {
        chrome.tabs.sendMessage(tabId, { type: "FETCH_BLOB_AS_ARRAY_BUFFER", url }, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
            return;
          }
          if (!resp) {
            resolve({ ok: false, error: "No response from content script" });
            return;
          }
          resolve(resp);
        });
      } catch (e) {
        resolve({ ok: false, error: e?.message || String(e) });
      }
    });
  }
  chrome.runtime.onStartup.addListener(() => {
    console.log("Extension started");
  });
  chrome.runtime.onInstalled.addListener(() => {
    console.log("Extension installed");
  });
})();
