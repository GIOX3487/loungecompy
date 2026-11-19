import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Field, Text } from '@/components/ui';
import { normalizeOtpInput, resendRemaining, validateOtp } from '@/lib/otp';
import { useAuth, type CodeMode } from '@/state/auth';
import { colors, space } from '@/theme/tokens';

/** Secondi prima di poter chiedere un altro codice (evita raffiche; il progetto ha comunque un suo limite). */
export const RESEND_COOLDOWN = 60;

/** Quanto resta visibile l'avviso «Codice inviato di nuovo». */
const RESENT_NOTICE_MS = 4000;

/**
 * Vista «Inserisci il codice», dopo l'invio. Compare SEMPRE dopo la richiesta (anti-enumerazione): il testo di
 * «Accedi» non dice se l'indirizzo esiste. A codice giusto la sessione arriva dal provider e /account passa
 * alla vista da collegato.
 */
export function CodeForm({
  email,
  mode,
  nickname,
  lastSentAt,
  onSent,
  onBack,
}: {
  email: string;
  mode: CodeMode;
  nickname?: string;
  /** Istante (ms) dell'ultimo invio, tenuto dal genitore: l'attesa sopravvive a «Cambia indirizzo». */
  lastSentAt: number | null;
  /** Chiamata dopo ogni reinvio riuscito, con l'istante dell'invio. */
  onSent: (at: number) => void;
  /** Torna al modulo; con `toMode` cambia anche scheda (es. «Non hai un account? Registrati»). */
  onBack: (toMode?: CodeMode) => void;
}) {
  const { t } = useTranslation();
  const { verifyCode, requestCode } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  // Un solo flag sincrono contro il doppio tocco: lo stato `busy` si aggiorna dopo il render.
  const inFlight = useRef(false);
  // Secondi di attesa residui, calcolati dall'ultimo invio (che vive nel genitore).
  const [cooldown, setCooldown] = useState(() => resendRemaining(lastSentAt, Date.now(), RESEND_COOLDOWN));

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown(resendRemaining(lastSentAt, Date.now(), RESEND_COOLDOWN)), 1000);
    return () => clearTimeout(id);
  }, [cooldown, lastSentAt]);

  // L'avviso di reinvio sparisce da solo (e alla comparsa di un errore); il timer si ferma allo smontaggio.
  useEffect(() => {
    if (!resent) return;
    const id = setTimeout(() => setResent(false), RESENT_NOTICE_MS);
    return () => clearTimeout(id);
  }, [resent]);

  const confirm = async () => {
    if (inFlight.current || validateOtp(code) !== null) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      await verifyCode(email, code, mode === 'signUp' ? nickname : undefined);
      setCode(''); // solo dopo il successo: con un codice sbagliato si corregge e si riprova
    } catch (e) {
      setError(t(`account.error.${e instanceof Error ? e.message : 'unknown'}`));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const resend = async () => {
    if (inFlight.current || cooldown > 0) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      await requestCode(email, mode, nickname);
      const at = Date.now();
      onSent(at);
      setCooldown(resendRemaining(at, at, RESEND_COOLDOWN));
      setResent(true); // esito neutro, come la prima richiesta
    } catch (e) {
      setError(t(`account.error.${e instanceof Error ? e.message : 'unknown'}`));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <Text variant="heading" accessibilityRole="header">
        {t('account.codeTitle')}
      </Text>
      <Text muted>{t(mode === 'signIn' ? 'account.codeSentSignIn' : 'account.codeSentSignUp')}</Text>
      <Text variant="heading">{email}</Text>
      <Field
        value={code}
        onChangeText={(v) => setCode(normalizeOtpInput(v))}
        placeholder={t('account.codeLabel')}
        accessibilityLabel={t('account.codeLabel')}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={24}
        returnKeyType="go"
        onSubmitEditing={confirm}
      />
      {error && (
        <Text variant="caption" accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
          {error}
        </Text>
      )}
      {resent && <Text accessibilityRole="alert">{t('account.codeResent')}</Text>}
      <Button
        label={t('account.codeConfirm')}
        onPress={confirm}
        disabled={busy || validateOtp(code) !== null}
        accessibilityState={{ disabled: busy || validateOtp(code) !== null, busy }}
      />
      <Button
        label={cooldown > 0 ? t('account.codeResendIn', { seconds: cooldown }) : t('account.codeResend')}
        // Etichetta stabile per gli screen reader: il conto alla rovescia visibile cambia ogni secondo.
        accessibilityLabel={t('account.codeResend')}
        accessibilityState={{ disabled: busy || cooldown > 0 }}
        kind="secondary"
        onPress={resend}
        disabled={busy || cooldown > 0}
      />
      <Button label={t('account.codeChangeEmail')} kind="ghost" onPress={() => onBack()} disabled={busy} />
      {mode === 'signIn' && (
        <Button label={t('account.noAccount')} kind="ghost" onPress={() => onBack('signUp')} disabled={busy} />
      )}
    </View>
  );
}
