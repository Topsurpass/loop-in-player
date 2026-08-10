import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import type {
	ShouldStartLoadRequest,
	WebViewNavigation,
} from "react-native-webview/lib/WebViewTypes";
import { ListMusic } from "lucide-react-native";

import { BrowserAddressBar } from "../../components/browser/BrowserAddressBar";
import { BrowserStartPage } from "../../components/browser/BrowserStartPage";
import { DownloadBar } from "../../components/browser/DownloadBar";
import { PageLinksSheet } from "../../components/browser/PageLinksSheet";
import { Button } from "../../components/ui/Button";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useWebImport } from "../../hooks/useWebImport";
import {
	PAGE_SCAN_SCRIPT,
	audioLinkFromUrl,
	parsePageScan,
	resolveAddress,
	type PageAudioLink,
} from "../../services/web-import";
import { spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";

/**
 * In-app browser for getting audio files into the library.
 *
 * The point is to remove the round trip out to Chrome and back. A link to an
 * audio file never navigates: it is intercepted, downloaded into the same
 * sandbox folder the document picker writes to, and turned into a track by the
 * same code, so a downloaded file behaves exactly like an imported one.
 *
 * Interception happens on the URL alone, because `onShouldStartLoadWithRequest`
 * is answered synchronously and cannot wait on a request to ask the server what
 * something is. That catches direct links, which is most of them. For the rest,
 * "Find audio" reads the links the page is offering.
 */
export function BrowserScreen() {
	const colors = useThemeColors();
	const webViewRef = useRef<WebView>(null);

	const [url, setUrl] = useState("");
	const [loading, setLoading] = useState(false);
	const [canGoBack, setCanGoBack] = useState(false);
	const [canGoForward, setCanGoForward] = useState(false);

	const [links, setLinks] = useState<PageAudioLink[]>([]);
	const [linksVisible, setLinksVisible] = useState(false);

	const { active, notice, start, cancel, dismissNotice } = useWebImport();

	const submitAddress = useCallback((text: string) => {
		const address = resolveAddress(text);
		if (!address) return;
		setUrl(address.url);
	}, []);

	/**
	 * Decide whether to navigate or to download.
	 *
	 * Returning `false` stops the WebView dead, which matters for two different
	 * reasons: an audio URL would otherwise either download into the WebView's
	 * own storage where the library cannot see it, or render as a blank page.
	 */
	const shouldStartLoad = useCallback(
		(request: ShouldStartLoadRequest) => {
			const requested = request.url;

			// Anything that is not the web does not belong in this WebView.
			// `intent:` and `market:` links are how a page asks to open an app,
			// and `file:` would hand a remote page a reader for the sandbox.
			if (!/^https?:\/\//i.test(requested)) return false;

			const link = audioLinkFromUrl(requested);
			if (!link) return true;

			start(link);
			return false;
		},
		[start],
	);

	const onNavigationStateChange = useCallback((state: WebViewNavigation) => {
		setUrl(state.url);
		setCanGoBack(state.canGoBack);
		setCanGoForward(state.canGoForward);
	}, []);

	const findAudio = useCallback(() => {
		// Results arrive through onMessage. Clearing first means the sheet cannot
		// show the previous page's links while this page is still being read.
		setLinks([]);
		setLinksVisible(true);
		webViewRef.current?.injectJavaScript(PAGE_SCAN_SCRIPT);
	}, []);

	const hasPage = url.length > 0;

	return (
		<Screen edges={["top"]}>
			<ScreenHeader
				title="Find music"
				subtitle="Downloads go straight to your library"
			/>

			<BrowserAddressBar
				url={url}
				loading={loading}
				canGoBack={canGoBack}
				canGoForward={canGoForward}
				onSubmit={submitAddress}
				onBack={() => webViewRef.current?.goBack()}
				onForward={() => webViewRef.current?.goForward()}
				onReload={() => webViewRef.current?.reload()}
				onStop={() => webViewRef.current?.stopLoading()}
			/>

			{active || notice ? (
				<View style={{ marginTop: spacing.sm }}>
					<DownloadBar
						active={active}
						notice={notice}
						onCancel={cancel}
						onDismiss={dismissNotice}
					/>
				</View>
			) : null}

			<View className="mt-3 flex-1 overflow-hidden">
				{hasPage ? (
					<WebView
						ref={webViewRef}
						source={{ uri: url }}
						onShouldStartLoadWithRequest={shouldStartLoad}
						onNavigationStateChange={onNavigationStateChange}
						onLoadStart={() => setLoading(true)}
						onLoadEnd={() => setLoading(false)}
						onMessage={(event) =>
							setLinks(parsePageScan(event.nativeEvent.data))
						}
						// iOS hands back downloads it decided not to render. The URL
						// test has already run and said no, so this is the second
						// chance: a link with no extension that turned out to be a
						// file. Android has no equivalent callback.
						onFileDownload={({ nativeEvent }) => {
							const link = audioLinkFromUrl(nativeEvent.downloadUrl);
							if (link) start(link);
						}}
						allowsInlineMediaPlayback
						// Nothing here should autoplay audio over the user's music.
						mediaPlaybackRequiresUserAction
						// A page cannot ask to open a new window here, so a target=_blank
						// link would silently do nothing. Loading it in place is the
						// behaviour a phone browser has anyway.
						setSupportMultipleWindows={false}
						// Blocks a remote page from reading file:// URLs, which on
						// Android is the difference between a browser and a way to
						// hand the sandbox to any site that asks.
						allowFileAccess={false}
						allowFileAccessFromFileURLs={false}
						allowUniversalAccessFromFileURLs={false}
						javaScriptEnabled
						domStorageEnabled
						pullToRefreshEnabled
						style={{ backgroundColor: colors.background }}
					/>
				) : (
					<BrowserStartPage onOpen={setUrl} />
				)}
			</View>

			{hasPage ? (
				<View style={{ paddingVertical: spacing.sm }}>
					<Button
						label="Find audio on this page"
						variant="secondary"
						icon={<ListMusic size={16} color={colors.textPrimary} />}
						fullWidth
						onPress={findAudio}
					/>
				</View>
			) : null}

			<PageLinksSheet
				visible={linksVisible}
				links={links}
				onClose={() => setLinksVisible(false)}
				onSelect={(link) => {
					setLinksVisible(false);
					start(link);
				}}
			/>
		</Screen>
	);
}
