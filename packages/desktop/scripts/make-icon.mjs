import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const buildDir = resolve(here, '../build');
const webPublicMark = resolve(here, '../../web/public/vibe-mark.png');
const docsIcon = resolve(here, '../../../docs/vibe-icon.png');
mkdirSync(buildDir, { recursive: true });

const svgPath = join(buildDir, 'icon-source.svg');
const docsSvgPath = join(buildDir, 'docs-icon-source.svg');
const pngPath = join(buildDir, 'icon.png');
const icnsPath = join(buildDir, 'icon.icns');
const icoPath = join(buildDir, 'icon.ico');
const iconsetDir = join(buildDir, 'Vibe.iconset');

const innerDefsAndBody = `
  <defs>
    <clipPath id="mac-squircle">
      <rect x="100" y="100" width="824" height="824" rx="186"/>
    </clipPath>

    <linearGradient id="bg-graphite" x1="200" y1="100" x2="824" y2="924" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1A1A20"/>
      <stop offset="55%" stop-color="#0E0E12"/>
      <stop offset="100%" stop-color="#070709"/>
    </linearGradient>

    <radialGradient id="top-sheen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(310 210) rotate(50) scale(520)">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.10"/>
      <stop offset="60%" stop-color="#FFFFFF" stop-opacity="0.02"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>

    <linearGradient id="rim" x1="160" y1="100" x2="864" y2="924" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22"/>
      <stop offset="42%" stop-color="#FFFFFF" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.03"/>
    </linearGradient>
  </defs>

  <g clip-path="url(#mac-squircle)">
    <rect x="100" y="100" width="824" height="824" fill="url(#bg-graphite)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#top-sheen)"/>

    <!-- Exact 1:1 match to in-app LogoMark 4-bar waveform -->
    <g fill="#FFFFFF">
      <rect x="292" y="405" width="76" height="236" rx="38" fill-opacity="0.56"/>
      <rect x="415" y="286" width="76" height="460" rx="38" fill-opacity="0.84"/>
      <rect x="541" y="344" width="76" height="402" rx="38" fill-opacity="1"/>
      <rect x="665" y="276" width="76" height="402" rx="38" fill-opacity="0.88"/>
    </g>

    <rect x="102" y="102" width="820" height="820" rx="184" stroke="url(#rim)" stroke-width="4"/>
  </g>`;

// Full-bleed edge-to-edge 1024x1024 icon so macOS clips cleanly without adding a white border
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="100 100 824 824" fill="none">${innerDefsAndBody}
</svg>`;

// Tightly-cropped icon for web favicon and GitHub README (no outer Dock margin)
const tightSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="824" height="824" viewBox="100 100 824 824" fill="none">${innerDefsAndBody}
</svg>`;

writeFileSync(svgPath, svg);
execFileSync('qlmanage', ['-t', '-s', '1024', '-o', buildDir, svgPath], { stdio: 'ignore' });
execFileSync('mv', [`${svgPath}.png`, pngPath]);

writeFileSync(docsSvgPath, tightSvg);
execFileSync('qlmanage', ['-t', '-s', '512', '-o', buildDir, docsSvgPath], { stdio: 'ignore' });
execFileSync('mv', [`${docsSvgPath}.png`, docsIcon]);
execFileSync('sips', ['-z', '512', '512', docsIcon, '--out', webPublicMark], { stdio: 'ignore' });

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

// Multi-size PNG-backed Windows .ico (16, 32, 48, 256)
const icoSizes = [16, 32, 48, 256];
const icoEntries = icoSizes.map((size) => {
  const tmpPng = join(buildDir, `ico-${size}.png`);
  execFileSync('sips', ['-z', String(size), String(size), pngPath, '--out', tmpPng], { stdio: 'ignore' });
  const data = readFileSync(tmpPng);
  rmSync(tmpPng, { force: true });
  return { size, data };
});
const header = Buffer.alloc(6 + icoEntries.length * 16);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoEntries.length, 4);
let offset = header.length;
icoEntries.forEach((entry, idx) => {
  const pos = 6 + idx * 16;
  header.writeUInt8(entry.size >= 256 ? 0 : entry.size, pos);
  header.writeUInt8(entry.size >= 256 ? 0 : entry.size, pos + 1);
  header.writeUInt8(0, pos + 2);
  header.writeUInt8(0, pos + 3);
  header.writeUInt16LE(1, pos + 4);
  header.writeUInt16LE(32, pos + 6);
  header.writeUInt32LE(entry.data.length, pos + 8);
  header.writeUInt32LE(offset, pos + 12);
  offset += entry.data.length;
});
writeFileSync(icoPath, Buffer.concat([header, ...icoEntries.map((e) => e.data)]));

rmSync(iconsetDir, { recursive: true, force: true });
rmSync(svgPath, { force: true });
rmSync(docsSvgPath, { force: true });

console.log(`Generated ${pngPath}, ${icnsPath}, ${icoPath}, ${docsIcon}, and ${webPublicMark}`);
