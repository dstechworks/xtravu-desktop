"use client";
import React, { useState, useEffect, useRef } from 'react';
import SplashScreen from "./components/splash/SplashScreen";
import WelcomeScreen from "./components/welcome/WelcomeScreen";
import SettingsScreen from "./components/settings/SettingsScreen";
import NoPlaylistScreen from "./components/noplaylist/NoPlaylistScreen";
import PlaylistAvailableScreen from "./components/playlist/PlaylistAvailableScreen";
import { getDeviceId } from '@/utils/deviceId';
import { checkOTPStatus, subscribeToOTPPairing, unsubscribeFromOTPPairing, authenticateDevice, checkDeviceStatus, getSupabaseClient, fetchPlaylistData, updateDownloadStatus, subscribeToPlaylistChanges, unsubscribeFromPlaylistChanges, subscribeToScreenshotRequests, unsubscribeFromScreenshotRequests, uploadScreenshot, updateScreenshotRecord } from '@/utils/supabase';
import TelemetrySender from '@/app/components/telemetry/TelemetrySender';
import { savePlaylistContent, savePlaylistTimestamp, loadPlaylistTimestamp, saveDevicePlaylistFullData } from '@/utils/playlistStorage';

let playlistUpdateLock = false;
let playlistUpdateTimeout = null;
import NetworkStatus from "./components/NetworkStatus";
import ErrorBoundary from "./components/ErrorBoundary";

