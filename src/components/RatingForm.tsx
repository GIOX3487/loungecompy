import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_COMMENT, type Rating } from '@/domain/community';
import { needsCheckinAction } from '@/domain/communityMessages';
import { colors, radius, space } from '@/theme/tokens';
import { PlaneRating } from './PlaneRating';
import { Button, Field, Text } from './ui';

/** Modulo di voto (aerei, commento, contatore, invio, errori). Presentazionale: la bozza sta nel genitore. */
export function RatingForm({
  stars,
  text,
  onStars,
  onText,
  busy,
  errorKey,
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
  errorKey: string | null;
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
      {errorKey && (
        <Text accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
          {t(errorKey, { max: MAX_COMMENT })}
        </Text>
      )}
      {needsCheckinAction(errorKey) && <Button kind="secondary" label={t('checkin.cta')} onPress={onCheckin} />}
      {thanks && <Text accessibilityRole="alert">{t('community.thanks')}</Text>}
      <Button
        label={busy ? t('community.publishing') : isUpdate ? t('community.update') : t('community.publish')}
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
