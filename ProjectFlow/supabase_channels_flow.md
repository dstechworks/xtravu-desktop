# Supabase Realtime Channels Architecture

## Overview
This document outlines the architecture for Supabase Realtime communication in the application. We use a **centralized, functional Channel Manager** to handle subscriptions, ensuring robust lifecycle management and preventing memory leaks.

## Core Components

### 1. Channel Manager (`src/utils/supabase/channelManager.js`)
A functional module that manages all realtime connections. It maintains a module-level `Map` of active channels to prevent duplicate subscriptions.

**Key Functions:**
- `subscribeToChannel(channelName, config, callback)`: Creates or reuses a subscription.
- `unsubscribeFromChannel(channelName)`: Cleans up a specific subscription.
- `unsubscribeAllChannels()`: Cleans up all active subscriptions.

### 2. Channel Naming Strategy
To prevent "cross-talk" between devices and ensure scalability, we use **unique, device-specific channel names**.

| Channel Type | Naming Convention | Purpose |
|--------------|-------------------|---------|
| **OTP Pairing** | `device-{deviceId}-otp` | Listens for pairing status changes (`is_pair`) in the `otp` table. |
| **Playlist Updates** | `device-{deviceId}-playlist` | Listens for playlist assignments (`playlist_id`) in the `devices` table. |

---

## Subscription Flows

### 1. OTP Pairing Flow (Pre-Auth)
**File:** `src/utils/supabase/otp.js`
**Trigger:** App Initialization (in `page.js`)

1.  **App Start:** `page.js` calls `subscribeToOTPPairing(deviceId)`.
2.  **Subscription:** `otp.js` calls `channelManager.subscribeToChannel` with name `device-{id}-otp`.
3.  **Event:** When `otp` table updates for this device:
    *   **Paired:** Callback receives credentials -> App authenticates -> Switches to Playlist view.
    *   **Unpaired:** Callback receives unpair event -> App signs out -> Switches to Welcome view.
4.  **Cleanup:** On unmount, `page.js` calls `unsubscribeFromOTPPairing(deviceId)`.

### 2. Playlist Update Flow (Post-Auth)
**File:** `src/utils/supabase/device.js`
**Trigger:** Successful Authentication (in `page.js`)

1.  **Auth Success:** `page.js` calls `subscribeToPlaylistChanges(deviceId)`.
2.  **Subscription:** `device.js` calls `channelManager.subscribeToChannel` with name `device-{id}-playlist`.
3.  **Event:** When `devices` table updates for this device:
    *   **Playlist Changed:** App compares `playlist_id` with current ref. If different, downloads new content.
    *   **Content Updated:** App compares `playlist_update_timestamp`. If newer, re-syncs content.
4.  **Cleanup:** On unmount or logout, `page.js` calls `unsubscribeFromPlaylistChanges(deviceId)`.

---

## Best Practices Implemented

1.  **Stale Closure Prevention:** `page.js` uses `useRef` to track `playlistId` inside subscription callbacks, ensuring we always compare against the latest state without restarting the subscription.
2.  **Resource Cleanup:** All subscriptions are tied to the component lifecycle and properly unsubscribed using the `deviceId` key.
3.  **Duplicate Prevention:** The `ChannelManager` checks if a channel exists before creating a new one, preventing multiple listeners for the same event.
