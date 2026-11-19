import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { TopBar } from '@/components/TopBar';
import { Button, Field, Screen, Text } from '@/components/ui';
import { validateEmail, validateNewPassword, validateNickname, validatePassword } from '@/domain/community';
import { communityAvailable } from '@/lib/supabase';
import { useAuth } from '@/state/auth';
import { colors, space } from '@/theme/tokens';

type Mode = 'signIn' | 'signUp' | 'forgot';

export default function AccountScreen() {
  const { t } = useTranslation();
  const auth = useAuth();
  const [updated, setUpdated] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t('nav.back')} />
      <Screen>
        <View style={{ marginTop: space.sm, gap: space.lg }}>
          <Text variant="title" accessibilityRole="header">
            {t('account.title')}
          </Text>
          {/* Un link di ritorno con errore mostra SEMPRE il testo fisso, mai quello che arriva nell'URL. */}
          {auth.linkError && (
            <Text accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
              {t('account.linkError')}
            </Text>
          )}
          {!communityAvailable ? (
            <Text muted>{t('account.unavailable')}</Text>
          ) : auth.status === 'loading' ? null : auth.status === 'in' ? (
            auth.recovery ? (
              <Recovery onUpdated={() => setUpdated(true)} />
            ) : (
              <>
                {updated && <Text accessibilityRole="alert">{t('account.passwordUpdated')}</Text>}
                <SignedIn />
              </>
            )
          ) : (
            <Guest />
          )}
        </View>
      </Screen>
    </View>
  );
}

function SignedIn() {
  const { t } = useTranslation();
  const { nickname, email, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const out = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signOut();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unknown');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      {nickname && (
        <View>
          <Text variant="caption" muted>
            {t('account.nickname')}
          </Text>
          <Text variant="heading">{nickname}</Text>
        </View>
      )}
      {email && (
        <View>
          <Text variant="caption" muted>
            {t('account.email')}
          </Text>
          <Text variant="heading">{email}</Text>
        </View>
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
          {t(`account.error.${error}`)}
        </Text>
      )}
      <Button label={t('account.signOut')} kind="secondary" onPress={out} disabled={busy} />
      <Button label={t('nav.home')} kind="ghost" onPress={() => router.replace('/')} />
    </View>
  );
}

