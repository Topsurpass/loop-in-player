# LoopWave

A local-first music player built around one thing other players do badly: looping an
arbitrary section of a track, cleanly, for as long as you need it. Set an A, set a B,
and LoopWave repeats just that passage. Built for musicians working out a part,
language learners drilling a phrase, and anyone memorising lyrics.

Runs on iOS, Android, and the web.

Expo SDK 57 · React Native 0.86 · React 19 · TypeScript (strict)

<img src="./assets/logo.svg" width="96" alt="LoopWave logo" />

## Running it

### iOS and Android

LoopWave uses native modules (Skia, Reanimated, gesture handler, expo-audio's
background playback service), so it needs a **development build**. It will not run
in Expo Go.

```bash
npm install
npx expo prebuild --clean     # generates ios/ and android/
npm run android               # or: npm run ios  (needs macOS)
```

After the first build, day-to-day work is just:

```bash
npm start
```

### Web

```bash
npm run web                   # dev server
npm run build:web             # static build into dist/
```

Both run `scripts/copy-canvaskit.mjs` first, which stages Skia's 8MB CanvasKit
WebAssembly binary into `public/`. Without it the waveform silently falls back to
plain views. See "Skia on web" below for why the ordering matters.

### Checks

```bash
npm test        # 133 gate tests, pure logic, no device needed
npm run typecheck
npm run doctor
```

## How the A-B loop actually works

This is the part worth reading. Everything else is a music player.

The naive implementation polls the playhead and seeks back when it passes B. That
gives you a loop that is late by up to one poll interval, every single pass, and
leaks a slice of post-B audio each time.

LoopWave splits the problem in two:

**`src/services/loop-engine/`** is a pure module. It imports nothing from React
Native, the audio engine, or any store. Given a position, a region, a rate, and a
clock reading, `evaluateLoop()` returns one of three actions: `seek`, `wait`, or
`idle`. That is the entire decision surface, and it is covered by 48 unit tests
including an event-driven playback simulation that asserts the loop never leaks
audio past B when the seek lands inside the trigger lead.

**`src/services/audio-engine/LoopController.ts`** holds the things a pure function
cannot: a timer handle and an in-flight seek timestamp. It asks the engine what to
do and does it.

Four details make the boundary tight:

- **A timer, not a poll.** `evaluateLoop` returns exactly how long the remaining
  audio lasts at the current rate, so the controller wakes at the boundary rather
  than discovering it late. The timer is re-armed on every state change that
  affects the loop: play, pause, seek, rate change, marker edit, track change.
- **A trigger lead.** The loop-back fires 60ms before B, because the seek has to
  cross into native code. Trading an inaudible sliver of the loop tail for a clean
  boundary is the right call for practice looping.
- **Exact seeks.** `seekTo(target, 0, 0)` asks the platform for a sample-accurate
  seek. An approximate seek snaps to the nearest keyframe, which on a compressed
  file can be hundreds of milliseconds off and makes A drift audibly every pass.
- **A seek guard.** A loop-back already in flight suppresses duplicates until the
  new position is reported, so a slow seek cannot cause a seek storm. If the seek
  is never reflected within 400ms it is presumed lost and reissued.

Position is read synchronously. `expo-audio`'s `currentTime` is a JSI-backed
property, so the loop decision is made against the live playhead rather than
against a status event that is already up to 100ms stale.

## Architecture

Each service is self-contained, with its own contract, tests, and README where the
constraints are non-obvious.

