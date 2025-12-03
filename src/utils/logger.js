// Simple logging utility for development
// Set DEBUG_MODE to false in production to silence debug logs

const DEBUG_MODE = true; // Change to false to disable debug logs

export const logger = {
    // Always show errors
    error: (...args) => {
        console.error(...args);
    },

    // Only show in debug mode
    debug: (...args) => {
        if (DEBUG_MODE) {
            console.log(...args);
        }
    },

    // Always show important info
    info: (...args) => {
        console.log(...args);
    },

    // Only show in debug mode
    warn: (...args) => {
        if (DEBUG_MODE) {
            console.warn(...args);
        }
    }
};
