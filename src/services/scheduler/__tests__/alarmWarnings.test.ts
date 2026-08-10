import { alarmWarningsFor } from '../alarmWarnings';

const ALL_GOOD = { exactAlarms: true, fullScreenIntent: true };
const NO_EXACT = { exactAlarms: false, fullScreenIntent: true };
const NO_FULL_SCREEN = { exactAlarms: true, fullScreenIntent: false };
const NEITHER = { exactAlarms: false, fullScreenIntent: false };

describe('alarmWarningsFor', () => {
  it('says nothing when both settings are granted', () => {
    expect(alarmWarningsFor(ALL_GOOD, true)).toEqual([]);
  });

  // iOS, web, and Android below 12 all report unrestricted. The banner must
  // never appear there.
  it('says nothing on a platform without these restrictions', () => {
    expect(alarmWarningsFor(ALL_GOOD, true)).toEqual([]);
  });

  it('warns that schedules will be late when exact alarms are denied', () => {
    const warnings = alarmWarningsFor(NO_EXACT, true);
    expect(warnings.map((warning) => warning.kind)).toEqual(['inexact']);
  });

  it('warns that a tap is needed when full screen intents are denied', () => {
    const warnings = alarmWarningsFor(NO_FULL_SCREEN, true);
    expect(warnings.map((warning) => warning.kind)).toEqual(['needs-tap']);
  });

  it('shows both, lateness first, when neither is granted', () => {
    const warnings = alarmWarningsFor(NEITHER, true);
    expect(warnings.map((warning) => warning.kind)).toEqual([
      'inexact',
      'needs-tap',
    ]);
  });

  // A permanent banner is a banner nobody reads. Neither setting costs the user
  // anything until a schedule depends on it.
  it.each([
    ['exact alarms denied', NO_EXACT],
    ['full screen denied', NO_FULL_SCREEN],
    ['neither granted', NEITHER],
  ])('stays quiet with no enabled schedules (%s)', (_label, readiness) => {
    expect(alarmWarningsFor(readiness, false)).toEqual([]);
  });

  it('gives every warning something to say and something to do', () => {
    for (const warning of alarmWarningsFor(NEITHER, true)) {
      expect(warning.title.length).toBeGreaterThan(0);
      expect(warning.description.length).toBeGreaterThan(0);
      expect(warning.actionLabel.length).toBeGreaterThan(0);
    }
  });
});
