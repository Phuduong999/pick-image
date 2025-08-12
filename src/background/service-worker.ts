import { ensureOffscreen } from './offscreen-lifecycle';
import type { 
  ImageSelection, 
  ExtensionSettings, 
  ResizeMessage,
  ResizedMessage 
} from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/types';
import { buildFilename } from '../shared/image';

let batchCount = 0;

// Handle keyboard shortcut command
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'pick_image') {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return;

      // Get user settings
      const settings = await getSettings();
      
      // Inject content script if needed
      await injectContentScript(tab.id);
      
      // Start pick mode
      await chrome.tabs.sendMessage(tab.id, {
        type: 'START_PICK',
        batchMode: settings.batchMode,
      });
      
      if (settings.batchMode) {
        batchCount = 0;
      }
    } catch (error) {
      console.error('Failed to start pick mode:', error);
    }
  }
});

// Handle messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'IMAGE_SELECTED') {
    console.log('[BG] Received IMAGE_SELECTED:', {
      fromTabId: sender.tab?.id,
      kind: (message as ImageSelection).kind,
      url: (message as ImageSelection).url,
      hasDataUrl: Boolean((message as ImageSelection).dataUrl),
      canvasBytes: (message as ImageSelection).canvasBuffer?.byteLength,
      element: (message as ImageSelection).element,
    });
    handleImageSelection(message as ImageSelection, sender.tab?.id);
    sendResponse({ success: true });
  }
  return true;
});

async function injectContentScript(tabId: number) {
  try {
    // Inject CSS first
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ['content/overlay.css'],
    });
    
    // Inject JavaScript
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
  } catch (error) {
    if (error.message.includes('Cannot access a chrome:// URL')) {
      console.warn('Cannot inject scripts into chrome:// pages.');
      return;
    }
    
    if (error.message.includes('Cannot access contents of the page. Extension manifest must request permission')) {
      console.warn('Cannot inject scripts into this page due to permissions.');
      return;
    }

    console.error('Failed to inject content script:', error);
    throw error;
  }
}

async function handleImageSelection(selection: ImageSelection, tabId?: number) {
  try {
    const settings = await getSettings();
    let arrayBuffer: ArrayBuffer;

    // Get base URL of the tab for resolving relative/protocol-relative URLs
    const tab = tabId ? await chrome.tabs.get(tabId) : null;
    const baseUrl = tab?.url || undefined;

    // Helper: resolve to absolute URL
    const resolveUrl = (u: string): string => {
      try {
        // This handles absolute, protocol-relative ("//"), and relative URLs
        const abs = new URL(u, baseUrl);
        return abs.toString();
      } catch {
        return u; // fallback to original if resolution fails
      }
    };

    // Get image data based on selection type
    if (selection.kind === 'url' && selection.url) {
      const absUrl = resolveUrl(selection.url);
      console.log('[BG] Fetching from URL:', absUrl);
      if (absUrl.startsWith('blob:')) {
        if (!tabId) {
          throw new Error('Cannot fetch blob: URL without tab context');
        }
        console.log('[BG] Detected blob URL, delegating fetch to content script');
        const blobResp = await fetchBlobViaContentScript(tabId, absUrl);
        if (!blobResp || !blobResp.ok) {
          throw new Error('Blob fetch failed in content script: ' + (blobResp?.error || 'Unknown error'));
        }
        arrayBuffer = blobResp.arrayBuffer as ArrayBuffer;
      } else if (absUrl.startsWith('data:')) {
        console.log('[BG] URL is data: scheme, converting directly');
        arrayBuffer = dataUrlToArrayBuffer(absUrl);
      } else {
        // Try to fetch the image and convert to a standard format first
        arrayBuffer = await fetchAndValidateImage(absUrl);
      }
    } else if (selection.kind === 'dataUrl' && selection.dataUrl) {
      console.log('[BG] Converting dataUrl of length:', selection.dataUrl.length);
      arrayBuffer = dataUrlToArrayBuffer(selection.dataUrl);
    } else if (selection.kind === 'canvasBuffer' && selection.canvasBuffer) {
      console.log('[BG] Using canvas buffer bytes:', selection.canvasBuffer.byteLength);
      arrayBuffer = selection.canvasBuffer;
    } else {
      throw new Error('Invalid image selection');
    }

    // Process image through offscreen document; if that fails, fall back to worker-side processing
    let processedBuffer: ArrayBuffer;
    try {
      processedBuffer = await processImageOffscreen(arrayBuffer, settings);
    } catch (e: any) {
      console.warn('[BG] Offscreen processing failed, falling back to worker processing:', e?.message || e);
      processedBuffer = await processImageInWorker(arrayBuffer, settings);
    }
    
    // Generate filename
    const tabForName = tabId ? await chrome.tabs.get(tabId) : null;
    const hostname = tabForName?.url ? new URL(tabForName.url).hostname : 'unknown';
    const filename = buildFilename({
      hostname,
      timestamp: new Date(),
      template: settings.filenameTemplate,
      extension: settings.format === 'jpg' ? 'jpg' : settings.format,
    });

    // Download the processed image
    // IMPORTANT: downloads.download cannot use blob: URLs from a service worker
    // Convert the processed buffer to a data URL and download that instead
    const mime = settings.format === 'jpg' ? 'image/jpeg' : `image/${settings.format}`;
    const dataUrl = await arrayBufferToDataUrl(processedBuffer, mime);
    await chrome.downloads.download({
      url: dataUrl,
      filename,
      saveAs: false,
    });

    // Update batch count and show success message
    if (settings.batchMode) {
      batchCount++;
      if (tabId) {
        chrome.tabs.sendMessage(tabId, {
          type: 'BATCH_UPDATE',
          count: batchCount,
        });
      }
    }

    if (tabId) {
      chrome.tabs.sendMessage(tabId, {
        type: 'SHOW_TOAST',
        message: `Image saved as ${filename}`,
        success: true,
      });
    }

  } catch (error) {
    console.error('Failed to process image:', error);
    
    if (tabId) {
      chrome.tabs.sendMessage(tabId, {
        type: 'SHOW_TOAST',
        message: `Failed to save image: ${error.message}`,
        success: false,
      });
    }
  }
}

