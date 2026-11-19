import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Airport } from '@/domain/types';
import { colors, font, space } from '@/theme/tokens';
import { Text } from './ui';

/** Riga aeroporto: codice IATA in grande e leggero, città, linea sottile sotto. */
export function AirportRow({ airport, hint, onPress }: { airport: Airport; hint?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Text style={{ fontFamily: font.extraLight, fontSize: 24, letterSpacing: 1.5, width: 62 }}>{airport.iata}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="heading" numberOfLines={1}>
          {airport.city}
        </Text>
        <Text variant="caption" muted numberOfLines={1}>
          {hint ?? airport.name}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#B9C0CB" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
