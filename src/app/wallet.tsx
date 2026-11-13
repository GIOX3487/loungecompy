import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Card, SectionTitle, Screen, Text } from '@/components/ui';
import { getPrograms } from '@/data/repository';
import { useAsync } from '@/data/useAsync';
import type { Program } from '@/domain/types';
import type { ProgramType } from '@/domain/access';
import { useLocalState } from '@/state/local';
import { colors, radius, space } from '@/theme/tokens';

// La vendita diretta non va nel wallet: vale per tutti.
const GROUPS: ProgramType[] = ['bank_account', 'card', 'network', 'airline_status'];

export default function WalletScreen() {
  const { t } = useTranslation();
  const { walletIds, toggleProgram } = useLocalState();
  const { data: programs } = useAsync(getPrograms, []);

  return (
    <Screen>
      <Text muted>{t('wallet.intro')}</Text>
      <View style={styles.notice}>
        <Ionicons name="phone-portrait-outline" size={16} color={colors.access.free.fg} />
        <Text variant="label" style={{ color: colors.access.free.fg, flex: 1 }}>
          {t('wallet.localNotice')}
        </Text>
      </View>
      <Text variant="label" muted>
        {t('wallet.selected', { count: walletIds.length })}
      </Text>

      {GROUPS.map((g) => {
        const items = (programs ?? []).filter((p) => p.type === g);
        if (items.length === 0) return null;
        return (
          <View key={g} style={{ gap: space.sm }}>
            <SectionTitle>{t(`wallet.type.${g}`)}</SectionTitle>
            <Card style={{ padding: 0, gap: 0 }}>
              {items.map((p, i) => (
                <ProgramRow
                  key={p.id}
                  program={p}
                  selected={walletIds.includes(p.id)}
                  onToggle={() => toggleProgram(p.id)}
                  last={i === items.length - 1}
                />
              ))}
            </Card>
          </View>
        );
      })}
    </Screen>
  );
}

function ProgramRow({ program, selected, onToggle, last }: { program: Program; selected: boolean; onToggle: () => void; last: boolean }) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && { backgroundColor: colors.bg }]}
    >
      <View style={{ flex: 1 }}>
        <Text variant="heading">{program.name}</Text>
        {program.issuer && (
          <Text variant="caption" muted>
            {program.issuer}
          </Text>
        )}
      </View>
      <View style={[styles.check, selected && styles.checkOn]}>
        {selected && <Ionicons name="checkmark" size={16} color={colors.textOnNavy} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    backgroundColor: colors.access.free.bg,
    padding: space.md,
    borderRadius: radius.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, minHeight: 56 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.navy, borderColor: colors.navy },
});
