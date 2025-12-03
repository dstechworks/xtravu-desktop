import { getSupabaseClient } from './client';

// Fetch playlist data from playlists table
export const fetchPlaylistData = async (playlistId) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[fetchPlaylistData] Supabase client not available');
        return null;
    }

    console.log('[fetchPlaylistData] Fetching playlist data for playlist_id:', playlistId);

    try {
        const { data, error } = await client
            .from('playlist')
            .select('*')
            .eq('playlist_id', playlistId)
            .single();

        if (error) {
            console.error('[fetchPlaylistData] Error fetching playlist:', error);
            console.error('[fetchPlaylistData] Error details:', JSON.stringify(error, null, 2));
            return null;
        }

        console.log('[fetchPlaylistData] Playlist data fetched successfully:', {
            id: data.id,
            name: data.name || 'Unnamed',
            itemCount: data.items?.length || 0
        });

        return data;
    } catch (error) {
        console.error('[fetchPlaylistData] Failed to fetch playlist:', error);
        return null;
    }
};
