import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { getMyRecent, getMyStats, getRanking } from '@/data/dashboard';
import { getLounge } from '@/data/repository';
import { getMyYearVisits } from '@/data/quota';
import { useAsync } from '@/data/useAsync';
import { localLoungeKey } from '@/domain/communityIds';
import { statsFromRecent, visitsThisYear, type MyStats, type RankingRow, type RecentVisit } from '@/domain/dashboard';
import type { NetworkId } from '@/domain/access';
import { formatDate } from '@/i18n';
import { DEMO } from '@/demo/mode';
import { communityAvailable } from '@/lib/supabase';
import { useAuth } from '@/state/auth';
import { useFavorites } from '@/state/favorites';
import { colors, space } from '@/theme/tokens';
import { FavoriteButton } from './FavoriteButton';
import { Loading, RetryLine } from './LoadStates';
import { useLoader } from './useLoader';
import { Button, Card, Text } from './ui';

const NETWORK_NAME: Record<NetworkId, string> = { priority_pass: 'Priority Pass', loungekey: 'LoungeKey', dragonpass: 'DragonPass' };

/** Chiamata di sola lettura: «funzione assente» diventa un valore, non un errore da riprovare. */
async function soft<T>(fn: () => Promise<T>): Promise<T | 'unavailable'> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Error && e.message === 'notAvailable') return 'unavailable';
    throw e;
  }
}

function openLounge(dbOrLocal: string, isDb: boolean) {
  const key = isDb ? localLoungeKey(dbOrLocal) : dbOrLocal;
  if (key) router.push({ pathname: '/lounge/[id]', params: { id: key } });
}

function GuestNotice() {
  const { t } = useTranslation();
  return (
    <View style={{ gap: space.md }}>
      <Text muted>{t('dashboard.guestNotice')}</Text>
      <Button kind="secondary" label={t('account.signIn')} onPress={() => router.push('/account')} />
    </View>
  );
}

/** Pagina riservata ai collegati: ospite → invito ad accedere; senza backend → «non disponibile». */
function useGate(): 'unavailable' | 'loading' | 'guest' | { userId: string } {
  const { status, userId } = useAuth();
  if (DEMO) return { userId: 'demo' }; // la demo mostra la dashboard piena senza account
  if (!communityAvailable) return 'unavailable';
  if (status === 'loading') return 'loading';
  if (status !== 'in' || !userId) return 'guest';
  return { userId };
}

function Gate({ gate, children }: { gate: ReturnType<typeof useGate>; children: (userId: string) => React.ReactNode }) {
  const { t } = useTranslation();
  if (gate === 'unavailable') return <Text muted>{t('account.unavailable')}</Text>;
  if (gate === 'loading') return <Loading />;
  if (gate === 'guest') return <GuestNotice />;
  return <>{children(gate.userId)}</>;
}

export function VisitsPage() {
  const { t, i18n } = useTranslation();
  const gate = useGate();
  return (
    <Gate gate={gate}>
      {(userId) => <VisitsBody userId={userId} lng={i18n.language} t={t} />}
    </Gate>
  );
}

