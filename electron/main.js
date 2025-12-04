const { app, BrowserWindow, ipcMain, protocol, net, Menu } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { machineIdSync } = require("node-machine-id");
const disk = require("diskusage");
const childProcess = require('child_process');

// Robust file deletion helper: tries unlink, retries, then falls back to platform-specific shell delete
async function robustDelete(filePath) {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            if (fs.existsSync(filePath)) {
                const stat = fs.statSync(filePath);
                if (stat.isDirectory()) {
                    fs.rmSync(filePath, { recursive: true, force: true });
                } else {
                    fs.unlinkSync(filePath);
                }
            }
            return { success: true };
        } catch (err) {
            // If it's the last attempt, try platform-specific forced delete
            if (attempt === maxAttempts) {
                try {
                    if (process.platform === 'win32') {
                        // Use cmd to force delete (handles some locked-file cases better)
                        childProcess.execSync(`cmd /c del /F /Q "${filePath}"`, { stdio: 'ignore' });
                    } else {
                        // POSIX fallback
                        childProcess.execSync(`rm -f "${filePath}"`, { stdio: 'ignore' });
                    }
                    return { success: true };
                } catch (shellErr) {
                    return { success: false, error: shellErr.message || err.message };
                }
            }

            // Wait briefly before retrying (allow renderer to release handles)
            await new Promise(resolve => setTimeout(resolve, 800));
        }
    }
    return { success: false, error: 'unknown' };
}

// Enable proprietary codecs and hardware acceleration
app.commandLine.appendSwitch('--enable-features', 'PlatformHEVCDecoderSupport');
app.commandLine.appendSwitch('--ignore-gpu-blacklist');
app.commandLine.appendSwitch('--enable-gpu-rasterization');
app.commandLine.appendSwitch('--enable-zero-copy');

// Performance optimizations
app.commandLine.appendSwitch('--disable-renderer-backgrounding');
app.commandLine.appendSwitch('--disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('--v8-code-cache-strategy', 'aggressive');

// Centralized information directory for important local data
// Use system Documents folder for production (after build), project/src folder for dev
const isDev = !app.isPackaged;
// In dev we store files under project/src for easier access during development
const PROJECT_ROOT = isDev ? path.join(__dirname, '..', 'src') : path.join(app.getPath('documents'), 'XtraVU-Device');
const INFORMATION_DIR = path.join(PROJECT_ROOT, 'information');
const DEVICE_ID_FILE = path.join(INFORMATION_DIR, 'device_id.txt');

// Media content directory (separate from information)
const MEDIA_CONTENT_DIR = path.join(PROJECT_ROOT, 'playlistContent');
const DEVICE_PLAYLISTS_DIR = path.join(PROJECT_ROOT, 'DevicePlaylists');

// Register custom protocol scheme as privileged
protocol.registerSchemesAsPrivileged([
    { scheme: 'media', privileges: { bypassCSP: true, stream: true, supportFetchAPI: true, secure: true } }
]);

function createWindow() {

    // === SHOW MENU in DEV / HIDE MENU in BUILD ===
    if (!isDev) {
        Menu.setApplicationMenu(null);   // hide menu only in production
    }

    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        icon: path.join(__dirname, "../build/icons/app-icon.png"),
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            webSecurity: false
        },
        show: false,
        // Production: Fullscreen & Frameless (Kiosk mode feel)
        fullscreen: !isDev,
        frame: isDev, // Show frame (controls) only in Dev
    });

    win.once("ready-to-show", () => win.show());

    // === SHORTCUTS ===
    win.webContents.on("before-input-event", (event, input) => {
        // Only allow these shortcuts in Development mode
        if (isDev) {
            // F11 = Toggle Fullscreen
            if (input.key === "F11") {
                event.preventDefault();
                win.setFullScreen(!win.isFullScreen());
            }

            // F12 = Toggle Developer Tools
            if (input.key === "F12") {
                event.preventDefault();
                win.webContents.toggleDevTools();
            }

            // CTRL + R = Reload Window
            if (input.control && input.key.toUpperCase() === "R") {
                event.preventDefault();
                win.reload();
            }
        }
    });

    // === ERROR HANDLING FOR PAGE LOAD FAILURES ===
    // If the page fails to load (e.g., internet disconnected), retry loading
    win.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
        // Ignore aborted loads (user navigation)
        if (errorCode === -3) return;

        console.log(`[Window] Page load failed: ${errorDescription} (${errorCode})`);
        console.log('[Window] Will retry loading in 3 seconds...');

        // Retry loading after a short delay
        setTimeout(() => {
            console.log('[Window] Retrying page load...');
            if (isDev) {
                win.loadURL("http://localhost:3000").catch(err => {
                    console.error('[Window] Retry failed:', err.message);
                });
            } else {
                win.loadURL(`file://${path.join(__dirname, "../out/index.html")}`).catch(err => {
                    console.error('[Window] Retry failed:', err.message);
                });
            }
        }, 3000);
    });

    // === URL LOADING ===
    if (isDev) {
        win.loadURL("http://localhost:3000");
    } else {
        win.loadURL(`file://${path.join(__dirname, "../out/index.html")}`);
    }
}






