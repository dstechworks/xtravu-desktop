# Realtime Monitoring System

## Overview
The core mechanism for instant communication between the server (Dashboard) and the client (Electron App) using Supabase Realtime.

## Architecture

*   **Channel**: `public:devices` (filtered by `device_id`).
*   **Events**: `UPDATE` (primary), `INSERT`.

## Monitored Columns

1.  **`pair_status`**:
    *   `true` -> Go to Playlist Screen.
    *   `false` -> Go to Settings/Pairing Screen.

2.  **`playlist_id`**:
    *   Change detected -> Trigger `handlePlaylistUpdate`.

3.  **`orientation`**:
    *   Updates app layout (Landscape/Portrait).

4.  **`screenshot_request`**:
    *   Triggers screen capture and upload (if implemented).

5.  **`reboot_request`**:
    *   Triggers device reboot (if implemented).

## Implementation
*   **`src/app/layout.js`**: Global listener ensures monitoring is active on all screens.
*   **`useEffect`**: Manages subscription lifecycle (subscribe/unsubscribe).
