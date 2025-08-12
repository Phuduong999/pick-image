"use strict";
(() => {
  // src/shared/image.ts
  function getContainDimensions(imageWidth, imageHeight, containerWidth, containerHeight) {
    const ratio = Math.min(containerWidth / imageWidth, containerHeight / imageHeight);
    const width = imageWidth * ratio;
    const height = imageHeight * ratio;
    const x = (containerWidth - width) / 2;
    const y = (containerHeight - height) / 2;
    return { x, y, width, height };
  }

  // src/offscreen/offscreen.ts
  var checkPort = chrome.runtime.connect({ name: "offscreen-check" });
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name === "resize") {
      port.onMessage.addListener(async (message) => {
        if (message.type === "RESIZE") {
          try {
            console.log("Offscreen: Starting image processing...");
            const resizedBuffer = await processImage(
              message.arrayBuffer,
              message.outType,
              message.quality
            );
            console.log("Offscreen: Image processed successfully, sending response...");
            const response = {
              type: "RESIZED",
              arrayBuffer: resizedBuffer
            };
            port.postMessage(response, [resizedBuffer]);
          } catch (error) {
            console.error("Error processing image in offscreen:", error);
            console.error("Error details:", error.message, error.stack);
            port.postMessage({
              type: "ERROR",
              error: error.message || "Unknown error in image processing"
            });
          }
        }
      });
      port.onDisconnect.addListener(() => {
        console.log("Offscreen: Port disconnected");
      });
    }
  });
  async function processImage(arrayBuffer, outType, quality) {
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      try {
        const u8 = arrayBuffer ? new Uint8Array(arrayBuffer) : new Uint8Array();
        console.error("Offscreen: Empty/invalid buffer. First bytes:", u8[0], u8[1], u8[2], u8[3]);
      } catch (e) {
      }
      throw new Error("Invalid or empty ArrayBuffer received");
    }
    console.log("Offscreen: Processing ArrayBuffer of size:", arrayBuffer.byteLength);
    const format = detectImageFormat(arrayBuffer);
    console.log("Offscreen: Detected image format:", format);
    const mimeType = getMimeType(format);
    const blob = new Blob([arrayBuffer], { type: mimeType });
    console.log("Offscreen: Created blob of size:", blob.size, "with type:", mimeType);
    let imageBitmap;
    try {
      imageBitmap = await tryCreateImageBitmap(blob, arrayBuffer);
      console.log("Offscreen: Created ImageBitmap:", imageBitmap.width + "x" + imageBitmap.height);
    } catch (error) {
      console.error("All decoding attempts failed:", error);
      throw new Error("Failed to decode image: " + error.message);
    }
    const canvas = new OffscreenCanvas(700, 700);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not get 2D context from OffscreenCanvas");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 700, 700);
    const outerSize = 700;
    const innerSize = 520;
    const outerOffset = (outerSize - innerSize) / 2;
    const inner = getContainDimensions(
      imageBitmap.width,
      imageBitmap.height,
      innerSize,
      innerSize
    );
    ctx.drawImage(
      imageBitmap,
      outerOffset + inner.x,
      outerOffset + inner.y,
      inner.width,
      inner.height
    );
    imageBitmap.close();
    const outputBlob = await canvas.convertToBlob({
      type: outType,
      quality: outType === "image/jpeg" ? quality : void 0
    });
    return await outputBlob.arrayBuffer();
  }
  function detectImageFormat(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const firstBytes = Array.from(bytes.slice(0, 20)).map((b) => b.toString(16).padStart(2, "0")).join(" ");
    console.log("\u{1F50D} First 20 bytes (hex):", firstBytes);
    try {
      const textPreview = new TextDecoder().decode(bytes.slice(0, Math.min(100, bytes.length)));
      if (textPreview.includes("<html") || textPreview.includes("<!DOCTYPE") || textPreview.includes("<body")) {
        console.error("\u26A0\uFE0F Data appears to be HTML, not an image!");
        console.log("HTML preview:", textPreview.substring(0, 200));
      }
    } catch (e) {
    }
    if (bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) {
      console.log("\u2705 Detected PNG format");
      return "png";
    }
    if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
      console.log("\u2705 Detected JPEG format");
      return "jpeg";
    }
    if (bytes.length >= 4 && bytes[0] === 71 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 56) {
      console.log("\u2705 Detected GIF format");
      return "gif";
    }
    if (bytes.length >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) {
      console.log("\u2705 Detected WebP format");
      return "webp";
    }
    if (bytes.length >= 2 && bytes[0] === 66 && bytes[1] === 77) {
      console.log("\u2705 Detected BMP format");
      return "bmp";
    }
    const text = new TextDecoder().decode(bytes.slice(0, Math.min(200, bytes.length)));
    if (text.includes("<svg") || text.includes("<?xml")) {
      console.log("\u2705 Detected SVG format");
      return "svg";
    }
    console.warn("\u274C Unknown image format - first 4 bytes:", bytes[0], bytes[1], bytes[2], bytes[3]);
    console.warn("\u274C Assuming JPEG but this will likely fail");
    return "jpeg";
  }
  function getMimeType(format) {
    const mimeTypes = {
      "png": "image/png",
      "jpeg": "image/jpeg",
      "jpg": "image/jpeg",
      "gif": "image/gif",
      "webp": "image/webp",
      "bmp": "image/bmp",
      "svg": "image/svg+xml"
    };
    return mimeTypes[format] || "image/jpeg";
  }
  async function tryCreateImageBitmap(blob, arrayBuffer) {
    const strategies = [
      // Strategy 1: Direct blob decode with detected MIME type
      () => createImageBitmap(blob),
      // Strategy 2: Blob without MIME type (let browser detect)
      () => createImageBitmap(new Blob([arrayBuffer])),
      // Strategy 3: Force common formats
      () => createImageBitmap(new Blob([arrayBuffer], { type: "image/png" })),
      () => createImageBitmap(new Blob([arrayBuffer], { type: "image/jpeg" })),
      () => createImageBitmap(new Blob([arrayBuffer], { type: "image/webp" })),
      () => createImageBitmap(new Blob([arrayBuffer], { type: "image/gif" })),
      // Strategy 4: Try with Image element (if available in offscreen context)
      async () => {
        const objectUrl = URL.createObjectURL(blob);
        try {
          const img = new Image();
          return new Promise((resolve, reject) => {
            img.onload = () => {
              URL.revokeObjectURL(objectUrl);
              createImageBitmap(img).then(resolve).catch(reject);
            };
            img.onerror = () => {
              URL.revokeObjectURL(objectUrl);
              reject(new Error("Image element load failed"));
            };
            img.src = objectUrl;
          });
        } catch (error) {
          URL.revokeObjectURL(objectUrl);
          throw error;
        }
      }
    ];
    let lastError = null;
    for (const [index, strategy] of strategies.entries()) {
      try {
        console.log(`Offscreen: Trying decode strategy ${index + 1}/${strategies.length}`);
        const result = await strategy();
        console.log(`Offscreen: Strategy ${index + 1} succeeded`);
        return result;
      } catch (error) {
        console.warn(`Offscreen: Strategy ${index + 1} failed:`, error.message);
        lastError = error;
        continue;
      }
    }
    throw lastError || new Error("All decoding strategies failed");
  }
  console.log("Offscreen document loaded and ready for image processing");
})();
