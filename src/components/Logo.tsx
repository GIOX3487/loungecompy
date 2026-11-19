import { Text as RNText } from 'react-native';
import { colors, font } from '@/theme/tokens';

/**
 * Marchio testuale: "Lounge" dritto + "Compy" in corsivo oro (come nel prototipo).
 * Il simbolo ufficiale (L con cappio + C a jet) arriverà con gli asset in assets/brand/ — vedi assets/brand/README.md.
 */
export function Wordmark({ size = 22, color = colors.navy }: { size?: number; color?: string }) {
  return (
    <RNText accessibilityLabel="LoungeCompy" style={{ fontFamily: font.light, fontSize: size, color, letterSpacing: 0.4 }}>
      Lounge
      <RNText style={{ fontFamily: font.lightItalic, color: colors.gold }}>Compy</RNText>
    </RNText>
  );
}
