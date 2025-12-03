# Playlist Monitoring System

## Overview
Ensures the device always plays the correct, up-to-date playlist assigned by the dashboard.

## Flow

1.  **Realtime Subscription**:
    *   Monitors `devices` table for `playlist_id` changes.
    *   Monitors `playlists` table for content updates (if playlist ID remains same but content changes).

2.  **Change Detection**:
    *   **New Playlist ID**: Immediately triggers fetch and download sequence.
    *   **Content Update**: Compares `updated_at` timestamps. If newer, triggers re-download.

3.  **Status Updates**:
    *   Device reports status to `device_logs` or `devices` table (e.g., "Downloading", "Playing", "Error").

4.  **Fallback**:
    *   If download fails, continues playing existing local content if available.
    *   Retries download periodically.