```
src/
├── services/
│   ├── loop-engine/       pure A-B timing logic + 48 tests
│   ├── playback-queue/    pure shuffle/skip/repeat logic + 30 tests
│   ├── audio-engine/      AudioEngine contract, expo-audio impl, LoopController,
│   │                      and the AudioService singleton that owns playback
│   ├── media-library/     platform-split scanning (see its README)
│   ├── web-import/        in-app browser logic (see its README)
│   ├── overdub/           record over a track: sync, mix (see its README)
│   ├── waveform/          WaveformProvider contract (see its README)
│   └── storage/           AsyncStorage persistence wiring
├── stores/                Zustand: library, playback, loops, playlists, settings,
│                          onboarding, search
├── components/            brand · ui · library · player · onboarding · feedback · list
├── screens/               one directory per screen
├── navigation/            root native-stack + bottom tabs
├── hooks/                 useAudioPlayer, useLoopControls, useProgress, ...
├── lib/                   pure utilities (fuzzy search, time, math, collections)
└── theme/                 tokens, ThemeProvider, fonts

modules/
├── remote-commands/       lock screen next/prev (see its README)
└── alarm-permissions/     whether schedules will fire on time (see its README)

patches/
├── expo-audio+57.0.3.patch          Android media session, for the above
└── expo-notifications+57.0.9.patch  full screen intent for scheduled playback
```

### Some decisions and why

**expo-audio, not react-native-track-player.** RNTP v4 has no New Architecture
support, and RN 0.86 has no legacy architecture left to fall back to. RNTP v5
(`@rntp/player`) does support it and is excellent, but it is source-available under
a **paid commercial licence**. `expo-audio` covers what this app needs, including
background playback, lock-screen controls, 0.5–2x rate with pitch correction, and
tolerance-controlled seeking. It sits behind the `AudioEngine` contract, so swapping
it is one file.

**Position is not in a Zustand store.** At ten updates a second it would re-render
every subscriber in the app. It is published through a small external store that
only the components drawing a playhead subscribe to (`useProgress`), and the
resume point is committed to disk on a 5-second throttle, never per tick.

**Own drag-to-reorder.** `react-native-draggable-flatlist` is the only maintained
option and its Reanimated 4 / RN 0.86 support is unverified. The behaviour needed
here is about a hundred lines (`components/list/ReorderableList.tsx`) and runs
entirely on the UI thread.

**No Moti.** Reanimated 4 does everything the animations here need directly, and
one fewer dependency in the animation path is one fewer thing to break.

**Skia on web is an ordering problem, not a config problem.**
`@shopify/react-native-skia` binds its API to `global.CanvasKit` the first time
its module is evaluated. Importing `App` pulls Skia in through the player screen,
so if CanvasKit is not up yet every Skia call binds to `undefined` and the player
renders blank. `index.ts` therefore awaits `prepareSkia()` and *then* imports
`App` dynamically; a static import would be hoisted above the load and put the
bug straight back. `WaveformView` still checks `isSkiaReady()` and degrades to
plain views, so a browser that cannot run CanvasKit gets a working player rather
than a crash.

**Colours live in exactly one file.** `src/theme/palette.json` is read by
`tailwind.config.js` for `className` styling and by `src/theme/tokens.ts` for the
places Tailwind cannot reach (Skia paints, gradients, navigation theme, status
bar). A Tailwind class and a Skia paint cannot disagree about what "surface" means.

**Brand assets are generated, not exported.** `scripts/generate-brand-assets.mjs`
renders every icon from the same geometry the in-app `Logo` component draws, so the
app icon cannot drift from the mark.

```bash
npm install --no-save sharp
node scripts/generate-brand-assets.mjs
```

## Managing tracks

Long press any track row, or use the overflow button on the player, to rename or
delete it.

**Rename never dead-ends.** Where the file can be renamed it is renamed, keeping
the `Artist - Title` convention and the original extension. Where it cannot, the
name is saved in LoopWave only and the sheet says so. That fallback earns its
place beyond the platform limits: titles are parsed from filenames and are often
wrong, and the override survives a rescan, which would otherwise re-derive the
title and undo the correction.

| Track source | Rename file | Delete |
|---|---|---|
| App sandbox (all iOS tracks, anything imported) | yes | yes |
| Android device music (MediaStore) | no, library-only name | yes, system confirmation |
| Web (`blob:` URLs) | no, library-only name | removed from library only |

No Expo API can rename or move a MediaStore file; that needs
`MANAGE_EXTERNAL_STORAGE`, which the Play Store restricts to file managers.
Deleting goes through `MediaStore.createDeleteRequest`, so Android shows its own
confirmation and LoopWave does not stack a second one in front of it.

