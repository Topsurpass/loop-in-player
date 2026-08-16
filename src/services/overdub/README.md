# overdub

Recording a new part over an existing track, and mixing the two into one file.

## The only hard problem here is time

Playing and recording at once is easy. Getting them to line up is not, and it is
the whole difference between a take that sounds like a record and one that
sounds wrong in a way people cannot name.

Three separate delays stack up:

- **Output latency.** The gap between the app handing over a sample and the
  speaker moving air.
- **Input latency.** The gap between a sound reaching the microphone and the app
  receiving that sample.
- **Start skew.** The two `start` calls do not land on the same instant.

Together these run from a few milliseconds on a good iPhone to well over 200 ms
on Android. At 200 ms a vocal is roughly a semiquaver late at 120 bpm, which is
not "slightly off", it is audibly wrong.

The fix comes in two halves, because the two halves have different characters.

### Start skew is removed structurally

The moment recording begins, the player's position is read and kept as
`anchorSeconds`. The mix then places the voice relative to that, not relative to
zero. Because `currentTime` on expo-audio is a synchronous JSI property rather
than a native round trip, the read happens in the same tick as the `record()`
call and cannot drift.

`useOverdubSession` reads it *twice*, once either side of `record()`, and takes
the midpoint. `record()` is a synchronous native call that takes a few
milliseconds, and the playback position moves across it; the midpoint halves
that residual for free.

### Hardware latency is measured, then adjustable

No cross-platform API reports input and output latency honestly, so it is not
worth asking. Instead `clickDetect.ts` measures it directly: play a click through
the speaker with the microphone open, find where it lands in the recording, and
the delay is the answer. That single number covers output latency, input latency
and every driver buffer between them, on the actual device.

It is stored per device and marked `calibrated`, because it is a property of the
hardware rather than of a take. Measure once, and every future take lands in
time.

There is also a manual control, which is the fallback and the fine-tune. Some
devices will not measure cleanly, and some users would rather nudge until it
sounds right.

## Why the detector works backwards

`detectOnset` finds the loudest sample first, then walks *backwards* to where the
attack began.

The obvious alternative, scanning forward for the first threshold crossing,
triggers on whatever noise happens to cross first and is then wrong by however
long before the click that noise occurred. Working back from the peak is
anchored to the click itself. There is a test for exactly this: a quieter
transient planted 400 ms before the real click, which a forward scan would
happily report as the answer.

The noise floor uses a **median**, not a mean. A mean would be dragged upwards by
the click it is being compared against, so a loud enough click could raise the
floor above its own detection threshold.

`measureLatency` returns `null` for a negative round trip. Sound cannot arrive
before it was played, so that result means the detector locked onto something
else, and a wrong number silently applied to every future take is much worse
than saying the measurement failed.

## The mix

`mixer.ts` is plain float arithmetic on plain arrays, kept away from anything
that decodes or writes a file, because mixing is where a take gets quietly
ruined and arithmetic is far easier to test than a file on a device.

Two things in it are worth knowing about.

**Sample rates are reconciled, always.** A track might be 48 kHz while the
recorder preset is 44.1 kHz. Mixing across that mismatch does not produce a
glitch that anyone would recognise as a bug: it detunes the voice slightly and
drifts it steadily further out of time, which reads as a latency problem and can
be chased forever. Linear interpolation is enough here, since the error sits in
the top octave and the two rates differ by under ten percent.

**Clipping is handled by measuring first and scaling once.** Clamping each
sample as it is written is what makes a loud take crunch: it flattens every peak
independently and adds harmonics nobody played. One gain change across the whole
file is inaudible by comparison. The result reports `limiterGain` so the UI can
say it happened rather than leaving the user wondering why the mix came back
quieter than the take.

## Trim and pad

`planAlignment` decides what happens at both ends.

At the front, the music is the reference and never moves. If compensation pulls
the voice back before the start of the mix, the overhanging samples are dropped
rather than shifting the music to accommodate them.

At the back the mix grows to hold whichever is longer. Someone who kept singing
past the end of the region meant to, and truncating to the music's length would
quietly cut the take.

## The output is an ordinary track

The mix is written into the same library folder the document picker and the
in-app browser write to, and becomes a `Track` through the same
`toSandboxTrack`. A take is not a second class of object: it can be played,
looped, renamed, scheduled and shared like anything else, and a rescan finds it
rather than duplicating it.

Filenames keep the artist in front (`Artist - Title (take …)`), because
`parseFilename` reads that convention back out, so a take files itself under the
same artist as its source instead of under "Unknown artist".

## The recorder has to be prepared, every take

`await recorder.prepareToRecordAsync()` before `record()`, and again for each
take, because stopping finalises the file the preparation set up.

Skipping it fails in the worst way available: `record()` returns without
complaint, the timer counts up, `stop()` resolves, and only `uri` gives it away
by being `null`. The take is gone with nothing pointing at why. Both
`useOverdubSession` and `useLatencyCalibration` prepare before recording.

In the session it happens during setup rather than at the punch-in, so the
`record()` call at the anchor stays a bare synchronous one. Preparing there would
put file setup in between the two position reads the anchor is derived from and
widen the very gap the midpoint trick exists to narrow.

## Headphones

Through a speaker the microphone records the backing track alongside the voice,
and it ends up in the mix twice, comb-filtered against itself. The UI says so.
This is a physical constraint, not something the code can fix.

The one exception is calibration, which *needs* the speaker, because the
microphone has to physically hear the click. The number it produces still applies
to headphone takes, since what is being measured is the hardware path rather than
the room.

## Limits

`MAX_OVERDUB_SOURCE_SECONDS` is 10 minutes. `decodeAudioData` expands an entire
file into float samples before anything can be done with it, at roughly 21 MB per
stereo minute, and an overdub holds two decoded buffers plus the mix at once. Past
that, refusing with a sentence beats being killed by the OS.

The audio mode is restored to playback-only when a take ends. Leaving recording
enabled keeps the iOS session in `playAndRecord`, which keeps the microphone
indicator lit and changes routing for ordinary playback afterwards.

## Not on web

The screen is native only. `useAudioRecorder` has a web implementation, but the
mixdown writes into the app sandbox, and web tracks are `blob:` URLs the library
store already refuses to persist, so a saved take would not survive a reload.

## What is not verified here

The pure half is covered by 77 tests: alignment maths, resampling, mixing,
limiting, click detection under noise, and the failure cases that must return
`null`. None of it needs a microphone.

What has not been run is the device half: whether a real take lands in time on
real hardware, and whether the calibration click survives the trip through a
particular phone's speaker and microphone. That needs a device.
