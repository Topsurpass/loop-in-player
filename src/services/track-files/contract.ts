import type { Track } from '../../types';

/** Outcome of a file operation, so callers can report precisely what happened. */
export type FileOperationResult =
  | { ok: true }
  /** The user declined the system prompt. Not an error, and not worth a toast. */
  | { ok: false; reason: 'cancelled' }
  /** The platform cannot do this at all. The UI should not have offered it. */
  | { ok: false; reason: 'unsupported'; message: string }
  | { ok: false; reason: 'failed'; message: string };

export interface RenamedFile {
  uri: string;
  filename: string;
}

/**
 * File operations, dispatched by where a track's file lives.
 *
 * Kept behind a contract because the three sources have genuinely different
 * powers, and the UI needs to ask rather than assume. See `capabilities.ts`.
 */
export interface TrackFileOperations {
  /**
   * Rename the file on disk. Only called when the track's capabilities say it
   * is possible; everything else falls back to a library-only title.
   */
  renameFile(track: Track, newFilename: string): Promise<FileOperationResult & { file?: RenamedFile }>;

  /** Remove the file from the device. May show a system confirmation. */
  deleteFile(track: Track): Promise<FileOperationResult>;
}
