import React from 'react'
import path from '@/utils/path';
const xtravLogo = path.xtravuLogo;

function SplashScreen() {
  return (
    <div className='w-screen h-screen flex items-center justify-center bg-background'>
      <img src={xtravLogo} alt="Splash Screen" />
    </div>
  )
}

export default SplashScreen