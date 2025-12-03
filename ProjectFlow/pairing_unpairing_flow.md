# Pairing & Unpairing Flow

## Overview
The complete lifecycle of connecting and disconnecting a device from the management dashboard.

## Pairing Flow

1.  **Device Start**: App launches, checks `device_id`.
2.  **Settings Screen**:
    *   Generates/Fetches OTP via RPC.
    *   Displays OTP and QR code.
    *   Subscribes to `devices` table changes for this `device_id`.
3.  **User Action**: Admin enters OTP on dashboard.
4.  **Verification**: Server verifies OTP, links device to user account, sets `pair_status` to true.
5.  **Completion**:
    *   Realtime event triggers on device.
    *   Device navigates to `PlaylistAvailableScreen`.

## Unpairing Flow

1.  **Trigger**: Admin clicks "Unpair" on dashboard OR "Unpair" button in device settings.
2.  **Action**:
    *   Updates `devices` table: `pair_status = false`, `playlist_id = null`.
3.  **Device Response**:
    *   Realtime subscription detects change.
    *   Clears local playlist data.
    *   Navigates back to `SettingsScreen` (Pairing mode).