function VisitsBody({ userId, lng, t }: { userId: string; lng: string; t: ReturnType<typeof useTranslation>['t'] }) {
  const recent = useLoader<RecentVisit[] | 'unavailable'>(() => soft(getMyRecent), userId);
  const year = useLoader<Partial<Record<NetworkId, number>> | 'unavailable' | null>(
    () => soft(() => getMyYearVisits(userId)).catch(() => null),
    userId,
  );
  let list;
  if (recent.status === 'error' && recent.data === null) list = <RetryLine onRetry={recent.reload} />;
  else if (recent.data === null) list = <Loading />;
  else if (recent.data === 'unavailable') list = <Text muted>{t('dashboard.unavailable')}</Text>;
  else if (recent.data.length === 0) list = <Text muted>{t('dashboard.visits.empty')}</Text>;
  else
    list = (
      <View>
        {recent.data.map((v) => (
          <Pressable key={v.loungeId} onPress={() => openLounge(v.loungeId, true)} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading" numberOfLines={2}>
                {v.name}
              </Text>
              <Text variant="caption" muted>
                {`${v.airport} · ${t('dashboard.visits.count', { count: v.visits })} · ${t('dashboard.visits.last', { date: formatDate(v.lastAt, lng) })}`}
              </Text>
            </View>
          </Pressable>
        ))}
        <Text variant="caption" muted style={{ marginTop: space.sm }}>
          {t('dashboard.visits.note')}
        </Text>
      </View>
    );
  const entries = year.data && year.data !== 'unavailable' ? (Object.entries(year.data) as [NetworkId, number][]).filter(([, n]) => n > 0) : [];
  return (
    <View style={{ gap: space.lg }}>
      {entries.length > 0 && (
        <Card>
          <Text variant="label" muted>
            {t('dashboard.visits.yearTitle')}
          </Text>
          {entries.map(([id, n]) => (
            <View key={id} style={styles.kvRow}>
              <Text>{NETWORK_NAME[id]}</Text>
              <Text variant="heading">{n}</Text>
            </View>
          ))}
        </Card>
      )}
      {list}
    </View>
  );
}

export function FavoritesPage() {
  const { t } = useTranslation();
  const { ids, ready, synced } = useFavorites();
  const lounges = useAsync(async () => (await Promise.all(ids.map((id) => getLounge(id)))).filter((l) => l !== null), [ids.join('|')]);
  if (!ready || lounges.loading) return <Loading />;
  return (
    <View style={{ gap: space.md }}>
      {(lounges.data ?? []).length === 0 ? (
        <Text muted>{t('dashboard.favorites.empty')}</Text>
      ) : (
        <View>
          {lounges.data!.map((l) => (
            <View key={l.id} style={styles.row}>
              <Pressable onPress={() => openLounge(l.id, false)} accessibilityRole="button" style={({ pressed }) => [{ flex: 1, gap: 2 }, pressed && { opacity: 0.6 }]}>
                <Text variant="heading" numberOfLines={2}>
                  {l.name}
                </Text>
                <Text variant="caption" muted>
                  {l.airportIata}
                </Text>
              </Pressable>
              <FavoriteButton localKey={l.id} />
            </View>
          ))}
        </View>
      )}
      <Text variant="caption" muted>
        {synced ? t('dashboard.favorites.account') : t('dashboard.favorites.local')}
      </Text>
    </View>
  );
}

export function RankingPage() {
  const { t } = useTranslation();
  const [by, setBy] = useState<'visits' | 'favorites'>('visits');
  const rows = useLoader<RankingRow[] | 'unavailable'>(() => soft(() => getRanking(by)), by);
  let body;
  if (!communityAvailable) body = <Text muted>{t('account.unavailable')}</Text>;
  else if (rows.status === 'error' && rows.data === null) body = <RetryLine onRetry={rows.reload} />;
  else if (rows.data === null) body = <Loading />;
  else if (rows.data === 'unavailable') body = <Text muted>{t('dashboard.unavailable')}</Text>;
  else if (rows.data.length === 0) body = <Text muted>{t('dashboard.ranking.empty')}</Text>;
  else
    body = (
      <View>
        {rows.data.map((r, i) => (
          <Pressable key={r.loungeId} onPress={() => openLounge(r.loungeId, true)} disabled={localLoungeKey(r.loungeId) === null} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
            <Text variant="heading" style={styles.rank}>
              {i + 1}
            </Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading" numberOfLines={2}>
                {r.name}
              </Text>
              <Text variant="caption" muted>
                {r.airport}
              </Text>
            </View>
            <Text variant="label">{by === 'visits' ? t('dashboard.ranking.scoreVisits', { count: r.score }) : t('dashboard.ranking.scoreLoved', { count: r.score })}</Text>
          </Pressable>
        ))}
      </View>
    );
  return (
    <View style={{ gap: space.md }}>
      <Text variant="heading">{t('dashboard.ranking.title')}</Text>
      <View style={styles.seg} accessibilityRole="tablist">
        {(['visits', 'favorites'] as const).map((k) => (
          <Pressable key={k} onPress={() => setBy(k)} accessibilityRole="tab" accessibilityState={{ selected: by === k }} style={[styles.segBtn, by === k && styles.segOn]}>
            <Text variant="label" style={{ color: by === k ? colors.textOnNavy : colors.navy }}>
              {k === 'visits' ? t('dashboard.ranking.visited') : t('dashboard.ranking.loved')}
            </Text>
          </Pressable>
        ))}
      </View>
      {body}
      <Text variant="caption" muted>
        {by === 'visits' ? t('dashboard.ranking.visitsNote') : t('dashboard.ranking.lovedNote')}
      </Text>
    </View>
  );
}