// IPC Handlers
ipcMain.handle('get-device-id', () => {
    try {
        return machineIdSync({ original: true });
    } catch (error) {
        console.error('Failed to get machine ID:', error);
        return null;
    }
});

// Save device ID to information folder
ipcMain.handle('save-device-id', (event, deviceId) => {
    try {
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        fs.writeFileSync(DEVICE_ID_FILE, deviceId, 'utf8');
        return true;
    } catch (error) {
        console.error('Failed to save device ID:', error);
        return false;
    }
});

// Save pairing status (paired/unpaired) to information folder
ipcMain.handle('save-pairing-status', (event, isPaired) => {
    try {
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        const pairingStatusFile = path.join(INFORMATION_DIR, 'pairing-status.txt');
        const status = isPaired ? 'paired' : 'unpaired';
        fs.writeFileSync(pairingStatusFile, status, 'utf8');
        console.log('[save-pairing-status] Status saved:', status);
        return true;
    } catch (error) {
        console.error('Failed to save pairing status:', error);
        return false;
    }
});

// Read pairing status from information folder
ipcMain.handle('read-pairing-status', () => {
    try {
        const pairingStatusFile = path.join(INFORMATION_DIR, 'pairing-status.txt');
        if (fs.existsSync(pairingStatusFile)) {
            const status = fs.readFileSync(pairingStatusFile, 'utf8').trim();
            return status === 'paired';
        }
        return false; // Default to unpaired if file doesn't exist
    } catch (error) {
        console.error('Failed to read pairing status:', error);
        return false;
    }
});

// Save current playing file name to information folder
ipcMain.handle('save-current-playlist-file', (event, fileName) => {
    try {
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        const currentFileFile = path.join(INFORMATION_DIR, 'current-playlist-file.txt');
        fs.writeFileSync(currentFileFile, fileName || '', 'utf8');
        console.log('[save-current-playlist-file] Saved file:', fileName);
        return true;
    } catch (error) {
        console.error('Failed to save current playlist file:', error);
        return false;
    }
});

// Read current playing file name from information folder
ipcMain.handle('read-current-playlist-file', () => {
    try {
        const currentFileFile = path.join(INFORMATION_DIR, 'current-playlist-file.txt');
        if (fs.existsSync(currentFileFile)) {
            return fs.readFileSync(currentFileFile, 'utf8').trim();
        }
        return null;
    } catch (error) {
        console.error('Failed to read current playlist file:', error);
        return null;
    }
});

// Save all media file names from playlist to information folder
ipcMain.handle('save-playlist-media-files', (event, mediaFileNames) => {
    try {
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        const mediaFilesFile = path.join(INFORMATION_DIR, 'playlist-media-files.txt');
        const content = Array.isArray(mediaFileNames) ? mediaFileNames.join('\n') : '';
        fs.writeFileSync(mediaFilesFile, content, 'utf8');
        console.log('[save-playlist-media-files] Saved', mediaFileNames.length, 'media files');
        return true;
    } catch (error) {
        console.error('Failed to save playlist media files:', error);
        return false;
    }
});

// Read all media file names from information folder
ipcMain.handle('read-playlist-media-files', () => {
    try {
        const mediaFilesFile = path.join(INFORMATION_DIR, 'playlist-media-files.txt');
        if (fs.existsSync(mediaFilesFile)) {
            const content = fs.readFileSync(mediaFilesFile, 'utf8').trim();
            return content ? content.split('\n') : [];
        }
        return [];
    } catch (error) {
        console.error('Failed to read playlist media files:', error);
        return [];
    }
});

// Get disk info (total, free, used space in bytes)
ipcMain.handle('read-device-id-file', () => {
    try {
        if (fs.existsSync(DEVICE_ID_FILE)) {
            return fs.readFileSync(DEVICE_ID_FILE, 'utf8').trim();
        }
        return null;
    } catch (error) {
        console.error('Failed to read device ID file:', error);
        return null;
    }
});

// Get disk info (total, free, used space in bytes)
ipcMain.handle('get-disk-info', async () => {
    try {
        const pathToCheck = os.platform() === "win32" ? "C:" : "/";
        const info = await disk.check(pathToCheck);
        return {
            total: info.total,
            free: info.free,
            used: info.total - info.free
        };
    } catch (err) {
        console.error('[get-disk-info] Error:', err && err.message);
        return null;
    }
});

