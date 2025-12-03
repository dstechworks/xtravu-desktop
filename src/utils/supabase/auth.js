import { getSupabaseClient } from './client';

// Authenticate device using email and password from OTP table
export const authenticateDevice = async (email, password) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[authenticateDevice] Supabase client not available');
        return { success: false, error: 'Client not available' };
    }

    console.log('[authenticateDevice] Attempting to sign in with email:', email);

    try {
        const { data, error } = await client.auth.signInWithPassword({
            email: email,
            password: password
        });

        if (error) {
            console.error('[authenticateDevice] Authentication failed:', error);
            return { success: false, error: error.message };
        }

        console.log('[authenticateDevice] Authentication successful! User ID:', data.user?.id);
        return { success: true, user: data.user, session: data.session };
    } catch (error) {
        console.error('[authenticateDevice] Authentication error:', error);
        return { success: false, error: error.message };
    }
};
