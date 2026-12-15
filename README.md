<div align="center">
  <img src="docs/vibe-icon.png" width="84" height="84" alt="VYBE Music App Icon" />
  <h1>VYBE Music</h1>
  <p><strong>Desktop music player for macOS &amp; Windows</strong> — built for listeners who live for their favorite verses, chorus hooks, synced lyrics, and distraction-free listening.</p>

  <p>
    <a href="https://github.com/TheLegend96/vibe/releases/download/v2.9.0/Vibe-2.9.0-arm64.dmg"><img src="https://img.shields.io/badge/Download%20for%20macOS-v2.9.0%20(.dmg)-a78bfa?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS v2.9.0" /></a>
    &nbsp;
    <a href="https://github.com/TheLegend96/vibe/releases/download/v2.9.0/Vibe-Setup-2.9.0.exe"><img src="https://img.shields.io/badge/Download%20for%20Windows-v2.9.0%20(.exe)-f5f5f7?style=for-the-badge&logo=windows&logoColor=08080a" alt="Download for Windows v2.9.0" /></a>
  </p>

  <p>
    <a href="#install--quick-start">How to Install &amp; Use</a> ·
    <a href="#why-vybe-music">Why VYBE Music</a> ·
    <a href="#visual-tour">Screenshots</a> ·
    <a href="https://github.com/TheLegend96/vibe/releases">All Versions &amp; Releases</a>
  </p>
</div>

---

## Downloads by Platform

