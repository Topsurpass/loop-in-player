#!/usr/bin/env node
/**
 * Stages CanvasKit's WebAssembly binary for the web build.
 *
 * Skia on web is CanvasKit, which fetches `canvaskit.wasm` at runtime rather
 * than having it inlined by Metro. Expo copies anything in `public/` to the web
 * output root, so that is where it goes, and `prepareSkia.web.ts` points
 * `locateFile` at it.
 *
 * Copied at build time rather than committed: the file is 8MB, and a binary
 * that large belongs in the dependency tree, not in git history. `public/` is
 * gitignored for exactly this file.
 *
 * A CDN would avoid the copy entirely and is the wrong trade here. LoopWave's
 * pitch is that it works offline; the waveform is not allowed to need a network.
 *
 * Runs automatically before `npm run web` and `npm run build:web`.
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');

// Resolved through the package rather than hardcoded, so a canvaskit-wasm
// layout change fails loudly here instead of silently shipping a stale binary.
// `bin/full` is the build LoadSkiaWeb imports; `bin/` holds a smaller one that
// lacks APIs Skia uses.
const source = join(dirname(require.resolve('canvaskit-wasm/package.json')), 'bin', 'full', 'canvaskit.wasm');

if (!existsSync(source)) {
  console.error(`[loopwave] canvaskit.wasm not found at ${source}`);
  console.error('[loopwave] run "npm install" first');
  process.exit(1);
}

mkdirSync(publicDir, { recursive: true });
const destination = join(publicDir, 'canvaskit.wasm');

// Skip an unchanged copy so a watch-mode rebuild is not moving 8MB each time.
if (existsSync(destination) && statSync(destination).size === statSync(source).size) {
  console.log('[loopwave] canvaskit.wasm already staged');
} else {
  copyFileSync(source, destination);
  console.log(`[loopwave] staged canvaskit.wasm (${(statSync(destination).size / 1e6).toFixed(1)}MB) -> public/`);
}
