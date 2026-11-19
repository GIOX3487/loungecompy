import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Field, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { adminList, setRole } from '@/data/admin';
import { normalizeInviteEmail, validateInviteEmail } from '@/domain/admin';
import { useAuth } from '@/state/auth';
import { colors, space } from '@/theme/tokens';
import { ConfirmSheet, Failure, LoadGate, Notice, errorText, useGuarded } from './common';

type Pending = { email: string; role: 'admin' | 'user' };

export function AdminsSection() {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const { status, data, loaded, reload } = useLoader(adminList, 'admins');
  const { busy, run } = useGuarded();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ask = (next: Pending) => {
    setError(null);
    setNotice(null);
    setPending(next);
  };

  const startInvite = () => {
    if (validateInviteEmail(email) !== null) {
      setEmailError(t('admin.admins.emailInvalid'));
      return;
    }
    setEmailError(null);
    ask({ email: normalizeInviteEmail(email), role: 'admin' });
  };

  const confirm = () => {
    if (!pending) return;
    return run(
      async () => {
        setError(null);
        const updated = await setRole(pending.email, pending.role);
        if (pending.role === 'admin') setEmail('');
        setPending(null);
        setNotice(
          updated
            ? t('admin.admins.roleUpdated')
            : pending.role === 'admin'
              ? t('admin.admins.inviteSaved')
              : t('admin.admins.inviteRemoved'),
        );
        reload();
      },
      (code) => setError(errorText(t, code)),
    );
  };

  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      <View style={{ gap: space.md }}>
        <Notice text={notice} />
        {data?.map((a) => (
          <Card flat key={a.id ?? a.email}>
            <Text>
              {a.name ?? a.email}
              {a.pending ? <Text variant="caption" style={{ color: colors.gold }}>{`  ${t('admin.admins.pending')}`}</Text> : null}
            </Text>
            {a.name && (
              <Text variant="caption" muted>
                {a.email}
              </Text>
            )}
            {a.id !== null && a.id === userId ? (
              <Text variant="caption" muted>
                {t('admin.admins.you')}
              </Text>
            ) : (
              <Button
                label={t('admin.admins.remove')}
                kind="destructive"
                onPress={() => ask({ email: a.email, role: 'user' })}
                disabled={busy}
              />
            )}
          </Card>
        ))}

        <View style={{ gap: space.sm, marginTop: space.md }}>
          <Field
            value={email}
            onChangeText={setEmail}
            placeholder={t('admin.admins.inviteLabel')}
            accessibilityLabel={t('admin.admins.inviteLabel')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="off"
            maxLength={254}
            returnKeyType="go"
            onSubmitEditing={startInvite}
          />
          {emailError && <Failure text={emailError} />}
          <Text variant="caption" muted>
            {t('admin.admins.inviteHint')}
          </Text>
          <Button label={t('admin.admins.invite')} onPress={startInvite} disabled={busy} />
        </View>

        <ConfirmSheet
          visible={pending !== null}
          title={pending?.role === 'admin' ? t('admin.admins.inviteTitle') : t('admin.admins.removeTitle')}
          body={
            pending
              ? t(pending.role === 'admin' ? 'admin.admins.inviteBody' : 'admin.admins.removeBody', { email: pending.email })
              : ''
          }
          confirmLabel={t('admin.confirm')}
          destructive={pending?.role === 'user'}
          busy={busy}
          error={error}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        />
      </View>
    </LoadGate>
  );
}
