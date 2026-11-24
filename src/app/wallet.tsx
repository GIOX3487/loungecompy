import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { TopBar } from '@/components/TopBar';
import { Button, SectionTitle, Screen, Text, Toggle } from '@/components/ui';
import { Chip, CustomCardSheet } from '@/components/wallet/CustomCardSheet';
import { Stepper } from '@/components/wallet/Stepper';
import type { NetworkId, ProgramType } from '@/domain/access';
import { remainingEntries, usedInPeriod } from '@/domain/quota';
import type { Program } from '@/domain/types';
import { formatDate } from '@/i18n';
import { useMoney } from '@/state/currency';
import { programName } from '@/lib/programName';
import { MAX_CUSTOM, useLocalState } from '@/state/local';
import { useWallet } from '@/state/useWallet';
import { useWalletSync } from '@/state/walletSync';
import { colors, font, space } from '@/theme/tokens';

// La vendita diretta non va nel wallet: vale per tutti.
const GROUPS: ProgramType[] = ['bank_account', 'card', 'network', 'airline_status'];

export default function WalletScreen() {
  const { t } = useTranslation();
  const { walletIds, toggleProgram, counters, adjustUsed, customCards, addCustomCard, removeCustomCard, setPrimary } = useLocalState();
  const { wallet, programs, primaryId, visitsError, verifiedVisits } = useWallet();
  const { enabled: synced } = useWalletSync();
  const [sheet, setSheet] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  const catalog = programs.filter((p) => !p.id.startsWith('custom-'));
  const custom = programs.filter((p) => p.id.startsWith('custom-'));
  const circuit = programs.filter((p) => walletIds.includes(p.id) && p.network && ['priority_pass', 'loungekey', 'dragonpass'].includes(p.network));
  const primary = circuit.find((p) => p.id === primaryId) ?? null;

  const rowFor = (p: Program) => {
    const selected = walletIds.includes(p.id);
    const quota = p.quota ?? null;
    const used = wallet.used?.[p.id] ?? 0;
    const manual = quota ? usedInPeriod(counters, p.id, quota.period, today) : 0;
    const verified = quota && quota.period === 'year' && p.network && verifiedVisits ? (verifiedVisits[p.network as NetworkId] ?? 0) : 0;
    return (
      <View key={p.id}>
        <ProgramRow program={p} selected={selected} onToggle={() => toggleProgram(p.id)} />
        {selected && (
          <ProgramDetails
            program={p}
            used={used}
            canDecrease={used > verified && used > 0}
            onChange={(d) => quota && adjustUsed(p.id, quota.period, used + d - manual)}
            signedInCount={quota?.period === 'year' && verifiedVisits !== null}
            visitsError={quota?.period === 'year' ? visitsError : null}
            onRemove={p.id.startsWith('custom-') ? () => removeCustomCard(p.id) : undefined}
          />
        )}
      </View>
    );
  };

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
              {t(synced ? 'walletSync.syncedNotice' : 'wallet.localNotice')}
            </Text>
          </View>
          <Text muted>{t('wallet.intro')}</Text>
          <Text variant="caption" muted>
            {t('wallet.selected', { count: walletIds.length })}
          </Text>
        </View>

        {circuit.length >= 2 && (
          <View style={{ gap: space.sm }}>
            <SectionTitle>{t('wallet.circuit.title')}</SectionTitle>
            <Text variant="caption" muted>
              {t('wallet.circuit.hint')}
            </Text>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {circuit.map((p) => (
                <Chip key={p.id} label={programName(p, t)} on={p.id === primaryId} onPress={() => setPrimary(p.id)} />
              ))}
            </View>
            {primary?.quota && primary.quota.entries > 0 && (
              <Text variant="label">
                {t('wallet.circuit.left', {
                  left: remainingEntries(primary.quota.entries, wallet.used?.[primary.id] ?? 0) ?? 0,
                  total: primary.quota.entries,
                })}
              </Text>
            )}
          </View>
        )}

        {GROUPS.map((g) => {
          const items = catalog.filter((p) => p.type === g);
          if (items.length === 0) return null;
          return (
            <View key={g} style={{ gap: space.sm }}>
              <SectionTitle>{t(`wallet.type.${g}`)}</SectionTitle>
              <View>{items.map(rowFor)}</View>
            </View>
          );
        })}

        <View style={{ gap: space.sm }}>
          <SectionTitle>{t('wallet.custom.title')}</SectionTitle>
          <View>{custom.map(rowFor)}</View>
          {customCards.length < MAX_CUSTOM ? (
            <Button label={t('wallet.custom.add')} kind="secondary" onPress={() => setSheet(true)} />
          ) : (
            <Text variant="caption" muted>
              {t('wallet.custom.limit', { count: MAX_CUSTOM })}
            </Text>
          )}
        </View>

        <View style={{ marginTop: space.lg }}>
          <Button label={t('wallet.done')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      </Screen>
      <CustomCardSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        onSave={(c) => {
          addCustomCard(c);
          setSheet(false);
        }}
      />
    </View>
  );
}

