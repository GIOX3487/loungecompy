import { playSfx } from '@/lib/sound';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useFavorites } from '@/state/favorites';
import { colors, space } from '@/theme/tokens';
import { Text } from './ui';

/**
 * Cuore dei preferiti. Ospite: salva solo su questo dispositivo; collegato: sull'account (lounge con corrispondenza nel database).
 * `withLabel` mostra anche il testo e l'eventuale errore (scheda lounge); nelle righe dell'elenco resta solo l'icona.
 * Nascosto se la lounge non si può salvare (collegato + lounge senza corrispondenza).
 */
export function FavoriteButton({ localKey, withLabel }: { localKey: string; withLabel?: boolean }) {
  const { t } = useTranslation();
  const { isFavorite, canFavorite, toggle, ready } = useFavorites();
  const [error, setError] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  if (!canFavorite(localKey)) return null;
  const on = isFavorite(localKey);
  const label = on ? t('favorites.remove') : t('favorites.add');

  const press = async () => {
    if (busy.current || !ready) return;
    busy.current = true;
    setError(false);
    try {
      const was = isFavorite(localKey);
      await toggle(localKey);
      if (!was) playSfx('stamp');
    } catch {
      if (alive.current) setError(true);
    } finally {
      busy.current = false;
    }
  };

  return (
    <View style={withLabel ? { gap: space.xs } : undefined}>
      <Pressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        hitSlop={8}
        style={({ pressed }) => [withLabel ? styles.withLabel : styles.icon, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name={on ? 'heart' : 'heart-outline'} size={24} color={on ? colors.access.none.fg : colors.navy} />
        {withLabel && <Text style={{ fontSize: 15 }}>{on ? t('favorites.saved') : t('favorites.add')}</Text>}
      </Pressable>
      {error && (
        <Text variant="caption" accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
          {t('favorites.error')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  withLabel: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
