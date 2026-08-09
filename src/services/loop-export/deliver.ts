import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { LoopClip } from './exportLoop';
import type { DeliveryResult } from './contract';

/** Clips live in cache: they are disposable once handed to the share sheet. */
const CLIP_FOLDER = 'loop-clips';

/**
 * Hand a clip to the platform share sheet.
 *
 * `expo-sharing` opens the OS sheet, which is what puts Bluetooth, AirDrop,
 * WhatsApp, email and everything else the user has installed in one list, with
 * no per-service integration to write or maintain.
 *
 * The file goes in the cache directory rather than documents: once shared, the
 * copy has served its purpose, and leaving 10MB clips in the library folder
 * would make them show up as tracks on the next scan.
 */
export async function deliverClip(clip: LoopClip): Promise<DeliveryResult> {
  try {
    if (!(await Sharing.isAvailableAsync())) {
      return { ok: false, message: 'Sharing is not available on this device.' };
    }

    const directory = new Directory(Paths.cache, CLIP_FOLDER);
    if (!directory.exists) directory.create({ intermediates: true });

    const file = new File(directory, clip.filename);
    // Overwrite a clip of the same region rather than accumulating copies.
    if (file.exists) file.delete();
    file.create();
    file.write(clip.bytes);

    await Sharing.shareAsync(file.uri, {
      mimeType: 'audio/wav',
      UTI: 'public.wav',
      dialogTitle: 'Share loop',
    });

    return { ok: true };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `The clip could not be shared. ${detail}` };
  }
}
