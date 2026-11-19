import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { deleteMyRating } from '@/data/community';
import { deleteErrorKey, canEditRating } from '@/domain/communityMessages';
import type { CommunityRating } from '@/domain/communityTypes';
import { formatDate } from '@/i18n';
import { colors, radius, space } from '@/theme/tokens';
import { PlaneRating } from './PlaneRating';
import { ShareRatingSheet } from './ShareRatingSheet';
import { Button, Sheet, Text } from './ui';

/**
 * Riepilogo del proprio voto con «Modifica» ed «Elimina» (conferma in un pannello, protetta da doppio tocco).
 * Se l'amministrazione ha nascosto il voto, l'autore lo vede «in revisione» e non può modificarlo (il database
 * rifiuterebbe l'UPDATE e l'app mostrerebbe un falso «fai prima il check-in»): resta solo «Elimina».
 */
export function OwnRating({
  localKey,
  loungeName,
  airport,
  rating,
  thanks,
  onEdit,
  onDeleted,
}: {
  localKey: string;
  loungeName: string;
  airport: string;
  rating: CommunityRating;
  thanks: boolean;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const close = () => {
    if (busyRef.current) return;
    setConfirm(false);
    setErrorKey(null);
  };

  const remove = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrorKey(null);
    try {
      await deleteMyRating(localKey);
      if (!alive.current) return;
      setConfirm(false);
      onDeleted();
    } catch (e) {
      if (alive.current) setErrorKey(deleteErrorKey(e instanceof Error ? e.message : 'generic'));
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };

  return (
    <View style={styles.box}>
      <Text variant="heading">{t('community.yourRating')}</Text>
      {rating.hidden && (
        <View accessibilityRole="alert" style={{ gap: 2 }}>
          <Text style={{ color: colors.access.unknown.fg }}>{t('community.inReview')}</Text>
          <Text variant="caption" muted>
            {t('community.inReviewBody')}
          </Text>
        </View>
      )}
      <PlaneRating value={rating.stars} size={20} />
      {rating.comment ? <Text style={{ fontSize: 15, lineHeight: 22 }}>{rating.comment}</Text> : null}
      <Text variant="caption" muted>
        {formatDate(rating.createdAt, i18n.language)}
      </Text>
      {thanks && <Text accessibilityRole="alert">{t('community.thanks')}</Text>}
      <View style={styles.actions}>
        {canEditRating(rating) && <Button kind="secondary" label={t('community.edit')} onPress={onEdit} style={styles.action} />}
        <Button kind="ghost" label={t('community.delete')} onPress={() => setConfirm(true)} style={styles.action} />
      </View>
      {!rating.hidden && <Button kind="secondary" label={t('share.action')} onPress={() => setSharing(true)} />}
      <ShareRatingSheet
        visible={sharing}
        onClose={() => setSharing(false)}
        localKey={localKey}
        loungeName={loungeName}
        airport={airport}
        stars={rating.stars}
        comment={rating.comment}
      />

      <Sheet visible={confirm} onClose={close}>
        <Text variant="title" accessibilityRole="header">
          {t('community.deleteTitle')}
        </Text>
        <Text muted style={{ marginTop: space.sm }}>
          {t('community.deleteBody')}
        </Text>
        {errorKey && (
          <Text accessibilityRole="alert" style={{ marginTop: space.md, color: colors.access.none.fg }}>
            {t(errorKey)}
          </Text>
        )}
        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <Button
            label={busy ? t('community.deleting') : t('community.deleteConfirm')}
            onPress={remove}
            disabled={busy}
            accessibilityState={{ disabled: busy, busy }}
          />
          <Button kind="ghost" label={t('community.cancel')} onPress={close} disabled={busy} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 18, gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  action: { flex: 1 },
});