async function fetchAndValidateImage(url: string): Promise<ArrayBuffer> {
  try {
    console.log('Fetching and validating image from URL:', url);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status}`);
    }
    
    const contentType = response.headers.get('content-type');
    console.log('Image content type:', contentType);
    
    // Check if it's actually an image
    if (!contentType || !contentType.startsWith('image/')) {
      throw new Error('Fetched content is not an image');
    }
    
    const arrayBuffer = await response.arrayBuffer();
    console.log('Fetched ArrayBuffer size:', arrayBuffer.byteLength);
    
    // Validate that we have image data
    if (arrayBuffer.byteLength === 0) {
      throw new Error('Received empty image data');
    }
    
    // Try to validate the image by creating a bitmap in the service worker context
    try {
      const blob = new Blob([arrayBuffer], { type: contentType });
      await createImageBitmap(blob);
      console.log('Image validation successful');
    } catch (validationError) {
      console.warn('Image validation failed, but continuing:', validationError);
      // Continue anyway as sometimes createImageBitmap works better in offscreen
    }
    
    return arrayBuffer;
  } catch (error) {
    console.error('Error fetching/validating image:', error);
    throw new Error('Could not fetch or validate image: ' + error.message);
  }
}

async function fetchImageAsArrayBuffer(url: string): Promise<ArrayBuffer> {
  try {
    console.log('Fetching image from URL:', url);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status}`);
    }
    
    const contentType = response.headers.get('content-type');
    console.log('Image content type:', contentType);
    
    const arrayBuffer = await response.arrayBuffer();
    console.log('Fetched ArrayBuffer size:', arrayBuffer.byteLength);
    
    // Validate that we have image data
    if (arrayBuffer.byteLength === 0) {
      throw new Error('Received empty image data');
    }
    
    return arrayBuffer;
  } catch (error) {
    console.error('CORS or fetch error, image might be blocked:', error);
    throw new Error('Could not fetch image - may be blocked by CORS policy');
  }
}

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType: string): Promise<string> {
  const blob = new Blob([buffer], { type: mimeType });
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function processImageOffscreen(
  arrayBuffer: ArrayBuffer, 
  settings: ExtensionSettings
): Promise<ArrayBuffer> {
  await ensureOffscreen();

  return new Promise((resolve, reject) => {
    const port = chrome.runtime.connect({ name: 'resize' });
    
    const timeout = setTimeout(() => {
      port.disconnect();
      reject(new Error('Image processing timeout'));
    }, 30000); // 30 second timeout

    port.onMessage.addListener((message: ResizedMessage | any) => {
      clearTimeout(timeout);
      if (message.type === 'RESIZED') {
        resolve(message.arrayBuffer);
        port.disconnect();
      } else if (message.type === 'ERROR') {
        reject(new Error(`Offscreen processing error: ${message.error}`));
        port.disconnect();
      } else {
        reject(new Error('Unexpected message from offscreen'));
        port.disconnect();
      }
    });

    port.onDisconnect.addListener(() => {
      clearTimeout(timeout);
      reject(new Error('Offscreen connection lost'));
    });

    // Prepare transferable copy to avoid empty/neutered buffers
    const copy = new Uint8Array(arrayBuffer.byteLength);
    copy.set(new Uint8Array(arrayBuffer));

    const resizeMessage: ResizeMessage = {
      type: 'RESIZE',
      arrayBuffer: copy.buffer,
      outType: settings.format === 'jpg' ? 'image/jpeg' : `image/${settings.format}`,
      quality: settings.quality,
    };

    // Transfer the underlying buffer so the receiver gets intact data
    port.postMessage(resizeMessage, [copy.buffer]);
  });
}

async function getSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.sync.get('settings');
  return { ...DEFAULT_SETTINGS, ...result.settings };
}

