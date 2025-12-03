import { getSupabaseClient } from './client';

// Module-level state to track active channels
const channels = new Map();

/**
 * Subscribe to a Supabase Realtime channel
 * @param {string} channelName - Unique name for the channel
 * @param {object} config - Postgres changes configuration object
 * @param {function} callback - Function to call on event
 * @returns {object} The subscription object
 */
export const subscribeToChannel = (channelName, config, callback) => {
    // Check if channel already exists to prevent duplicates
    if (channels.has(channelName)) {
        console.warn(`[ChannelManager] Channel ${channelName} already exists, reusing...`);
        return channels.get(channelName);
    }

    const client = getSupabaseClient();
    if (!client) {
        console.error('[ChannelManager] Supabase client not available');
        return null;
    }

    console.log(`[ChannelManager] Subscribing to ${channelName}...`);

    const channel = client
        .channel(channelName)
        .on('postgres_changes', config, callback)
        .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
                console.log(`[ChannelManager] ${channelName} connected successfully`);
            }
            if (status === 'CHANNEL_ERROR') {
                console.error(`[ChannelManager] ${channelName} error:`, err || 'Unknown error - check channel configuration');
                console.debug(`[ChannelManager] Channel config:`, config);
            }
            if (status === 'TIMED_OUT') {
                console.warn(`[ChannelManager] ${channelName} timed out`);
            }
            if (status === 'CLOSED') {
                console.log(`[ChannelManager] ${channelName} closed`);
            }
        });

    channels.set(channelName, channel);
    return channel;
};

/**
 * Unsubscribe from a specific channel
 * @param {string} channelName 
 */
export const unsubscribeFromChannel = (channelName) => {
    const channel = channels.get(channelName);
    if (channel) {
        console.log(`[ChannelManager] Unsubscribing from ${channelName}`);
        channel.unsubscribe();
        channels.delete(channelName);
    } else {
        console.log(`[ChannelManager] Channel ${channelName} not found or already unsubscribed`);
    }
};

/**
 * Unsubscribe from all active channels
 */
export const unsubscribeAllChannels = () => {
    console.log(`[ChannelManager] Unsubscribing from all ${channels.size} channels`);
    channels.forEach((channel, name) => {
        channel.unsubscribe();
        console.log(`[ChannelManager] Unsubscribed from ${name}`);
    });
    channels.clear();
};
