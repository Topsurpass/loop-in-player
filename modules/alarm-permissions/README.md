# alarm-permissions

Reports whether Android will actually let a scheduled track fire on time, and
opens the settings pages that fix it when it will not.

## Why this exists

Scheduled playback shipped on top of `expo-notifications`, which was the right
call: it already stores schedules, re-arms them after a reboot or an app update,
and calls `setExactAndAllowWhileIdle`. None of that is worth rebuilding.

What it does not do is tell anyone when it cannot keep its promise. Two Android
settings quietly change what a schedule means:

**Exact alarms.** From Android 12, `SCHEDULE_EXACT_ALARM` is user-grantable and
revocable. Look at `ExpoSchedulingDelegate.setupAlarm`: when
`canScheduleExactAlarms()` is false it falls through to `setAndAllowWhileIdle`,
an inexact alarm the system is free to delay to batch with others. No error, no
warning. A 07:00 alarm arrives at 07:09 and the app looks broken for reasons the
user cannot see.

**Full screen intent.** What lets a schedule start on a locked screen with no
tap. Granted on install below Android 14; from 14 the system reserves automatic
grants for calling and alarm clock apps, so a music player has to ask.

Neither can be requested from a dialog. They are "special access" settings, so
the only move available is to send the user to the right page.

## Contract

```ts
alarmPermissionsSupported: boolean
getAlarmReadiness(): { exactAlarms: boolean; fullScreenIntent: boolean }
openExactAlarmSettings(): void
openFullScreenIntentSettings(): void
```

Android only. Everywhere else both answers are `true`, which is accurate rather
than a fallback: iOS has no exact-alarm permission and its scheduled
notifications already fire on time, and on web scheduling only runs while the tab
is open.

`src/services/scheduler/alarmWarnings.ts` turns the readings into what to show,
and is pure so the wording and the quiet-by-default rule are testable.
`src/hooks/useAlarmWarnings.ts` re-reads on every foreground, which matters
because returning from the settings page this module just opened is exactly when
the answer changes.

## The other half: starting without a tap

The permission is only useful alongside
`patches/expo-notifications+57.0.9.patch`, ten lines in
`ExpoNotificationBuilder.build()`. When a notification's data carries
`loopwaveAlarm`, it gets `CATEGORY_ALARM`, `PRIORITY_MAX`, and a full screen
intent.

The full screen intent is the *same* `PendingIntent` as the tap, so the app
lands in the JS notification-response handler either way and there is no second
code path to keep working.

Android's rule, which is worth stating plainly rather than discovering later: a
full screen intent launches directly when the screen is locked, and degrades to
a heads up notification when it is not. A morning alarm on a locked phone starts
by itself. A schedule that fires while the user is looking at the phone still
needs the tap.

## Permissions

Declared in this module's `AndroidManifest.xml`, so they travel with the code
that reads them, and the Gradle manifest merger folds them into the app.

They are also listed in `app.json` under `android.permissions`. That is
belt-and-braces rather than an accident: `android.blockedPermissions` in
`app.json` overrides everything, including a library manifest, and it silently
stripped `RECORD_AUDIO` from the build for a whole release of the overdub
feature. Being explicit in the one file that can veto them makes the intent
visible where the veto lives. The merger deduplicates, so the two declarations
cost nothing.

`USE_EXACT_ALARM` is deliberately not used. It is granted automatically and needs
no settings trip, but Google Play restricts it to apps whose core function is an
alarm clock or calendar. LoopWave is a music player with a scheduling feature,
which is not that, and shipping it would be inviting a review rejection.
`SCHEDULE_EXACT_ALARM` is the honest one.

## What is not verified here

The Kotlin has not been compiled: there is no Android SDK in the development
environment. Autolinking resolution is verified, the manifest parses, the patch
reverses and reapplies cleanly, and the TypeScript side is covered by tests. The
grant flow itself needs a device on Android 12+ (and 14+ for full screen
intents).
