"use client";
import React from 'react';

const NoPlaylistScreen = () => {
    return (
        <div className="min-h-screen bg-neutral-background flex flex-col items-center justify-center p-8">
            <div className="text-center">
                <h1 className="text-3xl font-bold text-primary-500 mb-4">
                    Device Paired Successfully
                </h1>
                <p className="text-text-primary text-2xl">
                    No playlist available now
                </p>
                <p className="text-text-secondary mt-4">
                    Waiting for playlist assignment from dashboard...
                </p>
            </div>
        </div>
    );
};

export default NoPlaylistScreen;
