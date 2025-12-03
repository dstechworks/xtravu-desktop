let cachedDeviceId = null;

export const getDeviceId = async () => {
    if (cachedDeviceId) {
        return cachedDeviceId;
    }

    // PRIORITY 1: Check Electron file first
    if (typeof window !== 'undefined' && window.electron?.readDeviceIdFile) {
        const fileId = await window.electron.readDeviceIdFile();
        if (fileId) {
            cachedDeviceId = fileId;
            return fileId;
        }
    }

    // PRIORITY 2: Get machine ID from Electron
    if (typeof window !== 'undefined' && window.electron?.getDeviceId) {
        const machineId = await window.electron.getDeviceId();
        if (machineId) {
            // Save to file for future use
            await window.electron.saveDeviceId(machineId);
            cachedDeviceId = machineId;
            return machineId;
        }
    }

    // PRIORITY 3: Generate new UUID as last resort (development/browser only)
    const newId = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;

    // Try to save to Electron file if available
    if (typeof window !== 'undefined' && window.electron?.saveDeviceId) {
        await window.electron.saveDeviceId(newId);
    }

    cachedDeviceId = newId;
    return newId;
};
