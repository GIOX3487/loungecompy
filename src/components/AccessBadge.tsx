import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AccessResult } from '@/domain/access';
import { formatDate, formatPrice } from '@/i18n';
import { colors, font } from '@/theme/tokens';
import { Text } from './ui';

/** 🟢 gratis / 🟡 a pagamento (prezzo reale) / 🔴 non entri / ⚪ da verificare — sempre con data di verifica. */
export function AccessBadge({
  result,
  showMeta = true,
  align = 'left',
}: {
  result: AccessResult;
  showMeta?: boolean;
  align?: 'left' | 'right';
}) {
  const { t, i18n } = useTranslation();
  const tone = colors.access[result.status];
  const label =
    result.status === 'paid' && result.costEur !== null
      ? t('access.paid', { price: formatPrice(result.costEur, i18n.language) })
      : t(`access.${result.status}`);
  const end = align === 'right';

  return (
    <View style={{ gap: 3, alignItems: end ? 'flex-end' : 'flex-start' }}>
      <View style={styles.line} accessibilityLabel={label}>
        <View style={[styles.dot, { backgroundColor: tone.dot }]} />
        <Text style={{ color: tone.fg, fontFamily: font.regular, fontSize: 15 }}>{label}</Text>
      </View>
      {showMeta && result.rule && (
        <Text variant="caption" muted style={end && { textAlign: 'right' }}>
          {result.limitedVisits !== null ? `${t('access.limited', { count: result.limitedVisits })} · ` : ''}
          {t('access.verified', { date: formatDate(result.rule.verifiedAt, i18n.language) })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