function Recovery({ onUpdated }: { onUpdated: () => void }) {
  const { t } = useTranslation();
  const { updatePassword, dismissRecovery } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    const invalid = validateNewPassword(password, confirm);
    if (invalid) {
      setError(t(invalid === 'tooShort' ? 'account.passwordError.tooShort' : 'account.passwordMismatch'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await updatePassword(password);
      onUpdated(); // il provider chiude lo stato di recupero: si torna alla vista normale, con l'avviso
    } catch (e) {
      setError(t(`account.error.${e instanceof Error ? e.message : 'unknown'}`));
    } finally {
      setPassword('');
      setConfirm('');
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <Text variant="heading" accessibilityRole="header">
        {t('account.recoveryTitle')}
      </Text>
      <Field
        value={password}
        onChangeText={setPassword}
        placeholder={t('account.newPassword')}
        accessibilityLabel={t('account.newPassword')}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
      />
      <Field
        value={confirm}
        onChangeText={setConfirm}
        placeholder={t('account.confirmPassword')}
        accessibilityLabel={t('account.confirmPassword')}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {error && <FieldError text={error} />}
      <Button
        label={t('account.savePassword')}
        onPress={submit}
        disabled={busy}
        accessibilityState={{ disabled: busy, busy }}
      />
      <Button label={t('nav.home')} kind="ghost" onPress={dismissRecovery} disabled={busy} />
    </View>
  );
}

function Guest() {
  const { t } = useTranslation();
  const { signIn, signUp, resendConfirmation, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; nickname?: string; form?: string }>({});
  const [checkMail, setCheckMail] = useState(false);
  const [offerResend, setOfferResend] = useState(false);
  const [resent, setResent] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const switchMode = (m: Mode) => {
    setMode(m);
    setErrors({});
    setCheckMail(false);
    setOfferResend(false);
    setResent(false);
    setResetSent(false);
  };

  const submitReset = async () => {
    if (busy) return;
    setResetSent(false);
    if (validateEmail(email) !== null) {
      setErrors({ email: t('account.emailError.invalid') });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setResetSent(true); // stesso messaggio neutro, l'indirizzo esista o no
    } catch (e) {
      setErrors({ form: t(`account.error.${e instanceof Error ? e.message : 'unknown'}`) });
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (busy) return;
    const next: typeof errors = {};
    if (validateEmail(email) !== null) next.email = t('account.emailError.invalid');
    if (mode === 'signUp') {
      const ne = validateNickname(nickname);
      if (ne) next.nickname = t(`account.nicknameError.${ne}`);
      if (validatePassword(password) !== null) next.password = t('account.passwordError.tooShort');
    } else if (password.length === 0) {
      next.password = t('account.passwordError.tooShort');
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    setResent(false);
    setOfferResend(false);
    try {
      if (mode === 'signUp') {
        const { needsConfirmation } = await signUp(email, password, nickname);
        setCheckMail(needsConfirmation);
      } else {
        await signIn(email, password);
      }
    } catch (e) {
      const code = e instanceof Error ? e.message : 'unknown';
      // `nicknameInvalid` arriva solo dalla validazione locale di signUp: si mostra sotto il campo nickname.
      if (code === 'nicknameInvalid') setErrors({ nickname: t(`account.nicknameError.${validateNickname(nickname) ?? 'chars'}`) });
      else setErrors({ form: t(`account.error.${code}`) });
      if (code === 'emailNotConfirmed') setOfferResend(true);
    } finally {
      setPassword(''); // mai lasciare la password nel campo dopo l'invio
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await resendConfirmation(email);
      setResent(true);
      setErrors({});
    } catch (e) {
      setErrors({ form: t(`account.error.${e instanceof Error ? e.message : 'unknown'}`) });
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'forgot') {
    return (
      <View style={{ gap: space.md }}>
        <Text variant="heading" accessibilityRole="header">
          {t('account.resetTitle')}
        </Text>
        <Text muted>{t('account.resetBody')}</Text>
        <Field
          value={email}
          onChangeText={setEmail}
          placeholder={t('account.email')}
          accessibilityLabel={t('account.email')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="go"
          onSubmitEditing={submitReset}
        />
        {errors.email && <FieldError text={errors.email} />}
        {errors.form && <FieldError text={errors.form} />}
        {resetSent && <Text accessibilityRole="alert">{t('account.resetSent')}</Text>}
        <Button
          label={t('account.resetSend')}
          onPress={submitReset}
          disabled={busy}
          accessibilityState={{ disabled: busy, busy }}
        />
        <Button label={t('account.backToSignIn')} kind="ghost" onPress={() => switchMode('signIn')} disabled={busy} />
      </View>
    );
  }

  const showResend = (checkMail && mode === 'signUp') || offerResend;

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.xl }}>
        {(['signIn', 'signUp'] as const).map((m) => (
          <Text
            key={m}
            variant="heading"
            onPress={() => switchMode(m)}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={{
              color: mode === m ? colors.navy : colors.textMuted,
              borderBottomWidth: 2,
              borderBottomColor: mode === m ? colors.gold : 'transparent',
              paddingVertical: space.xs,
            }}
          >
            {t(`account.${m}`)}
          </Text>
        ))}
      </View>

      <Field
        value={email}
        onChangeText={setEmail}
        placeholder={t('account.email')}
        accessibilityLabel={t('account.email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />
      {errors.email && <FieldError text={errors.email} />}

      {mode === 'signUp' && (
        <>
          <Field
            value={nickname}
            onChangeText={setNickname}
            placeholder={t('account.nickname')}
            accessibilityLabel={t('account.nickname')}
            autoCapitalize="none"
            autoComplete="username-new"
            textContentType="username"
            maxLength={40}
            returnKeyType="next"
          />
          {errors.nickname && <FieldError text={errors.nickname} />}
        </>
      )}

      <Field
        value={password}
        onChangeText={setPassword}
        placeholder={t('account.password')}
        accessibilityLabel={t('account.password')}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
        textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {errors.password && <FieldError text={errors.password} />}

      {errors.form && <FieldError text={errors.form} />}
      {checkMail && mode === 'signUp' && <Text accessibilityRole="alert">{t('account.checkMail')}</Text>}
      {resent && <Text accessibilityRole="alert">{t('account.resent')}</Text>}

      {mode === 'signUp' && <Text variant="caption" muted>{t('account.publicNotice')}</Text>}

      <Button
        label={t(mode === 'signUp' ? 'account.submitSignUp' : 'account.submitSignIn')}
        onPress={submit}
        disabled={busy}
        accessibilityState={{ disabled: busy, busy }}
      />
      {mode === 'signIn' && (
        <Button label={t('account.forgot')} kind="ghost" onPress={() => switchMode('forgot')} disabled={busy} />
      )}
      {showResend && (
        <Button label={t('account.resend')} kind="secondary" onPress={resend} disabled={busy || email.trim() === ''} />
      )}
    </View>
  );
}

function FieldError({ text }: { text: string }) {
  return (
    <Text variant="caption" accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
      {text}
    </Text>
  );
}
