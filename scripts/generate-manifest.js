const fs = require('fs');
const path = require('path');

// Import the manifest configuration
const manifestPath = path.join(__dirname, '../src/manifest.ts');
const distPath = path.join(__dirname, '../dist');

// Ensure dist directory exists
if (!fs.existsSync(distPath)) {
  fs.mkdirSync(distPath, { recursive: true });
}

// Create the manifest object directly
const manifest = {
  "manifest_version": 3,
  "name": "Quick Image 700x700 Saver",
  "version": "1.0.0",
  "description": "Pick images from any webpage and save as 700x700 with white background",
  "background": {
    "service_worker": "background/service-worker.js"
  },
  "action": {
    "default_title": "Pick & Save Image"
  },
  "permissions": [
    "downloads",
    "storage",
    "offscreen",
    "activeTab",
    "scripting"
  ],
  "host_permissions": [
    "<all_urls>"
  ],
  "commands": {
    "pick_image": {
      "suggested_key": {
        "default": "Ctrl+Shift+Y",
        "windows": "Ctrl+Shift+Y",
        "mac": "Command+Shift+Y"
      },
      "description": "Pick image on page"
    }
  },
  "options_page": "options/index.html",
  "content_security_policy": {
    "extension_pages": "script-src 'self'; object-src 'self';"
  },
  "web_accessible_resources": [{
    "resources": ["content.js", "content/overlay.css", "image.js"],
    "matches": ["\u003call_urls\u003e"]
  }]
};

// Write manifest.json
const manifestJsonPath = path.join(distPath, 'manifest.json');
fs.writeFileSync(manifestJsonPath, JSON.stringify(manifest, null, 2));

console.log('✅ Generated manifest.json');

// Copy service worker
const serviceWorkerSrc = path.join(__dirname, '../dist/background/service-worker.js');
const serviceWorkerDest = path.join(distPath, 'background/service-worker.js');

// Ensure background directory exists in dist
const backgroundDir = path.join(distPath, 'background');
if (!fs.existsSync(backgroundDir)) {
  fs.mkdirSync(backgroundDir, { recursive: true });
}

// For development, we need to compile the service worker separately since Vite doesn't handle it
const { execSync } = require('child_process');

try {
  // Compile service worker with esbuild
  execSync(`npx esbuild src/background/service-worker.ts --bundle --platform=browser --outfile=dist/background/service-worker.js --format=iife --external:chrome`, {
    cwd: path.dirname(__dirname)
  });
  
  console.log('✅ Compiled service worker');
  
  // Compile content script with esbuild to avoid module issues
  execSync(`npx esbuild src/content/inject.ts --bundle --platform=browser --outfile=dist/content.js --format=iife`, {
    cwd: path.dirname(__dirname)
  });
  // Bundle React-based content UI too (it will be imported by picker)
  execSync(`npx esbuild src/content/ui.tsx --bundle --platform=browser --outfile=dist/image.js --format=iife`, {
    cwd: path.dirname(__dirname)
  });
  
  console.log('✅ Compiled content script');
  
  // Compile offscreen script with esbuild to avoid module issues
  execSync(`npx esbuild src/offscreen/offscreen.ts --bundle --platform=browser --outfile=dist/offscreen/offscreen.js --format=iife`, {
    cwd: path.dirname(__dirname)
  });
  
  console.log('✅ Compiled offscreen script');
} catch (error) {
  console.error('❌ Failed to compile scripts:', error.message);
}

// Copy CSS file manually since Vite doesn't handle it properly
const contentDir = path.join(distPath, 'content');
if (!fs.existsSync(contentDir)) {
  fs.mkdirSync(contentDir, { recursive: true });
}

const cssSrc = path.join(__dirname, '../src/content/overlay.css');
const cssDest = path.join(contentDir, 'overlay.css');
fs.copyFileSync(cssSrc, cssDest);
console.log('✅ Copied overlay CSS');

// Copy offscreen HTML file manually
const offscreenDir = path.join(distPath, 'offscreen');
if (!fs.existsSync(offscreenDir)) {
  fs.mkdirSync(offscreenDir, { recursive: true });
}

const offscreenHtmlSrc = path.join(__dirname, '../src/offscreen/offscreen.html');
const offscreenHtmlDest = path.join(offscreenDir, 'offscreen.html');
fs.copyFileSync(offscreenHtmlSrc, offscreenHtmlDest);
console.log('✅ Copied offscreen HTML');

// Move HTML files to correct locations
const srcOffscreenHtml = path.join(distPath, 'src/offscreen/offscreen.html');
const destOffscreenHtml = path.join(distPath, 'offscreen/offscreen.html');
if (fs.existsSync(srcOffscreenHtml)) {
  fs.copyFileSync(srcOffscreenHtml, destOffscreenHtml);
  console.log('✅ Moved offscreen HTML');
}

const srcOptionsHtml = path.join(distPath, 'src/options/index.html');
const destOptionsHtml = path.join(distPath, 'options/index.html');
if (fs.existsSync(srcOptionsHtml)) {
  fs.copyFileSync(srcOptionsHtml, destOptionsHtml);
  console.log('✅ Moved options HTML');
}

// Clean up temporary src directory
const srcDir = path.join(distPath, 'src');
if (fs.existsSync(srcDir)) {
  fs.rmSync(srcDir, { recursive: true });
  console.log('✅ Cleaned up temp directories');
}

module.exports = { manifest };
