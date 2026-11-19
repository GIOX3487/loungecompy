import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import { useTranslation } from 'react-i18next';
import { checkin } from '@/data/community';
import { checkinErrorKey, checkinMessageKey } from '@/domain/checkinMessages';
import type { CheckinResult } from '@/domain/communityTypes';
import { useAuth } from '@/state/auth';
import { colors, radius, space } from '@/theme/tokens';
import { Button, Sheet, Text } from './ui';

type Occupancy = 'empty' | 'normal' | 'full';
const LEVELS: Occupancy[] = ['empty', 'normal', 'full'];
const POSITION_TIMEOUT_MS = 15000;

type Coords = { lat: number; lon: number };
type Position = { coords: Coords } | { error: 'permission' | 'position' };

/** Chiede il permesso (solo qui, al tocco) e legge la posizione con un tetto di 15 s. Non registra né salva nulla. */
async function readPosition(): Promise<Position> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { error: 'permission' };
  } catch {
    return { error: 'permission' };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), POSITION_TIMEOUT_MS);
    });
    const pos = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), timeout]);
    return { coords: { lat: pos.coords.latitude, lon: pos.coords.longitude } };
  } catch {
    return { error: 'position' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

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
  const { isAdmin } = useAuth();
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
      let coords: Coords | null = null;
      if ('coords' in position) coords = position.coords;
      else if (!isAdmin) {
        setMessage(t(`checkin.error.${position.error}`));
        return;
      }
      let result: CheckinResult;
      try {
        result = await checkin(localKey, level, coords);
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
          // admin senza posizione verificata: lascia leggere la nota un attimo prima di chiudere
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
      <View style={styles.three} accessibilityRole="radiogroup">
        {LEVELS.map((k) => (
          <Pressable
            key={k}
            onPress={() => setLevel(k)}
            disabled={busy}
            accessibilityRole="radio"
            accessibilityLabel={t(`checkin.level.${k}`)}
            accessibilityState={{ checked: level === k, disabled: busy }}
            style={({ pressed }) => [styles.choice, level === k && { borderColor: colors.gold }, pressed && { opacity: 0.7 }]}
          >
            <Text style={{ fontSize: 15, color: level === k ? colors.gold : colors.navy }}>{t(`checkin.level.${k}`)}</Text>
          </Pressable>
        ))}
      </View>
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

const styles = StyleSheet.create({
  three: { flexDirection: 'row', gap: 8, marginTop: space.lg },
  choice: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
