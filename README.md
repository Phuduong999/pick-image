# Quick Image 700x700 Saver

A Chrome extension that lets you quickly pick images from any webpage and save them as 700×700 images with a white background.

## Features

- **Keyboard Shortcut**: Use `Cmd+Shift+Y` (macOS only) to start picking images
- **Smart Image Detection**: Supports `<img>` elements (including srcset), CSS background images, and `<canvas>` elements
- **Multiple Output Formats**: PNG, JPG, or WebP with adjustable quality
- **Batch Mode**: Pick multiple images without exiting selection mode
- **Contain Fitting**: Images are resized to fit within 700×700 while maintaining aspect ratio
- **Customizable Filenames**: Template-based filename generation with date/time stamps
- **Visual Feedback**: Overlay highlighting and toast notifications

## Installation (Development)

1. **Clone and Install Dependencies**
   ```bash
   git clone <repository-url>
   cd quick-image-saver
   npm install
   ```

2. **Build the Extension**
   ```bash
   npm run build
   ```

3. **Load in Chrome**
   - Open Chrome and go to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top right)
   - Click "Load unpacked" and select the `dist/` folder
   - The extension icon should appear in your toolbar

4. **Set Keyboard Shortcut (Optional)**
   - Go to `chrome://extensions/shortcuts`
   - Find "Quick Image 700x700 Saver"
   - The shortcut is pre-configured for `Cmd+Shift+Y` on macOS

## Development Mode

For active development with hot reload:

```bash
npm run dev
```

This will:
- Build the extension
- Launch Chrome with a temporary profile
- Watch for file changes and rebuild automatically
- Auto-reload the service worker when needed

## Usage

### Basic Usage
1. Press `Cmd+Shift+Y` on any webpage (macOS only)
2. Hover over images to see the selection overlay
3. Click to save the image as 700×700 with white background
4. Press `Esc` or right-click to exit selection mode

### Batch Mode
- Enable in options to pick multiple images without exiting
- Or hold `Alt` while clicking for temporary batch mode
- Counter shows how many images have been saved
- Exit with `Esc` or right-click

### Image Types Supported
- **IMG elements** (green overlay): Regular `<img>` tags, including srcset
- **Background images** (blue overlay): CSS `background-image` properties
- **Canvas elements** (orange overlay): `<canvas>` elements are captured as bitmaps

### Options Page
Right-click the extension icon and select "Options" to configure:
- **Output format**: PNG (lossless), JPG, or WebP
- **Quality**: For JPG/WebP formats (0-100%)
- **Filename template**: Customize with placeholders like `{hostname}`, `{yyyy-mm-dd}`, `{HHMMss}`
- **Batch mode**: Enable to pick multiple images in one session

## Technical Details

### Architecture
- **Manifest V3** Chrome extension
- **TypeScript** with strict typing
- **React** for options page
- **Vite** for building content scripts and options page
- **OffscreenDocument** for image processing

### Image Processing Flow
1. Content script detects and selects image
2. Service worker fetches image data (handles CORS when possible)
3. OffscreenDocument processes image:
   - Creates 700×700 canvas with white background
   - Uses `createImageBitmap()` for efficient decoding
   - Draws image with "contain" behavior (centered, aspect-ratio preserved)
   - Exports to specified format with quality settings
4. Service worker downloads processed image via `chrome.downloads`

### CORS Limitations
Some images may be blocked by CORS policy and cannot be processed. This is a browser security restriction. The extension will:
- First try to fetch the image in the service worker
- Fall back to canvas capture when possible
- Show appropriate error messages for blocked images

## File Structure

```
/
├── package.json
├── vite.config.ts
├── tsconfig.json
├── src/
│   ├── manifest.ts              # Extension manifest configuration
│   ├── background/
│   │   ├── service-worker.ts    # Main background logic
│   │   └── offscreen-lifecycle.ts
│   ├── offscreen/
│   │   ├── offscreen.html       # Offscreen document
│   │   └── offscreen.ts         # Image processing logic
│   ├── content/
│   │   ├── inject.ts           # Content script bootstrap
│   │   ├── picker.ts           # Image picker implementation
│   │   └── overlay.css         # Picker UI styles
│   ├── options/
│   │   ├── index.html          # Options page HTML
│   │   └── options.tsx         # React options component
│   └── shared/
│       ├── types.ts            # TypeScript interfaces
│       ├── messaging.ts        # Chrome runtime utilities
│       └── image.ts            # Image processing utilities
├── scripts/
│   ├── dev-run.js              # Development server
│   └── generate-manifest.js    # Manifest generator
└── dist/                       # Build output
```

## Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build extension for production
- `npm run zip` - Build and create ZIP for Chrome Web Store
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier

## License

MIT License - see LICENSE file for details

## Known Limitations

1. **CORS Restrictions**: Some images from external domains may be blocked by browser security policies
2. **Canvas Security**: Canvas elements with cross-origin content may not be capturable
3. **Large Images**: Very large images may take longer to process
4. **Dynamic Content**: Images loaded via JavaScript after page load may not be immediately detectable

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run `npm run lint` and `npm run format`
5. Test with `npm run dev`
6. Submit a pull request
# pick-image