export function StatsPage() {
  const gate = useGate();
  return <Gate gate={gate}>{(userId) => <StatsBody userId={userId} />}</Gate>;
}

type StatsData = { stats: MyStats | null; recent: RecentVisit[] } | 'unavailable';

function StatsBody({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const data = useLoader<StatsData>(
    () =>
      soft(async () => {
        const [stats, recent] = await Promise.all([getMyStats().catch(() => null), getMyRecent()]);
        return { stats, recent };
      }),
    userId,
  );
  if (data.status === 'error' && data.data === null) return <RetryLine onRetry={data.reload} />;
  if (data.data === null) return <Loading />;
  if (data.data === 'unavailable') return <Text muted>{t('dashboard.unavailable')}</Text>;
  const { stats, recent } = data.data;
  const year = visitsThisYear(recent, new Date());
  const partial = stats === null;
  const base = stats ?? { ...statsFromRecent(recent), countries: null, ratings: null, favorites: null, top: null };
  const cells: [string, string][] = [
    [t('dashboard.stats.checkins'), `${base.checkins}${partial ? '+' : ''}`],
    [t('dashboard.stats.lounges'), `${base.lounges}${partial ? '+' : ''}`],
    [t('dashboard.stats.airports'), `${base.airports}${partial ? '+' : ''}`],
    [t('dashboard.stats.countries'), base.countries === null ? '–' : String(base.countries)],
    [t('dashboard.stats.ratings'), base.ratings === null ? '–' : String(base.ratings)],
    [t('dashboard.stats.favorites'), base.favorites === null ? '–' : String(base.favorites)],
  ];
  return (
    <View style={{ gap: space.lg }}>
      <View style={styles.grid}>
        {cells.map(([label, value]) => (
          <View key={label} style={styles.kpi}>
            <Text variant="display" style={{ fontSize: 34, lineHeight: 38 }}>
              {value}
            </Text>
            <Text variant="caption" muted numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>
      <Card>
        <Text variant="label" muted>
          {t('dashboard.stats.thisYear')}
        </Text>
        <Text variant="heading">{`${year.count}${year.complete ? '' : '+'}`}</Text>
        {!year.complete && (
          <Text variant="caption" muted>
            {t('dashboard.stats.yearPartial')}
          </Text>
        )}
      </Card>
      {stats?.top && (
        <Card>
          <Text variant="label" muted>
            {t('dashboard.stats.top')}
          </Text>
          <Pressable onPress={() => openLounge(stats.top!.id, true)} disabled={localLoungeKey(stats.top.id) === null} accessibilityRole="button">
            <Text variant="heading">{stats.top.name}</Text>
          </Pressable>
          <Text variant="caption" muted>
            {t('dashboard.visits.count', { count: stats.top.visits })}
          </Text>
        </Card>
      )}
      {partial && (
        <Text variant="caption" muted>
          {t('dashboard.stats.partial')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 56, borderBottomWidth: 1, borderBottomColor: colors.border },
  rank: { width: 28, color: colors.gold },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  seg: { flexDirection: 'row', gap: space.sm },
  segBtn: { flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.navy },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
  kpi: { width: '33.33%', gap: 2 },
});
