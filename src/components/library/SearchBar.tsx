import { TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';

import { fontFamily, fontSize, radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { IconButton } from '../ui/IconButton';

export interface SearchBarProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmit?: () => void;
}

/** Rounded search field with a clear affordance once there is something to clear. */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search songs, artists, albums',
  autoFocus = false,
  onSubmit,
}: SearchBarProps) {
  const colors = useThemeColors();

  return (
    <View
      className="bg-surface border-border flex-row items-center border"
      style={{ borderRadius: radii.pill, paddingLeft: spacing.lg, height: 48 }}
    >
      <Search size={18} color={colors.textSecondary} />

      <TextInput
        accessibilityLabel="Search your library"
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        style={{
          flex: 1,
          marginLeft: spacing.sm,
          color: colors.textPrimary,
          fontFamily: fontFamily.body,
          fontSize: fontSize.body,
          // Android centres poorly without an explicit zero here.
          paddingVertical: 0,
        }}
      />

      {value.length > 0 ? (
        <IconButton accessibilityLabel="Clear search" size={40} onPress={() => onChangeText('')}>
          <X size={17} color={colors.textSecondary} />
        </IconButton>
      ) : (
        <View style={{ width: spacing.md }} />
      )}
    </View>
  );
}
