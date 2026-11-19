import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { logShare } from '@/data/events';
import { buildShareMessage, excerpt, shareFileName, SHARE_URL } from '@/domain/shareCard';
import { shareRatingCard } from '@/lib/shareImage';
import { useAuth } from '@/state/auth';
import { colors, font, space } from '@/theme/tokens';
import { PlaneRating } from './PlaneRating';
import { Button, Sheet, Text } from './ui';

const NAVY = '#0B2545';
const GOLD = '#F0A202';

/** Scheda del voto: nome lounge, aeroporto, aerei, estratto del commento, marchio e link. Stessa composizione per l'immagine. */
function CardView({ name, airport, stars, comment, ratedLabel }: { name: string; airport: string; stars: number; comment: string | null; ratedLabel: string }) {
  return (
    <>
      <Text variant="overline" style={{ color: GOLD }}>
        {airport}
      </Text>
      <Text style={{ fontFamily: font.extraLight, fontSize: 30, lineHeight: 34, color: '#FFFFFF', marginTop: space.sm }} numberOfLines={3}>
        {name}
      </Text>
      <View style={{ marginTop: space.lg, gap: 2 }}>
        <PlaneRating value={stars} size={26} />
        <Text variant="caption" style={{ color: 'rgba(255,255,255,0.7)' }}>
          {ratedLabel}
        </Text>
      </View>
      {comment ? (
        <Text style={{ color: '#FFFFFF', marginTop: space.lg, fontSize: 16, lineHeight: 23 }} numberOfLines={6}>
          {`«${comment}»`}
        </Text>
      ) : null}
      <View style={{ flex: 1 }} />
      <View style={styles.foot}>
        <Text style={{ fontFamily: font.light, fontSize: 20, color: '#FFFFFF' }}>
          Lounge
          <Text style={{ fontFamily: font.lightItalic, color: GOLD }}>Compy</Text>
        </Text>
        <Text variant="caption" style={{ color: 'rgba(255,255,255,0.55)' }}>
          {SHARE_URL.replace(/^https?:\/\//, '')}
        </Text>
      </View>
    </>
  );
}

/**
 * «Condividi» per il proprio voto: anteprima della scheda e invio (immagine su iOS/Android con view-shot + expo-sharing,
 * Web Share API o copia del testo sul web). Registra l'evento anonimo `share`, come il vecchio sito. Guardia sincrona anti doppio tocco.
 */
export function ShareRatingSheet({
  visible,
  onClose,
  localKey,
  loungeName,
  airport,
  stars,
  comment,
}: {
  visible: boolean;
  onClose: () => void;
  localKey: string;
  loungeName: string;
  airport: string;
  stars: number;
  comment: string | null;
}) {
  const { t, i18n } = useTranslation();
  const { userId } = useAuth();
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const short = excerpt(comment);
  const ratedLabel = t('community.ofFive', { n: stars });
  const message = buildShareMessage(t('share.headline', { lounge: loungeName, airport, n: stars }), short);

  const send = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    logShare(localKey, userId, i18n.language);
    try {
      const outcome = await shareRatingCard({
        cardRef,
        data: { loungeName, airport, stars, comment: short, ratedLabel, url: SHARE_URL },
        message,
        fileName: shareFileName(localKey),
        dialogTitle: t('share.title'),
      });
      if (!alive.current) return;
      if (outcome === 'copied') setNotice(t('share.copied'));
      else if (outcome === 'failed') setNotice(t('share.failed'));
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={() => !busyRef.current && onClose()}>
      <Text variant="title" accessibilityRole="header">
        {t('share.title')}
      </Text>
      <View style={styles.cardWrap}>
        <View ref={cardRef} collapsable={false} style={styles.card}>
          <CardView name={loungeName} airport={airport} stars={stars} comment={short} ratedLabel={ratedLabel} />
        </View>
      </View>
      <Text variant="caption" muted>
        {t('share.hint')}
      </Text>
      {notice && (
        <Text accessibilityRole="alert" style={{ marginTop: space.sm, color: notice === t('share.failed') ? colors.access.none.fg : colors.text }}>
          {notice}
        </Text>
      )}
      <View style={{ marginTop: space.lg, gap: space.sm }}>
        <Button
          label={busy ? t('share.sending') : t('share.send')}
          onPress={send}
          disabled={busy}
          accessibilityState={{ disabled: busy, busy }}
        />
        <Button kind="ghost" label={t('community.close')} onPress={onClose} disabled={busy} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  cardWrap: { alignItems: 'center', marginVertical: space.lg },
  card: { width: 300, height: 375, backgroundColor: NAVY, padding: 26, borderRadius: 4 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
