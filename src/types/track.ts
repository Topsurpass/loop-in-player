/**
 * Domain model for a single playable audio file on the device.
 *
 * `id` is stable across app restarts so saved loops and playlists survive a
 * rescan. Android uses the MediaStore asset id, iOS uses a hash of the file's
 * sandbox-relative path (see `services/media-library`).
 */
export type TrackId = string;

export interface Track {
	id: TrackId;
	/** Playable URI. `file://` on both platforms. */
	uri: string;
	title: string;
	artist: string;
	album: string;
	/** Total length in seconds. */
	duration: number;
	/** Epoch milliseconds the file became available on the device. */
	dateAdded: number;
	/** Original filename including extension, kept for display and re-parsing. */
	filename: string;
	/** File size in bytes when the platform reports it. */
	size?: number;
	/** Embedded or sidecar artwork URI when the platform reports it. */
	artworkUri?: string;
	/**
	 * True when `uri` only resolves for the current session.
	 *
	 * Set by the web strategy, whose `blob:` object URLs are revoked on unload.
	 * The library store refuses to persist these, because a cached row pointing
	 * at a dead URL looks playable and is not.
	 */
	ephemeral?: boolean;
}

/** Ways the library list can be ordered. Persisted in settings. */
export type TrackSortKey =
	"title" | "artist" | "album" | "dateAdded" | "duration";

export type SortDirection = "asc" | "desc";

export interface TrackSort {
	key: TrackSortKey;
	direction: SortDirection;
}