**The reference cascade is the hard part.** A sandbox track id is a hash of its
filename, so renaming the file mints a new id, and every reference has to follow:
saved loops, playlists, favourites, recently played, the name override, and the
playback queue. Miss one and the user silently loses the loop they spent time
setting, which is the worst thing this app could do. `hooks/useTrackActions.ts`
performs the whole migration in one operation, and
`src/stores/__tests__/trackCascade.test.ts` pins every reference moving together.

Deleting the track that is currently playing advances to whatever slid into its
place, or stops cleanly when the queue is now empty.

## Known limitations

These are real, and deliberate rather than overlooked.

**iOS cannot see your Music library.** iOS keeps it behind `MPMediaLibrary`, which
no Expo module wraps; `expo-media-library` on iOS covers Photos and returns no audio
at all. On iOS, LoopWave plays files you add to it: through the document picker, the
Files app, AirDrop, or iTunes file sharing. Android reads the full device library
through MediaStore with `READ_MEDIA_AUDIO`. Full iOS library access needs a native
module; `MediaLibraryStrategy` is the seam it slots into. See
[`src/services/media-library/README.md`](src/services/media-library/README.md).

**The waveform is not real audio analysis.** No Expo module decodes a file to PCM,
so peaks are generated deterministically from the track id. `isRealAnalysis` is
`false` and says so. It is a stable, legible scaffold for the A and B markers, not a
picture of the audio. Three routes to real peaks are written up in
[`src/services/waveform/README.md`](src/services/waveform/README.md); each is one
new class implementing `WaveformProvider`.

**Artist and title come from filenames.** No Expo module reads embedded ID3 tags
either. `metadata.ts` parses the naming conventions music files actually use, and
album is inferred from the containing folder. Covered by tests; a native tag reader
would slot in at `parseFilename`.

**Crossfade is a stored setting, not yet an implemented effect.** The toggle
persists and is read, but a single-player engine cannot overlap two tracks. It needs
a second player instance and a gain ramp.

**On web the library is session-scoped.** A page cannot enumerate a filesystem,
so the only way in is picking files, which hands back `blob:` object URLs. Those
are revoked on unload. Web tracks are flagged `ephemeral` and the library store
refuses to persist them, because a cached row pointing at a dead URL looks
playable and is not. Saved loops and playlists *do* survive, keyed on a hash of
filename and size, so re-picking the same file restores its loop. Making the
audio itself durable means holding the bytes in IndexedDB and rebuilding object
URLs on load; that would slot in behind the same `MediaLibraryStrategy` contract.

**Overdub takes need headphones, and sync should be measured once.** Through a
speaker the microphone records the backing track alongside your voice, so it
lands in the mix twice, comb-filtered against itself; no code can fix that. Every
device also records slightly late, by an amount that runs from a few
milliseconds to over 200, and no cross-platform API reports it honestly. LoopWave
measures it by playing a click into its own microphone and storing the result per
device, with a manual control as the fine-tune. Calibration is the one part that
wants the speaker rather than headphones. See
[`src/services/overdub/README.md`](src/services/overdub/README.md).

**The in-app browser saves files a page links to, and nothing else.** It reads
`<a href>` values, which is to say the downloads a site is already offering. It
does not touch `<audio>` sources, media fragments or network traffic, so it does
not extract streams from sites that do not publish downloads, and on a streaming
site it finds nothing. Interception is also URL-only, because
`onShouldStartLoadWithRequest` is answered synchronously and cannot wait on a
request; "Find audio on this page" covers links the URL test cannot judge. Native
only, since a page cannot embed and script a cross-origin site. See
[`src/services/web-import/README.md`](src/services/web-import/README.md).

**A scheduled track starts by itself only on a locked Android screen.** Android
launches a full-screen intent directly when the screen is locked and degrades it
to a heads-up notification when it is not, so a schedule that fires while you are
using the phone still needs a tap. On iOS the tap is always required: iOS will
not launch an app into the background to play audio, and no Expo API changes
that. Two Android settings also decide whether schedules run on the minute at
all; LoopWave checks both and says so on the Schedules screen rather than
failing quietly. See
[`modules/alarm-permissions/README.md`](modules/alarm-permissions/README.md).

