const { execSync, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const WebSocket = require('ws');

const RELOAD_PORT = 9999;
const CHROME_PROFILE = path.join(__dirname, '../.chrome-profile');

// Create Chrome profile directory if it doesn't exist
if (!fs.existsSync(CHROME_PROFILE)) {
  fs.mkdirSync(CHROME_PROFILE, { recursive: true });
}

// Start WebSocket server for service worker reload
const wss = new WebSocket.Server({ port: RELOAD_PORT });
console.log(`🔄 Service worker reload server started on port ${RELOAD_PORT}`);

// Build the extension first
console.log('🔨 Building extension...');
try {
  execSync('npx vite build', { cwd: path.dirname(__dirname), stdio: 'inherit' });
  console.log('✅ Build completed');
} catch (error) {
  console.error('❌ Build failed:', error.message);
  process.exit(1);
}

// Generate manifest.json
require('./generate-manifest.js');

// Launch Chrome with the extension
const chromeArgs = [
  `--load-extension=${path.join(__dirname, '../dist')}`,
  `--user-data-dir=${CHROME_PROFILE}`,
  '--disable-extensions-except=' + path.join(__dirname, '../dist'),
  '--disable-default-apps',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
];

// Detect Chrome binary path
let chromeBinary;
if (process.platform === 'darwin') {
  chromeBinary = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
} else if (process.platform === 'win32') {
  chromeBinary = 'chrome'; // Assume chrome is in PATH
} else {
  chromeBinary = 'google-chrome'; // Linux
}

console.log('🚀 Launching Chrome with extension...');
const chrome = spawn(chromeBinary, chromeArgs, {
  detached: true,
  stdio: 'ignore'
});

chrome.on('error', (error) => {
  console.error('❌ Failed to launch Chrome:', error.message);
  process.exit(1);
});

// Watch for file changes and rebuild
const chokidar = require('chokidar');
const watcher = chokidar.watch(['src/**/*'], {
  ignored: /node_modules/,
  cwd: path.dirname(__dirname)
});

watcher.on('change', (filePath) => {
  console.log(`📝 File changed: ${filePath}`);
  
  try {
    // Rebuild
    execSync('npx vite build', { 
      cwd: path.dirname(__dirname), 
      stdio: 'pipe' 
    });
    
    // Regenerate manifest
    require('./generate-manifest.js');
    
    console.log('✅ Rebuilt extension');
    
    // Notify service worker to reload
    wss.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send('reload');
      }
    });
    
  } catch (error) {
    console.error('❌ Rebuild failed:', error.message);
  }
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down dev server...');
  watcher.close();
  wss.close();
  process.exit(0);
});

console.log('\n✨ Dev server running!');
console.log('📂 Extension loaded from:', path.join(__dirname, '../dist'));
console.log('🔧 Open Chrome DevTools > Extensions to reload manually if needed');
console.log('⌨️  Press Ctrl+C to stop\n');
