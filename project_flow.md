# Project Flow

## App Navigation

```mermaid
graph LR
    A[App Launch] --> B[Splash Screen]
    B --> C{Check Device Status}
    C -->|Paired + Playlist| D[Playlist Available Screen]
    C -->|Paired + No Playlist| E[No Playlist Screen]
    C -->|Not Paired| F[Welcome Screen]
    F --> G[Settings]
    G --> C
```

## Realtime Device Pairing Flow

**Components**:
- OTP generation via RPC function (`generate_device_otp`)
- Realtime Supabase subscription to `devices` table
- Device ID from machine (unique identifier)
- Playlist assignment tracking

**Flow**:
1. **Settings Screen** calls RPC function with device_id → receives OTP
2. **Display OTP** as QR code and 6-digit code
3. **User enters OTP** in dashboard web app
4. **Dashboard updates** `devices` table: sets `is_pair=true` and optionally `playlist_id`
5. **Electron app** (subscribed to realtime) detects `is_pair=true`
6. **Route based on playlist_id**:
   - **null/empty** → Show "No playlist available now"
   - **has value** → Show "Playlist available" with ID

```mermaid
flowchart TD
    Start[App Starts] --> Splash[Splash Screen\n3 seconds]
    Splash --> CheckStatus{Check Device Status}
    
    CheckStatus -->|Not Paired| Welcome[Welcome Screen]
    CheckStatus -->|Paired + No Playlist| NoPlaylist[No Playlist Screen]
    CheckStatus -->|Paired + Has Playlist| HasPlaylist[Playlist Available Screen]
    
    Welcome --> Settings[Settings Screen]
    Settings --> GenerateOTP[Call RPC\ngenerate_device_otp]
    GenerateOTP --> DisplayOTP[Display OTP\nQR Code + 6-digit code]
    
    DisplayOTP --> Subscribe[Subscribe to Realtime\ndevices table UPDATE]
    
    Subscribe --> WaitForPairing[Wait for Dashboard\nto enter OTP]
    WaitForPairing --> DashboardUpdate[Dashboard Updates\nis_pair = true\nplaylist_id optional]
    
    DashboardUpdate --> RealtimeDetect[Realtime Detects Change]
    RealtimeDetect --> CheckPlaylist{Has playlist_id?}
    
    CheckPlaylist -->|Yes| HasPlaylist
    CheckPlaylist -->|No| NoPlaylist
    
    NoPlaylist -.->|Dashboard assigns\nplaylist| RealtimeUpdate[Realtime Update]
    RealtimeUpdate --> HasPlaylist
```

**Key Points**:
- **Realtime subscription** watches `devices` table for `is_pair` column changes
- **No polling** - instant detection when dashboard updates the row
- **Playlist flexibility** - can assign playlist immediately or later
- Settings screen subscribes on mount, unsubscribes on unmount

## LocalStorage Usage

The app uses localStorage for **Device ID storage only**:

### Device ID Storage (`device_id`)
- **Purpose**: Persistent device identification across sessions
- **Lifetime**: Permanent (no expiration)
- **Priority Order**: 
  1. Electron file (`~/.my-electron-app/device_id.txt`)
  2. localStorage fallback
  3. Electron machine ID
  4. Generate new UUID
- **Value**: UUID from `crypto.randomUUID()` or Electron's machine ID

**Note**: Pairing codes are NO LONGER stored in localStorage - they're generated on-demand from the backend RPC function and delivered in realtime.

## Content Display (Future Implementation)

**Planned Flow**:
1. Dashboard uploads playlist content to Supabase
2. Updates `devices` table with `playlist_id`
3. Electron app detects change via realtime subscription
4. Fetches media URLs from playlist table
5. Displays content in player screen

## Tech Stack

- **Frontend**: Next.js 16 (React 19)
- **Desktop**: Electron
- **Backend**: Supabase (PostgreSQL)
- **Styling**: Tailwind CSS v4
- **Font**: Roboto (400, 600)

## Database Schema

```
devices table
├── id (uuid, auto)
├── device_id (text, unique)
├── is_pair (boolean, default false)
├── playlist_id (uuid, nullable, fk to playlists)
├── created_at (timestamp, auto)
└── updated_at (timestamp, auto)

playlists table (future)
├── id (uuid)
├── name (text)
├── media_urls (json)
└── updated_at (timestamp)
```
