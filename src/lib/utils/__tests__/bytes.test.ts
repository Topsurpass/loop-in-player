import { formatBytes, formatTransfer, transferRatio } from '../bytes';

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [512, '512 B'],
    [999, '999 B'],
    [1000, '1.0 KB'],
    [1500, '1.5 KB'],
    [9999, '10.0 KB'],
    [1_000_000, '1.0 MB'],
    [5_400_000, '5.4 MB'],
    [12_000_000, '12 MB'],
    [1_000_000_000, '1.0 GB'],
  ])('formats %p as %p', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });

  it('stops at GB rather than inventing a unit', () => {
    expect(formatBytes(5_000_000_000_000)).toContain('GB');
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    'returns empty for the unusable value %p',
    (bytes) => {
      expect(formatBytes(bytes)).toBe('');
    },
  );
});

describe('formatTransfer', () => {
  it('shows both sides when the total is known', () => {
    expect(formatTransfer(2_100_000, 5_400_000)).toBe('2.1 MB of 5.4 MB');
  });

  // A chunked response has no Content-Length, so -1 is common rather than rare.
  it.each([-1, 0])('shows only progress when the total is %p', (total) => {
    expect(formatTransfer(2_100_000, total)).toBe('2.1 MB');
  });
});

describe('transferRatio', () => {
  it('returns the fraction complete', () => {
    expect(transferRatio(50, 200)).toBe(0.25);
  });

  it.each([-1, 0])('returns null for an unknown total (%p)', (total) => {
    expect(transferRatio(50, total)).toBeNull();
  });

  // A server that undercounts Content-Length must not push the bar past its end.
  it('clamps to 1', () => {
    expect(transferRatio(300, 200)).toBe(1);
  });
});
