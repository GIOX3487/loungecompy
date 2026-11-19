import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_CUSTOM_ENTRIES } from '@/domain/walletPrograms';
import type { NetworkId } from '@/domain/access';
import type { QuotaPeriod } from '@/domain/quota';
import { colors, radius, space } from '@/theme/tokens';
import { Button, Sheet, Text } from '../ui';
import { Stepper } from './Stepper';

const NETWORKS: NetworkId[] = ['priority_pass', 'loungekey', 'dragonpass'];
const PERIODS: QuotaPeriod[] = ['year', 'quarter'];

/** «Altra carta»: circuito + ingressi gratis per anno o trimestre, impostati dall'utente. Resta solo su questo dispositivo. */
export function CustomCardSheet({
  visible,
  onClose,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  onSave: (card: { network: NetworkId; entries: number; period: QuotaPeriod }) => void;
}) {
  const { t } = useTranslation();
  const [network, setNetwork] = useState<NetworkId>('priority_pass');
  const [entries, setEntries] = useState(2);
  const [period, setPeriod] = useState<QuotaPeriod>('year');

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: space.lg }}>
        <Text variant="heading" accessibilityRole="header">
          {t('wallet.custom.add')}
        </Text>
        <Text muted>{t('wallet.custom.intro')}</Text>

        <Text variant="label">{t('wallet.custom.network')}</Text>
        <View style={styles.chips}>
          {NETWORKS.map((n) => (
            <Chip key={n} label={t(`wallet.network.${n}`)} on={network === n} onPress={() => setNetwork(n)} />
          ))}
        </View>

        <Text variant="label">{t('wallet.custom.entries')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Stepper
            value={entries}
            onChange={(d) => setEntries((e) => Math.min(MAX_CUSTOM_ENTRIES, Math.max(0, e + d)))}
            canDecrease={entries > 0}
            canIncrease={entries < MAX_CUSTOM_ENTRIES}
            lessLabel={t('wallet.used.less')}
            moreLabel={t('wallet.used.more')}
          />
          <Text variant="caption" muted style={{ flex: 1 }}>
            {t('wallet.custom.zeroHint')}
          </Text>
        </View>

        <Text variant="label">{t('wallet.custom.period')}</Text>
        <View style={styles.chips}>
          {PERIODS.map((p) => (
            <Chip key={p} label={t(`wallet.custom.${p}`)} on={period === p} onPress={() => setPeriod(p)} />
          ))}
        </View>

        <Button label={t('wallet.custom.save')} onPress={() => onSave({ network, entries, period })} />
        <Button label={t('wallet.custom.cancel')} kind="ghost" onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** Pillola selezionabile (circuito, periodo, scelta di «Il mio circuito»). */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && { opacity: 0.7 }]}
    >
      <Text variant="label" style={{ color: on ? colors.textOnNavy : colors.navy }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
});
