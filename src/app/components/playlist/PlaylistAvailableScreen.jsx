"use client";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { loadLocalPlaylistData } from '@/utils/playlistStorage';
import { initializeInternetMonitor, cleanupInternetMonitor } from '@/utils/internetMonitor';

export default function PlaylistAvailableScreen({ playlistId, timestamp, onSettingsRequest }) {
    const [playlistData, setPlaylistData] = useState(null);
    const [currentItemIndex, setCurrentItemIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [lastRightClickTime, setLastRightClickTime] = useState(0);

    // Refs to control video elements directly
    const videoRefs = useRef({});

    // Listen for main process requests to release file handles (so files can be deleted)
    useEffect(() => {
        if (typeof window === 'undefined' || !window.electron || !window.electron.onReleaseFileRequest) return;

        const cleanup = window.electron.onReleaseFileRequest(async (filePath) => {
            try {
                const baseName = filePath.split(/\\|\//).pop();
                Object.values(videoRefs.current).forEach((v) => {
                    try {
                        if (!v) return;
                        const src = v.currentSrc || v.src || '';
                        if (!src) return;
                        if (src.includes(filePath) || (baseName && src.includes(baseName))) {
                            // Stop and release the media element
                            try { v.pause(); } catch (e) { }
                            try { v.removeAttribute && v.removeAttribute('src'); } catch (e) { }
                            try { v.load && v.load(); } catch (e) { }
                        }
                    } catch (err) {
                        // ignore per-element errors
                    }
                });
            } catch (err) {
                // swallow errors — this is best-effort
            }
        });

        return cleanup;
    }, []);

    // Stable timestamp for cache busting
    const cacheBuster = useMemo(() => Date.now(), []);

    useEffect(() => {
        const loadData = async () => {
            try {
                let content = null;
                let attempts = 0;
                while (!content && attempts < 5) {
                    content = await loadLocalPlaylistData();
                    if (!content) {
                        await new Promise(resolve => setTimeout(resolve, 1000));
                        attempts++;
                    }
                }

                console.log('[PlaylistScreen] Loaded local content:', content);

                if (content && content.playlist && content.playlist.length > 0) {
                    content.playlist.sort((a, b) => (a.priority_order || 0) - (b.priority_order || 0));
                    setPlaylistData(content);
                } else {
                    setError('No playlist items found or download pending...');
                }
            } catch (err) {
                console.error('[PlaylistScreen] Error loading data:', err);
                setError('Failed to load playlist data');
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [playlistId, timestamp]);

    // Listen for incremental playlist updates (as files download in background)
    useEffect(() => {
        if (!window.electron?.onPlaylistUpdatedIncremental) return;

        const cleanup = window.electron.onPlaylistUpdatedIncremental(async () => {
            console.log('[Playlist] Incremental update received, reloading...');
            try {
                const content = await loadLocalPlaylistData();
                if (content?.playlist?.length > 0) {
                    content.playlist.sort((a, b) => (a.priority_order || 0) - (b.priority_order || 0));
                    setPlaylistData(content);
                    console.log(`[Playlist] Reloaded: ${content.playlist.length} items now available`);
                }
            } catch (err) {
                console.error('[Playlist] Error reloading incremental update:', err);
            }
        });

        return cleanup;
    }, []);

    // Monitor internet connectivity and auto-download missing files when online
    useEffect(() => {
        if (typeof window === 'undefined' || !window.electron?.checkMissingFiles) return;

        const handleInternetRestored = async () => {
            console.log('[Playlist] Internet restored, checking for missing files...');
            try {
                const result = await window.electron.checkMissingFiles();
                if (result.success && result.count > 0) {
                    console.log(`[Playlist] Started download of ${result.count} missing files`);
                } else if (result.success) {
                    console.log('[Playlist] All files present');
                }
            } catch (err) {
                console.error('[Playlist] Error checking missing files:', err);
            }
        };

        initializeInternetMonitor(handleInternetRestored);

        return () => {
            cleanupInternetMonitor();
        };
    }, []);

    // Effect to handle Play/Pause and Resetting of videos when index changes
    useEffect(() => {
        if (!playlistData || !playlistData.playlist) return;

        const items = playlistData.playlist;

        // Safety check: Reset index if out of bounds (playlist changed)
        if (currentItemIndex >= items.length) {
            console.log('[PlaylistScreen] Index out of bounds, resetting to 0');
            setCurrentItemIndex(0);
            return;
        }

        const currentItem = items[currentItemIndex];
        if (!currentItem) return; // Extra safety check

        const nextIndex = (currentItemIndex + 1) % items.length;

        // 1. Handle Current Item
        if (currentItem.type === 'video') {
            const videoEl = videoRefs.current[currentItemIndex];
            if (videoEl) {
                console.log(`[PlaylistScreen] Playing current video ${currentItemIndex}: ${currentItem.name}`);
                videoEl.currentTime = 0; // Restart
                videoEl.muted = false;   // Ensure sound is on (if desired)
                const playPromise = videoEl.play();
                if (playPromise !== undefined) {
                    playPromise.catch(error => {
                        // Ignore interruption errors which happen when navigating away or changing src
                        if (error.name === 'AbortError' || error.message.includes('interrupted')) {
                            console.log('[PlaylistScreen] Play interrupted (expected during navigation/updates)');
                        } else {
                            console.error("Video play failed:", error);
                        }
                    });
                }
            }
        }

        // 2. Handle Next Item (Preload)
        const nextItem = items[nextIndex];
        if (nextItem && nextItem.type === 'video') {
            const nextVideoEl = videoRefs.current[nextIndex];
            if (nextVideoEl) {
                console.log(`[PlaylistScreen] Preloading next video ${nextIndex}: ${nextItem.name}`);
                nextVideoEl.load(); // Force load
                nextVideoEl.pause(); // Ensure it doesn't play yet
                nextVideoEl.muted = true; // Mute while preloading
            }
        }

    }, [currentItemIndex, playlistData]);

    // Save current playing file name to information
    useEffect(() => {
        if (!playlistData || !playlistData.playlist || playlistData.playlist.length === 0) return;

        const currentItem = playlistData.playlist[currentItemIndex];
        if (currentItem && currentItem.name && window.electron && window.electron.saveCurrentPlaylistFile) {
            window.electron.saveCurrentPlaylistFile(currentItem.name);
        }
    }, [currentItemIndex, playlistData]);

    // Timer Logic for Duration
    useEffect(() => {
        if (!playlistData || !playlistData.playlist || playlistData.playlist.length === 0) return;

        const items = playlistData.playlist;

        // Safety check for index bounds
        if (currentItemIndex >= items.length) return;

        const currentItem = items[currentItemIndex];
        if (!currentItem) return; // Safety check

        const duration = parseInt(currentItem.duration, 10);

        // If duration is set, use it for ALL types
        if (duration && duration > 0) {
            console.log(`[PlaylistScreen] Timer set for ${duration}s`);
            const timer = setTimeout(() => {
                advanceItem();
            }, duration * 1000);
            return () => clearTimeout(timer);
        }

        // Fallback for non-videos (default 10s)
        if (currentItem.type !== 'video') {
            const timer = setTimeout(() => {
                advanceItem();
            }, 10000);
            return () => clearTimeout(timer);
        }

        // For videos with NO duration, we wait for onEnded event (handled in render)
    }, [currentItemIndex, playlistData]);

    const handleMediaError = (e, item) => {
        console.warn(`[Playlist] Error loading media: ${item.name} - skipping silently`);
        // Skip immediately without any delay or UI indication
        advanceItem();
    };

    const isAdvancingRef = useRef(false);

    const advanceItem = () => {
        if (!playlistData || !playlistData.playlist) return;

        // Prevent overlapping advances
        if (isAdvancingRef.current) {
            console.log('[Playlist] Already advancing, skipping duplicate call');
            return;
        }

        isAdvancingRef.current = true;
        setCurrentItemIndex((prev) => (prev + 1) % playlistData.playlist.length);

        // Reset lock after React has processed the state change
        setTimeout(() => {
            isAdvancingRef.current = false;
        }, 50);
    };

    const handleContextMenu = (e) => {
        e.preventDefault();
        const isTopRight = e.clientX > window.innerWidth - 300 && e.clientY < 300;
        if (isTopRight) {
            const currentTime = new Date().getTime();
            if (currentTime - lastRightClickTime < 500) {
                if (onSettingsRequest) onSettingsRequest();
                setLastRightClickTime(0);
            } else {
                setLastRightClickTime(currentTime);
            }
        }
    };

    if (loading) return <div className="min-h-screen bg-black flex items-center justify-center text-white text-2xl">Loading...</div>;
    if (error) return <div className="min-h-screen bg-black flex items-center justify-center text-red-500 text-2xl">{error}</div>;
    if (!playlistData) return <div className="min-h-screen bg-black flex items-center justify-center text-white text-2xl">Empty</div>;

    const width = playlistData.playlist_width || 1920;
    const height = playlistData.playlist_height || 1080;
    const nextItemIndex = (currentItemIndex + 1) % playlistData.playlist.length;

    const getFileUrl = (item) => {
        if (item.localPath) {
            // Use the raw path directly - browser can handle Windows paths
            // Just convert backslashes to forward slashes for file:// URL
            const normalizedPath = item.localPath.replace(/\\/g, '/');
            // For Windows, format: file:///D:/path/to/file
            return `file:///${normalizedPath}`;
        }
        return item.url;
    };
    let currentItem = playlistData.playlist[currentItemIndex];
    return (
        <div className={`min-h-screen w-full h-full flex items-center justify-center overflow-hidden ${currentItem?.type === 'webpage' || currentItem?.type === 'weburl' ? 'bg-white' : 'bg-black'
            }`} onContextMenu={handleContextMenu}>
            <div style={{ width: '100%', height: '100%', maxWidth: `${width}px`, maxHeight: `${height}px`, aspectRatio: `${width}/${height}`, position: 'relative' }}>

                {/* 
                    DECK ARCHITECTURE:
                    Render ALL items that are either Current or Next.
                    Use stable keys (index) so React doesn't remount them when they switch roles.
                */}
                {playlistData.playlist.map((item, index) => {
                    const isCurrent = index === currentItemIndex;
                    const isNext = index === nextItemIndex;

                    // Optimization: Only render Current and Next items. 
                    // Unmount others to save resources, but keep the DOM node for the transition.
                    if (!isCurrent && !isNext) return null;

                    const itemSrc = getFileUrl(item);

                    return (
                        <div
                            key={index}
                            className={`absolute inset-0 w-full h-full transition-opacity duration-0 ${isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`}
                        >
                            {item.type === 'image' && (
                                <img
                                    src={itemSrc}
                                    alt={item.name}
                                    className="w-full h-full object-contain"
                                    onLoad={() => console.log(`[Playlist] ✓ Image loaded: ${item.name}`)}
                                    onError={(e) => {
                                        console.error(`[Playlist] ✗ Image failed: ${item.name}, type: ${item.name.split('.').pop()}, src: ${itemSrc}`);
                                        handleMediaError(e, item);
                                    }}
                                />
                            )}

                            {item.type === 'video' && (
                                <video
                                    ref={el => videoRefs.current[index] = el}
                                    src={itemSrc}
                                    className="w-full h-full object-contain"
                                    preload="auto"
                                    muted={!isCurrent} // Mute if not current
                                    onEnded={() => {
                                        // Only advance if this is the current video AND no duration override is set
                                        if (isCurrent && !parseInt(item.duration, 10)) {
                                            console.log('[PlaylistScreen] Video ended naturally');
                                            advanceItem();
                                        }
                                    }}
                                    onError={(e) => {
                                        console.error(`[Playlist] ✗ Video failed: ${item.name}, src: ${itemSrc}`);
                                        handleMediaError(e, item);
                                    }}
                                />
                            )}

                            {(item.type === 'webpage' || item.type === 'weburl') && (
                                <iframe
                                    src={item.url}
                                    className="w-full h-full border-0"
                                    title={item.name}
                                    sandbox="allow-scripts allow-same-origin allow-presentation"
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
