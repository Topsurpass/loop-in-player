import type { NavigatorScreenParams } from '@react-navigation/native';

/** Bottom tabs. Search and the player live in the root stack, not here. */
export type TabParamList = {
  Home: undefined;
  Playlists: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Onboarding: undefined;
  Permissions: undefined;
  Scan: undefined;
  Tabs: NavigatorScreenParams<TabParamList>;
  Player: undefined;
  Search: undefined;
  SavedLoops: undefined;
  Schedules: undefined;
  /** In-app browser for downloading audio into the library. Native only. */
  Browser: undefined;
  /** Record a new part over an existing track. Native only. */
  Overdub: { trackId?: string } | undefined;
  ScheduleEditor: { scheduleId?: string };
  PlaylistDetail: { playlistId: string };
  /** Album and artist detail share one screen, distinguished by `kind`. */
  Collection: { kind: 'album' | 'artist' | 'favourites'; value: string };
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // Makes `useNavigation()` typed everywhere without a generic at each call site.
    interface RootParamList extends RootStackParamList {}
  }
}
