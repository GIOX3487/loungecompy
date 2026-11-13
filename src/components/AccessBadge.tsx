import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AccessResult } from '@/domain/access';
import { formatDate, formatPrice } from '@/i18n';
import { colors, radius, space } from '@/theme/tokens';
import { Text } from './ui';

/** 🟢 gratis / 🟡 a pagamento (prezzo reale) / 🔴 non entri / ⚪ da verificare — sempre con data di verifica. */
export function AccessBadge({ result, showMeta = true }: { result: AccessResult; showMeta?: boolean }) {
  const { t, i18n } = useTranslation();
  const tone = colors.access[result.status];
  const label =
    result.status === 'paid' && result.costEur !== null
      ? t('access.paid', { price: formatPrice(result.costEur, i18n.language) })
      : t(`access.${result.status}`);

  return (
    <View style={{ gap: space.xs, alignItems: 'flex-start' }}>
      <View style={[styles.pill, { backgroundColor: tone.bg }]} accessibilityLabel={label}>
        <View style={[styles.dot, { backgroundColor: tone.dot }]} />
        <Text variant="label" style={{ color: tone.fg, fontFamily: 'Montserrat_600SemiBold' }}>
          {label}
        </Text>
      </View>
      {showMeta && result.rule && (
        <Text variant="caption" muted>
          {result.limitedVisits !== null ? `${t('access.limited', { count: result.limitedVisits })} · ` : ''}
          {t('access.verified', { date: formatDate(result.rule.verifiedAt, i18n.language) })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
