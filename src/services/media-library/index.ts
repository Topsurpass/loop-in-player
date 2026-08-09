export * from './contract';
export * from './metadata';
export { probeDuration, backfillDurations } from './durationProbe';

/**
 * The strategy for whatever LoopWave is running on.
 *
 * Resolved at bundle time: `strategy.ts` on native, `strategy.web.ts` in the
 * browser. Everything above this layer works against the `MediaLibraryStrategy`
 * contract and never checks the platform itself.
 */
export { mediaLibrary } from './strategy';
