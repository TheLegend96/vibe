import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const buildDir = resolve(here, '../build');
const webPublicMark = resolve(here, '../../web/public/vibe-mark.png');
mkdirSync(buildDir, { recursive: true });

const svgPath = join(buildDir, 'icon-source.svg');
const pngPath = join(buildDir, 'icon.png');
const icnsPath = join(buildDir, 'icon.icns');
const iconsetDir = join(buildDir, 'Vibe.iconset');

// Pure Graphite Liquid Glass macOS squircle icon (824x824 inside 1024x1024 canvas)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none">
  <defs>
    <clipPath id="mac-squircle">
      <rect x="100" y="100" width="824" height="824" rx="186"/>
    </clipPath>

    <linearGradient id="bg-graphite" x1="220" y1="100" x2="804" y2="924" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1D1D22"/>
      <stop offset="48%" stop-color="#0E0E12"/>
      <stop offset="100%" stop-color="#060608"/>
    </linearGradient>

    <radialGradient id="top-sheen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(320 220) rotate(52) scale(560)">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.14"/>
      <stop offset="55%" stop-color="#FFFFFF" stop-opacity="0.03"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>

    <radialGradient id="stage-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(512 520) rotate(90) scale(300)">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>

    <linearGradient id="rim" x1="160" y1="100" x2="864" y2="924" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.28"/>
      <stop offset="38%" stop-color="#FFFFFF" stop-opacity="0.09"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.04"/>
    </linearGradient>

    <linearGradient id="bar-titanium-dim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#D4D4D8"/>
      <stop offset="100%" stop-color="#71717A"/>
    </linearGradient>

    <linearGradient id="bar-titanium-mid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F4F4F5"/>
      <stop offset="100%" stop-color="#A1A1AA"/>
    </linearGradient>

    <linearGradient id="bar-titanium-bright" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#D4D4D8"/>
    </linearGradient>

    <filter id="bar-shadow" x="220" y="220" width="584" height="584" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000000" flood-opacity="0.58"/>
    </filter>
  </defs>

  <g clip-path="url(#mac-squircle)">
    <rect x="100" y="100" width="824" height="824" fill="url(#bg-graphite)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#top-sheen)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#stage-glow)"/>

    <!-- Subtle hairline turntable acoustic rings -->
    <circle cx="512" cy="512" r="332" stroke="#FFFFFF" stroke-opacity="0.032" stroke-width="2"/>
    <circle cx="512" cy="512" r="274" stroke="#FFFFFF" stroke-opacity="0.026" stroke-width="1.5"/>
    <circle cx="512" cy="512" r="216" stroke="#FFFFFF" stroke-opacity="0.022" stroke-width="1.5"/>

    <!-- Minimal sculpted 4-bar Vibe sonic emblem -->
    <g filter="url(#bar-shadow)">
      <rect x="287" y="400" width="72" height="224" rx="36" fill="url(#bar-titanium-dim)" fill-opacity="0.72"/>
      <rect x="413" y="294" width="72" height="436" rx="36" fill="url(#bar-titanium-mid)"/>
      <rect x="539" y="346" width="72" height="384" rx="36" fill="url(#bar-titanium-bright)"/>
      <rect x="665" y="282" width="72" height="384" rx="36" fill="url(#bar-titanium-mid)" fill-opacity="0.9"/>
    </g>

    <!-- Optical Liquid Glass specular rim -->
    <rect x="102" y="102" width="820" height="820" rx="184" stroke="url(#rim)" stroke-width="4"/>
  </g>
</svg>`;

writeFileSync(svgPath, svg);
execFileSync('qlmanage', ['-t', '-s', '1024', '-o', buildDir, svgPath], { stdio: 'ignore' });
const qlOut = `${svgPath}.png`;
execFileSync('mv', [qlOut, pngPath]);

// Sync web public favicon / brand emblem (512x512 crisp PNG of the exact same graphite squircle)
execFileSync('sips', ['-z', '512', '512', pngPath, '--out', webPublicMark], { stdio: 'ignore' });

rmSync(iconsetDir, { recursive: true, force: true });
mkdirSync(iconsetDir, { recursive: true });

const sizes = [16, 32, 128, 256, 512];
for (const size of sizes) {
  execFileSync('sips', ['-z', String(size), String(size), pngPath, '--out', join(iconsetDir, `icon_${size}x${size}.png`)], {
    stdio: 'ignore',
  });
  const doubleSize = size * 2;
  execFileSync(
    'sips',
    ['-z', String(doubleSize), String(doubleSize), pngPath, '--out', join(iconsetDir, `icon_${size}x${size}@2x.png`)],
    { stdio: 'ignore' },
  );
}

execFileSync('iconutil', ['-c', 'icns', iconsetDir, '-o', icnsPath]);
rmSync(iconsetDir, { recursive: true, force: true });
rmSync(svgPath, { force: true });

console.log(`Generated ${pngPath}, ${icnsPath}, and ${webPublicMark}`);
