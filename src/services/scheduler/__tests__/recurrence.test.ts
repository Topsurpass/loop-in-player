import type { PlaybackSchedule, Weekday } from '../../../types';
import {
  describeRecurrence,
  isDue,
  isValidTime,
  millisecondsUntilNext,
  nextOccurrence,
} from '../recurrence';

function schedule(overrides: Partial<PlaybackSchedule> = {}): PlaybackSchedule {
  return {
    id: 's1',
    label: 'Practice',
    trackIds: ['t1'],
    hour: 7,
    minute: 30,
    weekdays: [],
    enabled: true,
    startSavedLoop: false,
    createdAt: 0,
    lastFiredAt: null,
    ...overrides,
  };
}

/** A local-time Date, so the tests read as wall clock rather than epoch maths. */
function at(year: number, month: number, day: number, hour: number, minute: number, second = 0): Date {
  return new Date(year, month - 1, day, hour, minute, second, 0);
}

// 2026-08-10 is a Monday.
const MONDAY_6AM = at(2026, 8, 10, 6, 0);
const MONDAY_8AM = at(2026, 8, 10, 8, 0);

describe('isValidTime', () => {
  it('accepts the full day', () => {
    expect(isValidTime(0, 0)).toBe(true);
    expect(isValidTime(23, 59)).toBe(true);
  });

  it('rejects anything outside it', () => {
    expect(isValidTime(24, 0)).toBe(false);
    expect(isValidTime(-1, 0)).toBe(false);
    expect(isValidTime(12, 60)).toBe(false);
    expect(isValidTime(1.5, 0)).toBe(false);
    expect(isValidTime(NaN, 0)).toBe(false);
  });
});

describe('nextOccurrence: one-off schedules', () => {
  it('fires later today when the time has not passed', () => {
    expect(nextOccurrence(schedule(), MONDAY_6AM)).toEqual(at(2026, 8, 10, 7, 30));
  });

  it('rolls to tomorrow when the time has passed', () => {
    expect(nextOccurrence(schedule(), MONDAY_8AM)).toEqual(at(2026, 8, 11, 7, 30));
  });

  it('does not fire again once it has run', () => {
    const fired = schedule({ lastFiredAt: MONDAY_6AM.getTime() });
    expect(nextOccurrence(fired, MONDAY_8AM)).toBeNull();
  });

  it('treats the exact current minute as already gone', () => {
    expect(nextOccurrence(schedule(), at(2026, 8, 10, 7, 30))).toEqual(at(2026, 8, 11, 7, 30));
  });
});

describe('nextOccurrence: repeating schedules', () => {
  it('finds the next matching weekday', () => {
    const s = schedule({ weekdays: [3] as Weekday[] });
    expect(nextOccurrence(s, MONDAY_6AM)).toEqual(at(2026, 8, 12, 7, 30));
  });

  it('fires today when today matches and the time is still ahead', () => {
    const s = schedule({ weekdays: [1] as Weekday[] });
    expect(nextOccurrence(s, MONDAY_6AM)).toEqual(at(2026, 8, 10, 7, 30));
  });

  it('waits a week when today matches but the time has gone', () => {
    const s = schedule({ weekdays: [1] as Weekday[] });
    expect(nextOccurrence(s, MONDAY_8AM)).toEqual(at(2026, 8, 17, 7, 30));
  });

  it('keeps repeating after it has fired before, unlike a one-off', () => {
    const s = schedule({ weekdays: [1] as Weekday[], lastFiredAt: MONDAY_6AM.getTime() });
    expect(nextOccurrence(s, MONDAY_8AM)).toEqual(at(2026, 8, 17, 7, 30));
  });

  it('picks the soonest of several days', () => {
    const s = schedule({ weekdays: [1, 3, 5] as Weekday[] });
    expect(nextOccurrence(s, MONDAY_8AM)).toEqual(at(2026, 8, 12, 7, 30));
  });

  it('handles every day', () => {
    const s = schedule({ weekdays: [0, 1, 2, 3, 4, 5, 6] as Weekday[] });
    expect(nextOccurrence(s, MONDAY_8AM)).toEqual(at(2026, 8, 11, 7, 30));
  });

  it('crosses a month boundary', () => {
    const s = schedule({ weekdays: [1] as Weekday[] });
    expect(nextOccurrence(s, at(2026, 8, 31, 9, 0))).toEqual(at(2026, 9, 7, 7, 30));
  });

  it('keeps the wall-clock time across a daylight-saving change', () => {
    // Epoch arithmetic would drift this to 06:30 or 08:30 depending on the
    // direction of the change; building a local Date per day does not.
    const s = schedule({ weekdays: [0, 1, 2, 3, 4, 5, 6] as Weekday[] });
    const next = nextOccurrence(s, at(2026, 3, 28, 9, 0));
    expect(next?.getHours()).toBe(7);
    expect(next?.getMinutes()).toBe(30);
  });
});