function ProgramRow({ program, selected, onToggle }: { program: Program; selected: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <View style={{ flex: 1 }}>
        <Text variant="heading" style={{ fontSize: 16.5 }}>
          {programName(program, t)}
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

/** Dettagli di un programma nel wallet: quota, tariffa dopo la quota, contatore, fonte e data di verifica. */
function ProgramDetails({
  program,
  used,
  canDecrease,
  onChange,
  signedInCount,
  visitsError,
  onRemove,
}: {
  program: Program;
  used: number;
  canDecrease: boolean;
  onChange: (delta: number) => void;
  signedInCount: boolean;
  visitsError: string | null;
  onRemove?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const q = program.quota ?? null;
  const isCustom = onRemove !== undefined;
  const quotaUnknown = q === null && !isCustom && (program.dataStatus === 'to_reconfirm' || program.dataStatus === 'unverified') && program.unlimited !== true;
  const quotaText = quotaUnknown ? t('wallet.quota.quotaUnknown') : q === null ? t('wallet.quota.noLimit') : q.entries === 0 ? t('wallet.quota.none') : t(`wallet.quota.${q.period}`, { count: q.entries });
  const flagged = program.dataStatus === 'to_reconfirm' || program.dataStatus === 'unverified';
  // Per le carte dell'utente la quota è la sua: nessuna fonte, nessun avviso di dati da verificare.
  return (
    <View style={styles.details}>
      <Text variant="caption" muted>
        {isCustom || (program.network && program.type !== 'network') ? quotaText : ''}
      </Text>
      {!isCustom && flagged && (
        <Text variant="caption" style={{ color: colors.access.unknown.fg }}>
          {t(`wallet.status.${program.dataStatus}`)}
        </Text>
      )}
      {!isCustom && q !== null &&
        (program.afterQuota ? (
          <Text variant="caption" muted>
            {t('wallet.after.price', { price: money(program.afterQuota) })}
          </Text>
        ) : (
          <Text variant="caption" muted>
            {t('wallet.after.unknown')}
            {program.afterNote ? ` · ${program.afterNote}` : ''}
          </Text>
        ))}
      {q !== null && q.entries > 0 && (
        <View style={styles.counter}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="label">
              {q.period === 'quarter' ? t('wallet.used.quarter') : t('wallet.used.year', { year: new Date().getFullYear() })}
            </Text>
            <Text variant="caption" muted>
              {signedInCount && !visitsError ? t('wallet.used.verified') : t('wallet.used.local')}
            </Text>
            {visitsError && (
              <Text variant="caption" style={{ color: colors.access.unknown.fg }}>
                {t(`wallet.used.error.${visitsError}`)}
              </Text>
            )}
          </View>
          <Stepper
            value={used}
            onChange={onChange}
            canDecrease={canDecrease}
            canIncrease={used < 99}
            lessLabel={t('wallet.used.less')}
            moreLabel={t('wallet.used.more')}
          />
        </View>
      )}
      {!isCustom && program.source && (
        <Text variant="caption" style={{ color: colors.textFaint }}>
          {t('access.source')}: {program.source}
          {program.verifiedAt ? ` · ${t('access.verified', { date: formatDate(program.verifiedAt, i18n.language) })}` : ''}
        </Text>
      )}
      {onRemove && <Button label={t('wallet.custom.remove')} kind="ghost" onPress={onRemove} />}
    </View>
  );
}

const styles = StyleSheet.create({
  priv: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  details: { gap: 4, paddingBottom: space.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  counter: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xs },
});
