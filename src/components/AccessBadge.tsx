import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AccessResult } from '@/domain/access';
import type { Program } from '@/domain/types';
import { formatDate } from '@/i18n';
import { useMoney } from '@/state/currency';
import { programName } from '@/lib/programName';
import { colors, font } from '@/theme/tokens';
import { Text } from './ui';

/**
 * 🟢 gratis / 🟡 a pagamento (prezzo reale, nella sua valuta) / 🔴 non entri / ⚪ da verificare — sempre con data di verifica.
 * Con una quota (es. 2 ingressi l'anno) dice quanti ne restano; a quota finita spiega perché il verde è diventato giallo.
 */
export function AccessBadge({
  result,
  programs = [],
  showMeta = true,
  align = 'left',
}: {
  result: AccessResult;
  /** programmi del wallet, per nominare quello che dà l'accesso */
  programs?: Program[];
  showMeta?: boolean;
  align?: 'left' | 'right';
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const tone = colors.access[result.status];
  const label =
    result.status === 'paid'
      ? result.price
        ? t('access.paid', { price: money(result.price) })
        : t('access.paidUnknown')
      : t(`access.${result.status}`);
  const end = align === 'right';

  const via = programs.find((p) => p.id === result.viaProgramId);
  const viaName = via ? programName(via, t) : '';
  const q = result.quota;
  const quotaLine = q && via
    ? result.quotaExhausted
      ? q.entries === 0
        ? t('access.exhaustedZero', { program: viaName })
        : t(q.period === 'quarter' ? 'access.exhaustedQuarter' : 'access.exhaustedYear', { program: viaName })
      : t(q.period === 'quarter' ? 'access.quotaLeftQuarter' : 'access.quotaLeftYear', { left: q.remaining, total: q.entries, program: viaName })
    : null;
  // Il prezzo dopo la quota viene dal programma: la data mostrata è la sua.
  const verifiedAt = result.quotaExhausted && result.price ? (via?.verifiedAt ?? result.rule?.verifiedAt) : result.rule?.verifiedAt;

  return (
    <View style={{ gap: 3, alignItems: end ? 'flex-end' : 'flex-start' }}>
      <View style={styles.line} accessibilityLabel={label}>
        <View style={[styles.dot, { backgroundColor: tone.dot }]} />
        <Text style={{ color: tone.fg, fontFamily: font.regular, fontSize: 15 }}>{label}</Text>
      </View>
      {quotaLine && (
        <Text variant="caption" muted style={end && { textAlign: 'right' }}>
          {quotaLine}
        </Text>
      )}
      {showMeta && result.rule && (
        <Text variant="caption" muted style={end && { textAlign: 'right' }}>
          {!q && result.limitedVisits !== null ? `${t('access.limited', { count: result.limitedVisits })} · ` : ''}
          {result.reconfirm ? `${t('access.reconfirm')} · ` : ''}
          {verifiedAt ? t('access.verified', { date: formatDate(verifiedAt, i18n.language) }) : ''}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
