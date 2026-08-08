# media-library

Finds the audio files LoopWave can play, and brings new ones in.

## The platform split is real

| | Android | iOS |
|---|---|---|
| Source | MediaStore, via `expo-media-library/legacy` | The app's own sandbox, via `expo-file-system` |
| Permission | `READ_MEDIA_AUDIO` (granular, audio only) | none exists |
| Finds existing device music | yes | **no** |
| Duration | from MediaStore | decoded per file (`durationProbe.ts`) |

iOS keeps the Music app's library behind `MPMediaLibrary`, which no Expo module
wraps. `expo-media-library` on iOS covers the Photos library and returns no
audio at all. So on iOS the library is whatever the user puts into the app:
imported through the document picker, dropped into the LoopWave folder in the
Files app, AirDropped, or copied over with iTunes file sharing.

The permission screen reads `canEnumerateSystemLibrary` and shows the import
flow instead of a prompt on iOS, rather than showing a permission button that
would do nothing.

**If full iOS music library access is a requirement**, it needs a native module
wrapping `MPMediaLibrary` plus the `NSAppleMusicUsageDescription` entitlement.
That is a bare-workflow addition; the `MediaLibraryStrategy` contract is the
seam it would slot into, with no changes above this directory.

## Why the legacy MediaLibrary API

`expo-media-library`'s current `Query` API returns `AssetMetadata`, which has no
`uri`. Building a playable track from it costs an extra async native call per
asset. The legacy `getAssetsAsync` returns filename, uri, duration, and creation
time in one page, which is exactly what a scan needs.

## Metadata

Neither platform hands back embedded ID3 tags through an Expo module, so artist
and title are parsed from filenames (`metadata.ts`) against the naming
conventions music files actually use, and album is inferred from the containing
folder. All of it is pure and covered by `__tests__/metadata.test.ts`.

Reading real embedded tags and artwork needs a native tag parser. `parseFilename`
is the seam for that.

## Files

- `contract.ts` — the interface both platforms satisfy
- `androidStrategy.ts` — MediaStore scanning
- `iosStrategy.ts` — sandbox walking
- `importFiles.ts` — document picker import, copies files into the app so their URIs stay valid
- `durationProbe.ts` — decodes a file just far enough to read its duration
- `metadata.ts` — pure filename and path parsing

## Tests

```bash
npx jest src/services/media-library
```
