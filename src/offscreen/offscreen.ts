import type { ResizeMessage, ResizedMessage } from '../shared/types';
import { getContainDimensions } from '../shared/image';

// Connect to background script on startup
const checkPort = chrome.runtime.connect({ name: 'offscreen-check' });

// Listen for resize requests from background script
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'resize') {
    port.onMessage.addListener(async (message: ResizeMessage) => {
      if (message.type === 'RESIZE') {
        try {
          console.log('Offscreen: Starting image processing...');
          const resizedBuffer = await processImage(
            message.arrayBuffer,
            message.outType,
            message.quality
          );
          
          console.log('Offscreen: Image processed successfully, sending response...');
          const response: ResizedMessage = {
            type: 'RESIZED',
            arrayBuffer: resizedBuffer,
          };
          
          // Send back with transferable object
          port.postMessage(response, [resizedBuffer]);
        } catch (error) {
          console.error('Error processing image in offscreen:', error);
          console.error('Error details:', error.message, error.stack);
          
          // Send error message back instead of just disconnecting
          port.postMessage({
            type: 'ERROR',
            error: error.message || 'Unknown error in image processing'
          });
        }
      }
    });
    
    // Add disconnect handler for debugging
    port.onDisconnect.addListener(() => {
      console.log('Offscreen: Port disconnected');
    });
  }
});

async function processImage(
  arrayBuffer: ArrayBuffer,
  outType: string,
  quality: number
): Promise<ArrayBuffer> {
  // Validate ArrayBuffer
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    // Extra diagnostics: dump first few bytes if available
    try {
      const u8 = arrayBuffer ? new Uint8Array(arrayBuffer) : new Uint8Array();
      console.error('Offscreen: Empty/invalid buffer. First bytes:', u8[0], u8[1], u8[2], u8[3]);
    } catch (e) {}
    throw new Error('Invalid or empty ArrayBuffer received');
  }
  
  console.log('Offscreen: Processing ArrayBuffer of size:', arrayBuffer.byteLength);
  
  // Detect image format from binary data
  const format = detectImageFormat(arrayBuffer);
  console.log('Offscreen: Detected image format:', format);
  
  // Create blob with proper MIME type
  const mimeType = getMimeType(format);
  const blob = new Blob([arrayBuffer], { type: mimeType });
  console.log('Offscreen: Created blob of size:', blob.size, 'with type:', mimeType);
  
  // Try multiple decoding strategies
  let imageBitmap: ImageBitmap;
  try {
    imageBitmap = await tryCreateImageBitmap(blob, arrayBuffer);
    console.log('Offscreen: Created ImageBitmap:', imageBitmap.width + 'x' + imageBitmap.height);
  } catch (error) {
    console.error('All decoding attempts failed:', error);
    throw new Error('Failed to decode image: ' + error.message);
  }
  
  // Create 700x700 offscreen canvas
  const canvas = new OffscreenCanvas(700, 700);
  const ctx = canvas.getContext('2d');
  
  if (!ctx) {
    throw new Error('Could not get 2D context from OffscreenCanvas');
  }
  
  // Fill with white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 700, 700);
  
  // We want a 700x700 white background, with the image contained within a 520x520 square centered
  const outerSize = 700;
  const innerSize = 520;
  const outerOffset = (outerSize - innerSize) / 2; // 90

  // Calculate contain dimensions within 520x520
  const inner = getContainDimensions(
    imageBitmap.width,
    imageBitmap.height,
    innerSize,
    innerSize
  );

  // Draw the image centered inside the 520x520 square, which itself is centered on the 700x700 canvas
  ctx.drawImage(
    imageBitmap,
    outerOffset + inner.x,
    outerOffset + inner.y,
    inner.width,
    inner.height
  );
  
  // Clean up the image bitmap
  imageBitmap.close();
  
  // Convert to blob with specified format and quality
  const outputBlob = await canvas.convertToBlob({
    type: outType,
    quality: outType === 'image/jpeg' ? quality : undefined,
  });
  
  // Return as array buffer
  return await outputBlob.arrayBuffer();
}

