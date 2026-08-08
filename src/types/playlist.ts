import type { TrackId } from "./track";

export interface Playlist {
	id: string;
	name: string;
	/** Ordered track ids. Order is user-controlled via drag to reorder. */
	trackIds: TrackId[];
	createdAt: number;
	updatedAt: number;
}

/**
 * Playlists the app derives rather than stores. They appear alongside real
 * playlists in the UI but cannot be renamed, reordered, or deleted.
 */
export type VirtualPlaylistId = "saved-loops" | "favorites" | "recently-played";
