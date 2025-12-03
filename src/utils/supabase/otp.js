import { getSupabaseClient } from './client';

export const registerDevice = async (deviceId) => {
    const client = getSupabaseClient();
    if (!client) {
        console.warn('Supabase not configured');
        return null;
    }

    try {
        // Call RPC function to generate device OTP on backend
        const { data, error } = await client
            .rpc('generate_device_otp', {
                p_device_id: deviceId
            });

        if (error) throw error;
        return data;
    } catch (error) {
        console.error('[OTP] Registration failed:', error);
        return null;
    }
};

// Check OTP table for pairing status and credentials
export const checkOTPStatus = async (deviceId) => {
    const client = getSupabaseClient();
    if (!client) {
        return null;
    }

    try {
        const { data, error } = await client
            .from('otp')
            .select('is_pair, device_email, device_password, otp_expiry')
            .eq('device_id', deviceId)
            .maybeSingle();

        if (error) {
            console.error('[OTP] Check error:', error);
            return { paired: false };
        }

        if (!data) {
            return { paired: false };
        }

        return {
            paired: data.is_pair || false,
            email: data.device_email,
            password: data.device_password,
            otpExpiry: data.otp_expiry
        };
    } catch (error) {
        console.error('[OTP] Check failed:', error);
        return null;
    }
};

// Subscribe to OTP table pairing status changes (realtime)
import { subscribeToChannel, unsubscribeFromChannel } from './channelManager';

export const subscribeToOTPPairing = (deviceId, callback) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[OTP] Supabase client not available');
        return null;
    }

    // Use unique channel name per device to avoid collisions
    const channelName = `device-${deviceId}-otp`;
    console.log('[OTP] Setting up realtime subscription for:', channelName);

    return subscribeToChannel(
        channelName,
        {
            event: 'UPDATE',
            schema: 'public',
            table: 'otp',
            filter: `device_id=eq.${deviceId}`
        },
        (payload) => {
            if (!payload || !payload.new) {
                console.warn('[OTP] Received invalid payload:', payload);
                return;
            }

            console.log('[OTP] Pairing status changed:', payload.new.is_pair ? 'PAIRED' : 'UNPAIRED');

            // Handle both pairing (true) and unpairing (false)
            if (payload.new.is_pair) {
                // PAIRED - device got paired
                callback({
                    paired: true,
                    email: payload.new.device_email,
                    password: payload.new.device_password
                });
            } else if (payload.new.is_pair === false) {
                // UNPAIRED - device got unpaired
                callback({
                    paired: false,
                    email: null,
                    password: null
                });
            }
        }
    );
};

// Unsubscribe from realtime updates
export const unsubscribeFromOTPPairing = (deviceId) => {
    if (deviceId) {
        const channelName = `device-${deviceId}-otp`;
        unsubscribeFromChannel(channelName);
    }
};

// Legacy support (deprecated)
export const unsubscribeFromPairing = (subscription) => {
    console.warn('[OTP] unsubscribeFromPairing is deprecated. Use unsubscribeFromOTPPairing(deviceId) instead.');
    if (subscription && typeof subscription.unsubscribe === 'function') {
        subscription.unsubscribe();
    }
};
