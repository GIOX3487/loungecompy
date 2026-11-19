import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, space } from '@/theme/tokens';
import { Text } from '../ui';

/** Contatore − / + (ingressi usati, ingressi gratis di una carta). Solo visivo: i limiti li decide chi lo usa. */
export function Stepper({
  value,
  onChange,
  canDecrease = true,
  canIncrease = true,
  lessLabel,
  moreLabel,
}: {
  value: number;
  onChange: (delta: number) => void;
  canDecrease?: boolean;
  canIncrease?: boolean;
  lessLabel: string;
  moreLabel: string;
}) {
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={lessLabel}
        disabled={!canDecrease}
        onPress={() => onChange(-1)}
        style={({ pressed }) => [styles.btn, (!canDecrease || pressed) && { opacity: canDecrease ? 0.6 : 0.3 }]}
      >
        <Text variant="heading">−</Text>
      </Pressable>
      <Text variant="heading" style={styles.value} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={moreLabel}
        disabled={!canIncrease}
        onPress={() => onChange(1)}
        style={({ pressed }) => [styles.btn, (!canIncrease || pressed) && { opacity: canIncrease ? 0.6 : 0.3 }]}
      >
        <Text variant="heading">+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill },
  btn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 32, textAlign: 'center', paddingHorizontal: space.xs },
});
