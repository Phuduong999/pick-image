export function pickBestSrcFromImg(img: HTMLImageElement): string {
  // Parse srcset to find the highest resolution image
  const srcset = img.srcset;
  if (!srcset) {
    return img.src;
  }

  const candidates = srcset.split(',').map(candidate => {
    const parts = candidate.trim().split(/\s+/);
    const url = parts[0];
    const descriptor = parts[1] || '1x';
    
    let width = 0;
    if (descriptor.endsWith('w')) {
      width = parseInt(descriptor.slice(0, -1));
    } else if (descriptor.endsWith('x')) {
      const density = parseFloat(descriptor.slice(0, -1));
      // Estimate width based on image natural width and density
      width = img.naturalWidth * density;
    }
    
    return { url, width };
  });

  // Sort by width descending and pick the largest
  candidates.sort((a, b) => b.width - a.width);
  return candidates[0]?.url || img.src;
}

export function parseBackgroundImage(element: Element): string | null {
  const style = window.getComputedStyle(element);
  const backgroundImage = style.backgroundImage;
  
  if (!backgroundImage || backgroundImage === 'none') {
    return null;
  }
  
  // Extract URL from url("...") or url(...)
  const match = backgroundImage.match(/url\(['"]?([^'"]+)['"]?\)/);
  return match ? match[1] : null;
}

export function buildFilename(params: {
  hostname: string;
  timestamp: Date;
  template: string;
  extension: string;
}): string {
  const { hostname, timestamp, template, extension } = params;
  
  const year = timestamp.getFullYear();
  const month = String(timestamp.getMonth() + 1).padStart(2, '0');
  const day = String(timestamp.getDate()).padStart(2, '0');
  const hours = String(timestamp.getHours()).padStart(2, '0');
  const minutes = String(timestamp.getMinutes()).padStart(2, '0');
  const seconds = String(timestamp.getSeconds()).padStart(2, '0');
  
  return template
    .replace('{hostname}', hostname)
    .replace('{yyyy}', String(year))
    .replace('{mm}', month)
    .replace('{dd}', day)
    .replace('{yyyy-mm-dd}', `${year}-${month}-${day}`)
    .replace('{HHMMss}', `${hours}${minutes}${seconds}`)
    .replace('{HHMMSS}', `${hours}${minutes}${seconds}`)
    + '.' + extension;
}

export function getContainDimensions(
  imageWidth: number,
  imageHeight: number,
  containerWidth: number,
  containerHeight: number
): { x: number; y: number; width: number; height: number } {
  const ratio = Math.min(containerWidth / imageWidth, containerHeight / imageHeight);
  const width = imageWidth * ratio;
  const height = imageHeight * ratio;
  const x = (containerWidth - width) / 2;
  const y = (containerHeight - height) / 2;
  
  return { x, y, width, height };
}

export async function canvasToArrayBuffer(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<ArrayBuffer> {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      if (blob) {
        const arrayBuffer = await blob.arrayBuffer();
        resolve(arrayBuffer);
      } else {
        // Fallback to data URL conversion
        const dataUrl = canvas.toDataURL(type, quality);
        const base64 = dataUrl.split(',')[1];
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve(bytes.buffer);
      }
    }, type, quality);
  });
}
