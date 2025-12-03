# OTP Expiry & Accuracy Flow

## Overview
Ensures the One-Time Password (OTP) displayed on the device is valid, synchronized with the server, and updates automatically upon expiry.

## Flow

1.  **Initialization**:
    *   `SettingsScreen` mounts.
    *   Checks if device is already paired. If not, initiates pairing.

2.  **OTP Generation**:
    *   Calls Supabase RPC `generate_device_otp`.
    *   Receives `otp_code` and `expires_at` timestamp.

3.  **Countdown & Expiry**:
    *   Calculates `timeLeft` based on `expires_at` - `Date.now()`.
    *   Updates UI every second.
    *   **When `timeLeft` <= 0**:
        *   Automatically triggers a new OTP generation call.
        *   Updates UI with new code and timer.

4.  **User Interaction**:
    *   User enters displayed OTP in web dashboard.
    *   Server validates OTP.
    *   Realtime subscription detects successful pairing and redirects to `PlaylistAvailableScreen`.
