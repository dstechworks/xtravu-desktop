"use client";
import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import path from '@/utils/path';
import { getDeviceId } from '@/utils/deviceId';
import { registerDevice, checkOTPStatus } from '@/utils/supabase';

const SettingsScreen = ({ onBackClick, onPaired, isPairedView = false }) => {
    const [qrCodeUrl, setQrCodeUrl] = useState('');
    const [pairingCode, setPairingCode] = useState('');
    const [selectedMenu, setSelectedMenu] = useState('pair');
    const [otpExpiry, setOtpExpiry] = useState(null); // Track OTP expiry time
    const [timeRemaining, setTimeRemaining] = useState(null); // Seconds remaining
    const otpFetchedRef = useRef(false); // Prevent double-fetch in React StrictMode
    const [autoRedirectTime, setAutoRedirectTime] = useState(10); // 10-second countdown

    // Placeholder device info (will be fetched from new Supabase table later)
    const [deviceInfo] = useState({
        deviceName: 'Checking Display',
        deviceId: '0da98b2-bd03-4f32-988f-3fc64cd0b643',
        status: 'Online',
        playlistName: 'Thought Of The Day',
        lastUpdated: '6 Oct, 2025; 12:15 PM',
        registeredBy: 'Karamveer',
        company: 'DS Techworks Solutions'
    });

    // Fetch OTP from RPC and update UI
    const fetchAndDisplayOTP = async () => {
        try {
            const deviceId = await getDeviceId();
            const response = await registerDevice(deviceId);

            if (response && response.otp) {
                const otpCode = response.otp.toString();
                setPairingCode(otpCode);

                // Get ACTUAL expiry time from database
                const otpStatus = await checkOTPStatus(deviceId);

                if (otpStatus && otpStatus.otpExpiry) {
                    const expiryTime = new Date(otpStatus.otpExpiry);
                    setOtpExpiry(expiryTime);
                    console.log('[SettingsScreen] OTP:', otpCode, '| Expires:', expiryTime.toLocaleTimeString());
                } else {
                    // Fallback: assume 5 minutes if database query fails
                    const expiryTime = new Date(Date.now() + 5 * 60 * 1000);
                    setOtpExpiry(expiryTime);
                    console.warn('[SettingsScreen] Expiry not found, assuming 5 min');
                }

                // Generate QR code from OTP
                const qrUrl = await QRCode.toDataURL(otpCode, {
                    width: 192,
                    margin: 2,
                    color: {
                        dark: '#2E344B',
                        light: '#FFFFFF'
                    }
                });
                setQrCodeUrl(qrUrl);
            }
        } catch (error) {
            console.error('[SettingsScreen] OTP fetch error:', error);
        }
    };

    // Don't fetch OTP on mount - only when user selects "Pair Device"
    // This was removed to prevent unnecessary RPC calls

    // Generate OTP when user selects "Pair Device" menu (only if not already valid)
    useEffect(() => {
        if (selectedMenu === 'pair') {
            // Prevent double-fetch in React StrictMode development mode
            if (otpFetchedRef.current && pairingCode && otpExpiry && new Date() < otpExpiry) {
                return; // Already have valid OTP
            }

            // Only fetch if we don't have a valid OTP already
            if (!pairingCode || !otpExpiry || new Date() >= otpExpiry) {
                otpFetchedRef.current = true;
                setTimeout(() => {
                    fetchAndDisplayOTP();
                }, 0);
            }
        }
    }, [selectedMenu, pairingCode, otpExpiry]); // Include all dependencies

    // Countdown timer for OTP expiry
    useEffect(() => {
        if (!otpExpiry) return;

        // Set initial time remaining immediately
        const now = Date.now();
        const remaining = Math.floor((otpExpiry - now) / 1000);
        if (remaining > 0) {
            setTimeout(() => {
                setTimeRemaining(remaining);
            }, 0);
        }

        const interval = setInterval(() => {
            const now = Date.now();
            const remaining = Math.floor((otpExpiry - now) / 1000);

            if (remaining <= 0) {
                console.log('[SettingsScreen] OTP expired, regenerating...');
                setTimeRemaining(0);
                clearInterval(interval);
                otpFetchedRef.current = false; // Allow new fetch
                fetchAndDisplayOTP();
            } else {
                setTimeRemaining(remaining);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [otpExpiry]);

    // Note: Initial pairing status check is handled by page.js during app initialization.
    // This component should only focus on displaying settings and generating new OTP when needed.

    // Auto-redirect timer for paired view (10 seconds)
    useEffect(() => {
        if (!isPairedView) return;

        const interval = setInterval(() => {
            setAutoRedirectTime((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);
                    if (onBackClick) onBackClick();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [isPairedView, onBackClick]);

    const renderLeftContent = () => {
        // If paired view, show device info instead of pairing options
        if (isPairedView && selectedMenu === 'pair') {
            return (
                <div className="flex flex-col space-y-4 text-text-primary">
                    <div className="flex items-start justify-between text-xl text-left">
                        <span className="w-48 font-medium w-1/2">Device Name :</span>
                        <span className="text-text-secondary w-1/2">{deviceInfo.deviceName}</span>
                    </div>
                    <div className="flex items-start justify-between text-xl text-left">
                        <span className="w-48 font-medium w-1/2">Device ID :</span>
                        <span className="text-text-secondary w-1/2">{deviceInfo.deviceId}</span>
                    </div>
                    <div className="flex items-start justify-between text-xl text-left">
                        <span className="w-48 font-medium w-1/2">Status :</span>
                        <span className="text-text-secondary w-1/2">{deviceInfo.status}</span>
                    </div>
                    <div className="flex items-start justify-between text-xl text-left">
                        <span className="w-48 font-medium w-1/2">Playlist Name :</span>
                        <span className="text-text-secondary w-1/2">{deviceInfo.playlistName}</span>
                    </div>
                    <div className="flex items-start justify-between text-xl text-left">
                        <span className="w-48 font-medium w-1/2">Last Updated On :</span>
                        <span className="text-text-secondary w-1/2">{deviceInfo.lastUpdated}</span>
                    </div>
                    <div className="flex items-start justify-between text-xl text-left">
                        <span className="w-48 font-medium w-1/2">Registered By :</span>
                        <span className="text-text-secondary w-1/2">{deviceInfo.registeredBy}</span>
                    </div>
                    <div className="flex items-start justify-between text-xl text-left">
                        <span className="w-48 font-medium w-1/2">Company :</span>
                        <span className="text-text-secondary w-1/2">{deviceInfo.company}</span>
                    </div>
                </div>
            );
        }

        switch (selectedMenu) {
            case 'pair':
                return (
                    <>
                        <div className="bg-background p-1 shadow-sm mb-6" style={{ borderRadius: 'var(--radius-lg)' }}>
                            {qrCodeUrl ? (
                                <img src={qrCodeUrl} alt="QR Code" className="w-50 h-50" />
                            ) : (
                                <div className="w-50 h-50 bg-gray-200 flex items-center justify-center" style={{ borderRadius: 'var(--radius-lg)' }}>
                                    <div className="animate-pulse text-text-primary">Loading...</div>
                                </div>
                            )}
                        </div>

                        <p className="text-text-primary text-2xl mb-4">Scan QR to pair device</p>

                        <div className="w-full max-w-[600px] mb-4">
                            <img src={path.or} alt="OR" />
                        </div>

                        <p className="text-text-primary  mb-4 text-center text-2xl">Enter this code into your dashboard</p>

                        <div className="bg-text-primary text-background text-5xl font-mono py-4 px-12 tracking-[0.5em] text-center" style={{ borderRadius: 'var(--radius-lg)' }}>
                            {pairingCode || '------'}
                        </div>

                        {/* OTP Expiry Countdown */}
                        <p
                            className={`mt-3 text-md ${timeRemaining < 120 ? "text-red-500" : "text-text-primary text-lg"
                                }`}
                        >
                            Expires in{" "}
                            {Math.floor((timeRemaining || 0) / 60)
                                .toString()
                                .padStart(2, "0")}
                            :
                            {((timeRemaining || 0) % 60).toString().padStart(2, "0")}
                        </p>

                    </>
                );

            case 'password':
                return (
                    <div className="flex flex-col items-center justify-between h-full max-h-[350px]">
                        <img
                            src={path.passwordImg}
                            alt="Change Password"
                            className="w-64 h-64 mb-6"
                        />
                        <p className="text-text-primary text-2xl text-center">Let&apos;s make this thing secure</p>
                    </div>
                );

            case 'autolaunch':
                return (
                    <div className="flex flex-col items-center justify-between h-full max-h-[350px]">
                        <img
                            src={path.autolaunchImg}
                            alt="Autolaunch"
                            className="w-64 h-64 mb-6"
                        />
                        <p className="text-text-primary text-2xl text-center">Turning Auto-launch on will launch the app automatically after start-up</p>
                    </div>
                );

            case 'progressbar':
                return (
                    <div className="flex flex-col items-center justify-between h-full max-h-[350px]">
                        <img
                            src={path.progressBarImg}
                            alt="Progress Bar"
                            className="w-64 h-64 mb-6"
                        />
                        <p className="text-text-primary text-2xl text-center">Add progress bar to indicate any downloading</p>
                    </div>
                );

            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen bg-neutral-background p-8 flex flex-col">
            <div className="flex justify-between items-center mb-12">
                <h1 className="text-3xl font-bold text-primary-500">Settings</h1>
                <button
                    onClick={onBackClick}
                    className="flex items-end text-text-primary hover: transition-opacity"
                >
                    <span className="mr-2 text-text-primary text-xl">Press</span>
                    <div className="w-8 h-8 bg-primary-300 flex items-center justify-center mr-2" style={{ borderRadius: '50%' }}>
                        <img src={path.backArrow} alt="Back" className={"h-4 w-5 " + (isPairedView ? "rotate-180" : "")} />
                    </div>
                    <span className="text-xl">{isPairedView ? 'go to playlist' : 'to go back'}</span>
                    {isPairedView && (
                        <span className="ml-2 text-md w-4 text-text-secondary">({autoRedirectTime}s)</span>
                    )}
                </button>
            </div>

            <div className="flex flex-grow gap-16">
                <div className="w-1/2 flex flex-col items-center justify-center p-10 ">
                    {renderLeftContent()}
                </div>

                <div className="w-1/2 flex flex-col items-center justify-center space-y-6">

                    <button
                        onClick={() => setSelectedMenu('pair')}
                        className={`flex max-w-[390px] items-center p-4 bg-[#6673AD] text-background shadow-md w-full text-left transition-all hover:bg-[#644FF1] hover:scale-x-105 ${selectedMenu === 'pair' ? '!bg-[#644FF1] scale-x-105' : ''
                            }`}
                        style={{ borderRadius: 'var(--radius-lg)' }}
                    >
                        <img src={path.pairDevice} alt="Pair Device" className="h-6 w-6 mr-4" />
                        <span className="text-xl">{isPairedView ? 'Device Is Already Paired' : 'Pair Device'}</span>
                    </button>

                    <button
                        onClick={() => setSelectedMenu('password')}
                        className={`flex max-w-[390px] items-center p-4 bg-[#6673AD] text-background shadow-md w-full text-left transition-all hover:bg-[#644FF1] hover:scale-x-105 ${selectedMenu === 'password' ? '!bg-[#644FF1] scale-x-105' : ''
                            }`}
                        style={{ borderRadius: 'var(--radius-lg)' }}
                    >
                        <img src={path.password} alt="Password" className="h-6 w-6 mr-4" />
                        <span className="text-xl">Change Password</span>
                    </button>

                    <button
                        onClick={() => setSelectedMenu('autolaunch')}
                        className={`flex max-w-[390px] items-center p-4 bg-[#6673AD] text-background shadow-md w-full text-left transition-all hover:bg-[#644FF1] hover:scale-x-105 ${selectedMenu === 'autolaunch' ? '!bg-[#644FF1] scale-x-105' : ''
                            }`}
                        style={{ borderRadius: 'var(--radius-lg)' }}
                    >
                        <img src={path.autoLaunch} alt="Autolaunch" className="h-6 w-6 mr-4" />
                        <span className="text-xl">Autolaunch</span>
                    </button>

                    <button
                        onClick={() => setSelectedMenu('progressbar')}
                        className={`flex max-w-[390px] items-center p-4 bg-[#6673AD] text-background shadow-md w-full text-left transition-all hover:bg-[#644FF1] hover:scale-x-105 ${selectedMenu === 'progressbar' ? '!bg-[#644FF1] scale-x-105' : ''
                            }`}
                        style={{ borderRadius: 'var(--radius-lg)' }}
                    >
                        <img src={path.progressBar} alt="Progress Bar" className="h-6 w-6 mr-4" />
                        <span className="text-xl">Show Progress Bar</span>
                    </button>



                </div>
            </div>
        </div>
    );
};

export default SettingsScreen;
