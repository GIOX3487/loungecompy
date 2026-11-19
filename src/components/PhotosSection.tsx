import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { deleteMyPhoto, listPhotos, photoUrl, uploadPhoto } from '@/data/photos';
import { photoErrorKey, type LoungePhoto } from '@/domain/photos';
import { pickPhoto } from '@/lib/photoPicker';
import { colors, radius, space } from '@/theme/tokens';
import { Loading, RetryLine } from './LoadStates';
import { useLoader } from './useLoader';
import { Button, Sheet, Text } from './ui';

/**
 * Foto dei viaggiatori. Si vedono le approvate e le proprie in attesa («in attesa di approvazione»).
 * Aggiungere: solo collegati con un check-in su questa lounge (lo esige la RLS; massimo 10 al giorno). La foto è ricodificata
 * sul dispositivo (ridimensionata, senza EXIF/GPS) e resta nascosta finché un amministratore non la approva.
 * Gli ospiti vedono le foto in sola lettura con l'invito ad accedere.
 */
export function PhotosSection({ localKey, signedIn, hasCheckin, userId }: { localKey: string; signedIn: boolean; hasCheckin: boolean; userId: string | null }) {
  const { t } = useTranslation();
  const photos = useLoader<LoungePhoto[]>(() => listPhotos(localKey), `${localKey}|${userId ?? ''}`);
  const [phase, setPhase] = useState<'preparing' | 'uploading' | null>(null);
  const busyRef = useRef(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [viewing, setViewing] = useState<LoungePhoto | null>(null);
  const [removing, setRemoving] = useState<LoungePhoto | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const removeRef = useRef(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const add = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setErrorKey(null);
    setAdded(false);
    setPhase('preparing');
    try {
      const bytes = await pickPhoto();
      if (!bytes || !alive.current) return;
      setPhase('uploading');
      await uploadPhoto(localKey, bytes);
      if (!alive.current) return;
      setAdded(true);
      photos.reload();
    } catch (e) {
      if (alive.current) setErrorKey(photoErrorKey(e instanceof Error ? e.message : 'generic'));
    } finally {
      busyRef.current = false;
      if (alive.current) setPhase(null);
    }
  };

  const remove = async () => {
    if (removeRef.current || !removing) return;
    removeRef.current = true;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      await deleteMyPhoto(removing);
      if (!alive.current) return;
      setRemoving(null);
      photos.reload();
    } catch (e) {
      if (alive.current) setRemoveError(photoErrorKey(e instanceof Error ? e.message : 'generic'));
    } finally {
      removeRef.current = false;
      if (alive.current) setRemoveBusy(false);
    }
  };

  let gallery;
  if (photos.status === 'error' && photos.data === null) gallery = <RetryLine onRetry={photos.reload} />;
  else if (photos.data === null) gallery = <Loading />;
  else if (photos.data.length === 0) gallery = <Text muted>{t('photos.empty')}</Text>;
  else
    gallery = (
      <View style={styles.grid}>
        {photos.data.map((p) => {
          const uri = photoUrl(p.path);
          return (
            <View key={p.id} style={styles.cell}>
              <Pressable onPress={() => setViewing(p)} accessibilityRole="imagebutton" accessibilityLabel={t('photos.alt')} style={styles.thumbWrap}>
                {uri ? <Image source={{ uri }} style={[styles.thumb, !p.approved && { opacity: 0.55 }]} accessibilityIgnoresInvertColors /> : null}
              </Pressable>
              {!p.approved && (
                <Text variant="caption" style={{ color: colors.access.unknown.fg }}>
                  {t('photos.pending')}
                </Text>
              )}
              {p.mine && (
                <Pressable
                  onPress={() => {
                    setRemoveError(null);
                    setRemoving(p);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('photos.delete')}
                  hitSlop={6}
                  style={{ minHeight: 32, justifyContent: 'center' }}
                >
                  <Text variant="caption" style={{ color: colors.gold, textDecorationLine: 'underline' }}>
                    {t('photos.delete')}
                  </Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    );

  const uploading = phase !== null;
  let action = null;
  if (!signedIn) action = <Button kind="secondary" label={t('photos.signIn')} onPress={() => router.push('/account')} />;
  else if (!hasCheckin) action = <Text variant="caption" muted>{t('photos.needCheckin')}</Text>;
  else
    action = (
      <Button
        kind="secondary"
        label={phase === 'preparing' ? t('photos.preparing') : phase === 'uploading' ? t('photos.uploading') : t('photos.add')}
        onPress={add}
        disabled={uploading}
        accessibilityState={{ disabled: uploading, busy: uploading }}
      />
    );

  return (
    <View style={{ gap: space.md }}>
      <Text variant="heading">{t('photos.title')}</Text>
      {gallery}
      {action}
      {added && <Text accessibilityRole="alert">{t('photos.added')}</Text>}
      {errorKey && (
        <Text accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
          {t(errorKey)}
        </Text>
      )}
      {signedIn && hasCheckin && (
        <Text variant="caption" muted>
          {t('photos.rules')}
        </Text>
      )}

      <Sheet visible={viewing !== null} onClose={() => setViewing(null)}>
        {viewing && photoUrl(viewing.path) ? (
          <Image source={{ uri: photoUrl(viewing.path)! }} style={styles.big} resizeMode="contain" accessibilityLabel={t('photos.alt')} />
        ) : null}
        <Button kind="ghost" label={t('community.close')} onPress={() => setViewing(null)} />
      </Sheet>

      <Sheet visible={removing !== null} onClose={() => !removeBusy && setRemoving(null)}>
        <Text variant="title" accessibilityRole="header">
          {t('photos.deleteTitle')}
        </Text>
        <Text muted style={{ marginTop: space.sm }}>
          {t('photos.deleteBody')}
        </Text>
        {removeError && (
          <Text accessibilityRole="alert" style={{ marginTop: space.md, color: colors.access.none.fg }}>
            {t(removeError)}
          </Text>
        )}
        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <Button
            label={removeBusy ? t('photos.deleting') : t('photos.deleteConfirm')}
            onPress={remove}
            disabled={removeBusy}
            accessibilityState={{ disabled: removeBusy, busy: removeBusy }}
          />
          <Button kind="ghost" label={t('community.cancel')} onPress={() => setRemoving(null)} disabled={removeBusy} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { width: '31.5%', gap: 2 },
  thumbWrap: { aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.border },
  thumb: { width: '100%', height: '100%' },
  big: { width: '100%', height: 360, marginBottom: space.md },
});
