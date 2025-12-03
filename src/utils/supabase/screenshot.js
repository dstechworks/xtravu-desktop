import { getSupabaseClient } from './client';
import { subscribeToChannel, unsubscribeFromChannel } from './channelManager';

// Subscribe to screenshot requests for a specific device
export const subscribeToScreenshotRequests = (deviceId, callback) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[subscribeToScreenshotRequests] Supabase client not available');
        return null;
    }

    const channelName = `device-${deviceId}-screenshot`;
    console.log('[subscribeToScreenshotRequests] Setting up subscription for:', channelName);

    return subscribeToChannel(
        channelName,
        {
            event: '*', // Listen to INSERT and UPDATE
            schema: 'public',
            table: 'device_screenshot',
            filter: `device_id=eq.${deviceId}`
        },
        (payload) => {
            console.log('[subscribeToScreenshotRequests] Received payload:', payload);

            const record = payload.new;
            if (record && record.action) {
                console.log('[subscribeToScreenshotRequests] Action received:', record.action);
                callback(record);
            }
        }
    );
};

// Unsubscribe from screenshot requests
export const unsubscribeFromScreenshotRequests = (deviceId) => {
    if (deviceId) {
        const channelName = `device-${deviceId}-screenshot`;
        unsubscribeFromChannel(channelName);
    }
};

// Upload screenshot to Supabase Storage
export const uploadScreenshot = async (deviceId, organisationId, dataUrl) => {
    const client = getSupabaseClient();
    if (!client) {
        return { success: false, error: 'Supabase client not available' };
    }

    try {
        // Convert Data URL to Blob
        const res = await fetch(dataUrl);
        const blob = await res.blob();

        const timestamp = new Date().getTime();
        const fileName = `${timestamp}.png`;
        // Path: organisation_id/device_id/timestamp.png
        // If organisationId is null, maybe use 'unknown' or just deviceId?
        // User said "according to the device id and organisation id"
        const orgPath = organisationId || 'no-org';
        const filePath = `${orgPath}/${deviceId}/${fileName}`;

        console.log('[uploadScreenshot] Uploading to:', filePath);

        const { data, error } = await client
            .storage
            .from('devicescreenshots')
            .upload(filePath, blob, {
                contentType: 'image/png',
                upsert: true
            });

        if (error) {
            console.error('[uploadScreenshot] Upload error:', error);
            return { success: false, error: error.message };
        }

        // Get public URL
        const { data: publicUrlData } = client
            .storage
            .from('devicescreenshots')
            .getPublicUrl(filePath);

        return { success: true, url: publicUrlData.publicUrl };
    } catch (error) {
        console.error('[uploadScreenshot] Failed:', error);
        return { success: false, error: error.message };
    }
};

// Update the screenshot record with the URL and clear the action
export const updateScreenshotRecord = async (deviceId, url) => {
    const client = getSupabaseClient();
    if (!client) return { success: false, error: 'Client not available' };

    try {
        const { error } = await client
            .from('device_screenshot')
            .update({
                url: url,
                action: null // Clear action to prevent re-triggering if we were polling (but we are using realtime)
                // Also indicates completion
            })
            .eq('device_id', deviceId);

        if (error) {
            console.error('[updateScreenshotRecord] Update error:', error);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error('[updateScreenshotRecord] Failed:', error);
        return { success: false, error: error.message };
    }
};
