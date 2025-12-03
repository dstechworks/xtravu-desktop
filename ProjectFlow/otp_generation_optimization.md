# OTP Generation Optimization

## Overview
Describes the efficient generation and retrieval of OTPs using server-side logic to prevent race conditions and ensure security.

## Flow

1.  **Request**:
    *   Client calls `rpc('generate_device_otp', { device_id })`.

2.  **Server-Side Logic (RPC)**:
    *   Checks for existing valid OTP for the device.
    *   If valid, returns existing OTP.
    *   If expired or missing, generates a new 6-digit code.
    *   Sets expiration (e.g., 5 minutes).
    *   Stores in `otp` table.

3.  **Response**:
    *   Returns JSON: `{ otp_code: '123456', expires_at: '...' }`.

4.  **Client Handling**:
    *   Displays code immediately.
    *   Starts local countdown timer based on server-provided `expires_at`.
