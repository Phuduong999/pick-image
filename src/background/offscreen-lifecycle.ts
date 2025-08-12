let offscreenCreated = false;

export async function ensureOffscreen(): Promise<void> {
  if (offscreenCreated) {
    return;
  }

  try {
    // Check if offscreen document already exists
    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
    });

    if (existingContexts.length > 0) {
      offscreenCreated = true;
      return;
    }

    // Create offscreen document
    await chrome.offscreen.createDocument({
      url: 'offscreen/offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Image processing and resizing',
    });

    offscreenCreated = true;
    console.log('Offscreen document created');
  } catch (error) {
    console.error('Failed to create offscreen document:', error);
    throw error;
  }
}

export async function closeOffscreen(): Promise<void> {
  if (!offscreenCreated) {
    return;
  }

  try {
    await chrome.offscreen.closeDocument();
    offscreenCreated = false;
    console.log('Offscreen document closed');
  } catch (error) {
    console.error('Failed to close offscreen document:', error);
  }
}

// Listen for offscreen document closure (e.g., if closed manually)
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'offscreen-check') {
    port.onDisconnect.addListener(() => {
      offscreenCreated = false;
    });
  }
});