| Platform | Version | Installer | Architecture |
| --- | --- | --- | --- |
| **macOS** | `v2.9.0` | [**`Vibe-2.9.0-arm64.dmg`**](https://github.com/TheLegend96/vibe/releases/download/v2.9.0/Vibe-2.9.0-arm64.dmg) | Apple Silicon (`arm64`) |
| **Windows** | `v2.9.0` | [**`Vibe-Setup-2.9.0.exe`**](https://github.com/TheLegend96/vibe/releases/download/v2.9.0/Vibe-Setup-2.9.0.exe) | Windows 10 / 11 (`x64`) |

> Looking for older builds or macOS `.zip` update packages? Browse [**All Releases**](https://github.com/TheLegend96/vibe/releases).

### How to Install & Use (Read First!)

> [!IMPORTANT]
> **macOS Users — Must-Follow Step:** Because this open-source build does not use a paid Apple Developer certificate, macOS Gatekeeper will warn *"Apple could not verify Vibe.app is free of malware"*. **Do NOT click "Move to Trash".** Click **Done**, then open **System Settings → Privacy & Security → Open Anyway** (or run `xattr -cr /Applications/Vibe.app` once in Terminal).

<p align="center">
  <img src="docs/install-guide.jpg" alt="VYBE Music v2.9.0 macOS and Windows Installation Guide" width="900" />
</p>

---

## Visual Tour

> *Note: GitHub README Markdown disables client-side JavaScript carousels, so the reel below auto-cycles through every screen at a glance, followed by full-resolution views below.*

<p align="center">
  <img src="docs/screenshots/vibe-tour.gif" alt="VYBE Music walkthrough reel across Now Playing, 3D Cover Flow, Lyrics, Video, Home, Explore, Library, and Settings" width="920" />
</p>

### Inside Now Playing

| Living Album Atmosphere & Vinyl Sleeve | 3D Cover Flow Up Next |
| --- | --- |
| ![Now Playing living artwork backdrop and vinyl sleeve](docs/screenshots/now-playing-cover.png) | ![3D Cover Flow Up Next with searchable slide-out queue](docs/screenshots/now-playing-coverflow.png) |
| *Three-layer GPU artwork backdrop drifts calmly while playing and settles on pause.* | *Scroll or drag horizontally through queued vinyls, with a prominent **Search queue** drawer.* |

| Synced Lyrics & Verse Loop Selection | 1080p Center-Stage Cinema Video |
| --- | --- |
| ![Synced BetterLyrics scrolling over animated album art](docs/screenshots/now-playing-lyrics.png) | ![Full-bleed widescreen music video theater with Fit and Fill controls](docs/screenshots/now-playing-video.png) |
| *Hover any synced line and click `+` to select a verse range and save it as a looping Moment.* | *Switch seamlessly between Audio and Video (`1080p`), toggle `Fit` or `Fill`, and hover cleanly for controls.* |

### Browsing, Discovery & Settings

| Personalized Home & Quick Picks | New Music (`Worldwide · India · USA`) & Moods |
| --- | --- |
| ![Home discovery with Top Picks 3D glass cards and Quick picks](docs/screenshots/home-discovery.png) | ![Explore Moods and genres cards with per-category artwork](docs/screenshots/explore-moods.png) |
| *Continuous discovery rows, category filters (`Relax`, `Focus`, `Decades`), and matte 3D playlist cards.* | *Filter new hits across Worldwide (English), India (Mixed), or USA Top 50, plus 20 curated mood rooms.* |

| Library, Playlists & 3D Vinyl Crate | Minimal Settings & In-App Updates |
| --- | --- |
| ![Library playlists and Saved moments tabs](docs/screenshots/library-view.png) | ![Settings with borderless controls, crossfade, and OTA updates](docs/screenshots/settings-studio.png) |
| *Browse synced YouTube playlists in Grid or 3D Vinyl Crate view alongside Liked songs and Saved moments.* | *Sound profiles, crossfade timing, JSON backup, 10-band EQ, Typography controls, and 1-click updates.* |

---

## Why VYBE Music

### The Idea
Most music players treat every song as a single linear track. If you love a 20-second bridge, a guitar solo, or a specific verse, you end up scrubbing back manually every time. **VYBE Music** was built around making **song snippets ("Saved Moments") and lyric-range looping** feel effortless inside a calm, album-art-driven desktop player.

### Who It's For
- **Listeners who replay their favorite moments**: Save exact timestamps or highlight multi-line lyric verses to loop hooks on demand.
- **Deep-focus & commute listeners**: Pure Graphite chrome with zero bright ad banners or feed clutter.
- **Mac & Windows friends/colleagues**: One shared experience across Apple Silicon Macs and Windows 10/11 PCs.

### Engineering Challenges Solved
1. **Instant Seeking & Custom WebAudio DSP**: Built a local HTTP byte-range proxy (`@vibe/core`) on `127.0.0.1` so scrubbing, crossfading, and the 10-band equalizer respond instantaneously without browser CORS or buffering stalls.
2. **Reliable Desktop Account Sync**: Replaced brittle embedded-webview sign-ins with an RFC 7636 PKCE loopback OAuth flow (`youtube.readonly`) using your system browser and local credentials (`~/.vibe/auth.json`).
3. **Calm, Adaptive Multi-View UI**: Engineered responsive CSS container queries (`780×540` up to widescreen), a GPU transform-only living album backdrop, 3D Cover Flow queue, and a standing 3D Vinyl Crate.

---

## Install & Quick Start

### macOS (Apple Silicon `arm64`) — Must-Follow Steps
1. Download [**`Vibe-2.9.0-arm64.dmg`**](https://github.com/TheLegend96/vibe/releases/download/v2.9.0/Vibe-2.9.0-arm64.dmg), open it, and drag **Vibe** into **Applications**.
2. **Must-do security step** (so macOS doesn't send the app to Trash):
   - **No Terminal**: Double-click **Vibe** → click **Done** (*do NOT click Move to Trash*) → open **System Settings → Privacy & Security** → click **Open Anyway**.
   - **Or 1-line Terminal**:
     ```bash
     xattr -cr /Applications/Vibe.app
     ```
3. Launch **Vibe** from Spotlight (`⌘ Space`) or **Applications**. Future updates install inside the app via **Settings → Updates**.

### Windows (Windows 10 / 11 `x64`)
1. Download [**`Vibe-Setup-2.9.0.exe`**](https://github.com/TheLegend96/vibe/releases/download/v2.9.0/Vibe-Setup-2.9.0.exe).
2. Double-click the installer. If Windows SmartScreen appears (because the open-source installer is unsigned), click **More info → Run anyway**.
3. Choose your install location and launch **VYBE Music** from the Start Menu or Desktop shortcut.

### Using the App
- **Play right away**: Search (`⌘K` / `Ctrl+K`), explore **Home** or **New** (`Worldwide`, `India`, `USA`), and play immediately with no account required.
- **Sync YouTube Playlists (Optional)**: Click **Sign in** in the top-right pill (or **Settings → Account**), select **Continue with Google**, approve read-only access in your browser, and your playlists & liked songs sync automatically.
- **Save a Verse Loop**: Open **Now Playing → Lyrics**, hover any line and click **`+`**, click the ending line of the verse, and hit **Save loop**.

<details>
<summary><strong>Keyboard Shortcuts</strong></summary>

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
| `⌘K` / `Ctrl+K` or `/` | Jump to Search |
| `⌘\` / `Ctrl+\` | Collapse / Expand sidebar |
| `?` | Show all shortcuts |

</details>

---

## Developer Setup

```bash
npm install
cd packages/desktop && npm install && cd ../..

npm run typecheck
npm test
npm run desktop:dev
npm run desktop:dist   # macOS DMG & ZIP
```

---

## License & Disclaimer

Released under the **MIT License** ([LICENSE](LICENSE)) strictly for **educational and personal API experimentation**.  
This clean-room codebase does not copy proprietary binaries or assets and uses publicly accessible endpoints to explore audio playback, WebAudio DSP, and cross-platform desktop UI design. It is not affiliated with, endorsed by, or sponsored by YouTube or Google; all audio/video streams, album artwork, lyrics, and trademarks remain the property of their respective copyright holders.
