import { pickBestSrcFromImg, parseBackgroundImage, canvasToArrayBuffer } from '../shared/image';
import type { ImageSelection, ToastMessage, BatchUpdateMessage } from '../shared/types';
import { ensureContentUI, notify } from './ui';

export class ImagePicker {
  private isActive = false;
  private batchMode = false;
  private batchCount = 0;
  private overlay: HTMLElement | null = null;
  private tooltip: HTMLElement | null = null;
  private batchCounter: HTMLElement | null = null;
  private currentTarget: Element | null = null;

  constructor() {
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleClick = this.handleClick.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
  }

  start(batchMode = false) {
    if (this.isActive) return;
    
    this.isActive = true;
    this.batchMode = batchMode;
    this.batchCount = 0;

    // Mount UI root for notifications
    ensureContentUI();

    // Show activation status
    notify({ title: 'Image Picker', message: 'Activated', color: 'blue' });

    document.body.classList.add('quick-image-picker-active');
    
    this.createOverlay();
    this.createTooltip();
    
    if (batchMode) {
      this.createBatchCounter();
    }
    
    document.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('click', this.handleClick, true);
    document.addEventListener('keydown', this.handleKeyDown);
    document.addEventListener('contextmenu', this.handleContextMenu, true);
  }

  stop() {
    if (!this.isActive) return;
    
    this.isActive = false;
    
    // Show deactivation status
    notify({ title: 'Image Picker', message: 'Deactivated', color: 'yellow' });

    document.body.classList.remove('quick-image-picker-active');
    
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('click', this.handleClick, true);
    document.removeEventListener('keydown', this.handleKeyDown);
    document.removeEventListener('contextmenu', this.handleContextMenu, true);
    
    this.hideOverlay();
    this.hideTooltip();
    this.hideBatchCounter();
  }

  private createOverlay() {
    if (this.overlay) return;
    
    this.overlay = document.createElement('div');
    this.overlay.className = 'quick-image-picker-overlay';
    document.body.appendChild(this.overlay);
  }

  private createTooltip() {
    if (this.tooltip) return;
    
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'quick-image-picker-tooltip';
    
    const instructions = this.batchMode
      ? 'Click to save images • Hold Alt for batch mode • Esc or Right-click to exit'
      : 'Click to save image • Esc or Right-click to exit';
    
    this.tooltip.textContent = instructions;
    document.body.appendChild(this.tooltip);
  }

  private createBatchCounter() {
    if (this.batchCounter) return;
    
    this.batchCounter = document.createElement('div');
    this.batchCounter.className = 'quick-image-picker-batch-counter';
    this.batchCounter.textContent = `Saved: ${this.batchCount}`;
    document.body.appendChild(this.batchCounter);
  }

  private updateBatchCounter(count: number) {
    this.batchCount = count;
    if (this.batchCounter) {
      this.batchCounter.textContent = `Saved: ${count}`;
    }
  }

  private hideOverlay() {
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
  }

  private hideTooltip() {
    if (this.tooltip) {
      this.tooltip.remove();
      this.tooltip = null;
    }
  }

  private hideBatchCounter() {
    if (this.batchCounter) {
      this.batchCounter.remove();
      this.batchCounter = null;
    }
  }

  private handleMouseMove(event: MouseEvent) {
    if (!this.overlay) return;

    const element = document.elementFromPoint(event.clientX, event.clientY);
    if (!element) return;

    const imageInfo = this.findImageElement(element);
    
    if (imageInfo.element) {
      this.currentTarget = imageInfo.element;
      this.showOverlayForElement(imageInfo.element, imageInfo.type);
    } else {
      this.currentTarget = null;
      this.overlay.style.display = 'none';
    }
  }

  private handleClick(event: MouseEvent) {
    if (!this.currentTarget) return;

    event.preventDefault();
    event.stopPropagation();

    // Add yellow border animation
    if (this.overlay) {
      this.overlay.classList.add('selected');
      setTimeout(() => {
        if (this.overlay) {
          this.overlay.classList.remove('selected');
        }
      }, 600);
    }

    // Check for Alt key to enable batch mode temporarily
    const tempBatchMode = event.altKey || this.batchMode;

    this.selectImage(this.currentTarget, tempBatchMode);
  }

