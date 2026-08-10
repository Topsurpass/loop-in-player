# web-import

The in-app browser's logic: what the address bar means, whether a link is audio,
what to call the file, and how it gets into the library.

## What this is for

Getting a file into LoopWave meant leaving for Chrome, downloading, coming back,
and finding it through the document picker. Four steps for one file. This
collapses it: open a link to an audio file in the browser screen and it saves
straight into the library folder.

## What it deliberately does not do

It saves files a page **links to**. It reads `<a href>` values, which is to say
the downloads a site is already offering.

It does not touch `<audio>` sources, media fragments, blob URLs or network
traffic, so it does not extract streams from sites that do not offer downloads.
That is the line between an in-app browser and a stream ripper, and it is drawn
here rather than left to chance. It also means the feature simply does not work
on streaming sites, which is the intended outcome.

## The pieces

| Module | Does |
| --- | --- |
| `addressBar.ts` | URL or search query, and how to display a URL |
| `audioLink.ts` | Is this audio, and what should the file be called |
| `pageScan.ts` | The injected script, and parsing what it sends back |
| `download.ts` | Fetch into the sandbox, with progress and cancel |
| `sources.ts` | Starting points offered on the blank page |

Everything except `download.ts` is pure and covered by tests, which is the whole
reason the split exists: these are same-input-same-answer questions asked from
three different places, and the answer must not depend on which.

## Two bugs the tests caught

Both were found by tests failing, not by reading the code, and both are the kind
that survive a review.

**`localhost:8081` went to a search engine.** The first version tested for "does
this have a URI scheme" with `/^[a-z][a-z0-9+.-]*:/`, to keep `javascript:` out
of the address bar. That pattern reads `localhost:8081` as a scheme named
`localhost`, and `example.com:8080` as one named `example.com`, so any address
with a port was silently searched for instead of opened. The fix was deleting
the test: the three host patterns each allow only `:<digits>` after the host, so
`javascript:alert(1)` and `file:///x` fail all three on their own.

**`.mp3` became `mp3.mp3`.** Stripping the leading dot left `mp3`, which then
looks like a perfectly good stem. A file called `.mp3` has no name at all and
should become `Downloaded track.mp3`.

## Why the interception is URL-only

`onShouldStartLoadWithRequest` is answered synchronously. The WebView is asking
whether to navigate *right now* and cannot be kept waiting on a HEAD request, so
the decision is made from the URL alone. That catches direct links, which is most
of them.

`audioLinkFromResponse` is the version that uses headers, and it is better: a URL
like `/download?id=8412` says nothing while `Content-Type: audio/mpeg` settles
it. It runs where headers actually exist, which on iOS is `onFileDownload`. There
is no Android equivalent, and "Find audio on this page" is what covers the gap on
both.

## Why the extension matters so much

`toSandboxTrack` refuses anything `isSupportedAudioFile` rejects. A file saved
without a recognised extension is a file that downloads successfully and then
never appears, with nothing to explain why. That is why `safeAudioFilename` never
returns a name it could not give a playable extension, and why it prefers the
name the server sent over one derived from the URL.

Spaces and hyphens survive sanitising on purpose: `parseFilename` reads
"Artist - Title.mp3" to find the artist, and mangling those loses it.

## Downloads

One at a time. Concurrent downloads over a phone connection make each slower and
the progress unreadable, and the queue that would fix that is a lot of machinery
for a screen whose point is grabbing the occasional file.

No size limit. A lossless album is legitimately hundreds of megabytes, so a
cutoff would block real files; progress plus a cancel button lets the user decide
with the actual number in front of them.

A failed, cancelled or unplayable download deletes its file. Leaving a partial in
the library folder would have the next scan pick it up as a track.

The file lands where the document picker's files land and becomes a track through
the same `toSandboxTrack`, so a downloaded track is not a second kind of track:
it can be renamed, deleted, looped and scheduled like any other, and a later
rescan finds it rather than duplicating it.

## Not on web

The browser screen is native only, and the entry points are hidden there. A page
cannot embed and script a cross-origin site, so there would be nothing to
download from; and web tracks are `blob:` URLs that die on reload, which the
library store already refuses to persist. `download.web.ts` is a stub with the
same shape so the service imports cleanly into the web bundle.

## Untrusted input

Everything `parsePageScan` receives was produced by a web page. The shape is
checked field by field, every href goes through `audioLinkFromUrl` which accepts
only `http(s)`, results are deduplicated and capped, and a message that is not a
page scan returns `[]` rather than throwing, because the same channel carries
other messages.

The WebView runs with `allowFileAccess`, `allowFileAccessFromFileURLs` and
`allowUniversalAccessFromFileURLs` all off. On Android those are the difference
between a browser and a way to hand the app's sandbox to any site that asks.
