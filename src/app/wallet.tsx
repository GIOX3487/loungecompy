import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { TopBar } from '@/components/TopBar';
import { Button, SectionTitle, Screen, Text, Toggle } from '@/components/ui';
import { getPrograms } from '@/data/repository';
import { useAsync } from '@/data/useAsync';
import type { Program } from '@/domain/types';
import type { ProgramType } from '@/domain/access';
import { useLocalState } from '@/state/local';
import { colors, font, space } from '@/theme/tokens';

// La vendita diretta non va nel wallet: vale per tutti.
const GROUPS: ProgramType[] = ['bank_account', 'card', 'network', 'airline_status'];

export default function WalletScreen() {
  const { t } = useTranslation();
  const { walletIds, toggleProgram } = useLocalState();
  const { data: programs } = useAsync(getPrograms, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t('nav.back')} />
      <Screen>
        <View style={{ marginTop: space.sm, gap: space.md }}>
          <Text variant="title" accessibilityRole="header">
            {t('wallet.title')}
          </Text>
          {/* Principio di progetto: il wallet ospite non lascia mai il dispositivo. */}
          <View style={styles.priv}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.gold} style={{ marginTop: 2 }} />
            <Text variant="label" muted style={{ flex: 1, fontFamily: font.light, lineHeight: 20 }}>
              {t('wallet.localNotice')}
            </Text>
          </View>
          <Text muted>{t('wallet.intro')}</Text>
          <Text variant="caption" muted>
            {t('wallet.selected', { count: walletIds.length })}
          </Text>
        </View>

        {GROUPS.map((g) => {
          const items = (programs ?? []).filter((p) => p.type === g);
          if (items.length === 0) return null;
          return (
            <View key={g} style={{ gap: space.sm }}>
              <SectionTitle>{t(`wallet.type.${g}`)}</SectionTitle>
              <View>
                {items.map((p) => (
                  <ProgramRow key={p.id} program={p} selected={walletIds.includes(p.id)} onToggle={() => toggleProgram(p.id)} />
                ))}
              </View>
            </View>
          );
        })}

        <View style={{ marginTop: space.lg }}>
          <Button label={t('wallet.done')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      </Screen>
    </View>
  );
}

function ProgramRow({ program, selected, onToggle }: { program: Program; selected: boolean; onToggle: () => void }) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <View style={{ flex: 1 }}>
        <Text variant="heading" style={{ fontSize: 16.5 }}>
          {program.name}
        </Text>
        {program.issuer && (
          <Text variant="caption" muted>
            {program.issuer}
          </Text>
        )}
      </View>
      <Toggle on={selected} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  priv: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