  private handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      this.stop();
    }
  }

  private handleContextMenu(event: MouseEvent) {
    if (this.isActive) {
      event.preventDefault();
      this.stop();
    }
  }

  private findImageElement(element: Element): { element: Element | null; type: string } {
    // Check current element and parents
    let current: Element | null = element;
    
    while (current && current !== document.body) {
      // Check for IMG element
      if (current.tagName === 'IMG') {
        const img = current as HTMLImageElement;
        if (img.src || img.srcset) {
          return { element: current, type: 'img' };
        }
      }

      // Check for CANVAS element
      if (current.tagName === 'CANVAS') {
        return { element: current, type: 'canvas' };
      }

      // Check for background image
      const backgroundImage = parseBackgroundImage(current);
      if (backgroundImage) {
        return { element: current, type: 'background' };
      }

      current = current.parentElement;
    }

    return { element: null, type: '' };
  }

  private showOverlayForElement(element: Element, type: string) {
    if (!this.overlay) return;

    const rect = element.getBoundingClientRect();
    const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
    const scrollY = window.pageYOffset || document.documentElement.scrollTop;

    this.overlay.style.display = 'block';
    this.overlay.style.left = `${rect.left + scrollX}px`;
    this.overlay.style.top = `${rect.top + scrollY}px`;
    this.overlay.style.width = `${rect.width}px`;
    this.overlay.style.height = `${rect.height}px`;
    this.overlay.setAttribute('data-image-type', type);
  }

  private async selectImage(element: Element, keepActive = false) {
    try {
      let selection: ImageSelection;

      if (element.tagName === 'IMG') {
        const img = element as HTMLImageElement;
        const url = pickBestSrcFromImg(img);

        // Log what we are about to send
        console.log('[Picker] IMG clicked:', {
          tagName: img.tagName,
          chosenUrl: url,
          src: img.src,
          srcset: img.srcset,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          currentSrc: (img as any).currentSrc,
        });
        
        selection = {
          type: 'IMAGE_SELECTED',
          kind: 'url',
          url,
          element: {
            tagName: img.tagName,
            src: img.src,
            alt: img.alt,
          },
        };
      } else if (element.tagName === 'CANVAS') {
        const canvas = element as HTMLCanvasElement;
        const arrayBuffer = await canvasToArrayBuffer(canvas, 'image/png');

        console.log('[Picker] CANVAS clicked:', {
          tagName: canvas.tagName,
          width: canvas.width,
          height: canvas.height,
          bufferBytes: arrayBuffer.byteLength,
        });
        
        selection = {
          type: 'IMAGE_SELECTED',
          kind: 'canvasBuffer',
          canvasBuffer: arrayBuffer,
          element: {
            tagName: canvas.tagName,
          },
        };
      } else {
        // Background image
        const url = parseBackgroundImage(element);
        if (!url) throw new Error('No background image found');

        console.log('[Picker] BACKGROUND clicked:', {
          tagName: element.tagName,
          computedUrl: url,
          className: (element as HTMLElement).className,
          id: (element as HTMLElement).id,
        });
        
        selection = {
          type: 'IMAGE_SELECTED',
          kind: 'url',
          url,
          element: {
            tagName: element.tagName,
          },
        };
      }

      // Log and send to background script
      console.log('[Picker] Sending selection to background:', selection);
      chrome.runtime.sendMessage(selection);

      // If not in batch mode, exit
      if (!keepActive) {
        this.stop();
      }

    } catch (error) {
      console.error('Failed to select image:', error);
      notify({ title: 'Error', message: `Failed to select image: ${error.message}`, color: 'red' });
    }
  }

  // Deprecated in favor of Shadow DOM notifications
  showToast(message: string, success: boolean) {
    notify({ message, color: success ? 'teal' : 'red' });
  }

  private showStatusIndicator(message: string, type: 'activated' | 'deactivated') {
    const status = document.createElement('div');
    status.className = `quick-image-picker-status ${type}`;
    status.textContent = message;
    
    document.body.appendChild(status);
    
    // Trigger animation
    setTimeout(() => status.classList.add('show'), 10);
    
    // Remove after 2 seconds
    setTimeout(() => {
      status.classList.remove('show');
      setTimeout(() => status.remove(), 300);
    }, 2000);
  }

  handleMessage(message: ToastMessage | BatchUpdateMessage) {
    if (message.type === 'SHOW_TOAST') {
      this.showToast(message.message, message.success);
    } else if (message.type === 'BATCH_UPDATE') {
      this.updateBatchCounter(message.count);
    }
  }
}

// Global listener to support fetching blob: URLs in page context
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'FETCH_BLOB_AS_ARRAY_BUFFER' && typeof message.url === 'string') {
    (async () => {
      try {
        console.log('[Picker] Fetching blob URL in page context:', message.url);
        const resp = await fetch(message.url);
        if (!resp.ok) {
          throw new Error(`Blob fetch failed: ${resp.status}`);
        }
        const buf = await resp.arrayBuffer();
        console.log('[Picker] Blob fetched, bytes:', buf.byteLength);
        sendResponse({ ok: true, arrayBuffer: buf });
      } catch (e: any) {
        console.error('[Picker] Blob fetch error:', e);
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true; // keep channel open for async response
  }
});
