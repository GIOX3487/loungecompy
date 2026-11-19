import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { isRating, type Rating } from '@/domain/community';
import { planeLabelValue } from '@/domain/communityMessages';
import { colors } from '@/theme/tokens';

const STARS: Rating[] = [1, 2, 3, 4, 5];
const MIN_TARGET = 44;

/**
 * Voto con cinque aerei: pieni fino al valore arrotondato (solo per la vista), contorno per il resto.
 * Con `onChange` ogni aereo è un pulsante radio (area minima 44 px); senza, è un'immagine con etichetta «n su 5» (intero senza decimali).
 */
export function PlaneRating({
  value,
  onChange,
  size = 20,
}: {
  value: number;
  onChange?: (r: Rating) => void;
  size?: number;
}) {
  const { t, i18n } = useTranslation();
  const shown = Math.max(0, Math.min(5, Math.round(value)));

  if (!onChange) {
    const label = t('community.ofFive', { n: planeLabelValue(value, i18n.language) });
    return (
      <View style={styles.row} accessibilityRole="image" accessibilityLabel={label}>
        {STARS.map((n) => (
          <Ionicons key={n} name={n <= shown ? 'airplane' : 'airplane-outline'} size={size} color={colors.gold} />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {STARS.map((n) => {
        const label = t('community.ofFive', { n });
        return (
          <Pressable
            key={n}
            onPress={() => isRating(n) && onChange(n)}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: n === shown }}
            hitSlop={4}
            style={({ pressed }) => [styles.target, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name={n <= shown ? 'airplane' : 'airplane-outline'} size={size} color={colors.gold} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  target: { minWidth: MIN_TARGET, minHeight: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
});
