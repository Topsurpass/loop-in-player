#!/usr/bin/env node
/**
 * Renders every LoopWave brand asset from one source of geometry.
 *
 * The paths below are the same 48 unit grid drawn by
 * `src/components/brand/Logo.tsx`, and the colours come from
 * `src/theme/palette.json`. Generating rather than hand-exporting means the app
 * icon can never drift from the in-app mark, and a palette change is one edit
 * plus one command rather than a round trip through a design tool.
 *
 * Usage:
 *   node scripts/generate-brand-assets.mjs
 *
 * `sharp` is only needed to run this, not to build or run the app, which is why
 * it is not a saved dependency. Install it on demand:
 *   npm install --no-save sharp
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const assetsDir = join(root, 'assets');

const palette = JSON.parse(
  await import('node:fs/promises').then((fs) =>
    fs.readFile(join(root, 'src/theme/palette.json'), 'utf8'),
  ),
);

const { violet, violetSoft, teal } = palette.brand;
const background = palette.dark.background;

/**
 * The mark, on a 48 unit grid.
 *
 * `scale` shrinks the glyph inside its canvas, which is how the Android
 * adaptive foreground keeps clear of the mask's safe zone.
 */
function markSvg({ size, withBackground = false, monochrome = null, scale = 1 }) {
  const arc = monochrome ?? 'url(#arc)';
  const wave = monochrome ?? teal;
  const triangle = monochrome ?? 'url(#tri)';
  const offset = (48 - 48 * scale) / 2;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none">
  <defs>
    <linearGradient id="arc" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${violetSoft}"/>
      <stop offset="1" stop-color="${violet}"/>
    </linearGradient>
    <linearGradient id="tri" x1="18" y1="15" x2="34" y2="33" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${violetSoft}"/>
      <stop offset="1" stop-color="${violet}"/>
    </linearGradient>
  </defs>
  ${withBackground ? `<rect width="48" height="48" fill="${background}"/>` : ''}
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    <path d="M8.03 29.81 A 17 17 0 1 1 39.97 29.81" stroke="${arc}" stroke-width="4" stroke-linecap="round" fill="none"/>
    <path d="M37.40 36.86 L36.59 28.58 L43.35 31.04 Z" fill="${arc}"/>
    <path d="M10.5 37 q 2.75 -6 5.5 0 t 5.5 0 t 5.5 0 t 5.5 0" stroke="${wave}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    <path d="M20.5 17.5 L32.5 24 L20.5 30.5 Z" fill="${triangle}" stroke="${triangle}" stroke-width="4" stroke-linejoin="round"/>
  </g>
</svg>`;
}

const TARGETS = [
  {
    file: 'icon.png',
    note: 'iOS app icon and the Expo default. Opaque, because iOS masks its own corners.',
    svg: markSvg({ size: 1024, withBackground: true, scale: 0.66 }),
    size: 1024,
  },
  {
    file: 'android-icon-foreground.png',
    note: 'Adaptive icon foreground. Scaled to stay inside the mask safe zone.',
    svg: markSvg({ size: 1024, scale: 0.5 }),
    size: 1024,
  },
  {
    file: 'android-icon-monochrome.png',
    note: 'Themed icon layer. Single colour on transparent, as Android requires.',
    svg: markSvg({ size: 1024, monochrome: '#FFFFFF', scale: 0.5 }),
    size: 1024,
  },
  {
    file: 'splash-icon.png',
    note: 'Splash mark, drawn on the splash background colour from app.json.',
    svg: markSvg({ size: 512, scale: 0.86 }),
    size: 512,
  },
  {
    file: 'favicon.png',
    note: 'Web favicon.',
    svg: markSvg({ size: 96, withBackground: true, scale: 0.72 }),
    size: 96,
  },
];

await mkdir(assetsDir, { recursive: true });

for (const target of TARGETS) {
  const output = join(assetsDir, target.file);
  await sharp(Buffer.from(target.svg))
    .resize(target.size, target.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(output);
  console.log(`wrote ${target.file} (${target.size}x${target.size}) - ${target.note}`);
}

// A standalone SVG of the mark, handy for READMEs and store listings.
await writeFile(join(assetsDir, 'logo.svg'), markSvg({ size: 256 }), 'utf8');
console.log('wrote logo.svg');
