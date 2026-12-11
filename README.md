# Vibe

A clean-room **macOS desktop** music player built from scratch for personal and educational exploration, featuring a **Pure Graphite Liquid Glass** interface, effortless **Saved Moments** bookmarking & looping, boxless floating lyrics, center-stage cinema video, and local range-proxy streaming.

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

- **Pure Graphite Liquid Glass Interface**: Optical frosted floating header pills, minimal translucent player bar, native macOS SF Pro typography, and pure dark neutral surfaces so album covers and music videos supply all the color.
- **Minimal Bottom Player Bar**: Essential playback (`Previous`, `Play`, `Next`), inline scrubber, `Save moment`, `Up Next`, and a compact Volume popover — keeping Lyrics, Shuffle, and Repeat inside immersive **Now Playing**.
- **Center-Stage Cinema Video & Boxless Lyrics**: Full-screen **Now Playing** floats synced lyrics directly over blurred album art, while toggling **Music Video** opens a centered widescreen `16:9` theater view with collapsible overlays.
- **One-Tap Saved Moments & Section Looping**: Save favorite parts of any song, jump straight back to them from Home or Library (`Play moments`), loop sections seamlessly, and fine-tune start/end timestamps cleanly when needed.
- **Simple Settings with Progressive Disclosure**: Clean everyday playback presets (`Sound profile`, `Crossfade`, switches, and JSON backup) with manual **10-Band Equalizer** and **Typography** customization tucked into **Advanced sound & display**.
- **Auto-Responsive Mac Layout**: CSS container queries adapt cleanly down to `780×540` with isolated macOS window-drag zones, auto-compacting sidebar (`<= 1120px`), and `32–44px` interactive controls.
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
