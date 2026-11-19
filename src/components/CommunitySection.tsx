import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { getAirportStats, getMyRating, getRatings, myCheckinCount, saveRating } from '@/data/community';
import { formatAverage, MAX_COMMENT, validateComment, type Rating } from '@/domain/community';
import { communityLoungeId } from '@/domain/communityIds';
import { communityErrorKey, needsCheckinAction } from '@/domain/communityMessages';
import type { CommunityRating, RatingStats } from '@/domain/communityTypes';
import { formatDate } from '@/i18n';
import { communityAvailable } from '@/lib/supabase';
import { useAuth } from '@/state/auth';
import { colors, radius, space } from '@/theme/tokens';
import { CheckinSheet } from './CheckinSheet';
import { PlaneRating } from './PlaneRating';
import { Button, Field, SectionTitle, Text } from './ui';

const PAGE_SIZE = 20;

type LoadStatus = 'loading' | 'ok' | 'error';

/**
 * Carica un dato asincrono legato a una "identità" (lounge / utente). Un cambio di identità riparte da zero;
 * `reload()` rilegge in silenzio tenendo i dati precedenti. Risultati arrivati dopo lo smontaggio o dopo un
 * cambio di identità vengono scartati.
 */
function useLoader<T>(fn: () => Promise<T>, identity: string, enabled = true) {
  const [state, setState] = useState<{ identity: string; status: LoadStatus; data: T | null } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fn().then(
      (data) => alive && setState({ identity, status: 'ok', data }),
      () => alive && setState((p) => ({ identity, status: 'error', data: p?.identity === identity ? p.data : null })),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, enabled, tick]);

  const current = state && state.identity === identity ? state : null;
  return {
    status: (enabled ? (current?.status ?? 'loading') : 'loading') as LoadStatus,
    data: current?.data ?? null,
    reload: () => {
      setState((p) => (p && p.status === 'error' ? { ...p, status: 'loading' } : p));
      setTick((n) => n + 1);
    },
  };
}

/** Sezione community della scheda lounge: voti con gli aerei, commenti e check-in (unico punto d'ingresso). */
export function CommunitySection({ localKey, airportIata }: { localKey: string; airportIata: string }) {
  const { t } = useTranslation();
  let body;
  if (!communityAvailable) body = <Text muted>{t('account.unavailable')}</Text>;
  else if (communityLoungeId(localKey) === null) body = <Text muted>{t('checkin.unavailableLounge')}</Text>;
  else body = <CommunityBody key={localKey} localKey={localKey} airportIata={airportIata} />;

  return (
    <>
      <SectionTitle>{t('community.title')}</SectionTitle>
      <View style={{ marginTop: space.md, gap: space.lg }}>{body}</View>
    </>
  );
}

function RetryLine({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.retry}>
      <Text muted style={{ flex: 1 }}>
        {t('community.loadError')}
      </Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryBtn}>
        <Text style={{ color: colors.gold, textDecorationLine: 'underline' }}>{t('community.retry')}</Text>
      </Pressable>
    </View>
  );
}

