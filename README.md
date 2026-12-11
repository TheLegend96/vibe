# Vibe

A clean-room **macOS desktop** music streaming studio built from scratch for personal and educational exploration, combining an obsidian adaptive interface, custom **Best Parts** saving & section looping, **Typography Studio**, and a **10-band WebAudio Equalizer** with local range-proxy streaming.

> **Download for macOS (Apple Silicon `arm64`)**: Get [**`Vibe-2.1.0-arm64.dmg`**](https://github.com/TheLegend96/vibe/releases/latest) (or [all release files](https://github.com/TheLegend96/vibe/releases)).

---

## Screenshots

| Home & Best Parts Studio | Full-Screen Center-Stage Video |
| --- | --- |
| ![Vibe Home with collection rail and Studio drawer](docs/screenshots/home-best-parts-studio.png) | ![Vibe Now Playing big centered widescreen music video theater](docs/screenshots/now-playing-video-center.png) |

| Full-Screen Now Playing & Lyrics | Collapsed Rail & Audio EQ |
| --- | --- |
| ![Vibe Now Playing with live spectrum, beat markers, and BetterLyrics](docs/screenshots/now-playing-lyrics.png) | ![Vibe compact icon rail and 10-band WebAudio Equalizer](docs/screenshots/collapsed-rail-eq.png) |

| Saved Best Parts Library | Settings & Typography Studio |
| --- | --- |
| ![Vibe Library Best parts grouped songs and hooks](docs/screenshots/best-parts-library.png) | ![Vibe Typography Studio, crossfade, and local backup settings](docs/screenshots/settings-typography.png) |

| Laptop Overlay Studio (`1100×760`) | Compact Window Adaptation (`820×640`) |
| --- | --- |
| ![Vibe responsive laptop view with overlay Studio drawer](docs/screenshots/responsive-laptop-1100.png) | ![Vibe compact window auto-scaled without overlap](docs/screenshots/responsive-compact-820.png) |

---

## Highlights

- **Center-Stage Cinema Video & Now Playing**: Toggling **Music Video** opens a widescreen `16:9` theater player centered cleanly across the full stage with a unified bottom cinema control bar, keeping Lyrics, Up Next, and Studio collapsible on demand so the video stays hero-sized.
- **Auto-Responsive Mac Layout & Native Touch Targets**: CSS container queries (`@container stage` and `@container page`) continuously adapt the top header pill, floating player dock, and track/playlist grids down to compact macOS window sizes (`780×540` minimum) with isolated window-drag zones, `32–44px` interactive controls, auto-compacting sidebar (`<= 1120px`), and an overlay Studio drawer below `1240px`.
- **Decluttered Navigation & Player Controls**: Primary browsing lives cleanly in the floating top pill (`Home` · `New` · `Library` · `Search`) alongside a single top-right account trigger, while the left rail focuses strictly on your collection (`Best Parts`, `Liked Songs`, `Recently Played`, `Playlists`). The player dock prioritizes playback, scrubbing, `Mark`, `Like`, `Lyrics`, `Queue`, and groups Studio tools (`Best Parts`, `Audio EQ`, `Music Video`) into one upward popover menu.
- **Custom User Best Parts & Section Looping**: Save unlimited named timestamps or `[start – end]` sections per song alongside auto-detected **Most Replayed** heatmaps and repeated **Lyrics choruses** (`Save mark` + progressive `Edit` disclosure for labels and ±0.5s trim controls), clip lyric lines straight into Best Parts, loop sections seamlessly, and step chronologically through saved verses using **Library → Best parts** (`Play hooks` / aligned **Next / Back**).
- **10-Band WebAudio Equalizer & Normalization**: `32Hz–16kHz` graphic EQ with 7 studio presets (`Flat`, `Vibe Studio`, `Deep Bass`, `Vocals`, `Club Punch`, `Late Night`, `Acoustic`), preamp headroom, loudness normalizer switch, equal-power dual-deck crossfade (`0/3/6/10s`), and a live WebAudio spectrum strip.
- **Typography Studio & Local Backup**: Built-in **Geist**, **Satoshi**, and variable **Anek Latin** font families alongside `macOS System (SF Pro)`, independent Header/Body faces, scale, letter spacing, weight controls, and one-click JSON export/import backup.
- **Self-Contained `Vibe.app` (Apple Silicon `arm64`)**: Packages Electron, React UI, and the local range streaming proxy + Chromium upstream fetch + optional guided browser YouTube Music session connect (`~/.vibe/auth.json`) into a standalone macOS `.dmg` & `.zip`.

---

## Install (macOS Apple Silicon)

1. Download **`Vibe-2.1.0-arm64.dmg`** directly from [GitHub Releases](https://github.com/TheLegend96/vibe/releases/latest) and drag **Vibe** into `/Applications`.
2. Because this open-source build uses ad-hoc local signing rather than a paid Apple Developer certificate, clear macOS Gatekeeper quarantine once in Terminal:
   ```bash
   xattr -cr /Applications/Vibe.app
   ```
3. Launch **Vibe** from Spotlight or `/Applications`.

### Optional: Connect Your YouTube Music Account

Google blocks sign-ins inside embedded Electron WebViews, so Vibe pairs cleanly with your regular signed-in browser (**Chrome**, **Safari**, or **Arc**):

1. Click **Sign in** in the top bar and select **Open `music.youtube.com`**.
2. In your browser on `music.youtube.com`, open DevTools (`⌘⌥I`) → **Network** → reload once (`⌘R`) → right-click any `music.youtube.com` request → **Copy** → **Copy as cURL**.
3. Click **Paste from clipboard** in Vibe and select **Connect account**. Your session stays local at `~/.vibe/auth.json` (`0600` permissions).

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
This clean-room codebase does not copy proprietary binaries or assets and uses publicly accessible endpoints for testing playback, WebAudio DSP, and responsive desktop UI patterns. It is not affiliated with, endorsed by, or sponsored by YouTube or Google; all audio/video streams, album artwork, lyrics, and trademarks remain the property of their respective copyright holders.

Conceptual architecture and visual inspiration credit: **[BitChord](https://github.com/kushagrasinghx/BitChord)** and clean-room **Cadence**.
