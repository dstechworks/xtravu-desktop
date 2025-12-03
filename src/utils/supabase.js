export { getSupabaseClient } from './supabase/client';
export { authenticateDevice } from './supabase/auth';
export { registerDevice, checkOTPStatus, subscribeToOTPPairing, unsubscribeFromOTPPairing, unsubscribeFromPairing } from './supabase/otp';
export { checkDeviceStatus, subscribeToPlaylistChanges, unsubscribeFromPlaylistChanges, updateDownloadStatus } from './supabase/device';
export { fetchPlaylistData } from './supabase/playlist';
export { upsertTelemetryByDevice } from './supabase/telemetry';
export { subscribeToScreenshotRequests, unsubscribeFromScreenshotRequests, uploadScreenshot, updateScreenshotRecord } from './supabase/screenshot';
