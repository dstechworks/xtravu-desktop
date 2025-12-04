import React from 'react';
import path from '@/utils/path';

const WelcomeScreen = ({ onSettingsClick }) => {
    const xtravLogo = path.xtravuLogo;

    return (
        <div className="p-10 min-h-screen bg-background flex flex-col p-8">
            {/* Logo Section */}
            <div className="flex justify-start">
                <img src={xtravLogo} alt="Xtravu Logo" className="w-[217px]" />
            </div>

            {/* Main Content */}
            <div className="flex-grow flex flex-col items-start justify-center text-center -mt-16">
                <h1 className="text-5xl text-text-primary mb-4 font-bold text-left">
                    Let&apos;s add some awesome content here
                </h1>
                <p className="text-text-primary text-2xl mb-8 font-semibold text-left">
                    Go to Dashboard&gt;&gt; Manage Playlist to add content to display here
                </p>

                <button
                    onClick={() => onSettingsClick(false)}
                    className="flex items-center gap-2 bg-button-states text-[22px] w-[200px] text-white px-6 py-3 hover:bg-button-pressed hover:scale-x-105 transition-all"
                    style={{ borderRadius: 'var(--radius-lg)' }}
                >
                    <img src={path.settings} alt="Back" className="h-5 w-5" />
                    Settings
                </button>


            </div>
        </div>
    );
};

export default WelcomeScreen;
