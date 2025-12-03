import { getSupabaseClient } from './client';

// Check current device status (for initial load)
export const checkDeviceStatus = async (deviceId) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[checkDeviceStatus] Supabase client not available');
        return null;
    }

    console.log('[checkDeviceStatus] Checking status for device_id:', deviceId);

    try {
        const { data, error } = await client
            .from('devices')
            .select('pair, playlist_id, playlist_update_timestamp')
            .eq('device_id', deviceId)
            .maybeSingle();

        if (error) {
            console.error('[checkDeviceStatus] Error:', error);
            return { paired: false, hasPlaylist: false };
        }

        if (!data) {
            console.log('[checkDeviceStatus] No device found in database');
            return { paired: false, hasPlaylist: false };
        }

        console.log('[checkDeviceStatus] Raw data from DB:', data);

        const result = {
            paired: data.pair || false,
            hasPlaylist: !!data.playlist_id,
            playlistId: data.playlist_id,
            playlistUpdateTimestamp: data.playlist_update_timestamp
        };

        console.log('[checkDeviceStatus] Returning:', result);
        return result;
    } catch (error) {
        console.error('[checkDeviceStatus] Failed:', error);
        return null;
    }
};

// Subscribe to devices table for playlist assignment changes (realtime)
// Note: Requires user to be authenticated first
import { subscribeToChannel, unsubscribeFromChannel } from './channelManager';

export const subscribeToPlaylistChanges = (deviceId, callback) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[subscribeToPlaylistChanges] Supabase client not available');
        return null;
    }

    // Use unique channel name per device
    const channelName = `device-${deviceId}-playlist`;
    console.log('[subscribeToPlaylistChanges] Setting up subscription for:', channelName);

    return subscribeToChannel(
        channelName,
        {
            event: 'UPDATE',
            schema: 'public',
            table: 'devices',
            filter: `device_id=eq.${deviceId}`
        },
        (payload) => {
            console.log('[subscribeToPlaylistChanges] Received update:', {
                playlist_id: payload.new.playlist_id,
                hasPlaylist: !!payload.new.playlist_id,
                playlist_update_timestamp: payload.new.playlist_update_timestamp
            });

            // Notify about playlist assignment or removal
            callback({
                hasPlaylist: !!payload.new.playlist_id,
                playlistId: payload.new.playlist_id,
                playlistUpdateTimestamp: payload.new.playlist_update_timestamp
            });
        }
    );
};

export const unsubscribeFromPlaylistChanges = (deviceId) => {
    if (deviceId) {
        const channelName = `device-${deviceId}-playlist`;
        unsubscribeFromChannel(channelName);
    }
};

// Update download status in devices table
export const updateDownloadStatus = async (deviceId, status) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[updateDownloadStatus] Supabase client not available');
        return { success: false, error: 'Client not available' };
    }

    console.log(`[updateDownloadStatus] Updating status for device ${deviceId}: ${status}`);

    try {
        const { data, error } = await client
            .from('devices')
            .update({ playlist_download_status: status })
            .eq('device_id', deviceId);

        if (error) {
            console.error('[updateDownloadStatus] Error:', error);
            return { success: false, error: error.message };
        }

        console.log('[updateDownloadStatus] Status updated successfully');
        return { success: true };
    } catch (error) {
        console.error('[updateDownloadStatus] Failed:', error);
        return { success: false, error: error.message };
    }
};
