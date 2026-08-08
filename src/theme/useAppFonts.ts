import { useFonts } from 'expo-font';

// Imported per weight rather than from the package root. The root barrels
// re-export every weight and italic, and Metro follows that graph: importing
// from it pulled all 23 font files, about 5MB, into the bundle for the five
// faces actually used.
import { Sora_600SemiBold } from '@expo-google-fonts/sora/600SemiBold';
import { Sora_700Bold } from '@expo-google-fonts/sora/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';

/**
 * Loads the two brand faces.
 *
 * Sora is a geometric sans used for headings and numerals (it has the tighter
 * tabular figures the loop timecodes need). Inter carries body copy. Only the
 * five weights the design actually uses are loaded, because each one is a
 * separate font file shipped in the bundle.
 */
export function useAppFonts(): { fontsLoaded: boolean; fontError: Error | null } {
  const [fontsLoaded, fontError] = useFonts({
    Sora_600SemiBold,
    Sora_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  return { fontsLoaded, fontError: fontError ?? null };
}
