import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Occupancy } from '@/domain/communityTypes';
import { colors, radius, space } from '@/theme/tokens';
import { Text } from './ui';

export const OCCUPANCY_LEVELS: Occupancy[] = ['empty', 'normal', 'full'];

/** Tre scelte «vuota / normale / piena» (affollamento al check-in). */
export function OccupancyPicker({ level, onChange, disabled }: { level: Occupancy; onChange: (l: Occupancy) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={styles.three} accessibilityRole="radiogroup">
      {OCCUPANCY_LEVELS.map((k) => (
        <Pressable
          key={k}
          onPress={() => onChange(k)}
          disabled={disabled}
          accessibilityRole="radio"
          accessibilityLabel={t(`checkin.level.${k}`)}
          accessibilityState={{ checked: level === k, disabled: !!disabled }}
          style={({ pressed }) => [styles.choice, level === k && { borderColor: colors.gold }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ fontSize: 15, color: level === k ? colors.gold : colors.navy }}>{t(`checkin.level.${k}`)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  three: { flexDirection: 'row', gap: 8, marginTop: space.sm },
  choice: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
