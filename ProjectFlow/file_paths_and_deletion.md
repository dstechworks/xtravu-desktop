# File Paths & Media Deletion Flow

## File Paths Strategy

### Development vs Production

- **Dev mode** (`npm run dev`): Files stored in `project/src/{information,playlistContent,DevicePlaylists}`
- **Production** (after `npm run build` & packaging): Files stored in `~/Documents/XtraVU-Device/{information,playlistContent,DevicePlaylists}`

#### Why Documents folder?
- User-writable location that persists across app updates
- Standard location for persistent app data on Windows/macOS/Linux
- Survives app reinstalls or version upgrades
- Easy for users to back up or manually access data

#### Path Resolution in `electron/main.js`

```javascript
const isDev = !app.isPackaged;
const PROJECT_ROOT = isDev 
    ? path.join(__dirname, '..')                              // dev: project root
    : path.join(os.homedir(), 'Documents', 'XtraVU-Device');  // prod: ~/Documents/XtraVU-Device

const INFORMATION_DIR = path.join(PROJECT_ROOT, 'information');
const MEDIA_CONTENT_DIR = path.join(PROJECT_ROOT, 'playlistContent');
const DEVICE_PLAYLISTS_DIR = path.join(PROJECT_ROOT, 'DevicePlaylists');
```

---

## Media Deletion Flow

When a device is unpaired, `clearMediaContent` is called to remove all media files.

### Problem (Before)
- Media files were **skipped** if locked by the browser (EBUSY error)
- Files remained on disk even after unpairing
- Console message: `Skipping locked file: video.mp4 (in use by browser)`

### Solution (After)
- **Retry loop**: Attempt deletion up to 3 times (with ~1 second delay between attempts)
- First attempt fails (browser has handle) → wait 1s for handle release → retry
- Second attempt may also fail if browser is slow → wait 1s → retry once more
- Third attempt: log error if still fails, but **keep trying**
- Result: Files are deleted, not skipped

#### Code Flow

```javascript
for (let attempt = 0; attempt < 3 && !deleted; attempt++) {
    try {
        fs.unlinkSync(filePath);  // or rmSync for directories
        console.log('Deleted media:', file);
        deleted = true;
    } catch (err) {
        if (attempt < 2) {
            if (err.code === 'EBUSY') {
                console.warn(`Attempt ${attempt + 1} to delete ${file} failed (locked), retrying...`);
                // Wait 1 second and retry
                require('child_process').execSync('timeout /t 1 /nobreak');
            } else {
                throw err;  // Non-EBUSY error, stop
            }
        } else {
            console.error(`Failed to delete ${file} after 3 attempts:`, err.message);
        }
    }
}
```

### Why This Works
1. Browser needs time to fully release file handles after pause/stop
2. Retrying after delay gives the OS/browser time to free resources
3. After 3 attempts, if still locked, we log and move on (vs silently skipping)

---

## File Structure at Runtime (Production)

```
~/Documents/XtraVU-Device/
├── information/
│   ├── device_id.txt                      # Machine ID
│   ├── download-status.txt                # Last download status
│   ├── last-updated-timestamp.txt         # Playlist sync timestamp
│   ├── playlist-data.json                 # Current playlist metadata
│   ├── local-playlist-data.json           # Playlist with local file paths
│   └── device-playlist-full-data.json     # Full device row from DB
├── DevicePlaylists/
│   ├── playlist-data.json                 # Source of truth for playlists
│   └── local-playlist-data.json           # Playlists with local paths
└── playlistContent/
    ├── video1.mp4                         # Downloaded media files
    ├── video2.mp4
    ├── image1.jpg
    └── ...
```

---

## Testing the Paths

### Dev Mode
```bash
npm run dev
# Check: project_root/src/{information,playlistContent,DevicePlaylists}
```

### Production Build
```bash
npm run build
npm start  # or packaged .exe
# Check: ~/Documents/XtraVU-Device/{information,playlistContent,DevicePlaylists}
```

Check that files persist after unpair and that media files are **deleted** (not skipped).

---

## Migration Note

If you have existing app installations, you may need to manually move files from old locations to the new `~/Documents/XtraVU-Device/` folder on first run of the new build, or implement a one-time migration script.

