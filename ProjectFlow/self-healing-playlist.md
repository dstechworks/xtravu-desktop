# Self-Healing Playlist System

## Overview

The self-healing playlist system automatically validates, filters, and recovers missing or corrupted media files to ensure uninterrupted playback.

## Current Implementation (Phase 1) ✅

### File Validation on Load

When the playlist loads, all media files are automatically validated:

**Location**: `electron/main.js` → `load-local-playlist-data` handler

**Process**:
1. Load `local-playlist-data.json`
2. For each media item:
   - Check if file exists at `localPath`
   - Validate file integrity:
     - Minimum size (>100 bytes)
     - File format via magic bytes (PNG, JPG, WEBP, MP4)
     - Size match with Content-Length (during download)
3. Filter out invalid files
4. Save cleaned playlist back to disk
5. Return only valid files to renderer

**Result**: No blank screens from missing/corrupted files

### Validation During Download

**Location**: `electron/main.js` → `download-media` handler

**Process**:
1. Download file from URL
2. Capture `Content-Length` from HTTP headers
3. Validate downloaded file:
   - Compare actual size vs expected size
   - Verify file format via magic bytes
4. If invalid:
   - Delete corrupted file
   - Skip adding to playlist
5. If valid:
   - Add to `local-playlist-data.json`
   - Notify renderer

**Result**: Only validated files added to playlist

## Planned Implementation (Phase 2) 🚧

### Auto-Redownload Missing Files

Automatically detect and download missing files when internet is restored.

**Components to Add**:

1. **Internet Monitor** (`src/utils/internetMonitor.js`)
   - Listen to `online`/`offline` events
   - Trigger missing file check on reconnection

2. **Missing File Detector** (`electron/main.js`)
   - Compare `playlist-data.json` vs actual files
   - Identify missing files
   - Queue for download

3. **Auto-Download Handler** (`electron/main.js`)
   - Download missing files in background
   - Validate each file
   - Update playlist incrementally

**Flow**:
```
Internet Restored
    ↓
Detect Missing Files
    ↓
Download Missing Files (one by one)
    ↓
Validate Each Download
    ↓
Add Valid Files to Playlist
    ↓
Renderer Reloads Playlist
```

**Benefits**:
- Automatic recovery from deleted files
- No manual intervention needed
- Handles interrupted downloads gracefully
- Playlist updates live as files download

## File Locations

### Current Files
- `electron/main.js` - Validation functions and handlers
- `src/app/components/playlist/PlaylistAvailableScreen.jsx` - Error handling
- `src/utils/playlistStorage.js` - Playlist load utilities
- `src/DevicePlaylists/local-playlist-data.json` - Filtered playlist (local paths)

### Files to Add (Phase 2)
- `src/utils/internetMonitor.js` - Internet connectivity watcher
- `electron/preload.js` - Add `checkMissingFiles` IPC method

## Testing

### Phase 1 Testing ✅
- Delete files manually → Filtered from playlist ✅
- Corrupted files (0 bytes) → Detected and removed ✅
- Partial downloads → Detected via size mismatch ✅
- Playlist auto-save → JSON updated with valid files ✅

### Phase 2 Testing (Pending)
- Delete files + reconnect internet → Auto-download
- Interrupted download → Corrupted file detected → Retry
- Multiple missing files → All downloaded automatically
- Playlist updates live → Files added as validated

## Console Logs

### Current Logs
```
[load-local-playlist-data] Loaded playlist with 7 items
[load-local-playlist-data] Filtering out missing file: example.png
[load-local-playlist-data] Filtered playlist: 6/7 items valid
[load-local-playlist-data] Saved filtered playlist to disk
```

### Download Logs
```
[Download] ✓ Validated file.png: PNG, 245678 bytes
[Download] ✗ Validation failed: Size mismatch: expected 3MB, got 2MB
[Download] Deleted corrupted file: partial.jpg
```

## Benefits

✅ **No Blank Screens** - Invalid files never reach the renderer
✅ **Self-Healing** - Playlist JSON auto-updates with valid files
✅ **Corruption Detection** - Partial downloads caught immediately
✅ **Auto-Recovery** (Phase 2) - Missing files redownload automatically
✅ **No User Action** - Fully automated system
