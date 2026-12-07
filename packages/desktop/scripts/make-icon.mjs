import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const buildDir = resolve(here, '../build');
mkdirSync(buildDir, { recursive: true });

const sourceJpg = join(buildDir, 'vibe-icon-source.jpg');
const svgPath = join(buildDir, 'icon-source.svg');
const pngPath = join(buildDir, 'icon.png');
const icnsPath = join(buildDir, 'icon.icns');
const iconsetDir = join(buildDir, 'Vibe.iconset');

const imgBase64 = readFileSync(sourceJpg).toString('base64');

// macOS Sequoia / Big Sur icon squircle proportion (824x824 padded inside 1024x1024 transparent canvas)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none">
  <defs>
    <clipPath id="mac-squircle">
      <rect x="100" y="100" width="824" height="824" rx="186"/>
    </clipPath>
    <linearGradient id="rim" x1="100" y1="100" x2="924" y2="924" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#D8B4FE" stop-opacity="0.38"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#E879F9" stop-opacity="0.24"/>
    </linearGradient>
  </defs>
  <image href="data:image/jpeg;base64,${imgBase64}" x="92" y="92" width="840" height="840" preserveAspectRatio="xMidYMid slice" clip-path="url(#mac-squircle)"/>
  <rect x="102" y="102" width="820" height="820" rx="184" stroke="url(#rim)" stroke-width="4"/>
</svg>`;

writeFileSync(svgPath, svg);
execFileSync('qlmanage', ['-t', '-s', '1024', '-o', buildDir, svgPath], { stdio: 'ignore' });
const qlOut = `${svgPath}.png`;
execFileSync('mv', [qlOut, pngPath]);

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

console.log(`Generated ${pngPath} and ${icnsPath}`);
