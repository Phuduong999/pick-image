# 🎯 Quick Image 700x700 Saver - Complete Usage Guide

## 📥 Installation Steps

### 1. Load Extension into Chrome
1. Open Chrome browser
2. Go to `chrome://extensions/`
3. Enable **"Developer mode"** (toggle in top right corner)
4. Click **"Load unpacked"**
5. Navigate to and select the `dist/` folder from your project
6. The extension icon should appear in your Chrome toolbar

### 2. Verify Installation
- You should see "Quick Image 700x700 Saver" in your extensions list
- The extension icon appears in the toolbar
- Status should show "ON" (blue toggle)

## ⌨️ Keyboard Shortcut Setup

### Default Shortcut
- **Cmd+Shift+Y** (macOS only) - Pre-configured

### Custom Shortcut (Optional)
1. Go to `chrome://extensions/shortcuts`
2. Find "Quick Image 700x700 Saver"
3. Click the pencil icon to customize
4. Set your preferred key combination

## 🚀 How to Use the Extension

### Step 1: Activate Image Picker
1. **Navigate to any webpage** with images
2. **Press `Cmd+Shift+Y`** 
3. **See activation animation**: 
   - Center screen shows "🎯 Image Picker Activated" message
   - Cursor changes to crosshair
   - Page gets subtle visual changes indicating active mode

### Step 2: Find and Select Images
1. **Hover over images** on the page:
   - **Green border** = Regular `<img>` elements
   - **Blue border** = CSS background images
   - **Orange border** = `<canvas>` elements
   
2. **Images get highlighted** with:
   - Colored overlay border
   - Subtle glow effect
   - Smooth animations

### Step 3: Save Images
1. **Click on any highlighted image**:
   - **Yellow "selected" animation** plays (600ms pulse effect)
   - Image is automatically processed and saved
   - Success toast appears in bottom-right corner

2. **Image processing happens automatically**:
   - Fetched at highest resolution available
   - Resized to 700×700 pixels
   - Centered on white background
   - Saved in your specified format (PNG/JPG/WebP)

### Step 4: Exit Picker Mode
- **Press `Esc` key** - Immediate exit with deactivation animation
- **Right-click anywhere** - Context menu exit
- **Automatic exit** - After saving (unless batch mode enabled)

## 🔧 Configuration Options

### Access Options Page
1. **Right-click** the extension icon in toolbar
2. Select **"Options"**
3. Or go to `chrome://extensions/` → Click "Details" → "Extension options"

### Available Settings

#### 🎨 Output Format
- **PNG** (lossless, larger files) - Default
- **JPG** (compressed, smaller files)
- **WebP** (modern format, best compression)

#### 📊 Quality Settings (JPG/WebP only)
- **Slider range**: 10% - 100%
- **Default**: 90%
- **Preview**: Shows file size impact

#### 📝 Filename Template
**Default**: `{hostname}_{yyyy-mm-dd_HHMMss}_700x700`
**Example output**: `google.com_2024-01-15_143022_700x700.png`

**Available placeholders**:
- `{hostname}` - Website domain name
- `{yyyy-mm-dd}` - Date format (2024-01-15)
- `{HHMMss}` - Time format (143022)

#### 🔄 Batch Mode
- **Disabled** (default): Exit after each save
- **Enabled**: Stay in picker mode, save multiple images
- **Visual indicator**: Counter shows "Saved: X" in top-left
- **Exit**: Still use Esc or right-click

## 🎭 Visual Feedback System

### Activation/Deactivation
- **Activation**: "🎯 Image Picker Activated" center message with green border
- **Deactivation**: "⏹️ Image Picker Deactivated" center message with red border
- **Duration**: 2 seconds with smooth fade animation

### Image Selection Feedback
- **Hover**: Smooth border and glow effects
- **Click**: Yellow pulse animation (600ms)
- **Processing**: Toast notification with filename
- **Success/Error**: Colored toast messages (green/red)

### Cursor Changes
- **Active mode**: Crosshair cursor site-wide
- **Hover over images**: Crosshair maintained
- **Inactive**: Normal cursor

## 🖱️ Advanced Usage Tips

### Batch Mode Usage
1. **Enable in options** OR **hold Alt while clicking**
2. **Pick multiple images** without exiting
3. **See counter** in top-left showing saved count
4. **Exit when done** with Esc or right-click

### Image Type Detection
- **Regular images**: Best resolution from srcset
- **Background images**: Extracted from CSS
- **Canvas elements**: Captured as bitmap data

### Keyboard Shortcuts During Use
- **Cmd+Shift+Y**: Toggle picker on/off
- **Esc**: Exit picker mode
- **Alt+Click**: Temporary batch mode
- **Right-click**: Exit picker mode

## 🚨 Troubleshooting

### Extension Not Working
1. **Check activation**: Press Cmd+Shift+Y, look for center message
2. **Verify permissions**: Extension needs access to current tab
3. **Reload extension**: Go to extensions page, click reload button
4. **Check console**: F12 → Console tab for error messages
5. **Module errors fixed**: Latest version uses IIFE format - no more "import statement" errors

### Images Not Saving
1. **CORS restrictions**: Some images blocked by security policies
2. **File permissions**: Check if downloads are enabled
3. **Storage space**: Ensure sufficient disk space
4. **Popup blocker**: May block download notifications

### Keyboard Shortcut Not Working
1. **Check conflicts**: Go to `chrome://extensions/shortcuts`
2. **Verify key combo**: Try different combination
3. **Focus issues**: Click on page content first
4. **Extension active**: Ensure extension is enabled

### Visual Issues
1. **Overlays not showing**: Check if content script injected
2. **Animation problems**: Disable other extensions temporarily
3. **CSS conflicts**: Some sites may override styles
4. **Performance**: Close other tabs if browser is slow

## 📊 Performance Notes

### Optimal Usage
- **Works best** on standard web pages
- **May be slower** on image-heavy sites
- **Processing time** varies with image size
- **Memory usage** increases with batch mode

### Limitations
- **Chrome pages**: Cannot inject into chrome:// URLs  
- **Extension pages**: Limited access to other extensions
- **CORS images**: Some external images may be blocked
- **Canvas security**: Cross-origin canvas content protected

## 🎉 Success Tips

1. **Start small**: Test on simple pages first
2. **Check formats**: PNG for quality, JPG for size
3. **Batch strategically**: Use for multiple similar images
4. **Organize downloads**: Use meaningful filename templates
5. **Monitor storage**: Large images create big files at 700x700

---

**Need help?** Check the browser console (F12) for detailed error messages or refer to the README.md for technical details.
