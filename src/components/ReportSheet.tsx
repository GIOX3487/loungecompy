import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { reportRating } from '@/data/community';
import { MAX_REPORT_REASON, reportErrorKey, reportReasonError } from '@/domain/communityMessages';
import { colors, radius, space } from '@/theme/tokens';
import { Button, Field, Sheet, Text } from './ui';

/**
 * Conferma di segnalazione di un commento altrui, con motivo facoltativo. In caso di errore il pannello resta aperto e il
 * motivo scritto non si perde; l'invio è protetto da doppio tocco. A buon fine segna l'autore come «segnalato» (`onReported`).
 */
export function ReportSheet({
  localKey,
  targetUserId,
  onClose,
  onReported,
}: {
  localKey: string;
  targetUserId: string | null;
  onClose: () => void;
  onReported: (userId: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Un altro commento (o nessuno) non eredita esito, errore o motivo del precedente.
  const [prevTarget, setPrevTarget] = useState(targetUserId);
  if (prevTarget !== targetUserId) {
    setPrevTarget(targetUserId);
    setReason('');
    setErrorKey(null);
    setDone(false);
  }

  // Durante l'invio il pannello non si chiude (velo, tasto indietro): l'esito arriverebbe su un pannello già chiuso.
  const close = () => {
    if (busyRef.current) return;
    setReason('');
    setErrorKey(null);
    setDone(false);
    onClose();
  };

  const n = Array.from(reason.trim()).length;
  const over = n > MAX_REPORT_REASON;

  const send = async () => {
    if (busyRef.current || targetUserId === null) return;
    const invalid = reportReasonError(reason);
    if (invalid) {
      setErrorKey(reportErrorKey(invalid));
      return;
    }
    const target = targetUserId;
    busyRef.current = true;
    setBusy(true);
    setErrorKey(null);
    try {
      await reportRating(localKey, target, reason);
      onReported(target);
      if (alive.current) setDone(true);
    } catch (e) {
      if (alive.current) setErrorKey(reportErrorKey(e instanceof Error ? e.message : 'generic'));
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };

  return (
    <Sheet visible={targetUserId !== null} onClose={close}>
      <Text variant="title" accessibilityRole="header">
        {t('community.reportTitle')}
      </Text>
      {done ? (
        <>
          <Text accessibilityRole="alert" style={{ marginTop: space.md }}>
            {t('community.reportThanks')}
          </Text>
          <View style={{ marginTop: space.lg }}>
            <Button label={t('community.close')} onPress={close} />
          </View>
        </>
      ) : (
        <>
          <Text muted style={{ marginTop: space.sm }}>
            {t('community.reportBody')}
          </Text>
          <Field
            multiline
            value={reason}
            onChangeText={(v) => {
              setReason(v);
              setErrorKey(null);
            }}
            placeholder={t('community.reportReasonPlaceholder')}
            accessibilityLabel={t('community.reportReason')}
            editable={!busy}
            style={styles.textarea}
          />
          <Text variant="caption" style={{ textAlign: 'right', color: over ? colors.access.none.fg : colors.textMuted }}>
            {t('community.charCount', { n, max: MAX_REPORT_REASON })}
          </Text>
          {errorKey && (
            <Text accessibilityRole="alert" style={{ color: colors.access.none.fg, marginTop: space.sm }}>
              {t(errorKey, { max: MAX_REPORT_REASON })}
            </Text>
          )}
          <View style={{ marginTop: space.lg, gap: space.sm }}>
            <Button
              label={busy ? t('community.reportSending') : t('community.reportSend')}
              onPress={send}
              disabled={busy}
              accessibilityState={{ disabled: busy, busy }}
            />
            <Button kind="ghost" label={t('community.cancel')} onPress={close} disabled={busy} />
          </View>
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  textarea: {
    minHeight: 80,
    marginTop: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: 16,
    textAlignVertical: 'top',
  },
});