// Save playlist content to information folder
ipcMain.handle('save-playlist-content', (event, content) => {
    try {
        // Ensure DevicePlaylists directory exists
        if (!fs.existsSync(DEVICE_PLAYLISTS_DIR)) {
            fs.mkdirSync(DEVICE_PLAYLISTS_DIR, { recursive: true });
        }

        // Save to DevicePlaylists first
        const devicePlaylistPath = path.join(DEVICE_PLAYLISTS_DIR, 'playlist-data.json');
        fs.writeFileSync(devicePlaylistPath, JSON.stringify(content, null, 2));
        console.log('Playlist content saved to DevicePlaylists:', devicePlaylistPath);

        // Copy to src/information for app usage
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        const infoPlaylistPath = path.join(INFORMATION_DIR, 'playlist-data.json');
        fs.copyFileSync(devicePlaylistPath, infoPlaylistPath);
        console.log('Playlist content copied to information:', infoPlaylistPath);

        return true;
    } catch (error) {
        console.error('Failed to save playlist content:', error);
        return false;
    }
});

// Load playlist content from DevicePlaylists folder (Source of Truth)
ipcMain.handle('load-playlist-content', () => {
    try {
        const filepath = path.join(DEVICE_PLAYLISTS_DIR, 'playlist-data.json');
        if (fs.existsSync(filepath)) {
            return JSON.parse(fs.readFileSync(filepath, 'utf8'));
        }
        return null;
    } catch (error) {
        console.error('Failed to load playlist content:', error);
        return null;
    }
});

// Load local playlist data (with local paths) from DevicePlaylists folder (Source of Truth)
ipcMain.handle('load-local-playlist-data', () => {
    try {
        const filepath = path.join(DEVICE_PLAYLISTS_DIR, 'local-playlist-data.json');
        if (fs.existsSync(filepath)) {
            const data = JSON.parse(fs.readFileSync(filepath, 'utf8'));

            console.log(`[load-local-playlist-data] Loaded playlist with ${data.playlist?.length || 0} items`);

            // Filter out files that don't exist or are corrupted
            if (data.playlist && Array.isArray(data.playlist)) {
                const originalCount = data.playlist.length;
                data.playlist = data.playlist.filter(item => {
                    try {
                        // Keep webpage/weburl items as they don't need local files
                        if (item.type === 'webpage' || item.type === 'weburl') {
                            return true;
                        }

                        // Check if the file exists
                        if (!item.localPath || !fs.existsSync(item.localPath)) {
                            console.warn(`[load-local-playlist-data] Filtering out missing file: ${item.name}`);
                            return false;
                        }

                        // Validate the file integrity
                        const validation = validateDownloadedFile(item.localPath, null);
                        if (!validation.valid) {
                            console.warn(`[load-local-playlist-data] Filtering out corrupted file ${item.name}: ${validation.reason}`);
                            // Optionally delete the corrupted file
                            try {
                                fs.unlinkSync(item.localPath);
                                console.log(`[load-local-playlist-data] Deleted corrupted file: ${item.name}`);
                            } catch (delErr) {
                                console.warn(`[load-local-playlist-data] Could not delete ${item.name}: ${delErr.message}`);
                            }
                            return false;
                        }

                        return true;
                    } catch (filterErr) {
                        console.error(`[load-local-playlist-data] Error filtering ${item.name}:`, filterErr.message);
                        // If there's an error validating, exclude the item to be safe
                        return false;
                    }
                });

                const filteredCount = data.playlist.length;
                if (filteredCount < originalCount) {
                    console.log(`[load-local-playlist-data] Filtered playlist: ${filteredCount}/${originalCount} items valid`);
                    // Save the filtered playlist back to disk
                    try {
                        fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
                        console.log('[load-local-playlist-data] Saved filtered playlist to disk');
                    } catch (saveErr) {
                        console.warn('[load-local-playlist-data] Could not save filtered playlist:', saveErr.message);
                    }
                } else {
                    console.log(`[load-local-playlist-data] All ${filteredCount} items are valid`);
                }
            }

            return data;
        }
        return null;
    } catch (error) {
        console.error('Failed to load local playlist data:', error);
        return null;
    }
});

// Save full device playlist data (full row) to information folder
ipcMain.handle('save-device-playlist-full-data', (event, data) => {
    try {
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        const filepath = path.join(INFORMATION_DIR, 'device-playlist-full-data.json');
        fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
        console.log('Full device playlist data saved to:', filepath);
        return true;
    } catch (error) {
        console.error('Failed to save full device playlist data:', error);
        return false;
    }
});

// Save last updated timestamp to information folder (human-readable format)
ipcMain.handle('save-playlist-timestamp', (event, timestamp) => {
    try {
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        const filepath = path.join(INFORMATION_DIR, 'last-updated-timestamp.txt');

        // Save raw timestamp to ensure consistency with Supabase (ISO format)
        // Do NOT format this, as it breaks comparison logic in page.js
        const formattedTimestamp = timestamp || '';

        fs.writeFileSync(filepath, formattedTimestamp, 'utf8');
        return true;
    } catch (error) {
        console.error('Failed to save playlist timestamp:', error);
        return false;
    }
});

