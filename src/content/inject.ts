import { ImagePicker } from './picker';
import type { StartPickMessage, ToastMessage, BatchUpdateMessage } from '../shared/types';

// Global picker instance
let picker: ImagePicker | null = null;

// Initialize picker on script load
function initializePicker() {
  if (picker) return;
  
  picker = new ImagePicker();
  console.log('Image picker initialized');
}

// Handle messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!picker) {
    initializePicker();
  }

  switch (message.type) {
    case 'START_PICK':
      const startMessage = message as StartPickMessage;
      picker?.start(startMessage.batchMode);
      sendResponse({ success: true });
      break;
      
    case 'SHOW_TOAST':
    case 'BATCH_UPDATE':
      picker?.handleMessage(message as ToastMessage | BatchUpdateMessage);
      break;
      
    default:
      break;
  }
  
  return true;
});

// Initialize immediately
initializePicker();

// Prevent multiple injections
if (!(window as any).__quickImagePickerInjected) {
  (window as any).__quickImagePickerInjected = true;
  console.log('Quick Image Picker content script loaded');
}
