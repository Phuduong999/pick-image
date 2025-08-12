export const manifest = {
  manifest_version: 3,
  name: 'Quick Image 700x700 Saver',
  version: '1.0.0',
  description: 'Pick images from any webpage and save as 700x700 with white background',
  
  background: {
    service_worker: 'background/service-worker.js',
  },
  
  action: {
    default_title: 'Pick & Save Image',
  },
  
  permissions: [
    'downloads',
    'storage',
    'offscreen',
    'activeTab',
    'scripting',
  ],
  
  host_permissions: [
    '<all_urls>',
  ],
  
  commands: {
    pick_image: {
      suggested_key: {
        default: 'Ctrl+Shift+S',
        mac: 'Command+Shift+S',
      },
      description: 'Pick image on page',
    },
  },
  
  options_page: 'options/index.html',
  
  content_security_policy: {
    extension_pages: "script-src 'self'; object-src 'self';",
  },
};
