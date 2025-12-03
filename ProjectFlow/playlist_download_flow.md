# Playlist Download Flow

## Overview
Process of fetching, downloading, and storing media content for offline playback.

## Flow

1.  **Trigger**:
    *   Realtime update: `playlist_id` changes in `devices` table.
    *   App Startup: Checks for assigned playlist.

    *   Saves to `DevicePlaylists/` and `src/information/`.

5.  **Playback**:
    *   `PlaylistAvailableScreen` loads `local-playlist-data.json`.
    *   Plays content using local paths.
