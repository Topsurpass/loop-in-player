/**
 * Turns the two Android alarm settings into something to show the user.
 *
 * Pure and separate from the screen so the wording and, more importantly, the
 * rule about when to say nothing at all are testable.
 *
 * The rule matters because both settings are permanently false-ish on some
 * devices and a permanent banner is a banner nobody reads. Neither is worth
 * mentioning until the user actually has a schedule that depends on it.
 */

import type { AlarmReadiness } from '../../../modules/alarm-permissions';

export type AlarmWarningKind = 'inexact' | 'needs-tap';

export interface AlarmWarning {
  kind: AlarmWarningKind;
  title: string;
  description: string;
  actionLabel: string;
}

const INEXACT: AlarmWarning = {
  kind: 'inexact',
  title: 'Schedules may run late',
  description:
    'Android is batching LoopWave’s alarms with others to save battery, which can delay a schedule by several minutes. Allow exact alarms to have them start on the minute.',
  actionLabel: 'Allow exact alarms',
};

const NEEDS_TAP: AlarmWarning = {
  kind: 'needs-tap',
  title: 'Schedules need a tap to start',
  description:
    'Without full screen notifications, a schedule shows up on the lock screen and waits. Allow them and the music starts on its own.',
  actionLabel: 'Allow full screen notifications',
};

/**
 * Which warnings to show, most severe first.
 *
 * "Late" outranks "needs a tap": a schedule that runs late has already failed at
 * the thing it was set up to do, whereas one that needs a tap still happens at
 * the right moment. Showing both at once is fine and honest, since they are
 * separate settings with separate fixes.
 */
export function alarmWarningsFor(
  readiness: AlarmReadiness,
  hasEnabledSchedules: boolean,
): AlarmWarning[] {
  if (!hasEnabledSchedules) return [];

  const warnings: AlarmWarning[] = [];
  if (!readiness.exactAlarms) warnings.push(INEXACT);
  if (!readiness.fullScreenIntent) warnings.push(NEEDS_TAP);
  return warnings;
}
