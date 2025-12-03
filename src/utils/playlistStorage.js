/**
 * Save playlist content to playlist-data.json
 * @param {object} playlistContent - playlist_content column from playlists table
 * @returns {Promise<boolean>} Success status
 */
export const savePlaylistContent = async (playlistContent) => {
    if (window.electron && window.electron.savePlaylistContent) {
        return await window.electron.savePlaylistContent(playlistContent);
    }
    console.warn('Electron IPC not available');
    return false;
};

/**
 * Load playlist content from playlist.json
 * @returns {Promise<object|null>} Playlist content or null
 */
export const loadPlaylistContent = async () => {
    if (window.electron && window.electron.loadPlaylistContent) {
        return await window.electron.loadPlaylistContent();
    }
    console.warn('Electron IPC not available');
    return null;
};

/**
 * Load local playlist data from localplaylist-data.json (with local paths)
 * @returns {Promise<object|null>} Playlist data or null
 */
export const loadLocalPlaylistData = async () => {
    if (window.electron && window.electron.loadLocalPlaylistData) {
        return await window.electron.loadLocalPlaylistData();
    }
    console.warn('Electron IPC not available');
    return null;
};

/**
 * Save playlist update timestamp
 * @param {string} timestamp 
 * @returns {Promise<boolean>}
 */
export const savePlaylistTimestamp = async (timestamp) => {
    if (window.electron && window.electron.savePlaylistTimestamp) {
        return await window.electron.savePlaylistTimestamp(timestamp);
    }
    return false;
};

/**
 * Load playlist update timestamp
 * @returns {Promise<string|null>}
 */
export const loadPlaylistTimestamp = async () => {
    if (window.electron && window.electron.loadPlaylistTimestamp) {
        return await window.electron.loadPlaylistTimestamp();
    }
    return null;
};

/**
 * Save full device playlist data (full row) to information folder
 * @param {object} data - Full playlist row
 * @returns {Promise<boolean>}
 */
export const saveDevicePlaylistFullData = async (data) => {
    if (window.electron && window.electron.saveDevicePlaylistFullData) {
        return await window.electron.saveDevicePlaylistFullData(data);
    }
    return false;
};