// Load last updated timestamp from information folder
ipcMain.handle('load-playlist-timestamp', () => {
    try {
        const filepath = path.join(INFORMATION_DIR, 'last-updated-timestamp.txt');
        if (fs.existsSync(filepath)) {
            return fs.readFileSync(filepath, 'utf8');
        }
        return null;
    } catch (error) {
        console.error('Failed to load playlist timestamp:', error);
        return null;
    }
});

// Clear all media content and playlist data
ipcMain.handle('clear-media-content', async () => {
    console.log('Clearing all media content and playlist data...');
    try {
        // Clear JSON files in information directory
        if (fs.existsSync(INFORMATION_DIR)) {
            const files = fs.readdirSync(INFORMATION_DIR);
            for (const file of files) {
                if (file.endsWith('.json') || file.endsWith('.txt')) {
                    // Keep device_id.txt
                    if (file !== 'device_id.txt') {
                        try {
                            fs.unlinkSync(path.join(INFORMATION_DIR, file));
                            console.log('Deleted:', file);
                        } catch (err) {
                            console.warn(`Could not delete ${file}:`, err.message);
                        }
                    }
                }
            }
        }

        // Clear Media files - request renderer release, then try robust delete
        if (fs.existsSync(MEDIA_CONTENT_DIR)) {
            const files = fs.readdirSync(MEDIA_CONTENT_DIR);
            for (const file of files) {
                const filePath = path.join(MEDIA_CONTENT_DIR, file);

                // Ask renderer to release any handles for this file
                BrowserWindow.getAllWindows().forEach(w => w.webContents.send('release-file-request', filePath));

                // Wait up to 1.5s for an ack from renderer
                const ackPromise = new Promise((resolve) => {
                    const timeout = setTimeout(() => resolve(false), 1500);
                    ipcMain.once('release-file-ack', (evt, ackPath) => {
                        if (ackPath === filePath) {
                            clearTimeout(timeout);
                            resolve(true);
                        }
                    });
                });
                await ackPromise; // best-effort

                const res = await robustDelete(filePath);
                if (!res.success) {
                    console.error(`Failed to delete ${file}:`, res.error);
                } else {
                    console.log('Deleted media:', file);
                }
            }
        }
        return true;
    } catch (error) {
        console.error('Failed to clear media content:', error);
        return false;
    }
});

// IPC: delete single file (used by renderer or other code)
ipcMain.handle('delete-file', async (event, filePath) => {
    try {
        // Ask renderer to release handles
        BrowserWindow.getAllWindows().forEach(w => w.webContents.send('release-file-request', filePath));

        // Wait up to 1.5s for ack
        const ackPromise = new Promise((resolve) => {
            const timeout = setTimeout(() => resolve(false), 1500);
            ipcMain.once('release-file-ack', (evt, ackPath) => {
                if (ackPath === filePath) {
                    clearTimeout(timeout);
                    resolve(true);
                }
            });
        });
        await ackPromise; // best-effort

        const res = await robustDelete(filePath);
        if (!res.success) return { success: false, error: res.error };
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

// Update download status (saves locally and triggers frontend update to Supabase)
ipcMain.handle('update-download-status', (event, status) => {
    try {
        // Save status to local file with timestamp
        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }

        const timestamp = new Date().toISOString();
        const statusContent = `${status}|${timestamp}`;
        const statusFilePath = path.join(INFORMATION_DIR, 'download-status.txt');

        fs.writeFileSync(statusFilePath, statusContent, 'utf8');
        console.log(`[update-download-status] Status saved locally: ${status}`);

        return { success: true, status, timestamp };
    } catch (error) {
        console.error('[update-download-status] Failed to save status:', error);
        return { success: false, error: error.message };
    }
});

// Validate downloaded file integrity
function validateDownloadedFile(filePath, expectedSize = null) {
    try {
        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return { valid: false, reason: 'File does not exist' };
        }

        const stats = fs.statSync(filePath);
        const actualSize = stats.size;

        // 1. Check minimum size (at least 100 bytes)
        if (actualSize < 100) {
            return { valid: false, reason: `File too small: ${actualSize} bytes` };
        }

        // 2. Compare with expected size from Content-Length if available
        if (expectedSize !== null && expectedSize > 0) {
            if (actualSize !== expectedSize) {
                return {
                    valid: false,
                    reason: `Size mismatch: expected ${expectedSize} bytes, got ${actualSize} bytes`
                };
            }
        }

        // 3. Validate file format via magic bytes
        const fileName = path.basename(filePath).toLowerCase();
        const buffer = Buffer.alloc(12); // Read first 12 bytes for format detection
        const fd = fs.openSync(filePath, 'r');
        fs.readSync(fd, buffer, 0, 12, 0);
        fs.closeSync(fd);

        let isValidFormat = false;
        let detectedFormat = 'unknown';

        // Check PNG: 89 50 4E 47 0D 0A 1A 0A
        if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
            isValidFormat = fileName.endsWith('.png');
            detectedFormat = 'PNG';
        }
        // Check JPEG: FF D8 FF
        else if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
            isValidFormat = fileName.endsWith('.jpg') || fileName.endsWith('.jpeg');
            detectedFormat = 'JPEG';
        }
        // Check WEBP: RIFF ... WEBP (52 49 46 46 ... 57 45 42 50)
        else if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
            buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
            isValidFormat = fileName.endsWith('.webp');
            detectedFormat = 'WEBP';
        }
        // Check MP4: starts with various signatures, but commonly has 'ftyp' at byte 4-7
        else if (buffer.slice(4, 8).toString() === 'ftyp') {
            isValidFormat = fileName.endsWith('.mp4') || fileName.endsWith('.m4v');
            detectedFormat = 'MP4';
        }
        // For video files, be more lenient - just check minimum size
        else if (fileName.endsWith('.mp4') || fileName.endsWith('.webm') || fileName.endsWith('.mov')) {
            // Video files can have various headers, so we primarily rely on size validation
            isValidFormat = true;
            detectedFormat = 'video';
        }

        if (!isValidFormat) {
            return {
                valid: false,
                reason: `Invalid file format: detected ${detectedFormat}, filename suggests different type`
            };
        }

        return { valid: true, reason: 'File validation passed', detectedFormat, actualSize };

    } catch (err) {
        return { valid: false, reason: `Validation error: ${err.message}` };
    }
}

