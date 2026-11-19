import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { getRatings } from '@/data/community';
import { mergeComments } from '@/domain/communityMessages';
import type { CommunityRating } from '@/domain/communityTypes';
import { formatDate } from '@/i18n';
import { colors, space } from '@/theme/tokens';
import { RetryLine } from './LoadStates';
import { PlaneRating } from './PlaneRating';
import { ReportSheet } from './ReportSheet';
import { Button, Text } from './ui';

export const PAGE_SIZE = 20;

/**
 * Elenco dei commenti con «Mostra altri» e «Segnala» (solo sui commenti altrui). Riceve la prima pagina dal genitore;
 * `resetKey` cambia quando il genitore la ricarica (voto pubblicato o eliminato): le pagine successive si rileggono da capo.
 */
export function CommentsList({
  localKey,
  firstPage,
  resetKey,
  signedIn,
}: {
  localKey: string;
  firstPage: CommunityRating[];
  resetKey: number;
  signedIn: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [extra, setExtra] = useState<CommunityRating[]>([]);
  const [nextPage, setNextPage] = useState(1);
  const [lastFull, setLastFull] = useState<boolean | null>(null);
  const [moreStatus, setMoreStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [seenReset, setSeenReset] = useState(resetKey);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set());
  const loadingRef = useRef(false);
  const epoch = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  if (seenReset !== resetKey) {
    setSeenReset(resetKey);
    setExtra([]);
    setNextPage(1);
    setLastFull(null);
    setMoreStatus('idle');
  }
  // Le risposte delle pagine richieste prima della ricarica vengono scartate.
  useEffect(() => {
    epoch.current += 1;
    loadingRef.current = false;
  }, [resetKey]);

  const loadMore = async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const mine = epoch.current;
    setMoreStatus('loading');
    try {
      const rows = await getRatings(localKey, nextPage);
      if (!alive.current || mine !== epoch.current) return;
      setExtra((p) => [...p, ...rows]);
      setNextPage(nextPage + 1);
      setLastFull(rows.length >= PAGE_SIZE);
      setMoreStatus('idle');
    } catch {
      if (alive.current && mine === epoch.current) setMoreStatus('error');
    } finally {
      if (mine === epoch.current) loadingRef.current = false;
    }
  };

  const comments = mergeComments(firstPage, extra);
  const hasMore = lastFull ?? firstPage.length >= PAGE_SIZE;

  if (comments.length === 0) return <Text muted>{t('community.noComments')}</Text>;

  return (
    <View>
      {comments.map((r) => (
        <View key={r.userId} style={styles.comment}>
          <View style={styles.head}>
            <Text variant="heading" style={{ flexShrink: 1 }} numberOfLines={1}>
              {r.nickname.trim() || t('community.anonymous')}
            </Text>
            {r.mine && (
              <Text variant="caption" style={styles.you}>
                {t('community.you')}
              </Text>
            )}
            <Text variant="caption" muted style={{ marginLeft: 'auto' }}>
              {formatDate(r.createdAt, i18n.language)}
            </Text>
          </View>
          <PlaneRating value={r.stars} size={14} />
          {r.mine && r.hidden && (
            <Text variant="caption" style={{ color: colors.access.unknown.fg }}>
              {t('community.inReview')}
            </Text>
          )}
          {r.comment ? <Text style={{ fontSize: 15, lineHeight: 22 }}>{r.comment}</Text> : null}
          {!r.mine && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${reported.has(r.userId) ? t('community.reported') : t('community.report')}: ${r.nickname.trim() || t('community.anonymous')}`}
              accessibilityState={{ disabled: reported.has(r.userId) }}
              disabled={reported.has(r.userId)}
              onPress={() => (signedIn ? setReportTarget(r.userId) : router.push('/account'))}
              style={styles.reportBtn}
            >
              <Text variant="caption" muted style={reported.has(r.userId) ? undefined : { textDecorationLine: 'underline' }}>
                {reported.has(r.userId) ? t('community.reported') : t('community.report')}
              </Text>
            </Pressable>
          )}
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
      {signedIn && (
        <ReportSheet
          localKey={localKey}
          targetUserId={reportTarget}
          onClose={() => setReportTarget(null)}
          onReported={(id) => setReported((p) => new Set(p).add(id))}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  comment: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  you: { color: colors.gold, borderWidth: 1, borderColor: colors.gold, borderRadius: 6, paddingHorizontal: 6 },
  reportBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