// Fallback: process image directly in the service worker using createImageBitmap + OffscreenCanvas
async function processImageInWorker(arrayBuffer: ArrayBuffer, settings: ExtensionSettings): Promise<ArrayBuffer> {
  console.log('[BG] Fallback worker processing start. Bytes:', arrayBuffer.byteLength);
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error('Empty buffer in worker processing');
  }
  const blob = new Blob([arrayBuffer]);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch (e: any) {
    console.error('[BG] createImageBitmap failed in worker:', e?.message || e);
    // Try forcing common mime types
    const tryTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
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
      throw new Error('Worker decode failed: ' + (lastErr?.message || String(lastErr)));
    }
  }

  const canvas = new OffscreenCanvas(700, 700);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D context in worker');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 700, 700);

  // Draw within a centered 520x520 square using contain
  const outerSize = 700;
  const innerSize = 520;
  const outerOffset = (outerSize - innerSize) / 2; // 90

  const iw = bitmap.width;
  const ih = bitmap.height;
  const scale = Math.min(innerSize / iw, innerSize / ih);
  const dw = Math.floor(iw * scale);
  const dh = Math.floor(ih * scale);
  const dx = Math.floor(outerOffset + (innerSize - dw) / 2);
  const dy = Math.floor(outerOffset + (innerSize - dh) / 2);
  ctx.drawImage(bitmap, dx, dy, dw, dh);
  bitmap.close();

  const type = settings.format === 'jpg' ? 'image/jpeg' : `image/${settings.format}`;
  const outBlob = await canvas.convertToBlob({ type, quality: type === 'image/jpeg' ? settings.quality : undefined });
  const outBuf = await outBlob.arrayBuffer();
  console.log('[BG] Fallback worker processing done. Bytes:', outBuf.byteLength);
  return outBuf;
}

async function fetchBlobViaContentScript(tabId: number, url: string): Promise<{ ok: boolean; arrayBuffer?: ArrayBuffer; error?: string }> {
  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, { type: 'FETCH_BLOB_AS_ARRAY_BUFFER', url }, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        if (!resp) {
          resolve({ ok: false, error: 'No response from content script' });
          return;
        }
        resolve(resp);
      });
    } catch (e: any) {
      resolve({ ok: false, error: e?.message || String(e) });
    }
  });
}

// Handle extension lifecycle
chrome.runtime.onStartup.addListener(() => {
  console.log('Extension started');
});

chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension installed');
});