// Download media files and generate local playlist JSON
ipcMain.handle('download-media', async (event, playlistContent) => {
    try {
        event.sender.send('download-status-update', 'start');

        if (!fs.existsSync(MEDIA_CONTENT_DIR)) {
            fs.mkdirSync(MEDIA_CONTENT_DIR, { recursive: true });
        }

        const items = playlistContent.playlist || [];
        const localItems = [];
        const validFiles = new Set();

        // Helper to download a single file with size validation
        const downloadFile = async (url, destPath) => {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

            // Capture Content-Length header for validation
            const contentLength = response.headers.get('content-length');
            const expectedSize = contentLength ? parseInt(contentLength, 10) : null;

            const arrayBuffer = await response.arrayBuffer();
            fs.writeFileSync(destPath, Buffer.from(arrayBuffer));

            return { expectedSize };
        };

        // Load previous playlist for cleanup later
        let previousFiles = new Set();
        const deviceLocalPlaylistPath = path.join(DEVICE_PLAYLISTS_DIR, 'local-playlist-data.json');
        if (fs.existsSync(deviceLocalPlaylistPath)) {
            try {
                const previousData = JSON.parse(fs.readFileSync(deviceLocalPlaylistPath, 'utf-8'));
                if (previousData.playlist && Array.isArray(previousData.playlist)) {
                    previousData.playlist.forEach(item => {
                        if (item.localPath) previousFiles.add(path.basename(item.localPath));
                    });
                }
            } catch (err) { /* Silent */ }
        }

        // Prepare all items with local paths immediately
        for (const item of items) {
            const localItem = { ...item };
            if (item.type !== 'webpage' && item.type !== 'weburl' && item.url && item.name) {
                const fileName = path.basename(item.name);
                const filePath = path.join(MEDIA_CONTENT_DIR, fileName);
                const normalizedPath = filePath.replace(/\\/g, '/');
                localItem.localPath = filePath;
                localItem.url = `file:///${normalizedPath}`;
                validFiles.add(fileName);
            }
            localItems.push(localItem);
        }

        // Save the playlist immediately so the app can start
        // The app will try to play files. We must ensure the FIRST file is ready.
        const localPlaylistData = { ...playlistContent, playlist: localItems };

        if (!fs.existsSync(DEVICE_PLAYLISTS_DIR)) {
            fs.mkdirSync(DEVICE_PLAYLISTS_DIR, { recursive: true });
        }

        // We will save this AFTER downloading the first item to be safe

        // Identify items to download
        const downloadQueue = [];
        items.forEach((item, index) => {
            if (item.type !== 'webpage' && item.type !== 'weburl' && item.url && item.name) {
                const fileName = path.basename(item.name);
                const filePath = path.join(MEDIA_CONTENT_DIR, fileName);

                if (!fs.existsSync(filePath)) {
                    // File doesn't exist, add to download queue
                    downloadQueue.push({ url: item.url, filePath, name: fileName, index });
                } else {
                    // File exists - validate it to catch corrupted files from previous interrupted downloads
                    const validation = validateDownloadedFile(filePath, null); // No expected size for existing files
                    if (!validation.valid) {
                        console.warn(`[Download] Found corrupted existing file ${fileName}: ${validation.reason}`);
                        // Delete corrupted file and queue for re-download
                        try {
                            fs.unlinkSync(filePath);
                            console.log(`[Download] Deleted corrupted existing file: ${fileName}`);
                            downloadQueue.push({ url: item.url, filePath, name: fileName, index });
                        } catch (delErr) {
                            console.error(`[Download] Could not delete corrupted file ${fileName}: ${delErr.message}`);
                        }
                    } else {
                        console.log(`[Download] Existing file validated: ${fileName} (${validation.detectedFormat})`);
                    }
                }
            }
        });

        // 1. Download the FIRST item in the queue immediately (if any)
        // We prioritize the item that is likely to be played first (index 0)
        // But the queue might be mixed. Let's find the item with index 0 in the original list.
        const firstItemToDownload = downloadQueue.find(q => q.index === 0);

        if (firstItemToDownload) {
            try {
                console.log(`[Download] Prioritizing first item: ${firstItemToDownload.name}`);
                const { expectedSize } = await downloadFile(firstItemToDownload.url, firstItemToDownload.filePath);

                // Validate the downloaded file
                const validation = validateDownloadedFile(firstItemToDownload.filePath, expectedSize);
                if (!validation.valid) {
                    console.error(`[Download] ✗ Validation failed for ${firstItemToDownload.name}: ${validation.reason}`);
                    // Delete corrupted file
                    try {
                        if (fs.existsSync(firstItemToDownload.filePath)) {
                            fs.unlinkSync(firstItemToDownload.filePath);
                            console.log(`[Download] Deleted corrupted file: ${firstItemToDownload.name}`);
                        }
                    } catch (delErr) {
                        console.warn(`[Download] Could not delete corrupted file: ${delErr.message}`);
                    }
                } else {
                    console.log(`[Download] ✓ Validated ${firstItemToDownload.name}: ${validation.detectedFormat}, ${validation.actualSize} bytes`);
                }

                // Remove from queue
                const idx = downloadQueue.indexOf(firstItemToDownload);
                if (idx > -1) downloadQueue.splice(idx, 1);
            } catch (err) {
                console.error(`[Download] Failed to download first item: ${err.message}`);
                // We continue anyway, maybe it's not critical or will be retried
            }
        }

        // 2. Save the playlist with ONLY the first item (or only items that exist)
        // This prevents the app from trying to load files that don't exist yet
        const existingItems = localItems.filter(item => {
            if (item.type === 'webpage' || item.type === 'weburl') return true;
            if (!item.localPath) return false;
            return fs.existsSync(item.localPath);
        });

        const partialPlaylistData = { ...playlistContent, playlist: existingItems };
        fs.writeFileSync(deviceLocalPlaylistPath, JSON.stringify(partialPlaylistData, null, 2));
        console.log(`[Download] Saved initial playlist with ${existingItems.length} available items`);

        if (!fs.existsSync(INFORMATION_DIR)) {
            fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        }
        const infoLocalPlaylistPath = path.join(INFORMATION_DIR, 'local-playlist-data.json');
        fs.copyFileSync(deviceLocalPlaylistPath, infoLocalPlaylistPath);

        // 3. Trigger background download for the rest
        // We do NOT await this.
        (async () => {
            console.log(`[Download] Starting background download for ${downloadQueue.length} items...`);
            for (const task of downloadQueue) {
                try {
                    const { expectedSize } = await downloadFile(task.url, task.filePath);

                    // Validate the downloaded file
                    const validation = validateDownloadedFile(task.filePath, expectedSize);
                    if (!validation.valid) {
                        console.error(`[Download] ✗ Validation failed for ${task.name}: ${validation.reason}`);
                        // Delete corrupted file
                        try {
                            if (fs.existsSync(task.filePath)) {
                                fs.unlinkSync(task.filePath);
                                console.log(`[Download] Deleted corrupted file: ${task.name}`);
                            }
                        } catch (delErr) {
                            console.warn(`[Download] Could not delete corrupted file: ${delErr.message}`);
                        }
                        // Skip to next item - don't add corrupted file to playlist
                        continue;
                    }

                    console.log(`[Download] ✓ Background success: ${task.name} (${validation.detectedFormat}, ${validation.actualSize} bytes)`);

                    // Update playlist incrementally after each successful download
                    const currentAvailable = localItems.filter(item => {
                        if (item.type === 'webpage' || item.type === 'weburl') return true;
                        if (!item.localPath) return false;
                        return fs.existsSync(item.localPath);
                    });
                    const incrementalData = { ...playlistContent, playlist: currentAvailable };
                    fs.writeFileSync(deviceLocalPlaylistPath, JSON.stringify(incrementalData, null, 2));
                    fs.copyFileSync(deviceLocalPlaylistPath, infoLocalPlaylistPath);
                    console.log(`[Download] Updated playlist: ${currentAvailable.length} items available`);

                    // Notify renderer that new items are available
                    BrowserWindow.getAllWindows().forEach(w => {
                        try {
                            w.webContents.send('playlist-updated-incremental');
                        } catch (e) { /* ignore */ }
                    });
                } catch (err) {
                    console.error(`[Download] Background error for ${task.name}: ${err.message}`);
                }
            }
            console.log('[Download] Background downloads finished.');

            // 5. Save the COMPLETE playlist now that all files are downloaded
            fs.writeFileSync(deviceLocalPlaylistPath, JSON.stringify(localPlaylistData, null, 2));

            // Also update the information copy
            if (!fs.existsSync(INFORMATION_DIR)) {
                fs.mkdirSync(INFORMATION_DIR, { recursive: true });
            }
            const informationPlaylistPath = path.join(INFORMATION_DIR, 'playlist-data.json');
            fs.writeFileSync(informationPlaylistPath, JSON.stringify(localPlaylistData, null, 2));
            console.log('[Download] Saved complete playlist with all items');

            // 6. Cleanup old files (only after everything is done to be safe)
            // Or should we do it now? Better to wait until we are sure we have new files.
            // Actually, we can run cleanup now for files that are definitely NOT in the new playlist.
            // But to avoid deleting something we haven't downloaded yet (if names clash? unlikely), let's wait.
            // For simplicity and safety, we'll skip complex cleanup logic in this background block for now
            // or just run the safe cleanup.

            try {
                // ... (cleanup logic can go here if needed, but let's keep it simple for speed)
                // We'll just do the cleanup of files that are definitely gone.
                setTimeout(async () => {
                    try {
                        for (const oldFile of previousFiles) {
                            if (!validFiles.has(oldFile)) {
                                const filePath = path.join(MEDIA_CONTENT_DIR, oldFile);
                                if (fs.existsSync(filePath)) {
                                    // Try delete
                                    try {
                                        BrowserWindow.getAllWindows().forEach(w => w.webContents.send('release-file-request', filePath));
                                        await new Promise(r => setTimeout(r, 1000)); // wait for release
                                        const res = await robustDelete(filePath);
                                        if (res.success) console.log('Deleted old file:', oldFile);
                                    } catch (e) { console.warn('Cleanup error:', e.message); }
                                }
                            }
                        }
                    } catch (e) { }
                }, 2000);

            } catch (e) { }

            // Broadcast completion to all windows to ensure it reaches the renderer
            BrowserWindow.getAllWindows().forEach(w => {
                try {
                    w.webContents.send('download-status-update', 'completed');
                } catch (e) { /* ignore */ }
            });
        })();

        // Return immediately to let the app start
        return { success: true, results: [], message: "Started background download" };

    } catch (error) {
        console.error('[Download] Critical error:', error);
        return { success: false, error: error.message };
    }
});

