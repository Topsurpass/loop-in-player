const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/**
 * Human-readable byte count, for download progress.
 *
 * Decimal units rather than binary, because that is what a browser and a phone's
 * storage screen both show and matching them beats being technically correct
 * about 1024.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1000) return `${Math.round(bytes)} B`;

  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }

  // One decimal below 10 keeps "1.4 MB" readable without "1.43 MB" noise.
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${UNITS[unit]}`;
}

/**
 * "2.1 MB of 5.4 MB", or just the amount so far when the total is unknown.
 *
 * A server is not obliged to send Content-Length, and a chunked response has
 * none, so `totalBytes` is `-1` more often than it looks. Inventing a percentage
 * from that would show a progress bar that never moves.
 */
export function formatTransfer(bytesWritten: number, totalBytes: number): string {
  const done = formatBytes(bytesWritten);
  if (totalBytes <= 0) return done;
  return `${done} of ${formatBytes(totalBytes)}`;
}

/** Fraction complete, or `null` when the total is unknown. */
export function transferRatio(bytesWritten: number, totalBytes: number): number | null {
  if (totalBytes <= 0) return null;
  return Math.min(1, Math.max(0, bytesWritten / totalBytes));
}
