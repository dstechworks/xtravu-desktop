# Project Structure & Data Flow

## Directory Structure

*   **`src/`**: Source code for the Next.js/Electron application.
    *   **`app/`**: Next.js app router pages and components.
    *   **`information/`**: **READ-ONLY** for App. Contains JSON data used by the frontend (`playlist-data.json`, `local-playlist-data.json`, `device_id.txt`).
    *   **`playlistContent/`**: **READ-ONLY** for App. Contains downloaded media files organized by folder.
*   **`electron/`**: Electron main process code (`main.js`, `preload.js`).
*   **`DevicePlaylists/`**: **WRITE** location for Electron. Stores the master copies of playlist JSON data before they are copied to `src/information`.
*   **`ProjectFlow/`**: Documentation of project flows.

## Data Flow

### 1. Playlist Updates
1.  **Trigger**: Realtime event from Supabase.
2.  **Download**: Electron downloads media to `src/playlistContent/{itemName}/`.
3.  **Save Master**: Electron saves `playlist-data.json` and `local-playlist-data.json` to `DevicePlaylists/`.
4.  **Sync to App**: Electron copies these JSON files to `src/information/` for the React app to consume.

### 2. Playback
1.  **Read**: React app reads `src/information/local-playlist-data.json`.
2.  **Play**: Uses `media://` protocol to access files in `src/playlistContent/`.

### 3. Device ID
1.  **Generate/Read**: Electron manages `device_id`.
2.  **Store**: Saved in `src/information/device_id.txt`.
