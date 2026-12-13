<div align="center">
  <img src="docs/vibe-icon.png" width="84" height="84" alt="Vibe macOS App Icon" />
  <h1>VYBE Music</h1>
  <p>A clean-room <strong>macOS desktop music player</strong> built from scratch for personal and educational API exploration — featuring a <strong>Pure Graphite Liquid Glass</strong> interface, a subtle animated album-art atmosphere, <strong>3D Cover Flow</strong> queue browsing, <strong>Synced Lyrics</strong>, <strong>1080p Cinema Video</strong>, and one-tap <strong>Saved Moments</strong> section looping.</p>
  <p><strong>Download for macOS (Apple Silicon <code>arm64</code>):</strong> <a href="https://github.com/TheLegend96/vibe/releases/latest"><strong><code>Vibe-2.8.0-arm64.dmg</code></strong></a> · <a href="https://github.com/TheLegend96/vibe/releases">All releases</a></p>
</div>

---

## Visual Tour

> *Note: GitHub README Markdown disables client-side JavaScript carousels, so the reel below auto-cycles through every screen at a glance, followed by full-resolution views below.*

<p align="center">
  <img src="docs/screenshots/vibe-tour.gif" alt="Vibe macOS v2.7.0 walkthrough reel across Now Playing, 3D Cover Flow, Lyrics, Video, Home, Explore, Library, and Settings" width="920" />
</p>

### Inside Now Playing

| Living Album Atmosphere & Vinyl Sleeve | 3D Cover Flow Up Next |
| --- | --- |
| ![Now Playing living artwork backdrop and vinyl sleeve](docs/screenshots/now-playing-cover.png) | ![3D Cover Flow Up Next with searchable slide-out queue](docs/screenshots/now-playing-coverflow.png) |
| *Three-layer GPU artwork backdrop drifts calmly while playing and settles on pause.* | *Scroll or drag horizontally through queued vinyls, with a slide-out search list (`Find in`).* |

| Synced Full-Screen Lyrics | 1080p Center-Stage Cinema Video |
| --- | --- |
| ![Synced BetterLyrics scrolling over animated album art](docs/screenshots/now-playing-lyrics.png) | ![Full-bleed widescreen music video theater with Fit and Fill controls](docs/screenshots/now-playing-video.png) |
| *Large synced typography highlights the current line while past lines fade cleanly back.* | *Switch seamlessly between Audio and Video (`1080p`), toggle `Fit` or full-bleed `Fill`, and hover for auto-hiding controls.* |

### Browsing, Discovery & Settings

| Personalized Home & Quick Picks | Moods & Genres Artwork Grid |
| --- | --- |
| ![Home discovery with Top Picks 3D glass cards and Quick picks](docs/screenshots/home-discovery.png) | ![Explore Moods and genres cards with per-category artwork](docs/screenshots/explore-moods.png) |
| *Continuous discovery rows, category filters (`Relax`, `Focus`, `Decades`), and matte 3D playlist cards.* | *Curated mood and genre rooms paired dynamically with real artwork from each shelf.* |

| Library & YouTube Playlists | Minimal Settings & In-App Updates |
| --- | --- |
| ![Library playlists and Saved moments tabs](docs/screenshots/library-view.png) | ![Settings with borderless controls, crossfade, and OTA updates](docs/screenshots/settings-studio.png) |
| *Inspect synced YouTube playlists, Liked songs, Recently played, and timestamped Saved moments.* | *Sound profiles, crossfade timing, JSON backup, hidden Advanced Equalizer/Typography controls, and 1-click updates.* |

---

## How to Use Vibe on Your Mac

### 1. Install (Apple Silicon `arm64`)
1. Download [**`Vibe-2.8.0-arm64.dmg`**](https://github.com/TheLegend96/vibe/releases/latest).
2. Open the DMG and drag **Vibe** into your **Applications** folder.
3. Since this open-source build uses ad-hoc signing instead of a paid Apple Developer ID, run this one-time Terminal command so macOS opens it cleanly:
   ```bash
   xattr -cr /Applications/Vibe.app
   ```
4. Launch **Vibe** from Spotlight (`⌘ Space`) or **Applications**.

### 2. Listen Right Away or Sync Your Library
- **Instant Playback**: Start playing immediately from **Home**, **New**, or **Search** (`⌘K`) — no account required.
- **Sync Playlists & Liked Songs (Optional)**: Click **Sign in** in the top-right pill (or **Settings → Account**), select **Continue with Google**, sign in via your default browser with read-only YouTube access (`youtube.readonly`), and return to Vibe.
- **Stay Up to Date**: Vibe checks GitHub Releases automatically (`Settings → Updates` or **Vibe → Check for Updates…**) to download and apply new releases directly in place.

<details>
<summary><strong>Keyboard Shortcuts & Quick Controls</strong></summary>

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `F` | Toggle Full-Screen Now Playing |
| `V` | Toggle Audio / Music Video mode |
| `L` | Open / Toggle Synced Lyrics |
| `B` | Save a Moment at current timestamp |
| `E` | Open 10-Band Equalizer drawer |
| `N` / `P` | Next / Previous track |
| `←` / `→` | Seek `-5s` / `+5s` |
| `⌘K` or `/` | Jump to Search |
| `⌘\` | Collapse / Expand sidebar |
| `?` | Show all shortcuts |

</details>

---

## Key Capabilities

- **Pure Graphite Liquid Glass Chrome**: Borderless hover-fill controls, translucent floating navigation pills, macOS squircle containers (`corner-shape: squircle`), and zero unnecessary strokes or badge noise.
- **Subtle Living Now Playing Backdrop**: A 3-layer GPU transform-composited backdrop (base color field, soft visible artwork silhouette, and counter-orbiting highlight wash behind subtle fluted glass) that moves while music plays, settles smoothly when paused, and honors Reduced Motion.
- **3D Apple Cover Flow Queue**: Drag or wheel-flip through queued album art while a floating right-side finder drawer lets you search long queues without shifting the centered vinyl.
- **One-Tap Saved Moments & Section Loops**: Bookmark favorite hooks from any song, jump straight to saved timestamps (`Play moments`), or loop a section continuously.
- **Self-Contained Local Engine**: Bundles Electron, the React UI, a local HTTP range-proxy audio/video server, Chromium upstream transport, 10-band WebAudio equalizer, crossfade math, and GitHub OTA updater.

---

## Development

```bash
npm install
cd packages/desktop && npm install && cd ../..

npm run typecheck
npm test
npm run desktop:dev
npm run desktop:dist
```

---

## License, Disclaimer & Credits

Released under the **MIT License** ([LICENSE](LICENSE)) strictly for **educational and personal API experimentation**.  
This clean-room codebase does not copy proprietary binaries or assets and uses publicly accessible endpoints to explore audio playback, WebAudio DSP, and responsive macOS desktop UI design. It is not affiliated with, endorsed by, or sponsored by YouTube or Google; all audio/video streams, album artwork, lyrics, and trademarks remain the property of their respective copyright holders.

Conceptual architecture and visual inspiration credit: **[BitChord](https://github.com/kushagrasinghx/BitChord)** and clean-room **Cadence**.