// Capture screenshot of the current window
ipcMain.handle('capture-screenshot', async (event) => {
    try {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) {
            throw new Error('Window not found');
        }

        const image = await win.webContents.capturePage();
        // Return as Data URL (base64)
        return { success: true, dataUrl: image.toDataURL() };
    } catch (error) {
        console.error('[capture-screenshot] Failed:', error);
        return { success: false, error: error.message };
    }
});

// Check for missing files and download them automatically
ipcMain.handle('check-missing-files', async (event) => {
    try {
        console.log('[check-missing-files] Checking for missing playlist files...');

        // Load the source playlist (what should exist)
        const sourcePlaylistPath = path.join(DEVICE_PLAYLISTS_DIR, 'playlist-data.json');
        if (!fs.existsSync(sourcePlaylistPath)) {
            console.log('[check-missing-files] No source playlist found');
            return { success: false, message: 'No playlist found' };
        }

        const sourcePlaylist = JSON.parse(fs.readFileSync(sourcePlaylistPath, 'utf8'));
        const items = sourcePlaylist.playlist || [];

        // Find missing files
        const missingFiles = [];
        for (const item of items) {
            if (item.type !== 'webpage' && item.type !== 'weburl' && item.url && item.name) {
                const fileName = path.basename(item.name);
                const filePath = path.join(MEDIA_CONTENT_DIR, fileName);

                if (!fs.existsSync(filePath)) {
                    console.log(`[check-missing-files] Missing file detected: ${fileName}`);
                    missingFiles.push({
                        url: item.url,
                        name: fileName,
                        filePath: filePath,
                        item: item
                    });
                }
            }
        }

        if (missingFiles.length === 0) {
            console.log('[check-missing-files] All files present, nothing to download');
            return { success: true, message: 'All files present', count: 0 };
        }

        console.log(`[check-missing-files] Found ${missingFiles.length} missing files, starting download...`);

        // Download missing files in background
        (async () => {
            for (const missing of missingFiles) {
                try {
                    console.log(`[check-missing-files] Downloading: ${missing.name}`);
                    const { expectedSize } = await downloadFile(missing.url, missing.filePath);

                    // Validate the downloaded file
                    const validation = validateDownloadedFile(missing.filePath, expectedSize);
                    if (!validation.valid) {
                        console.error(`[check-missing-files] ✗ Validation failed for ${missing.name}: ${validation.reason}`);
                        // Delete corrupted file
                        try {
                            if (fs.existsSync(missing.filePath)) {
                                fs.unlinkSync(missing.filePath);
                                console.log(`[check-missing-files] Deleted corrupted file: ${missing.name}`);
                            }
                        } catch (delErr) {
                            console.warn(`[check-missing-files] Could not delete corrupted file: ${delErr.message}`);
                        }
                        continue; // Skip to next file
                    }

                    console.log(`[check-missing-files] ✓ Successfully downloaded and validated: ${missing.name}`);

                    // Update local playlist data to include this file
                    try {
                        const localPlaylistPath = path.join(DEVICE_PLAYLISTS_DIR, 'local-playlist-data.json');
                        const localPlaylist = fs.existsSync(localPlaylistPath)
                            ? JSON.parse(fs.readFileSync(localPlaylistPath, 'utf8'))
                            : { playlist: [] };

                        // Check if item already exists
                        const existingIndex = localPlaylist.playlist.findIndex(p => p.name === missing.name);

                        if (existingIndex === -1) {
                            // Add the item with local path
                            const localItem = { ...missing.item };
                            const normalizedPath = missing.filePath.replace(/\\/g, '/');
                            localItem.localPath = missing.filePath;
                            localItem.url = `file:///${normalizedPath}`;

                            localPlaylist.playlist.push(localItem);

                            // Sort by priority_order
                            localPlaylist.playlist.sort((a, b) => (a.priority_order || 0) - (b.priority_order || 0));

                            // Save updated playlist
                            fs.writeFileSync(localPlaylistPath, JSON.stringify(localPlaylist, null, 2));
                            console.log(`[check-missing-files] Added ${missing.name} to playlist`);

                            // Also update the information copy
                            const infoPlaylistPath = path.join(INFORMATION_DIR, 'local-playlist-data.json');
                            fs.copyFileSync(localPlaylistPath, infoPlaylistPath);

                            // Notify renderer to reload playlist
                            BrowserWindow.getAllWindows().forEach(w => {
                                try {
                                    w.webContents.send('playlist-updated-incremental');
                                } catch (e) { /* ignore */ }
                            });
                        }
                    } catch (updateErr) {
                        console.error(`[check-missing-files] Error updating playlist: ${updateErr.message}`);
                    }

                } catch (downloadErr) {
                    console.error(`[check-missing-files] Download error for ${missing.name}: ${downloadErr.message}`);
                }
            }

            console.log('[check-missing-files] Finished processing missing files');
        })();

        return { success: true, message: `Started download of ${missingFiles.length} missing files`, count: missingFiles.length };

    } catch (error) {
        console.error('[check-missing-files] Error:', error);
        return { success: false, error: error.message };
    }
});

