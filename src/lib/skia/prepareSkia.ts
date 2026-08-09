/**
 * Native builds link Skia in, so there is nothing to prepare.
 *
 * The web build resolves `prepareSkia.web.ts` instead, which has to download
 * and instantiate the CanvasKit WebAssembly module before any canvas renders.
 */
export async function prepareSkia(): Promise<void> {
  // Intentionally empty.
}

/** Always true on native: Skia is linked into the binary. */
export function isSkiaReady(): boolean {
  return true;
}
