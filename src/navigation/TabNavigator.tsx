import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BottomTabBar,
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { Library, ListMusic, Settings2 } from 'lucide-react-native';

import { HomeScreen } from '../screens/home/HomeScreen';
import { PlaylistsScreen } from '../screens/playlists/PlaylistsScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { MiniPlayer } from '../components/player/MiniPlayer';
import { fontFamily, fontSize, spacing } from '../theme/tokens';
import { useThemeColors } from '../theme/ThemeProvider';
import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

/**
 * Tab bar with the mini player docked above it.
 *
 * Rendering the mini player as part of the tab bar rather than inside each
 * screen means it never unmounts on a tab change, so it does not flicker and
 * its progress subscription survives navigation.
 */
function TabBarWithMiniPlayer(props: BottomTabBarProps) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();

  return (
    <View style={{ backgroundColor: colors.background }}>
      <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xs }}>
        <MiniPlayer onPress={() => navigation.navigate('Player')} />
      </View>
      <BottomTabBar {...props} insets={insets} />
    </View>
  );
}

export function TabNavigator() {
  const colors = useThemeColors();

  return (
    <Tab.Navigator
      tabBar={(props) => <TabBarWithMiniPlayer {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 60,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontFamily: fontFamily.bodyMedium,
          fontSize: fontSize.caption,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: 'Library',
          tabBarIcon: ({ color, focused }) => (
            <Library size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
          ),
        }}
      />
      <Tab.Screen
        name="Playlists"
        component={PlaylistsScreen}
        options={{
          tabBarLabel: 'Playlists',
          tabBarIcon: ({ color, focused }) => (
            <ListMusic size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
          ),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarLabel: 'Settings',
          tabBarIcon: ({ color, focused }) => (
            <Settings2 size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