**Lock-screen next/previous needs a dev build, not Expo Go.** The buttons come
from a local native module and, on Android, a patch to expo-audio's media
session, neither of which exists in the prebuilt Expo Go binary. Everything
degrades to a no-op there rather than failing, so the app still runs; the buttons
are simply absent. See
[`modules/remote-commands/README.md`](modules/remote-commands/README.md) for why
the two platforms need different amounts of help, and note that the Swift and
Kotlin have not been compiled in this environment.

**Background playback does not apply on web.** Browsers suspend timers in
backgrounded tabs, so the loop pauses with them. Lock-screen metadata goes
through the Media Session API rather than a foreground service.

**Web layout is capped to a single column.** The design targets a phone;
stretched across a 1440px desktop a track row puts its duration half a metre
from its title. `App.tsx` caps the app at 560px and centres it. Native is
unaffected, since a phone is always narrower than the cap.

**No nested pressables.** React Native Web renders a `Pressable` with
`accessibilityRole="button"` as a real `<button>`, and a button inside a button
is invalid DOM that React rejects. Rows that carry their own controls (the track
row's favourite toggle, the mini player's transport buttons) keep them as
siblings rather than children. Worth remembering when adding a new row type.

## Performance rules for the player screen

The player is the only screen with something changing ten times a second, so it
is the only one where re-render cost matters. Three rules, each learned from a
measured regression:

**Do not read live position above the transport.** `PlayerScreen` deliberately
does not call `useProgress()`. `PlayerTransport` does, so a tick re-renders the
scrubber and the waveform instead of the transport icons, speed chips, loop
panel, artwork and gradients. Subscribing at screen level profiled at 22% of
frame time inside `createElement` alone and ran the screen at 4.5fps while
playing. Moving the subscription down took it to ~34-53fps. The mini player has
always used this pattern, which is why the library screen never had the problem.

**Do not repaint Skia finer than it can show.** The played-portion clip snaps to
whole bars, so the canvas repaints when the playhead crosses a bar rather than
on every tick. The canvas is also memoised (`WaveformCanvas`) so it can be
skipped entirely.

**Do not build gesture objects in render.** Marker `onCommit` handlers are
`useCallback`ed. Inline arrows gave each marker a new handler ten times a
second, rebuilding its `Gesture.Pan()` and re-registering the gesture that often.

Measure before and after with a frame-time probe rather than guessing; two of
the three fixes above were preceded by a plausible-sounding change that moved
nothing.

## Troubleshooting

**A permission the app clearly needs never appears in Android's app settings.**
Check `android.blockedPermissions` in `app.json` before anything else. It emits
`tools:node="remove"` into the manifest, which strips the permission from the
built APK even when a library's config plugin adds it and even when the same
permission is also listed in `android.permissions`. Blocked wins. The symptom is
particularly confusing because the request call returns "denied" instantly with
no system dialog, so it looks like the user refused.

This bit recording: `RECORD_AUDIO` was blocked in the original scaffold, back
when a music player had no reason to record, and stayed blocked when overdubbing
was added. Verify by reading the generated line, not by grepping for the name:

```bash
npx expo prebuild --platform android --no-install
grep RECORD_AUDIO android/app/src/main/AndroidManifest.xml
# want:    <uses-permission android:name="android.permission.RECORD_AUDIO"/>
# not:     ... android:name="android.permission.RECORD_AUDIO" tools:node="remove"/>
```

`READ_MEDIA_IMAGES` and `READ_MEDIA_VIDEO` are still blocked deliberately: the
app reads audio and has no business touching photos.

**A list inside a `BottomSheet` renders blank, scrolls slowly, or its rows look
squashed.** Three separate things have to be right, and getting two of them is
enough to look broken:

1. Pass `scrollable={false}`. The sheet otherwise wraps children in a
   `ScrollView`, and a `VirtualizedList` inside a plain `ScrollView` is handed
   unbounded height and stops virtualizing. Two nested vertical `ScrollView`s
   break the same way.
