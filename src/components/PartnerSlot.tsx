import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { partnerMailto, SHOW_PARTNER_SLOTS, type PartnerSlotId } from '@/lib/partners';
import { colors, radius, space } from '@/theme/tokens';
import { Text } from './ui';

/**
 * Spazio partner ancora libero: bordo tratteggiato oro, «Spazio partner», cosa ci andrà, un esempio etichettato
 * e il contatto per i brand. Non è un'offerta: nessun brand, nessun prezzo reale.
 */
export function PartnerSlot({ slot, where }: { slot: PartnerSlotId; where?: string }) {
  const { t } = useTranslation();
  if (!SHOW_PARTNER_SLOTS) return null;
  return (
    <View style={styles.card} accessibilityRole="summary">
      <Text variant="overline" style={{ color: colors.gold }}>
        {t('partner.label')}
      </Text>
      <Text variant="heading">{t(`partner.slot.${slot}.title`)}</Text>
      <Text variant="label" muted>
        {t(`partner.slot.${slot}.body`)}
      </Text>
      <View style={styles.example}>
        <Text variant="caption" style={{ color: colors.gold }}>
          {t('partner.example')}
        </Text>
        <Text variant="label">{t(`partner.slot.${slot}.example`)}</Text>
      </View>
      <Pressable
        accessibilityRole="link"
        onPress={() => Linking.openURL(partnerMailto(slot, where)).catch(() => {})}
        style={({ pressed }) => [styles.cta, pressed && { opacity: 0.6 }]}
      >
        <Text variant="label">{t('partner.cta')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.gold,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    backgroundColor: colors.surface,
  },
  example: { backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: space.md, gap: 2 },
  cta: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: radius.pill,
    marginTop: space.xs,
  },
});