export default function Home() {
  const [view, setView] = useState('splash'); // 'splash' | 'welcome' | 'settings' | 'playlist-settings' | 'noplaylist' | 'playlist'
  const [playlistId, setPlaylistId] = useState(null);
  const [playlistTimestamp, setPlaylistTimestamp] = useState(null);
  const playlistIdRef = useRef(playlistId); // Ref to track current playlistId without triggering re-subscriptions
  const [isAuthenticated, setIsAuthenticated] = useState(false); // Track auth status for devices table monitoring

  // Keep ref in sync with state
  useEffect(() => {
    playlistIdRef.current = playlistId;
  }, [playlistId]);

  // Ref to track authentication status for stale closures
  const isAuthenticatedRef = useRef(isAuthenticated);
  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  // Helper function to handle playlist assignment (fetch & save data)
  const handlePlaylistAssignment = async (deviceId, playlistId, timestamp = null, shouldSetView = true) => {
    try {
      if (shouldSetView) {
        setView('splash');
      }

      const deviceData = await checkDeviceStatus(deviceId);
      const playlistData = await fetchPlaylistData(playlistId);

      if (deviceData && playlistData) {
        await savePlaylistContent(playlistData.playlist_content || playlistData);
        await saveDevicePlaylistFullData(playlistData);

        const tsToSave = timestamp || deviceData.playlistUpdateTimestamp;
        if (tsToSave) {
          await savePlaylistTimestamp(tsToSave);
        }

        // Save all media file names to information folder
        const playlist = playlistData.playlist || playlistData.playlist_content?.playlist || [];
        if (playlist.length > 0 && window.electron && window.electron.savePlaylistMediaFiles) {
          const mediaFiles = playlist
            .filter(item => item.type === 'video' || item.type === 'image' || item.type === 'audio')
            .map(item => item.name)
            .filter(name => name);
          if (mediaFiles.length > 0) {
            await window.electron.savePlaylistMediaFiles(mediaFiles);
          }
        }

        // Trigger media download
        if (window.electron && window.electron.downloadMedia) {
          await window.electron.downloadMedia(playlistData.playlist_content || playlistData);
        }

        if (shouldSetView) {
          setPlaylistId(playlistId);
          setPlaylistTimestamp(tsToSave);
          setView('playlist');
        }
      } else {
        console.error('[Playlist] Failed to fetch data from Supabase');
        // Do NOT switch to playlist view if data is missing. 
        // This prevents showing an empty/broken player.
        if (shouldSetView) {
          // Optionally stay on current view or show error
          console.log('[Playlist] Staying on current view due to fetch failure');
        }
      }
    } catch (error) {
      console.error('[Playlist] Assignment error:', error);
    }
  };

  // Initial status check after splash screen - OPTIMIZED FLOW
  useEffect(() => {
    const initializeApp = async () => {
      try {
        const deviceId = await getDeviceId();
        const otpStatus = await checkOTPStatus(deviceId);

        if (otpStatus?.paired && otpStatus.email && otpStatus.password) {
          const authResult = await authenticateDevice(otpStatus.email, otpStatus.password);

          if (authResult.success) {
            setIsAuthenticated(true);
            // Save pairing status as paired
            if (window.electron && window.electron.savePairingStatus) {
              await window.electron.savePairingStatus(true);
            }
            const deviceStatus = await checkDeviceStatus(deviceId);

            if (deviceStatus?.hasPlaylist) {
              const localTs = await loadPlaylistTimestamp();
              if (localTs !== deviceStatus.playlistUpdateTimestamp) {
                await handlePlaylistAssignment(deviceId, deviceStatus.playlistId, deviceStatus.playlistUpdateTimestamp);
              } else {
                setPlaylistId(deviceStatus.playlistId);
                setPlaylistTimestamp(deviceStatus.playlistUpdateTimestamp);
                setView('playlist');
              }
            } else {
              setView('noplaylist');
            }
          } else {
            console.error('[App] Authentication failed:', authResult.error);
            setView('welcome');
          }
        } else {
          setView('welcome');
        }
      } catch (error) {
        console.error('[App] Initialization error:', error);
        setView('welcome');
      }
    };

    initializeApp();
  }, []);

  // Setup download status listener
  useEffect(() => {
    if (!window.electron || !window.electron.onDownloadStatusUpdate) return;

    // Helper: send status to Supabase with retries
    const sendStatusWithRetry = async (deviceId, status, attempts = 3, delayMs = 1000) => {
      for (let i = 0; i < attempts; i++) {
        try {
          const result = await updateDownloadStatus(deviceId, status);
          if (result && result.success) {
            console.log('[Download Status] Status updated in Supabase:', status);
            return { success: true };
          }
          console.warn(`[Download Status] Attempt ${i + 1} failed:`, result && result.error);
        } catch (err) {
          console.warn(`[Download Status] Attempt ${i + 1} exception:`, err && err.message);
        }

        // wait before retrying
        await new Promise((res) => setTimeout(res, delayMs));
      }
      return { success: false, error: 'Max retries reached' };
    };

    const cleanup = window.electron.onDownloadStatusUpdate(async (status) => {
      try {
        // Save status locally
        await window.electron.updateDownloadStatus(status);

        // Update Supabase devices table (with retries)
        const deviceId = await getDeviceId();
        if (status === window.__lastStatusSent) return;
        window.__lastStatusSent = status;

        const result = await sendStatusWithRetry(deviceId, status, 3, 1200);

        if (!result.success) {
          console.error('[Download Status] Failed to update Supabase after retries:', result.error);
        }
      } catch (error) {
        console.error('[Download Status] Error:', error);
      }
    });

    return () => {
      if (cleanup) cleanup();
    };
  }, []);

  // Setup realtime subscription to watch for OTP pairing changes (globally)
  useEffect(() => {
    let currentDeviceId = null;

    const setupSubscription = async () => {
      currentDeviceId = await getDeviceId();
      console.log('[page.js] Setting up OTP realtime subscription for device_id:', currentDeviceId);

      subscribeToOTPPairing(currentDeviceId, async (otpStatus) => {
        console.log('[page.js] OTP pairing status changed:', otpStatus);
        console.log('[page.js] Current Auth State (Ref):', isAuthenticatedRef.current);

        // Handle PAIRING (is_pair = true)
        if (otpStatus.paired && otpStatus.email && otpStatus.password) {
          console.log('[page.js] Credentials received! Authenticating...');

          // Authenticate with credentials from OTP table
          const authResult = await authenticateDevice(otpStatus.email, otpStatus.password);
          console.log('[page.js] Realtime auth result:', { success: authResult.success });

          if (authResult.success) {
            console.log('[page.js] Authenticated! Checking devices table for playlist...');
            setIsAuthenticated(true); // Enable devices table monitoring

            // Check devices table for playlist (requires authentication)
            const deviceStatus = await checkDeviceStatus(currentDeviceId);
            console.log('[page.js] Device status after auth:', deviceStatus);

            if (deviceStatus?.hasPlaylist) {
              console.log('[page.js] Has playlist, downloading data...');
              await handlePlaylistAssignment(currentDeviceId, deviceStatus.playlistId, deviceStatus.playlistUpdateTimestamp);
            } else {
              console.log('[page.js] No playlist, navigating to noplaylist screen');
              setView('noplaylist');
            }
          } else {
            console.error('[page.js] Realtime authentication failed:', authResult.error);
          }
        }
        // Handle UNPAIRING (is_pair = false)
        // Only unpair if we were previously authenticated/paired
        else if (otpStatus.paired === false) {
          console.log('[page.js] Unpair event received. Auth check:', isAuthenticatedRef.current);

          if (isAuthenticatedRef.current) {
            console.log('[page.js] Device unpaired! Signing out and returning to welcome...');

            // Save pairing status as unpaired
            if (window.electron && window.electron.savePairingStatus) {
              await window.electron.savePairingStatus(false);
            }

            // Clear all media content and playlist data
            if (window.electron && window.electron.clearMediaContent) {
              await window.electron.clearMediaContent();
            }

            // Sign out current session
            const client = getSupabaseClient();
            if (client) {
              await client.auth.signOut();
              console.log('[page.js] User signed out');
            }

            // Navigate back to welcome screen for re-pairing
            setPlaylistId(null);
            setPlaylistTimestamp(null);
            setView('welcome');
            setIsAuthenticated(false);
          } else {
            console.log('[page.js] Ignoring unpair event because not authenticated (likely initial OTP generation)');
          }
        }
      });
    };

    setupSubscription();

    return () => {
      if (currentDeviceId) {
        unsubscribeFromOTPPairing(currentDeviceId);
      }
    };
  }, []);

  // Setup devices table monitoring for playlist changes (only after authentication)
  useEffect(() => {
    if (!isAuthenticated) {
      console.log('[page.js] Not authenticated yet, skipping playlist monitoring');
      return;
    }

    let currentDeviceId = null;

    const setupPlaylistMonitoring = async () => {
      currentDeviceId = await getDeviceId();
      console.log('[page.js] Setting up playlist monitoring for device_id:', currentDeviceId);

      subscribeToPlaylistChanges(currentDeviceId, async (playlistStatus) => {
        // Safety check: if we are no longer authenticated (e.g. unpaired), ignore this update
        if (!isAuthenticatedRef.current) {
          console.log('[page.js] Ignoring playlist update because not authenticated');
          return;
        }

        console.log('[page.js] Playlist status changed:', playlistStatus);

        // Prevent spam / infinite loops
        if (playlistUpdateLock) {
          console.log("[Playlist] Update locked — skipping duplicate");
          return;
        }

        playlistUpdateLock = true;
        clearTimeout(playlistUpdateTimeout);

        // Release lock after 2 seconds
        playlistUpdateTimeout = setTimeout(() => {
          playlistUpdateLock = false;
        }, 2000);

        console.log('[page.js] Playlist status changed:', playlistStatus);

        if (playlistStatus.hasPlaylist) {
          // Check if playlist ID changed OR timestamp changed
          const localTs = await loadPlaylistTimestamp();

          if (playlistStatus.playlistId !== playlistIdRef.current) {
            console.log('[page.js] Playlist assigned/changed! Fetching data...');
            // Removed clearMediaContent to prevent race conditions. downloadMedia handles cleanup.

            await handlePlaylistAssignment(currentDeviceId, playlistStatus.playlistId, playlistStatus.playlistUpdateTimestamp);
          } else if (playlistStatus.playlistUpdateTimestamp !== localTs) {
            console.log(`[page.js] Playlist content updated (Timestamp: ${playlistStatus.playlistUpdateTimestamp})! Syncing...`);
            // Don't set view immediately, just update data
            await handlePlaylistAssignment(currentDeviceId, playlistStatus.playlistId, playlistStatus.playlistUpdateTimestamp, false);

            // Update timestamp state to trigger component refresh
            setPlaylistTimestamp(playlistStatus.playlistUpdateTimestamp);
            setPlaylistId(playlistStatus.playlistId);
          }
        } else {
          console.log('[page.js] Playlist removed! Navigating to noplaylist screen');

          // Clear media
          if (!window.__clearingMedia) {
            window.__clearingMedia = true;

            await window.electron.clearMediaContent();

            setTimeout(() => {
              window.__clearingMedia = false;
            }, 2000);
          }


          setPlaylistId(null);
          setView('noplaylist');
        }
      });
    };

    setupPlaylistMonitoring();

    return () => {
      if (currentDeviceId) {
        unsubscribeFromPlaylistChanges(currentDeviceId);
      }
    };
  }, [isAuthenticated]); // Removed playlistId dependency to avoid unnecessary re-subscriptions

  // Setup screenshot monitoring (only after authentication)
  useEffect(() => {
    if (!isAuthenticated) return;

    let currentDeviceId = null;

    const setupScreenshotMonitoring = async () => {
      currentDeviceId = await getDeviceId();
      console.log('[page.js] Setting up screenshot monitoring for:', currentDeviceId);

      subscribeToScreenshotRequests(currentDeviceId, async (record) => {
        console.log('[page.js] Screenshot request received:', record);

        if (record.action === 'Capture' || record.action === 'CAPTURE') {
          try {
            // 1. Capture Screenshot via Electron
            if (window.electron && window.electron.captureScreenshot) {
              const result = await window.electron.captureScreenshot();

              if (result.success && result.dataUrl) {
                console.log('[page.js] Screenshot captured successfully');

                // 2. Upload to Supabase
                const uploadResult = await uploadScreenshot(currentDeviceId, record.organisation_id, result.dataUrl);

                if (uploadResult.success) {
                  console.log('[page.js] Screenshot uploaded:', uploadResult.url);

                  // 3. Update Record
                  await updateScreenshotRecord(currentDeviceId, uploadResult.url);
                  console.log('[page.js] Screenshot record updated');
                } else {
                  console.error('[page.js] Upload failed:', uploadResult.error);
                }
              } else {
                console.error('[page.js] Capture failed:', result.error);
              }
            } else {
              console.warn('[page.js] window.electron.captureScreenshot is not available');
            }
          } catch (err) {
            console.error('[page.js] Error processing screenshot request:', err);
          }
        }
      });
    };

    setupScreenshotMonitoring();

    return () => {
      if (currentDeviceId) {
        unsubscribeFromScreenshotRequests(currentDeviceId);
      }
    };
  }, [isAuthenticated]);


  const handlePaired = (status) => {
    console.log('[page.js] handlePaired called with status:', status);
    if (status.hasPlaylist) {
      console.log('[page.js] Navigating to playlist screen with ID:', status.playlistId);
      setPlaylistId(status.playlistId);
      setPlaylistTimestamp(status.playlistUpdateTimestamp);
      setView('playlist');
    } else {
      console.log('[page.js] Navigating to noplaylist screen (no playlist assigned)');
      setView('noplaylist');
    }
  };

  const handleSettingsClick = (fromPlaylist = false) => {
    if (fromPlaylist) {
      setView('playlist-settings');
    } else {
      setView('settings');
    }
    console.log("Settings clicked, fromPlaylist:", fromPlaylist);
  };

  const handleBackClick = () => {
    // If coming from playlist-settings, go back to playlist
    if (view === 'playlist-settings') {
      setView('playlist');
    } else {
      setView('welcome');
    }
  };



  // Render the selected view and always mount TelemetrySender once per session
  const renderView = () => {
    console.log("renderView", view)
    if (view === 'splash') return <SplashScreen />;
    if (view === 'settings') return <SettingsScreen onBackClick={handleBackClick} onPaired={handlePaired} isPairedView={false} />;
    if (view === 'playlist-settings') return <SettingsScreen onBackClick={handleBackClick} onPaired={handlePaired} isPairedView={true} />;
    if (view === 'noplaylist') return <NoPlaylistScreen />;
    if (view === 'playlist') return <PlaylistAvailableScreen playlistId={playlistId} timestamp={playlistTimestamp} onSettingsRequest={() => handleSettingsClick(true)} />;
    return <WelcomeScreen onSettingsClick={handleSettingsClick} />;
  };

  return (
    <>
      <NetworkStatus shouldIgnore={view === 'playlist'} />
      <ErrorBoundary>
        <TelemetrySender isAuthenticated={isAuthenticated} />
        {renderView()}
      </ErrorBoundary>
    </>
  );
}
