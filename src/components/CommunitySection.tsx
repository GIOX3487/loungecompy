import { playSfx } from '@/lib/sound';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { checkin, getAirportStats, getMyRating, getPresence, getRatings, myCheckinCount, saveRating } from '@/data/community';
import { formatAverage, validateComment, type Rating } from '@/domain/community';
import { communityLoungeId } from '@/domain/communityIds';
import { canEditRating, communityErrorKey, needsCheckinAction } from '@/domain/communityMessages';
import type { CommunityRating, Occupancy, RatingStats } from '@/domain/communityTypes';
import { runPublish, type PublishPhase } from '@/domain/publishFlow';
import { readPosition } from '@/lib/position';
import { communityAvailable } from '@/lib/supabase';
import { useAuth } from '@/state/auth';
import { colors, radius, space } from '@/theme/tokens';
import { CheckinSheet } from './CheckinSheet';
import { CommentsList } from './CommentsList';
import { Loading, RetryLine } from './LoadStates';
import { OwnRating } from './OwnRating';
import { PhotosSection } from './PhotosSection';
import { PlaneRating } from './PlaneRating';
import { RatingForm } from './RatingForm';
import { useLoader } from './useLoader';
import { Button, SectionTitle, Text } from './ui';

/** Sezione community della scheda lounge: voti con gli aerei, commenti e check-in (unico punto d'ingresso). */
export function CommunitySection({ localKey, airportIata, loungeName }: { localKey: string; airportIata: string; loungeName: string }) {
  const { t } = useTranslation();
  let body;
  if (!communityAvailable) body = <Text muted>{t('account.unavailable')}</Text>;
  else if (communityLoungeId(localKey) === null) body = <Text muted>{t('checkin.unavailableLounge')}</Text>;
  else body = <CommunityBody key={localKey} localKey={localKey} airportIata={airportIata} loungeName={loungeName} />;

  return (
    <>
      <SectionTitle>{t('community.title')}</SectionTitle>
      <View style={{ marginTop: space.md, gap: space.lg }}>{body}</View>
    </>
  );
}

