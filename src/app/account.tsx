import { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CodeForm } from '@/components/CodeForm';
import { LegalLinks } from '@/components/LegalLinks';
import { WalletSyncSection } from '@/components/WalletSyncSection';
import { TopBar } from '@/components/TopBar';
import { Button, Field, Screen, Sheet, Text } from '@/components/ui';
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
          <Button label={t('dashboard.entry')} kind="secondary" onPress={() => router.push('/dashboard')} />
          <LegalLinks />
        </View>
      </Screen>
    </View>
  );
}

function SignedIn() {
  const { t } = useTranslation();
  const { nickname, email, isAdmin, signOut, updateNickname, deleteAccount } = useAuth();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false); // guardia sincrona contro il doppio tocco
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  /** Esegue un'azione con la guardia: ignora un secondo tocco prima che lo stato `busy` si aggiorni. */
  const guarded = async (action: () => Promise<void>, onError: (code: string) => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'unknown');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const out = () => {
    setError(null);
    setNotice(null);
    return guarded(signOut, setError);
  };

  const startEdit = () => {
    setDraft(nickname ?? '');
    setNameError(null);
    setNotice(null);
    setEditing(true);
  };

  const saveName = () => {
    const ne = validateNickname(draft);
    if (ne) {
      setNameError(t(`account.nicknameError.${ne}`));
      return;
    }
    setNameError(null);
    return guarded(
      async () => {
        await updateNickname(draft);
        setEditing(false);
        setNotice(t('account.nameSaved'));
      },
      (code) => setNameError(t(`account.error.${code === 'nicknameInvalid' ? 'unknown' : code}`)),
    );
  };

  const doDelete = () =>
    guarded(
      async () => {
        setDeleteError(null);
        await deleteAccount();
        setConfirmDelete(false); // di norma la schermata passa a «ospite» e questa vista sparisce
      },
      (code) => setDeleteError(t(`account.error.${code}`)),
    );

  return (
    <View style={{ gap: space.md }}>
      {nickname && !editing && (
        <View>
          <Text variant="caption" muted>
            {t('account.nickname')}
          </Text>
          <Text variant="heading">{nickname}</Text>
        </View>
      )}
      {editing && (
        <View style={{ gap: space.sm }}>
          <Field
            value={draft}
            onChangeText={setDraft}
            placeholder={t('account.nickname')}
            accessibilityLabel={t('account.nickname')}
            autoCapitalize="none"
            maxLength={40}
            returnKeyType="go"
            onSubmitEditing={saveName}
          />
          {nameError && <FieldError text={nameError} />}
          <Button label={t('account.saveName')} onPress={saveName} disabled={busy} accessibilityState={{ disabled: busy, busy }} />
          <Button label={t('account.cancel')} kind="ghost" onPress={() => setEditing(false)} disabled={busy} />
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
      <WalletSyncSection />
      {notice && <Text accessibilityRole="alert">{notice}</Text>}
      {error && <FieldError text={t(`account.error.${error}`)} />}
      {!editing && <Button label={t('account.changeName')} kind="secondary" onPress={startEdit} disabled={busy} />}
      <Button label={t('account.signOut')} kind="secondary" onPress={out} disabled={busy} />
      {isAdmin && <Button label={t('admin.entry')} kind="secondary" onPress={() => router.push('/admin')} />}
      <Button label={t('nav.home')} kind="ghost" onPress={() => router.replace('/')} />
      <Button
        label={t('account.deleteAccount')}
        kind="destructive"
        onPress={() => {
          setDeleteError(null);
          setConfirmDelete(true);
        }}
        disabled={busy}
      />
      <Sheet visible={confirmDelete} onClose={() => !busy && setConfirmDelete(false)}>
        <View style={{ gap: space.md }}>
          <Text variant="title" accessibilityRole="header">
            {t('account.deleteTitle')}
          </Text>
          <Text>{t('account.deleteBody')}</Text>
          {deleteError && <FieldError text={deleteError} />}
          <Button
            label={t('account.deleteConfirm')}
            kind="destructive"
            onPress={doDelete}
            disabled={busy}
            accessibilityState={{ disabled: busy, busy }}
          />
          <Button label={t('account.deleteCancel')} kind="ghost" onPress={() => setConfirmDelete(false)} disabled={busy} />
        </View>
      </Sheet>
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
  const inFlight = useRef(false); // guardia sincrona contro il doppio tocco
  /** Istante dell'ultimo invio del codice: l'attesa di 60 s resta anche dopo «Cambia indirizzo». */
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [errors, setErrors] = useState<{ email?: string; nickname?: string; form?: string }>({});
  /** Richiesta inviata: si mostra la vista codice con questi dati (anche per «Invia di nuovo»). */
  const [sent, setSent] = useState<{ email: string; mode: CodeMode; nickname?: string } | null>(null);

  const switchMode = (m: CodeMode) => {
    setMode(m);
    setErrors({});
  };

  const submit = async () => {
    if (inFlight.current) return;
    const next: typeof errors = {};
    if (validateEmail(email) !== null) next.email = t('account.emailError.invalid');
    if (mode === 'signUp') {
      const ne = validateNickname(nickname);
      if (ne) next.nickname = t(`account.nicknameError.${ne}`);
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    inFlight.current = true;
    setBusy(true);
    try {
      const nick = mode === 'signUp' ? nickname.trim() : undefined;
      await requestCode(email, mode, nick);
      // Esito neutro: la vista codice compare sempre, l'indirizzo esista o no.
      setLastSentAt(Date.now());
      setSent({ email: email.trim(), mode, nickname: nick });
    } catch (e) {
      const code = e instanceof Error ? e.message : 'unknown';
      if (code === 'nicknameInvalid') setErrors({ nickname: t(`account.nicknameError.${validateNickname(nickname) ?? 'chars'}`) });
      else setErrors({ form: t(`account.error.${code}`) });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <CodeForm
        email={sent.email}
        mode={sent.mode}
        nickname={sent.nickname}
        lastSentAt={lastSentAt}
        onSent={setLastSentAt}
        onBack={(toMode) => {
          setSent(null);
          if (toMode) switchMode(toMode);
        }}
      />
    );
  }

  return (
    <View style={{ gap: space.md }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space.xl }}>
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

      {mode === 'signUp' && (
        <Text variant="caption" muted>
          {t('legal.signUpLead')}
        </Text>
      )}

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
