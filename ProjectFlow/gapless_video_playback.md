# Gapless Video Playback & "Deck" Architecture

## Objective
To achieve seamless, gapless transitions between video items in the playlist without black flashes, buffering delays, or "NotSupportedError" issues.

## The Solution: "Deck" Architecture
We implemented a **"Deck of Cards"** approach for the video player component (`PlaylistAvailableScreen.jsx`).

### Key Concepts:
1.  **Persistent DOM Nodes**:
    *   Instead of mounting and unmounting components (which destroys the `<video>` tag and forces a reload), we render **both** the *Current* item and the *Next* item simultaneously.
    *   We use **stable keys** (based on the playlist index) to ensure React preserves the DOM nodes.

2.  **Visibility Toggling**:
    *   The *Next* item is rendered with `opacity: 0` and `pointer-events: none`.
    *   The *Current* item is rendered with `opacity: 1`.
    *   When the playlist advances, we simply swap the opacity classes. The `<video>` tag remains in the DOM, so it doesn't need to re-initialize.

3.  **Pre-rendering**:
    *   The *Next* video is explicitly loaded (`video.load()`) and muted while it is hidden.
    *   This allows the browser to buffer the content and warm up the decoder *before* the video needs to play.

4.  **Direct File Access (`file://`)**:
    *   We switched from a custom `media://` protocol to direct `file://` URLs.
    *   **Reason**: The custom protocol caused `NotSupportedError` on repeated playback due to issues with Range headers and file locking in Electron's `net.fetch`.
    *   **Benefit**: Chrome's native file handling is highly optimized for local media, supporting seeking and caching perfectly.

## Optimization: Removing Thumbnails
We removed the "Thumbnail First" logic.
*   **Previously**: We displayed a thumbnail image while the video loaded.
*   **Now**: Since the video is pre-rendered and ready to play instantly, the thumbnail is unnecessary.
*   **Action**: We have removed the thumbnail download logic from the backend (`electron/main.js`) and the display logic from the frontend to speed up the download process and reduce disk usage.

## Logic Flow
1.  **Load**: App loads playlist data.
2.  **Render**: Component renders Item N (Visible) and Item N+1 (Hidden).
3.  **Play**: Item N plays.
4.  **Preload**: Item N+1 loads in the background.
5.  **Transition**:
    *   Item N finishes.
    *   Index increments.
    *   Item N+1 becomes Visible (instant, no load).
    *   Item N+2 becomes Hidden and starts loading.
