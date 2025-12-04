const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electron', {
    getDeviceId: () => ipcRenderer.invoke('get-device-id'),
    saveDeviceId: (deviceId) => ipcRenderer.invoke('save-device-id', deviceId),
    readDeviceIdFile: () => ipcRenderer.invoke('read-device-id-file'),
    // Pairing status
    savePairingStatus: (isPaired) => ipcRenderer.invoke('save-pairing-status', isPaired),
    readPairingStatus: () => ipcRenderer.invoke('read-pairing-status'),
    // Current playlist file
    saveCurrentPlaylistFile: (fileName) => ipcRenderer.invoke('save-current-playlist-file', fileName),
    readCurrentPlaylistFile: () => ipcRenderer.invoke('read-current-playlist-file'),
    // Playlist media files list
    savePlaylistMediaFiles: (fileNames) => ipcRenderer.invoke('save-playlist-media-files', fileNames),
    readPlaylistMediaFiles: () => ipcRenderer.invoke('read-playlist-media-files'),
    getDiskInfo: () => ipcRenderer.invoke('get-disk-info'),
    // Playlist Storage
    savePlaylistContent: (content) => ipcRenderer.invoke('save-playlist-content', content),
    loadPlaylistContent: () => ipcRenderer.invoke('load-playlist-content'),
    loadLocalPlaylistData: () => ipcRenderer.invoke('load-local-playlist-data'),
    downloadMedia: (content) => ipcRenderer.invoke('download-media', content),
    clearMediaContent: () => ipcRenderer.invoke('clear-media-content'),
    savePlaylistTimestamp: (timestamp) => ipcRenderer.invoke('save-playlist-timestamp', timestamp),
    loadPlaylistTimestamp: () => ipcRenderer.invoke('load-playlist-timestamp'),
    getMediaDir: () => ipcRenderer.invoke('get-media-dir'),
    // Download Status Tracking
    updateDownloadStatus: (status) => ipcRenderer.invoke('update-download-status', status),
    onDownloadStatusUpdate: (callback) => {
        const listener = (event, status) => callback(status);
        ipcRenderer.on('download-status-update', listener);
        // Return cleanup function
        return () => ipcRenderer.removeListener('download-status-update', listener);
    }
    ,
    // File deletion helpers
    deleteFile: (filePath) => ipcRenderer.invoke('delete-file', filePath),
    onReleaseFileRequest: (callback) => {
        const listener = (event, filePath) => {
            // If callback returns a promise, wait for it, otherwise wrap in Promise.resolve
            Promise.resolve(callback(filePath)).then(() => {
                ipcRenderer.send('release-file-ack', filePath);
            }).catch(() => {
                // Still ack to avoid blocking main process
                ipcRenderer.send('release-file-ack', filePath);
            });
        };
        ipcRenderer.on('release-file-request', listener);
        return () => ipcRenderer.removeListener('release-file-request', listener);
    },
    // Playlist incremental updates
    onPlaylistUpdatedIncremental: (callback) => {
        const listener = () => callback();
        ipcRenderer.on('playlist-updated-incremental', listener);
        return () => ipcRenderer.removeListener('playlist-updated-incremental', listener);
    },
    // Auto-redownload missing files
    checkMissingFiles: () => ipcRenderer.invoke('check-missing-files'),
    // Screenshot
    captureScreenshot: () => ipcRenderer.invoke('capture-screenshot'),
});
