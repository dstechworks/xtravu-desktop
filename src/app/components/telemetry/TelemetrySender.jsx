"use client";
import React, { useEffect, useRef } from 'react';
import { getDeviceId } from '@/utils/deviceId';
import { upsertTelemetryByDevice } from '@/utils/supabase';

// Cached location and storage - only request once per session
let cachedLocation = null;
let locationRequested = false;
let cachedStorage = null;

// Sends a telemetry row to Supabase periodically (default every 60s)
// Only starts sending if isAuthenticated is true (after pairing)
export default function TelemetrySender({ intervalMs = 60000, isAuthenticated = false }) {
    const timerRef = useRef(null);

    // Request location permission once on component mount (if authenticated)
    useEffect(() => {
        if (!isAuthenticated || locationRequested) return;

        const requestLocation = async () => {
            if (navigator.geolocation) {
                locationRequested = true;
                console.log('[TelemetrySender] Requesting location permission...');
                
                navigator.geolocation.getCurrentPosition(
                    (pos) => {
                        cachedLocation = {
                            time: Date.now(),
                            accuracy: pos.coords.accuracy,
                            latitude: pos.coords.latitude,
                            longitude: pos.coords.longitude
                        };
                        console.log('[TelemetrySender] Location permission granted and location captured:', cachedLocation);
                    },
                    (err) => {
                        console.log('[TelemetrySender] Location permission denied or unavailable:', err.code, err.message);
                        cachedLocation = null;
                    },
                    { enableHighAccuracy: false, timeout: 10000, maximumAge: Infinity }
                );
            }
        };

        // Request location immediately when authenticated
        requestLocation();
    }, [isAuthenticated]);

    // Get device storage in bytes from Electron main process
    const getDeviceStorage = async () => {
        try {
            if (window.electron && window.electron.getDiskInfo) {
                const diskInfo = await window.electron.getDiskInfo();
                if (diskInfo && typeof diskInfo.used === 'number') {
                    console.log('[TelemetrySender] Storage retrieved from Electron:', diskInfo);
                    return diskInfo.used; // Return used storage in bytes
                }
            }
        } catch (err) {
            console.warn('[TelemetrySender] Failed to get disk info:', err && err.message);
        }
        return null;
    };

    const collectTelemetry = async () => {
        try {
            // Skip if not authenticated (e.g., after unpair)
            if (!isAuthenticated) {
                console.log('[TelemetrySender] Skipping telemetry - not authenticated');
                return;
            }

            const device_id = await getDeviceId();
            
            // Validate device_id before proceeding
            if (!device_id) {
                console.warn('[TelemetrySender] device_id is undefined or empty, skipping telemetry');
                return;
            }

            const last_connected = new Date().toISOString();

            // memory in GB
            const memory = typeof navigator !== 'undefined' && navigator.deviceMemory ? Number(navigator.deviceMemory) : null;

            // storage in bytes
            const storage = await getDeviceStorage();

            // screen resolution
            const screen_resolution = typeof window !== 'undefined' && window.screen ? { width: window.screen.width, height: window.screen.height } : null;
            const orientation = typeof window !== 'undefined' && (window.screen?.orientation?.type || window.orientation) ? (window.screen.orientation?.type || String(window.orientation)) : null;

            // organisation_id will be resolved from devices table by upsertTelemetryByDevice
            const row = {
                device_id,
                last_connected,
                memory,
                storage,
                location: cachedLocation || null,
                screen_resolution: screen_resolution || null,
                orientation
            };

            const res = await upsertTelemetryByDevice(row);
            if (!res.success) {
                console.error('[TelemetrySender] Failed to upsert telemetry:', res.error);
            } else {
                console.log('[TelemetrySender] Telemetry upserted successfully');
            }
        } catch (err) {
            console.error('[TelemetrySender] Exception collecting telemetry:', err && err.message);
        }
    };

    useEffect(() => {
        if (!isAuthenticated) {
            // Clear any existing interval if auth is lost
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
            return;
        }

        // Send immediately once after authentication
        collectTelemetry();

        // Set interval to send every intervalMs
        timerRef.current = setInterval(() => {
            collectTelemetry();
        }, intervalMs);

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [isAuthenticated, intervalMs]);

    return null;
}
