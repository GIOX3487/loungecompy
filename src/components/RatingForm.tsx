import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_COMMENT, type Rating } from '@/domain/community';
import type { Occupancy } from '@/domain/communityTypes';
import type { PublishPhase } from '@/domain/publishFlow';
import { needsCheckinAction } from '@/domain/communityMessages';
import { colors, radius, space } from '@/theme/tokens';
import { OccupancyPicker } from './OccupancyPicker';
import { PlaneRating } from './PlaneRating';
import { Button, Field, Text } from './ui';

/** Modulo di voto (aerei, commento, contatore, invio, errori). Presentazionale: la bozza sta nel genitore. */
export function RatingForm({
  stars,
  text,
  onStars,
  onText,
  busy,
  phase,
  errorKey,
  errorKm,
  needsCheckin,
  level,
  onLevel,
  isUpdate,
  justCheckedIn,
  thanks,
  onSubmit,
  onCheckin,
  onCancel,
}: {
  stars: 0 | Rating;
  text: string;
  onStars: (r: Rating) => void;
  onText: (v: string) => void;
  busy: boolean;
  /** fase di «Pubblica» in corso (verifica della posizione / invio) */
  phase: PublishPhase | null;
  errorKey: string | null;
  /** km arrotondati per il messaggio «troppo lontano» */
  errorKm?: number;
  /** manca il check-in: «Pubblica» lo fa prima di salvare il voto (serve la posizione) */
  needsCheckin: boolean;
  level: Occupancy;
  onLevel: (l: Occupancy) => void;
  isUpdate: boolean;
  justCheckedIn: boolean;
  thanks: boolean;
  onSubmit: () => void;
  onCheckin: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const n = Array.from(text.trim()).length;
  const over = n > MAX_COMMENT;
  const disabled = busy || stars === 0;
  return (
    <View style={styles.box}>
      {justCheckedIn && <Text style={{ marginBottom: space.md }}>{t('checkin.done')}</Text>}
      <Text variant="heading">{t('community.yourRating')}</Text>
      <View style={{ marginLeft: -10 }}>
        <PlaneRating value={stars} onChange={onStars} size={30} />
      </View>
      <Field
        multiline
        autoCorrect
        value={text}
        onChangeText={onText}
        placeholder={t('community.commentPlaceholder')}
        accessibilityLabel={t('community.commentPlaceholder')}
        editable={!busy}
        style={styles.textarea}
      />
      <Text variant="caption" style={{ textAlign: 'right', color: over ? colors.access.none.fg : colors.textMuted }}>
        {t('community.charCount', { n, max: MAX_COMMENT })}
      </Text>
      <Text variant="caption" muted>
        {t('community.publicNotice')}
      </Text>
      {needsCheckin && (
        <View style={{ gap: space.xs }}>
          <Text variant="label">{t('checkin.question')}</Text>
          <OccupancyPicker level={level} onChange={onLevel} disabled={busy} />
          <Text variant="caption" muted>
            {t('community.publishFlow.needsPosition')}
          </Text>
        </View>
      )}
      {errorKey && (
        <Text accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
          {t(errorKey, { max: MAX_COMMENT, km: errorKm })}
        </Text>
      )}
      {needsCheckinAction(errorKey) && <Button kind="secondary" label={t('checkin.cta')} onPress={onCheckin} />}
      {thanks && <Text accessibilityRole="alert">{t('community.thanks')}</Text>}
      <Button
        label={phase === 'verifying' ? t('community.publishFlow.verifying') : busy ? t('community.publishing') : isUpdate ? t('community.update') : t('community.publish')}
        onPress={onSubmit}
        disabled={disabled}
        accessibilityState={{ disabled, busy }}
      />
      {onCancel && <Button kind="ghost" label={t('community.cancel')} onPress={onCancel} disabled={busy} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 18, gap: space.sm },
  textarea: {
    minHeight: 96,
    marginTop: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: 16,
    textAlignVertical: 'top',
  },
});
