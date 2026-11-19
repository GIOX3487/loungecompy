import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { adminPendingPhotos, moderatePhoto } from '@/data/admin';
import type { AdminPhoto } from '@/domain/admin';
import { space } from '@/theme/tokens';
import { ConfirmSheet, LoadGate, Notice, errorText, formatDate, useGuarded } from './common';
import { PhotoPreview } from './PhotoPreview';

export function PhotosSection() {
  const { t, i18n } = useTranslation();
  const { status, data, loaded, reload } = useLoader(adminPendingPhotos, 'photos');
  const { busy, run } = useGuarded();
  const [pending, setPending] = useState<{ photo: AdminPhoto; approve: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const confirm = () => {
    if (!pending) return;
    return run(
      async () => {
        setError(null);
        await moderatePhoto(pending.photo.id, pending.approve);
        setPending(null);
        setNotice(t('admin.done'));
        reload();
      },
      (code) => setError(errorText(t, code)),
    );
  };

  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      <View style={{ gap: space.md }}>
        <Notice text={notice} />
        {data?.length === 0 && <Text muted>{t('admin.photos.empty')}</Text>}
        {data?.map((p) => (
          <Card key={p.id}>
            <PhotoPreview path={p.path} />
            <Text>
              {p.loungeName}
              {p.airport ? ` · ${p.airport}` : ''}
            </Text>
            <Text variant="caption" muted>
              {[p.userName, p.userEmail, formatDate(p.createdAt, i18n.language)].filter(Boolean).join(' · ')}
            </Text>
            <View style={{ gap: space.sm, marginTop: space.sm }}>
              <Button
                label={t('admin.photos.approve')}
                onPress={() => {
                  setError(null);
                  setNotice(null);
                  setPending({ photo: p, approve: true });
                }}
              />
              <Button
                label={t('admin.photos.reject')}
                kind="destructive"
                onPress={() => {
                  setError(null);
                  setNotice(null);
                  setPending({ photo: p, approve: false });
                }}
              />
            </View>
          </Card>
        ))}
        <ConfirmSheet
          visible={pending !== null}
          title={pending?.approve ? t('admin.photos.approve') : t('admin.photos.reject')}
          body={pending?.approve ? t('admin.photos.confirmApprove') : t('admin.photos.confirmReject')}
          confirmLabel={t('admin.confirm')}
          destructive={pending?.approve === false}
          busy={busy}
          error={error}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        />
      </View>
    </LoadGate>
  );
}