2. Give the list a **definite** height, not a maximum. `maxHeight` alone is still
   an indefinite constraint, so the list lays out every row it has and
   virtualization never engages. Use
   `height: Math.min(CAP, count * ROW_HEIGHT)`, which is definite and still
   shrinks to fit a short list.
3. Give rows a fixed `height` and supply `getItemLayout`. A self-sizing row gets
   compressed when the list is short of space, which is what makes artwork and
   labels shrink, and without `getItemLayout` the list measures its way to every
   offset instead of computing it.

`Artwork` is memoized for the same reason: it renders a native `LinearGradient`
per row, and an unmemoized one re-renders every visible row on any parent
update.

**A recording completes but `recorder.uri` is `null`.** `record()` needs
`await recorder.prepareToRecordAsync()` first, and it has to be redone for every
take because stopping finalises the file the preparation set up. Skipping it
fails silently: `record()` appears to work and `stop()` returns normally, so the
take is simply gone with nothing pointing at the cause.

**`libgbm.so.1: cannot open shared object file`** when starting the dev server.
React Native DevTools ships an Electron shell that needs Mesa's buffer manager.
It is cosmetic: Metro starts and bundles normally without it, only the DevTools
window is affected.

```bash
sudo apt-get install -y libgbm1
```

**Errors pointing at code that looks correct**, for example
`ReferenceError: X is not defined` where `X` is plainly declared, or a stack
frame whose line numbers do not match the file. Fast Refresh has hot-swapped a
module mid-edit and the running bundle is a mixture of old and new. Restart the
dev server; it is not a real defect. Worth checking before debugging anything
that "should be impossible".

**`props.pointerEvents is deprecated`** in the web console. This comes from
`@react-navigation/elements` and `react-native-screens`, not from app code, and
is harmless. Nothing under `src/` uses the deprecated prop form.

**`AbortError: The play() request was interrupted by a call to pause()`**.
Handled. `HTMLMediaElement.play()` returns a promise and expo-audio's web player
does not await it, so a track change rejects it. `ExpoAudioEngine` installs a
web-only, `AbortError`-only `unhandledrejection` guard; remove it once
expo-audio handles its own play promise.

**The browser tab dies with no JavaScript error** while using the loop. That
signature, a renderer process vanishing with nothing in the console and no
`crash` event, means CanvasKit aborted the WebAssembly module. It happened here
by asking Skia for an 8px corner radius on a region rectangle only ~7px wide (a
short loop on a long track). Solid rounded rectangles are drawn as plain views
now, not Skia paths. If you add a Skia shape, clamp every corner radius to half
the smaller side.

**`[Worklets] Tried to synchronously call a Remote Function`** on a native
build. Something inside a gesture callback or `useAnimatedStyle` is a plain JS
function. Reanimated runs those on a separate runtime where imported functions
do not exist. Use a helper from `lib/utils/worklets.ts`, or add a `'worklet'`
directive to the function being called. See that file for the full explanation.

**`GPU stall due to ReadPixels`** in the web console. CanvasKit falling back to
software rendering, which is what happens in a headless or GPU-less browser. It
is a performance note, not an error.

## Tests

133 gate tests. Deterministic, node environment, no React Native runtime, no device.
Everything under test is deliberately free of RN imports, which is what keeps the
suite fast enough to run on every commit.

| Suite | Covers |
|---|---|
| `loop-engine` | region validation, marker nudging, loop-back decisions, seek guards, rate-scaled scheduling, simulated playback |
| `playback-queue` | seeded shuffle, next/previous, repeat modes, end-of-track behaviour |
| `media-library` | filename and path metadata parsing |
| `waveform` | determinism, bounds, envelope shape |
| `lib/library` | sorting and grouping |
| `lib/utils` | fuzzy search scoring and ranking |

## Accessibility

Every control has a screen reader label, every icon-only button meets the 44pt
minimum target (`IconButton` enforces it regardless of icon size), the scrubber and
loop markers expose `accessibilityRole="adjustable"` with value text, list rows
announce position and playing state, and the scan screen's live count is a polite
live region. Text and surface colours are token-driven in both schemes.