// Image format detection functions
  function detectImageFormat(arrayBuffer: ArrayBuffer): string {
  const bytes = new Uint8Array(arrayBuffer);
  
  // Debug: Log first 20 bytes in hex
  const firstBytes = Array.from(bytes.slice(0, 20))
    .map(b => b.toString(16).padStart(2, '0'))
    .join(' ');
  console.log('🔍 First 20 bytes (hex):', firstBytes);
  
  // Debug: Try to decode first 100 bytes as text to see if it's HTML/text
  try {
    const textPreview = new TextDecoder().decode(bytes.slice(0, Math.min(100, bytes.length)));
    if (textPreview.includes('<html') || textPreview.includes('<!DOCTYPE') || textPreview.includes('<body')) {
      console.error('⚠️ Data appears to be HTML, not an image!');
      console.log('HTML preview:', textPreview.substring(0, 200));
    }
  } catch (e) {
    // Ignore decode errors
  }
  
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
    console.log('✅ Detected PNG format');
    return 'png';
  }
  
  // JPEG signature: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
    console.log('✅ Detected JPEG format');
    return 'jpeg';
  }
  
  // GIF signature: 47 49 46 38 (GIF8) or 47 49 46 38 37 61 (GIF87a) or 47 49 46 38 39 61 (GIF89a)
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    console.log('✅ Detected GIF format');
    return 'gif';
  }
  
  // WebP signature: 52 49 46 46 ... 57 45 42 50 (RIFF...WEBP)
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    console.log('✅ Detected WebP format');
    return 'webp';
  }
  
  // BMP signature: 42 4D (BM)
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4D) {
    console.log('✅ Detected BMP format');
    return 'bmp';
  }
  
  // SVG (check for XML declaration or <svg)
  const text = new TextDecoder().decode(bytes.slice(0, Math.min(200, bytes.length)));
  if (text.includes('<svg') || text.includes('<?xml')) {
    console.log('✅ Detected SVG format');
    return 'svg';
  }
  
  console.warn('❌ Unknown image format - first 4 bytes:', bytes[0], bytes[1], bytes[2], bytes[3]);
  console.warn('❌ Assuming JPEG but this will likely fail');
  return 'jpeg'; // Default fallback
}

function getMimeType(format: string): string {
  const mimeTypes: Record<string, string> = {
    'png': 'image/png',
    'jpeg': 'image/jpeg',
    'jpg': 'image/jpeg',
    'gif': 'image/gif',
    'webp': 'image/webp',
    'bmp': 'image/bmp',
    'svg': 'image/svg+xml'
  };
  return mimeTypes[format] || 'image/jpeg';
}

async function tryCreateImageBitmap(blob: Blob, arrayBuffer: ArrayBuffer): Promise<ImageBitmap> {
  const strategies = [
    // Strategy 1: Direct blob decode with detected MIME type
    () => createImageBitmap(blob),
    
    // Strategy 2: Blob without MIME type (let browser detect)
    () => createImageBitmap(new Blob([arrayBuffer])),
    
    // Strategy 3: Force common formats
    () => createImageBitmap(new Blob([arrayBuffer], { type: 'image/png' })),
    () => createImageBitmap(new Blob([arrayBuffer], { type: 'image/jpeg' })),
    () => createImageBitmap(new Blob([arrayBuffer], { type: 'image/webp' })),
    () => createImageBitmap(new Blob([arrayBuffer], { type: 'image/gif' })),
    
    // Strategy 4: Try with Image element (if available in offscreen context)
    async () => {
      const objectUrl = URL.createObjectURL(blob);
      try {
        // This might not work in all offscreen contexts, but worth trying
        const img = new Image();
        return new Promise<ImageBitmap>((resolve, reject) => {
          img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            createImageBitmap(img).then(resolve).catch(reject);
          };
          img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Image element load failed'));
          };
          img.src = objectUrl;
        });
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        throw error;
      }
    }
  ];
  
  let lastError: Error | null = null;
  for (const [index, strategy] of strategies.entries()) {
    try {
      console.log(`Offscreen: Trying decode strategy ${index + 1}/${strategies.length}`);
      const result = await strategy();
      console.log(`Offscreen: Strategy ${index + 1} succeeded`);
      return result;
    } catch (error) {
      console.warn(`Offscreen: Strategy ${index + 1} failed:`, error.message);
      lastError = error as Error;
      continue;
    }
  }
  
  throw lastError || new Error('All decoding strategies failed');
}

console.log('Offscreen document loaded and ready for image processing');
