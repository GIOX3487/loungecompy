import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useWalletSync } from '@/state/walletSync';
import { colors, space } from '@/theme/tokens';
import { Button, Sheet, Text, Toggle } from './ui';

/** Interruttore «Sincronizza il wallet con l'account» (spento di default) con nota sulla privacy e conferma allo spegnimento. */
export function WalletSyncSection() {
  const { t } = useTranslation();
  const sync = useWalletSync();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false); // guardia sincrona contro il doppio tocco
  const [offSheet, setOffSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!sync.available) return null;

  const guarded = async (action: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const onToggle = () =>
    guarded(async () => {
      setNotice(null);
      if (sync.enabled) {
        sync.disable();
        setSheetError(null);
        setOffSheet(true); // offre di eliminare anche la copia sull'account
      } else {
        await sync.enable();
      }
    });

  const deleteCopy = () =>
    guarded(async () => {
      setSheetError(null);
      try {
        await sync.deleteRemoteCopy();
        setOffSheet(false);
        setNotice(t('walletSync.copyDeleted'));
      } catch (e) {
        setSheetError(t(e instanceof Error ? e.message : 'walletSync.error.generic'));
      }
    });

  const statusText = sync.status === 'syncing' ? t('walletSync.syncing') : sync.enabled && sync.status === 'ok' ? t('walletSync.on') : null;

  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        onPress={onToggle}
        disabled={busy}
        accessibilityRole="switch"
        accessibilityLabel={t('walletSync.title')}
        accessibilityState={{ checked: sync.enabled, disabled: busy, busy }}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 }, pressed && { opacity: 0.7 }]}
      >
        <Text variant="heading" style={{ flex: 1 }}>
          {t('walletSync.title')}
        </Text>
        <Toggle on={sync.enabled} />
      </Pressable>
      <Text variant="caption" muted>
        {t('walletSync.note')}
      </Text>
      {statusText && <Text variant="caption">{statusText}</Text>}
      {sync.errorKey && (
        <Text variant="caption" accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
          {t(sync.errorKey)}
        </Text>
      )}
      {notice && <Text variant="caption" accessibilityRole="alert">{notice}</Text>}
      <Sheet visible={offSheet} onClose={() => !busy && setOffSheet(false)}>
        <View style={{ gap: space.md }}>
          <Text variant="title" accessibilityRole="header">
            {t('walletSync.offTitle')}
          </Text>
          <Text>{t('walletSync.offBody')}</Text>
          {sheetError && (
            <Text variant="caption" accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
              {sheetError}
            </Text>
          )}
          <Button label={t('walletSync.deleteCopy')} kind="destructive" onPress={deleteCopy} disabled={busy} accessibilityState={{ disabled: busy, busy }} />
          <Button label={t('walletSync.keepCopy')} kind="ghost" onPress={() => setOffSheet(false)} disabled={busy} />
        </View>
      </Sheet>
    </View>
  );
}
