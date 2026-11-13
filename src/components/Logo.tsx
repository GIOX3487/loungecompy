import { View } from 'react-native';
import { colors, font } from '@/theme/tokens';
import { Text } from './ui';

/**
 * SEGNAPOSTO del marchio. Sostituire con il simbolo ufficiale (L con cappio + C a jet, timone ambra)
 * quando gli asset SVG/PNG saranno in assets/brand/ — vedi assets/brand/README.md.
 */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <View
      accessibilityLabel="LoungeCompy"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: colors.navySoft,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
      }}
    >
      <Text style={{ color: colors.textOnNavy, fontFamily: font.bold, fontSize: size * 0.42, lineHeight: size * 0.5 }}>L</Text>
      <Text style={{ color: colors.textOnNavy, fontFamily: font.bold, fontSize: size * 0.42, lineHeight: size * 0.5 }}>C</Text>
    </View>
  );
}

export function Wordmark() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Logo size={32} />
      <Text style={{ fontFamily: font.bold, fontSize: 18, color: colors.textOnNavy, letterSpacing: -0.2 }}>LoungeCompy</Text>
    </View>
  );
}
