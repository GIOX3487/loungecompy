import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CodeForm } from '@/components/CodeForm';
import { TopBar } from '@/components/TopBar';
import { Button, Field, Screen, Text } from '@/components/ui';
import { validateEmail, validateNickname } from '@/domain/community';
import { communityAvailable } from '@/lib/supabase';
import { useAuth, type CodeMode } from '@/state/auth';
import { colors, space } from '@/theme/tokens';

export default function AccountScreen() {
  const { t } = useTranslation();
  const auth = useAuth();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t('nav.back')} />
      <Screen>
        <View style={{ marginTop: space.sm, gap: space.lg }}>
          <Text variant="title" accessibilityRole="header">
            {t('account.title')}
          </Text>
          {!communityAvailable ? (
            <Text muted>{t('account.unavailable')}</Text>
          ) : auth.status === 'loading' ? null : auth.status === 'in' ? (
            <SignedIn />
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
      {error && <FieldError text={t(`account.error.${error}`)} />}
      <Button label={t('account.signOut')} kind="secondary" onPress={out} disabled={busy} />
      <Button label={t('nav.home')} kind="ghost" onPress={() => router.replace('/')} />
    </View>
  );
}

/** Ospite: «Accedi» (solo e-mail) o «Registrati» (e-mail + nome pubblico), poi la vista codice. */
function Guest() {
  const { t } = useTranslation();
  const { requestCode } = useAuth();
  const [mode, setMode] = useState<CodeMode>('signIn');
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; nickname?: string; form?: string }>({});
  /** Richiesta inviata: si mostra la vista codice con questi dati (anche per «Invia di nuovo»). */
  const [sent, setSent] = useState<{ email: string; mode: CodeMode; nickname?: string } | null>(null);

  const switchMode = (m: CodeMode) => {
    setMode(m);
    setErrors({});
  };

  const submit = async () => {
    if (busy) return;
    const next: typeof errors = {};
    if (validateEmail(email) !== null) next.email = t('account.emailError.invalid');
    if (mode === 'signUp') {
      const ne = validateNickname(nickname);
      if (ne) next.nickname = t(`account.nicknameError.${ne}`);
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      const nick = mode === 'signUp' ? nickname.trim() : undefined;
      await requestCode(email, mode, nick);
      // Esito neutro: la vista codice compare sempre, l'indirizzo esista o no.
      setSent({ email: email.trim(), mode, nickname: nick });
    } catch (e) {
      const code = e instanceof Error ? e.message : 'unknown';
      if (code === 'nicknameInvalid') setErrors({ nickname: t(`account.nicknameError.${validateNickname(nickname) ?? 'chars'}`) });
      else setErrors({ form: t(`account.error.${code}`) });
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <CodeForm
        email={sent.email}
        mode={sent.mode}
        nickname={sent.nickname}
        onBack={(toMode) => {
          setSent(null);
          if (toMode) switchMode(toMode);
        }}
      />
    );
  }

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
        returnKeyType={mode === 'signUp' ? 'next' : 'go'}
        onSubmitEditing={mode === 'signIn' ? submit : undefined}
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
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {errors.nickname && <FieldError text={errors.nickname} />}
          <Text variant="caption" muted>
            {t('account.publicNotice')}
          </Text>
        </>
      )}

      {errors.form && <FieldError text={errors.form} />}

      <Button
        label={t('account.sendCode')}
        onPress={submit}
        disabled={busy}
        accessibilityState={{ disabled: busy, busy }}
      />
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
