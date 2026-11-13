import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Airport } from '@/domain/types';
import { colors, radius, space } from '@/theme/tokens';
import { Card, Text } from './ui';

export function AirportRow({ airport, hint, onPress }: { airport: Airport; hint?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.85 }}>
      <Card style={styles.row}>
        <View style={styles.iata}>
          <Text variant="heading" style={{ color: colors.textOnNavy, letterSpacing: 1 }}>
            {airport.iata}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading" numberOfLines={1}>
            {airport.city}
          </Text>
          <Text variant="caption" muted numberOfLines={1}>
            {hint ?? airport.name}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  iata: {
    width: 56,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