function CommunityBody({ localKey, airportIata, loungeName }: { localKey: string; airportIata: string; loungeName: string }) {
  const { t, i18n } = useTranslation();
  const { status: auth, userId } = useAuth();
  const signedIn = auth === 'in';

  const stats = useLoader<RatingStats | null>(
    async () => (await getAirportStats(airportIata, [localKey])).get(localKey) ?? null,
    `${airportIata}|${localKey}`,
  );
  const first = useLoader<CommunityRating[]>(() => getRatings(localKey, 0), localKey);
  const [commentsEpoch, setCommentsEpoch] = useState(0);

  const [sheet, setSheet] = useState(false);
  const [justCheckedIn, setJustCheckedIn] = useState(false);
  const count = useLoader<number>(() => myCheckinCount(localKey), `${localKey}|${userId ?? ''}`, signedIn);
  // Check-in fatto durante questa sessione di «Pubblica»: se il voto fallisce, il tentativo successivo non lo ripete.
  const [sessionCheckin, setSessionCheckin] = useState(false);
  const hasCheckin = (count.data !== null && count.data > 0) || sessionCheckin;
  const canVote = hasCheckin;
  const [level, setLevel] = useState<Occupancy>('normal');
  const [phase, setPhase] = useState<PublishPhase | null>(null);
  const [errorKm, setErrorKm] = useState<number | undefined>(undefined);
  const mine = useLoader<CommunityRating | null>(() => getMyRating(localKey), `${localKey}|${userId ?? ''}`, signedIn && canVote);
  const mineRating = mine.data;
  // «N viaggiatori presenti nelle ultime 3 ore»: dato aggregato del server, visibile solo a chi ha fatto un check-in di recente.
  const presence = useLoader<number | null>(() => getPresence(localKey), `${localKey}|${userId ?? ''}`, signedIn);

  // Bozza del voto: tenuta qui, non si perde se il modulo si smonta (per esempio dopo «needCheckin»).
  const [stars, setStars] = useState<0 | Rating>(0);
  const [text, setText] = useState('');
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [thanks, setThanks] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const resetDraft = () => {
    setStars(0);
    setText('');
    setDirty(false);
    setEditing(false);
    setErrorKey(null);
    setThanks(false);
    setJustCheckedIn(false);
    setSessionCheckin(false);
    setLevel('normal');
    setErrorKm(undefined);
  };

  // Cambio di utente: la bozza dell'account precedente non deve passare al successivo.
  const [prevUser, setPrevUser] = useState(userId);
  if (prevUser !== userId) {
    setPrevUser(userId);
    resetDraft();
  }

  // Da «senza check-in» a «può votare» l'avviso residuo di check-in non ha più senso.
  const [prevCanVote, setPrevCanVote] = useState(canVote);
  if (prevCanVote !== canVote) {
    setPrevCanVote(canVote);
    if (canVote) setErrorKey((k) => (needsCheckinAction(k) ? null : k));
  }

  // Il modulo mostra il voto esistente finché l'utente non ha toccato nulla; da lì in poi vale la bozza.
  const shownStars: 0 | Rating = dirty ? stars : (mineRating?.stars ?? 0);
  const shownText = dirty ? text : (mineRating?.comment ?? '');

  const touch = (next: { stars?: Rating; text?: string }) => {
    // la prima modifica parte dal voto esistente, così l'altro campo non si azzera
    setStars(next.stars ?? shownStars);
    setText(next.text ?? shownText);
    setDirty(true);
    setThanks(false);
    setErrorKey(null);
    setJustCheckedIn(false);
  };

  const reloadAll = () => {
    stats.reload();
    first.reload();
    mine.reload();
    setCommentsEpoch((n) => n + 1);
  };

  const submit = async () => {
    if (busyRef.current || shownStars === 0 || !canEditRating(mineRating)) return;
    const trimmed = shownText.trim();
    if (trimmed.length > 0) {
      const invalid = validateComment(trimmed);
      if (invalid) {
        setErrorKey(communityErrorKey(invalid));
        return;
      }
    }
    busyRef.current = true;
    setBusy(true);
    setErrorKey(null);
    setErrorKm(undefined);
    setThanks(false);
    try {
      const result = await runPublish({
        alreadyCheckedIn: hasCheckin,
        onPhase: (p) => alive.current && setPhase(p),
        deps: {
          readPosition,
          checkin: (coords) => checkin(localKey, level, coords),
          saveRating: () => saveRating(localKey, shownStars, trimmed.length > 0 ? trimmed : null),
        },
      });
      if (!alive.current) return;
      if (result.checkedIn) {
        setSessionCheckin(true);
        count.reload();
        presence.reload();
      }
      if (result.ok) {
        setDirty(false);
        setEditing(false);
        setJustCheckedIn(false);
        setThanks(true);
        playSfx('clink');
        reloadAll();
      } else {
        setErrorKey(result.errorKey);
        setErrorKm(result.km);
      }
    } finally {
      busyRef.current = false;
      if (alive.current) {
        setBusy(false);
        setPhase(null);
      }
    }
  };

  let header;
  if (stats.status === 'error' && stats.data === null) header = <RetryLine onRetry={stats.reload} />;
  else if (stats.status === 'loading' && stats.data === null) header = <Loading />;
  else if (!stats.data || stats.data.count === 0 || stats.data.average === null) header = <Text muted>{t('community.noRatings')}</Text>;
  else
    header = (
      <View style={styles.statsRow}>
        <Text style={{ fontSize: 34, lineHeight: 40 }}>{formatAverage(stats.data.average, i18n.language)}</Text>
        <View style={{ gap: 2 }}>
          <PlaneRating value={stats.data.average} size={20} />
          <Text variant="caption" muted>
            {t('community.ratingCount', { count: stats.data.count })}
          </Text>
        </View>
      </View>
    );

  let account = null;
  if (auth === 'loading') account = null;
  else if (!signedIn)
    account = <Button kind="secondary" label={t('community.signInToVote')} onPress={() => router.push('/account')} />;
  else if (count.status === 'error' && count.data === null) account = <RetryLine onRetry={count.reload} />;
  else if (count.data === null) account = <Loading />;
  // Un `mine.reload()` fallito dopo un caricamento riuscito non nasconde nulla: restano i dati precedenti.
  else if (canVote && !mine.loaded && mine.status === 'error') account = <RetryLine onRetry={mine.reload} />;
  else if (canVote && !mine.loaded) account = <Loading />;
  else if (mineRating && (!editing || !canEditRating(mineRating)))
    account = (
      <OwnRating
        localKey={localKey}
        loungeName={loungeName}
        airport={airportIata}
        rating={mineRating}
        thanks={thanks}
        onEdit={() => {
          setDirty(false);
          setThanks(false);
          setErrorKey(null);
          setEditing(true);
        }}
        onDeleted={() => {
          resetDraft();
          reloadAll();
        }}
      />
    );
  else
    account = (
      <RatingForm
        stars={shownStars}
        text={shownText}
        onStars={(r) => touch({ stars: r })}
        onText={(v) => touch({ text: v })}
        busy={busy}
        phase={phase}
        errorKey={errorKey}
        errorKm={errorKm}
        needsCheckin={!hasCheckin}
        level={level}
        onLevel={setLevel}
        isUpdate={mineRating !== null}
        justCheckedIn={justCheckedIn}
        thanks={thanks}
        onSubmit={submit}
        onCheckin={() => setSheet(true)}
        onCancel={mineRating ? () => resetDraft() : undefined}
      />
    );

  let list;
  if (first.status === 'error' && first.data === null) list = <RetryLine onRetry={first.reload} />;
  else if (first.data === null) list = <Loading />;
  else list = <CommentsList localKey={localKey} firstPage={first.data} resetKey={commentsEpoch} signedIn={signedIn} />;

  // Check-in ripetuto: chi ha già votato può segnalare di nuovo «sono in lounge» (il database applica la regola delle 2 ore).
  // Nascosto quando il riquadro «senza check-in» o il modulo con «needCheckin» offrono già lo stesso pulsante.
  const repeatCheckin = signedIn && !needsCheckinAction(errorKey);

  let presenceLine = null;
  if (signedIn && presence.loaded) {
    const n = presence.data;
    presenceLine = (
      <Text variant="caption" muted accessibilityLiveRegion="polite">
        {n === null ? t('presence.locked') : n > 0 ? t('presence.line', { count: n }) : t('presence.none')}
      </Text>
    );
  }

  return (
    <>
      {header}
      {presenceLine}
      {account}
      {repeatCheckin && <Button kind="secondary" label={t('checkin.cta')} onPress={() => setSheet(true)} />}
      {signedIn && (
        <CheckinSheet
          localKey={localKey}
          visible={sheet}
          onClose={() => setSheet(false)}
          onDone={() => {
            setJustCheckedIn(true);
            setErrorKey(null);
            count.reload();
            presence.reload();
          }}
        />
      )}
      <PhotosSection localKey={localKey} signedIn={signedIn} hasCheckin={hasCheckin} userId={userId} />
      {list}
    </>
  );
}

const styles = StyleSheet.create({
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 18, gap: space.sm },
});