function CommunityBody({ localKey, airportIata }: { localKey: string; airportIata: string }) {
  const { t, i18n } = useTranslation();
  const { status: auth, userId } = useAuth();
  const signedIn = auth === 'in';

  // --- statistiche ---
  const stats = useLoader<RatingStats | null>(
    async () => (await getAirportStats(airportIata, [localKey])).get(localKey) ?? null,
    `${airportIata}|${localKey}`,
  );

  // --- commenti (prima pagina + pagine successive) ---
  const first = useLoader<CommunityRating[]>(() => getRatings(localKey, 0), localKey);
  const [extra, setExtra] = useState<CommunityRating[]>([]);
  const [nextPage, setNextPage] = useState(1);
  const [lastFull, setLastFull] = useState<boolean | null>(null);
  const [moreStatus, setMoreStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadMore = async () => {
    if (moreStatus === 'loading') return;
    setMoreStatus('loading');
    try {
      const rows = await getRatings(localKey, nextPage);
      if (!alive.current) return;
      setExtra((p) => [...p, ...rows]);
      setNextPage(nextPage + 1);
      setLastFull(rows.length >= PAGE_SIZE);
      setMoreStatus('idle');
    } catch {
      if (alive.current) setMoreStatus('error');
    }
  };

  const seen = new Set<string>();
  const comments = [...(first.data ?? []), ...extra].filter((r) => (seen.has(r.userId) ? false : (seen.add(r.userId), true)));
  const hasMore = lastFull ?? (first.data?.length ?? 0) >= PAGE_SIZE;

  // --- account: check-in e proprio voto ---
  const [sheet, setSheet] = useState(false);
  const [justCheckedIn, setJustCheckedIn] = useState(false);
  const count = useLoader<number>(() => myCheckinCount(localKey), `${localKey}|${userId ?? ''}`, signedIn);
  const canVote = count.data !== null && count.data > 0;
  const mine = useLoader<CommunityRating | null>(() => getMyRating(localKey), `${localKey}|${userId ?? ''}`, signedIn && canVote);

  // --- bozza del voto (tenuta qui: non si perde se il modulo si smonta, per esempio dopo «needCheckin») ---
  const [stars, setStars] = useState<0 | Rating>(0);
  const [text, setText] = useState('');
  const dirty = useRef(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [thanks, setThanks] = useState(false);

  // Quando si passa da «senza check-in» a «può votare», l'avviso residuo di check-in non ha più senso.
  const [prevCanVote, setPrevCanVote] = useState(canVote);
  if (prevCanVote !== canVote) {
    setPrevCanVote(canVote);
    if (canVote) setErrorKey((k) => (needsCheckinAction(k) ? null : k));
  }

  const mineRating = mine.data;
  useEffect(() => {
    if (dirty.current || mine.status !== 'ok') return;
    setStars(mineRating?.stars ?? 0);
    setText(mineRating?.comment ?? '');
  }, [mine.status, mineRating]);

  const edit = (fn: () => void) => {
    dirty.current = true;
    setThanks(false);
    setErrorKey(null);
    fn();
  };

  const submit = async () => {
    if (busyRef.current || stars === 0) return;
    const trimmed = text.trim();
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
    setThanks(false);
    try {
      await saveRating(localKey, stars, trimmed.length > 0 ? trimmed : null);
      if (!alive.current) return;
      dirty.current = false;
      setThanks(true);
      stats.reload();
      first.reload();
      mine.reload();
    } catch (e) {
      if (!alive.current) return;
      const code = e instanceof Error ? e.message : 'generic';
      setErrorKey(communityErrorKey(code));
      if (code === 'needCheckin') count.reload();
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };

  // --- intestazione con le statistiche ---
  let header;
  if (stats.status === 'error' && stats.data === null) header = <RetryLine onRetry={stats.reload} />;
  else if (stats.status === 'loading' && stats.data === null) header = <ActivityIndicator color={colors.navy} />;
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

  // --- parte dipendente dall'account ---
  let account = null;
  if (auth === 'loading') account = null;
  else if (!signedIn)
    account = <Button kind="secondary" label={t('community.signInToVote')} onPress={() => router.push('/account')} />;
  else if (count.status === 'error' && count.data === null) account = <RetryLine onRetry={count.reload} />;
  else if (count.data === null) account = <ActivityIndicator color={colors.navy} />;
  else if (!canVote)
    account = (
      <View style={styles.box}>
        <Text accessibilityRole="alert">{t('community.needCheckin')}</Text>
        <View style={{ height: space.md }} />
        <Button label={t('checkin.cta')} onPress={() => setSheet(true)} />
      </View>
    );
  else if (mine.status === 'error') account = <RetryLine onRetry={mine.reload} />;
  else if (mine.status === 'loading') account = <ActivityIndicator color={colors.navy} />;
  else {
    const n = Array.from(text.trim()).length;
    const over = n > MAX_COMMENT;
    account = (
      <View style={styles.box}>
        {justCheckedIn && <Text style={{ marginBottom: space.md }}>{t('checkin.done')}</Text>}
        <Text variant="heading">{t('community.yourRating')}</Text>
        <View style={{ marginLeft: -10 }}>
          <PlaneRating value={stars} onChange={(r) => edit(() => setStars(r))} size={30} />
        </View>
        <Field
          multiline
          autoCorrect
          value={text}
          onChangeText={(v) => edit(() => setText(v))}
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
        {needsCheckinAction(errorKey) && <Button kind="secondary" label={t('checkin.cta')} onPress={() => setSheet(true)} />}
        {thanks && <Text accessibilityRole="alert">{t('community.thanks')}</Text>}
        <Button
          label={busy ? t('community.publishing') : mineRating ? t('community.update') : t('community.publish')}
          onPress={submit}
          disabled={busy || stars === 0}
          accessibilityState={{ disabled: busy || stars === 0, busy }}
        />
      </View>
    );
  }

  // --- elenco commenti ---
  let list;
  if (first.status === 'error' && first.data === null) list = <RetryLine onRetry={first.reload} />;
  else if (first.data === null) list = <ActivityIndicator color={colors.navy} />;
  else if (comments.length === 0) list = <Text muted>{t('community.noComments')}</Text>;
  else
    list = (
      <View>
        {comments.map((r) => (
          <View key={r.userId} style={styles.comment}>
            <View style={styles.commentHead}>
              <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>
                {r.nickname.trim() || t('community.anonymous')}
              </Text>
              <Text variant="caption" muted>
                {formatDate(r.createdAt, i18n.language)}
              </Text>
            </View>
            <PlaneRating value={r.stars} size={14} />
            {r.comment ? <Text style={{ fontSize: 15, lineHeight: 22 }}>{r.comment}</Text> : null}
          </View>
        ))}
        {hasMore && moreStatus === 'error' && <RetryLine onRetry={loadMore} />}
        {hasMore && moreStatus !== 'error' && (
          <Button
            kind="ghost"
            label={t('community.showMore')}
            onPress={loadMore}
            disabled={moreStatus === 'loading'}
            accessibilityState={{ disabled: moreStatus === 'loading', busy: moreStatus === 'loading' }}
          />
        )}
      </View>
    );

  return (
    <>
      {header}
      {account}
      {signedIn && (
        <CheckinSheet
          localKey={localKey}
          visible={sheet}
          onClose={() => setSheet(false)}
          onDone={() => {
            setJustCheckedIn(true);
            setErrorKey(null);
            count.reload();
          }}
        />
      )}
      {list}
    </>
  );
}

const styles = StyleSheet.create({
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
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
  comment: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 4 },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  retry: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  retryBtn: { minHeight: 44, justifyContent: 'center' },
});
