import { useCallback, useEffect, useRef, useState } from "react";

import {
	downloadAudioLink,
	type AudioLink,
	type DownloadHandle,
} from "../services/web-import";
import { useLibraryStore } from "../stores/useLibraryStore";

export interface ActiveDownload {
	link: AudioLink;
	bytesWritten: number;
	/** `-1` until the server says, and sometimes forever. */
	totalBytes: number;
}

export type DownloadNotice =
	| { kind: "saved"; title: string }
	| { kind: "cancelled" }
	| { kind: "unplayable" }
	| { kind: "failed"; message: string }
	| { kind: "already-downloading" };

export interface WebImportApi {
	active: ActiveDownload | null;
	notice: DownloadNotice | null;
	start: (link: AudioLink) => void;
	cancel: () => void;
	dismissNotice: () => void;
}

/**
 * One download at a time, with progress, and the track added to the library.
 *
 * One at a time on purpose. Concurrent downloads over a phone connection make
 * each slower and the progress unreadable, and the queue that would fix that is
 * a lot of machinery for a screen whose whole point is grabbing the occasional
 * file. A second tap says so rather than being ignored.
 */
export function useWebImport(): WebImportApi {
	const [active, setActive] = useState<ActiveDownload | null>(null);
	const [notice, setNotice] = useState<DownloadNotice | null>(null);

	const handleRef = useRef<DownloadHandle | null>(null);
	// Progress arrives after the screen may have gone. Writing state then is the
	// classic way to leak an update into an unmounted tree.
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			// Leaving a download running with nowhere to report to would write a
			// file the user can no longer see the progress of or stop.
			handleRef.current?.cancel();
			handleRef.current = null;
		};
	}, []);

	const start = useCallback((link: AudioLink) => {
		if (handleRef.current) {
			setNotice({ kind: "already-downloading" });
			return;
		}

		setNotice(null);
		setActive({ link, bytesWritten: 0, totalBytes: -1 });

		const handle = downloadAudioLink(link, (progress) => {
			if (!mountedRef.current) return;
			setActive({
				link,
				bytesWritten: progress.bytesWritten,
				totalBytes: progress.totalBytes,
			});
		});
		handleRef.current = handle;

		void handle.outcome.then((outcome) => {
			handleRef.current = null;
			if (!mountedRef.current) return;

			setActive(null);

			if (outcome.status === "saved") {
				useLibraryStore.getState().addTracks([outcome.track]);
				setNotice({ kind: "saved", title: outcome.track.title });
				return;
			}

			setNotice(
				outcome.status === "failed"
					? { kind: "failed", message: outcome.message }
					: { kind: outcome.status },
			);
		});
	}, []);

	const cancel = useCallback(() => {
		handleRef.current?.cancel();
	}, []);

	const dismissNotice = useCallback(() => setNotice(null), []);

	return { active, notice, start, cancel, dismissNotice };
}
