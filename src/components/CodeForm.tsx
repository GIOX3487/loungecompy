import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Field, Text } from '@/components/ui';
import { normalizeOtp, validateOtp } from '@/lib/otp';
import { useAuth, type CodeMode } from '@/state/auth';
import { colors, space } from '@/theme/tokens';

/** Secondi prima di poter chiedere un altro codice (evita raffiche; il progetto ha comunque un suo limite). */
const RESEND_COOLDOWN = 60;

/**
 * Vista «Inserisci il codice», dopo l'invio. Compare SEMPRE dopo la richiesta (anti-enumerazione): il testo di
 * «Accedi» non dice se l'indirizzo esiste. A codice giusto la sessione arriva dal provider e /account passa
 * alla vista da collegato.
 */
export function CodeForm({
  email,
  mode,
  nickname,
  onBack,
}: {
  email: string;
  mode: CodeMode;
  nickname?: string;
  /** Torna al modulo; con `toMode` cambia anche scheda (es. «Non hai un account? Registrati»). */
  onBack: (toMode?: CodeMode) => void;
}) {
  const { t } = useTranslation();
  const { verifyCode, requestCode } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  // Un codice è appena stato inviato: il conto alla rovescia parte subito.
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const confirm = async () => {
    if (busy || validateOtp(code) !== null) return;
    setBusy(true);
    setError(null);
    try {
      await verifyCode(email, code);
      setCode(''); // solo dopo il successo: con un codice sbagliato si corregge e si riprova
    } catch (e) {
      setError(t(`account.error.${e instanceof Error ? e.message : 'unknown'}`));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      await requestCode(email, mode, nickname);
      setResent(true); // esito neutro, come la prima richiesta
      setCooldown(RESEND_COOLDOWN);
    } catch (e) {
      setError(t(`account.error.${e instanceof Error ? e.message : 'unknown'}`));
    } finally {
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
        onChangeText={(v) => setCode(normalizeOtp(v))}
        placeholder={t('account.codeLabel')}
        accessibilityLabel={t('account.codeLabel')}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={10}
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
