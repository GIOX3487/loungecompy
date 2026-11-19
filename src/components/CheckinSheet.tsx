import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { checkin } from '@/data/community';
import { checkinErrorKey, checkinMessageKey } from '@/domain/checkinMessages';
import type { CheckinResult, Occupancy } from '@/domain/communityTypes';
import { readPosition } from '@/lib/position';
import { colors, space } from '@/theme/tokens';
import { OccupancyPicker } from './OccupancyPicker';
import { Button, Sheet, Text } from './ui';

/** Pannello «sono in lounge»: affollamento + conferma. La posizione serve solo a verificare lo scalo e non viene salvata. */
export function CheckinSheet({
  localKey,
  visible,
  onClose,
  onDone,
}: {
  localKey: string;
  visible: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [level, setLevel] = useState<Occupancy>('normal');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const alive = useRef(true);

  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearCloseTimer = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
  };

  // Ogni chiusura azzera messaggio e scelta (alla riapertura niente residui) e annulla il timer.
  const reset = () => {
    clearCloseTimer();
    setMessage(null);
    setLevel('normal');
    onClose();
  };
  // Durante la verifica il pannello non si chiude (velo, tasto indietro), come la segnalazione e l'eliminazione:
  // l'esito arriverebbe su un pannello già chiuso e potrebbe riarmare il timer di chiusura.
  const close = () => {
    if (busyRef.current) return;
    reset();
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearCloseTimer();
    };
  }, []);

  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    clearCloseTimer();
    setBusy(true);
    setMessage(null);
    try {
      const position = await readPosition();
      if (!alive.current) return;
      // Nessuna scorciatoia lato app (nemmeno per gli admin): senza posizione non si fa il check-in, decide il server.
      if (!('coords' in position)) {
        setMessage(t(`checkin.error.${position.error}`));
        return;
      }
      let result: CheckinResult;
      try {
        result = await checkin(localKey, level, position.coords);
      } catch (e) {
        if (alive.current) setMessage(t(checkinErrorKey(e instanceof Error ? e.message : 'generic')));
        return;
      }
      // Smontato nel frattempo (per esempio uscita dall'account): nessun messaggio, nessun timer.
      if (!alive.current) return;
      const text = t(checkinMessageKey(result), { km: !result.ok && result.reason === 'far' && result.km !== null ? Math.round(result.km) : undefined });
      if (result.ok) {
        onDone();
        if (result.verified) reset();
        else {
          // verificato dal server come non verificato: lascia leggere la nota un attimo prima di chiudere
          setMessage(text);
          closeTimer.current = setTimeout(reset, 2200);
        }
      } else {
        setMessage(text);
      }
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <Text variant="title" accessibilityRole="header">
        {t('checkin.title')}
      </Text>
      <Text muted style={{ marginTop: space.sm }}>
        {t('checkin.question')}
      </Text>
      <OccupancyPicker level={level} onChange={setLevel} disabled={busy} />
      <Text variant="caption" muted style={{ marginTop: space.md }}>
        {t('checkin.privacy')}
      </Text>
      {message && (
        <Text accessibilityRole="alert" style={{ marginTop: space.md, color: colors.access.unknown.fg }}>
          {message}
        </Text>
      )}
      <View style={{ marginTop: space.lg }}>
        <Button
          label={busy ? t('checkin.checking') : t('checkin.confirm')}
          onPress={confirm}
          disabled={busy}
          accessibilityLabel={t('checkin.confirm')}
          accessibilityState={{ disabled: busy, busy }}
        />
      </View>
    </Sheet>
  );
}