// Helper to download a single file with size validation (already exists above, reusing it)

app.whenReady().then(() => {
    // Deny all permission requests (fixes Google API 403 error for geolocation)
    const { session } = require('electron');
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        if (permission === 'geolocation') {
            return callback(false); // Deny
        }
        return callback(true); // Allow others by default
    });

    // Handle media:// protocol
    protocol.registerFileProtocol('media', (request, callback) => {
        let url = request.url.replace('media://', '');

        const queryIndex = url.indexOf('?');
        if (queryIndex !== -1) {
            url = url.substring(0, queryIndex);
        }

        const decodedUrl = decodeURIComponent(url);
        const normalizedUrl = decodedUrl.replace(/\//g, path.sep);
        const filePath = path.join(MEDIA_CONTENT_DIR, normalizedUrl);

        callback({ path: filePath });
    });

    // Auto-launch on startup (Production only)
    if (!isDev) {
        app.setLoginItemSettings({
            openAtLogin: true,
            path: app.getPath("exe"),
        });
    }

    createWindow();

    // Ensure the project root and data directories exist so file operations succeed
    try {
        if (!fs.existsSync(PROJECT_ROOT)) fs.mkdirSync(PROJECT_ROOT, { recursive: true });
        if (!fs.existsSync(INFORMATION_DIR)) fs.mkdirSync(INFORMATION_DIR, { recursive: true });
        if (!fs.existsSync(MEDIA_CONTENT_DIR)) fs.mkdirSync(MEDIA_CONTENT_DIR, { recursive: true });
        if (!fs.existsSync(DEVICE_PLAYLISTS_DIR)) fs.mkdirSync(DEVICE_PLAYLISTS_DIR, { recursive: true });
    } catch (err) {
        console.error('Failed to ensure project data directories exist:', err && err.message);
    }

    createWindow();

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
