export interface ExtensionSettings {
  format: 'png' | 'jpg' | 'webp';
  quality: number; // 0-1
  filenameTemplate: string;
  batchMode: boolean;
}

export interface ImageSelection {
  type: 'IMAGE_SELECTED';
  kind: 'url' | 'dataUrl' | 'canvasBuffer';
  url?: string;
  dataUrl?: string;
  canvasBuffer?: ArrayBuffer;
  element?: {
    tagName: string;
    src?: string;
    alt?: string;
  };
}

export interface StartPickMessage {
  type: 'START_PICK';
  batchMode: boolean;
}

export interface ResizeMessage {
  type: 'RESIZE';
  arrayBuffer: ArrayBuffer;
  outType: string;
  quality: number;
}

export interface ResizedMessage {
  type: 'RESIZED';
  arrayBuffer: ArrayBuffer;
}

export interface ToastMessage {
  type: 'SHOW_TOAST';
  message: string;
  success: boolean;
}

export interface BatchUpdateMessage {
  type: 'BATCH_UPDATE';
  count: number;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  format: 'png',
  quality: 0.9,
  filenameTemplate: '{hostname}_{yyyy-mm-dd_HHMMss}_700x700',
  batchMode: false,
};
