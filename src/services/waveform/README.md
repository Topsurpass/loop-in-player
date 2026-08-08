# waveform

Supplies the peak values the Skia waveform view draws.

## What ships, and what it is not

The shipped provider generates peaks **from the track's id, not from its audio**.
`isRealAnalysis` is `false` and says so.

This is a placeholder shape, not an analysis of the file. It exists because the
waveform's job in this app is to give the A and B markers something legible to
sit on, and a stable shape does that. What it cannot do is show you where the
snare hits.

Two properties make it usable rather than decorative, both covered by tests:

- **Deterministic.** The same track always draws the same shape. A waveform that
  reshuffled on every mount would make the A and B markers look like they had
  moved.
- **Bounded.** Every value is in `[0, 1]`, so the view scales without clamping.

## Getting real peaks

Real peaks need PCM, and nothing in the Expo module set decodes a whole file to
samples. The options, in order of cost:

1. **A native peak extractor.** `@simform_solutions/react-native-audio-waveform`
   does this on both platforms. It was left out here because it is an additional
   native module with its own player, and its New Architecture support on
   RN 0.86 is unverified. Adding it means implementing `WaveformProvider`
   against `extractWaveformData` and nothing else changes.
2. **`expo-audio` sampling.** `setAudioSamplingEnabled` plus
   `useAudioSampleListener` gives real PCM frames, but only for audio that is
   currently playing. Good enough for a live meter, not for pre-rendering a
   whole track. Note it needs `RECORD_AUDIO` on Android.
3. **Decode in JS.** Workable for WAV, impractical for compressed formats.

Whichever route, the change is one new class implementing `WaveformProvider` and
one line in `index.ts`. No view or screen changes.

## Tests

```bash
npx jest src/services/waveform
```