describe('nextOccurrence: when there is nothing to fire', () => {
  it('returns null when disabled', () => {
    expect(nextOccurrence(schedule({ enabled: false }), MONDAY_6AM)).toBeNull();
  });

  it('returns null with no tracks', () => {
    expect(nextOccurrence(schedule({ trackIds: [] }), MONDAY_6AM)).toBeNull();
  });

  it('returns null for an impossible time', () => {
    expect(nextOccurrence(schedule({ hour: 99 }), MONDAY_6AM)).toBeNull();
  });
});

describe('isDue', () => {
  it('is due within the tolerance window', () => {
    expect(isDue(schedule(), at(2026, 8, 10, 7, 30))).toBe(true);
    expect(isDue(schedule(), at(2026, 8, 10, 7, 30, 45))).toBe(true);
  });

  it('is not due before the time', () => {
    expect(isDue(schedule(), at(2026, 8, 10, 7, 29))).toBe(false);
  });

  it('is not due once the window has passed', () => {
    expect(isDue(schedule(), at(2026, 8, 10, 7, 32))).toBe(false);
  });

  it('does not fire the same occurrence twice', () => {
    const target = at(2026, 8, 10, 7, 30).getTime();
    const s = schedule({ lastFiredAt: target });
    expect(isDue(s, at(2026, 8, 10, 7, 30, 30))).toBe(false);
  });

  it('still fires today when it last fired yesterday', () => {
    const s = schedule({
      weekdays: [0, 1, 2, 3, 4, 5, 6] as Weekday[],
      lastFiredAt: at(2026, 8, 9, 7, 30).getTime(),
    });
    expect(isDue(s, at(2026, 8, 10, 7, 30))).toBe(true);
  });

  it('respects the weekday filter', () => {
    const s = schedule({ weekdays: [3] as Weekday[] });
    expect(isDue(s, at(2026, 8, 10, 7, 30))).toBe(false);
    expect(isDue(s, at(2026, 8, 12, 7, 30))).toBe(true);
  });

  it('is never due when disabled or empty', () => {
    expect(isDue(schedule({ enabled: false }), at(2026, 8, 10, 7, 30))).toBe(false);
    expect(isDue(schedule({ trackIds: [] }), at(2026, 8, 10, 7, 30))).toBe(false);
  });
});

describe('millisecondsUntilNext', () => {
  it('measures the gap to the next fire', () => {
    expect(millisecondsUntilNext(schedule(), MONDAY_6AM)).toBe(90 * 60 * 1000);
  });

  it('is null when nothing is scheduled', () => {
    expect(millisecondsUntilNext(schedule({ enabled: false }), MONDAY_6AM)).toBeNull();
  });
});

describe('describeRecurrence', () => {
  it('describes each shape in words', () => {
    expect(describeRecurrence(schedule())).toBe('Once at 07:30');
    expect(describeRecurrence(schedule({ weekdays: [0, 1, 2, 3, 4, 5, 6] as Weekday[] }))).toBe(
      'Every day at 07:30',
    );
    expect(describeRecurrence(schedule({ weekdays: [1, 2, 3, 4, 5] as Weekday[] }))).toBe(
      'Weekdays at 07:30',
    );
    expect(describeRecurrence(schedule({ weekdays: [0, 6] as Weekday[] }))).toBe('Weekends at 07:30');
    expect(describeRecurrence(schedule({ weekdays: [3, 1] as Weekday[] }))).toBe('Mon, Wed at 07:30');
  });

  it('pads the time', () => {
    expect(describeRecurrence(schedule({ hour: 9, minute: 5 }))).toBe('Once at 09:05');
  });
});
