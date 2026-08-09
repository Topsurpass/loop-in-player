import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

/**
 * Download and instantiate CanvasKit.
 *
 * Timing is the whole point here. `@shopify/react-native-skia` binds its API to
 * `global.CanvasKit` when its module is first evaluated, so if anything imports
 * Skia before this resolves, `Skia.Path.Make()` binds to undefined and throws
 * the moment a canvas renders. That is why `index.ts` awaits this *before*
 * importing `App`, rather than calling it from an effect inside the app.
 *
 * Resolves rather than rejects on failure: a browser that cannot run CanvasKit
 * should still get a working player, just with the plain-view waveform
 * fallback. `isSkiaReady()` is what the UI checks.
 */
export async function prepareSkia(): Promise<void> {
  if (isSkiaReady()) return;
  try {
    await LoadSkiaWeb({
      // CanvasKit fetches its .wasm at runtime and by default looks beside the
      // JS bundle, which is not where it lands. `scripts/copy-canvaskit.mjs`
      // stages it into `public/`, which Expo copies to the web output root.
      locateFile: (file: string) => `/${file}`,
    });
  } catch (error) {
    console.warn('[loopwave] CanvasKit failed to load, waveforms will use the fallback', error);
  }
}

/**
 * Read the global CanvasKit set by `LoadSkiaWeb`, rather than a local flag, so
 * the answer is correct no matter who kicked off the load.
 */
export function isSkiaReady(): boolean {
  return typeof (globalThis as { CanvasKit?: unknown }).CanvasKit !== 'undefined';
}
