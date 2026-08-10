# remote-commands

Next and previous track buttons on the lock screen, the notification shade, a
car head unit, and a Bluetooth headset.

## Why this exists

expo-audio has no next/previous, on purpose. One `AudioPlayer` holds one media
item, so there is nothing for it to step to: on Android it strips
`COMMAND_SEEK_TO_NEXT_MEDIA_ITEM` and friends from the session, and on iOS it
never registers `nextTrackCommand`. Without them the lock screen offers ±10s
seek and nothing else, so changing track means unlocking the phone and opening
the app.

LoopWave does have a queue. It just lives in JS, in `usePlaybackStore`, which is
somewhere neither platform's media session can see. This module is the wire
between the two.

## Contract

```ts
isRemoteCommandsAvailable(): boolean
setRemoteCommandsEnabled(enabled: boolean): void
addRemoteCommandListener(cb: (command: 'next' | 'previous') => void): EventSubscription
```

One event, two values. Everything degrades to a no-op when the native module is
absent (web, Expo Go, any build made before this module existed), because a
missing lock screen button is a small loss and a crash on launch is not.

`src/hooks/useRemoteCommands.ts` installs it, and
`src/services/audio-engine/remoteCommands.ts` decides what a press means. The
routing is kept out of the hook so it can be tested without a renderer or a
native module.

## iOS: nothing is patched

`MPRemoteCommandCenter.shared()` is a process-wide singleton, targets from
different owners coexist on it, and expo-audio only ever touches `play`,
`pause`, `togglePlayPause`, `changePlaybackPosition` and the two skip-interval
commands. The two track commands are unclaimed, so this module adds its own
targets alongside and no expo-audio source is involved.

That also means expo-audio's `disableRemoteCommands()` cannot switch these off
by accident. It disables the six commands it registered and leaves these alone.

## Android: expo-audio is patched

Android allows one media notification per app and expo-audio's
`AudioControlsService` owns it. A second `MediaSession` would mean a second
notification in the shade with the system choosing between them, so instead
`patches/expo-audio+57.0.3.patch` changes two files:

- `AudioMediaSessionCallback.kt` stops removing the four track commands. This is
  what lets hardware and Bluetooth media keys through at all: the system turns
  `KEYCODE_MEDIA_NEXT` into `COMMAND_SEEK_TO_NEXT_MEDIA_ITEM` and drops it if the
  session says it is unavailable.
- `AudioControlsService.kt` wraps the session player in a `ForwardingPlayer`
  unconditionally (upstream only wraps live streams), answers those four
  commands by broadcasting instead of moving an ExoPlayer playlist that was
  never populated, and adds the buttons to the notification.

This module registers a `BroadcastReceiver` for that intent and forwards it to
JS. A broadcast rather than a direct call because it needs no compile-time
dependency in either direction: the patch does not know this module exists, and
this module does not link against expo-audio. If the patch is ever dropped the
app still builds and runs, with the buttons simply absent on Android.

The intent is package-restricted at the sender and the receiver is registered
`RECEIVER_NOT_EXPORTED`, so no other app can drive playback with it.

### The three Android paths, all arriving at the same place

| Press | Route |
| --- | --- |
| Notification / lock screen, Android 13+ | `CommandButton` with a player command → session → wrapped player → broadcast |
| Notification, Android 12L and below | `PendingIntent` → `onStartCommand` → broadcast |
| Bluetooth, headset, car, Wear | media key → session → wrapped player → broadcast |

The Android 13+ buttons use *player* commands rather than custom session
commands specifically so the first and third rows share a route.

### Button layout

Previous / play-pause / next take the three collapsed-view slots, which is where
every other music app puts them. The ±10s seek buttons still work but move to
the overflow, so both sets stay reachable rather than trading one for the other.

## Shared constants

The action string and extras are duplicated in two places that share nothing
else, and both must change together:

- `patches/expo-audio+57.0.3.patch` → `AudioControlsService.Companion`
- `android/src/main/java/expo/modules/remotecommands/RemoteCommandsModule.kt`

The receiver drops any command outside `next` / `previous`, so a version skew
between them shows up as buttons that do nothing rather than as a crash.

## When expo-audio is upgraded

`patch-package` fails loudly on `npm install` if the patched files have moved.
That is the intended behaviour: re-derive the patch against the new source
rather than suppressing it. The iOS half needs no attention, since it touches no
expo-audio code.

## What is not verified here

The Swift and Kotlin in this module, and the patch, have not been compiled.
There is no Android SDK or Xcode in the development environment. Autolinking
resolution is verified (`expo-modules-autolinking resolve` finds the module on
both platforms with the right class and pod names), the patch is verified to
reverse and reapply cleanly, and the TypeScript side is covered by tests. The
native build itself needs a run on a device.
