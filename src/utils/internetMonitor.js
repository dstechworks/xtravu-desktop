/**
 * Internet Monitor Utility
 * Monitors internet connectivity and triggers missing file downloads when connection is restored
 */

let isOnline = navigator.onLine;
let onlineCallback = null;

/**
 * Initialize internet monitoring
 * @param {Function} callback - Called when internet is restored
 */
export function initializeInternetMonitor(callback) {
    console.log('[InternetMonitor] Initializing with online status:', isOnline);

    onlineCallback = callback;

    // Listen for online event
    window.addEventListener('online', handleOnline);

    // Listen for offline event  
    window.addEventListener('offline', handleOffline);

    // Check current status
    if (isOnline) {
        console.log('[InternetMonitor] Already online, checking for missing files...');
        // Give a small delay for app initialization
        setTimeout(() => {
            if (onlineCallback) onlineCallback();
        }, 2000);
    }
}

/**
 * Handle internet restoration
 */
function handleOnline() {
    console.log('[InternetMonitor] Internet connection restored');
    isOnline = true;

    if (onlineCallback) {
        onlineCallback();
    }
}

/**
 * Handle internet disconnection
 */
function handleOffline() {
    console.log('[InternetMonitor] Internet connection lost');
    isOnline = false;
}

/**
 * Get current online status
 */
export function getOnlineStatus() {
    return isOnline;
}

/**
 * Cleanup event listeners
 */
export function cleanupInternetMonitor() {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    onlineCallback = null;
}
