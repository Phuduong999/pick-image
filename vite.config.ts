import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        'options/index': resolve(__dirname, 'src/options/index.html'),
      },
      output: {
        entryFileNames: `[name].js`,
        chunkFileNames: `[name].js`,
        assetFileNames: (assetInfo) => {
          // Handle CSS files
          if (assetInfo.name?.endsWith('.css')) {
            return 'content/overlay.css';
          }
          // Handle HTML files
          if (assetInfo.name?.endsWith('.html')) {
            if (assetInfo.name.includes('offscreen')) {
              return 'offscreen/offscreen.html';
            }
            if (assetInfo.name.includes('options')) {
              return 'options/index.html';
            }
          }
          return `[name].[ext]`;
        },
        format: 'es', // Use ES modules for offscreen and options
      },
    },
    target: 'es2020', // Ensure modern JS support
  },
});
