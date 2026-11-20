import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { photoUrl } from '@/data/photos';
import { findAirport, findLounge } from '@/data/repository';
import type { NetworkId } from '@/domain/access';
import { ago, eventSection, offerText, type FeedEvent, type FeedOffer, type FeedPost, type Relevance, type Trend, type WeeklyRow } from '@/domain/feed';
import { formatDate, formatMoney } from '@/i18n';
import { colors, font, radius, space } from '@/theme/tokens';
import { PlaneRating } from '../PlaneRating';
import { Text } from '../ui';

const NETWORK_NAME: Record<NetworkId, string> = { priority_pass: 'Priority Pass', loungekey: 'LoungeKey', dragonpass: 'DragonPass' };

type T = ReturnType<typeof useTranslation>['t'];

const openLounge = (id: string) => router.push({ pathname: '/lounge/[id]', params: { id } });
const openAirport = (iata: string) => router.push({ pathname: '/airport/[iata]', params: { iata } });

/** Titolo e riga di dettaglio di una notizia, costruiti dai campi (mai testo libero da tradurre a mano). */
function eventText(e: FeedEvent, t: T, lng: string): { title: string; detail: string | null } {
  const lounge = e.loungeId ? (findLounge(e.loungeId)?.name ?? null) : null;
  const name = lounge ?? e.airport;
  switch (e.type) {
    case 'access': {
      const networks = e.networks.map((n) => NETWORK_NAME[n]).join(', ');
      const key = e.change === 'suspended' ? 'feed.event.accessSuspended' : e.change === 'ended' ? 'feed.event.accessEnded' : 'feed.event.accessConfirmed';
      return { title: t(key, { lounge: name, networks }), detail: e.effectiveFrom ? t('feed.event.from', { date: formatDate(e.effectiveFrom, lng) }) : null };
    }
    case 'price': {
      const price = formatMoney(e.price, lng);
      return {
        title: e.stayHours ? t('feed.event.priceStay', { lounge: name, price, hours: e.stayHours }) : t('feed.event.price', { lounge: name, price }),
        detail: e.effectiveFrom ? t('feed.event.from', { date: formatDate(e.effectiveFrom, lng) }) : null,
      };
    }
    case 'status': {
      const key = { opened: 'feed.event.opened', reopened: 'feed.event.reopened', closed: 'feed.event.closed', temp_closed: 'feed.event.tempClosed' }[e.status];
      return { title: t(key, { lounge: name }), detail: e.until ? t('feed.event.until', { date: formatDate(e.until, lng) }) : null };
    }
    case 'hours':
      return { title: t('feed.event.hours', { lounge: name, hours: e.hours }), detail: null };
    case 'renamed':
      return { title: t('feed.event.renamed', { oldName: e.oldName, newName: e.newName }), detail: null };
    case 'new_airport':
      return { title: t('feed.event.newAirport', { city: findAirport(e.airport)?.city ?? e.airport, iata: e.airport, count: e.count }), detail: null };
  }
}

function Overline({ label, tag, tone }: { label: string; tag?: string | null; tone: string }) {
  return (
    <Text variant="overline" style={{ color: tone }}>
      {tag ? `${label} · ${tag}` : label}
    </Text>
  );
}

/** Notizia: «Allerta accessi» (bordo rosso a sinistra) oppure «Aperture e chiusure». Apre la lounge, o lo scalo. */
export function EventCard({ event, relevance }: { event: FeedEvent; relevance: Relevance }) {
  const { t, i18n } = useTranslation();
  const alert = eventSection(event) === 'alert';
  // rosso solo quando si perde un accesso: una conferma o un prezzo restano un'allerta, ma senza allarme
  const loss = event.type === 'access' && event.change !== 'confirmed';
  const { title, detail } = eventText(event, t, i18n.language);
  const known = event.loungeId ? findLounge(event.loungeId) !== null : true;
  const tag = relevance === 'wallet' ? t('feed.relevance.wallet') : relevance === 'airport' ? t('feed.relevance.airport') : null;
  return (
    <Pressable
      onPress={() => (event.loungeId ? openLounge(event.loungeId) : openAirport(event.airport))}
      disabled={!known}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, loss && styles.alert, pressed && { backgroundColor: colors.goldSoft }]}
    >
      <Overline label={t(alert ? 'feed.section.alert' : 'feed.section.news')} tag={tag} tone={loss ? colors.access.none.fg : colors.gold} />
      <Text variant="heading">{title}</Text>
      <Text variant="label" muted>
        {detail ? `${event.airport} · ${detail}` : event.airport}
      </Text>
      <Text variant="caption" style={{ color: colors.textFaint }}>
        {t('feed.event.source', { source: event.source, date: formatDate(event.date, i18n.language) })}
      </Text>
    </Pressable>
  );
}

function when(iso: string, now: number, t: T, lng: string): string {
  const a = ago(iso, now);
  if (a.unit === 'now') return t('feed.time.now');
  if (a.unit === 'date') return formatDate(iso, lng);
  return t(`feed.time.${a.unit}`, { count: a.n });
}

/** «Sono qui»: una frase dice chi ha fatto cosa e dove («Nicola su …», «Nicola ha messo 5 aerei a …»), poi commento e foto. */
export function PostCard({ post, now }: { post: FeedPost; now: number }) {
  const { t, i18n } = useTranslation();
  const lounge = findLounge(post.loungeId);
  const name = post.nickname.trim() || t('feed.post.anonymous');
  const place = lounge ? `${lounge.name} (${post.airport})` : post.airport;
  const uri = post.photoPath ? photoUrl(post.photoPath) : null;
  const line =
    post.kind === 'comment'
      ? t('feed.post.comment', { name, lounge: place })
      : post.kind === 'rating'
        ? t('feed.post.rating', { name, lounge: place, count: post.stars })
        : t('feed.post.photo', { name, lounge: place });
  return (
    <Pressable
      onPress={() => openLounge(post.loungeId)}
      disabled={!lounge}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.goldSoft }]}
    >
      <View style={styles.postHead}>
        <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: colors.navy }}>{Array.from(name)[0]?.toUpperCase() ?? ''}</Text>
        </View>
        <Text variant="heading" style={{ flex: 1 }}>
          {line}
        </Text>
      </View>
      {post.kind !== 'photo' ? <PlaneRating value={post.stars} size={16} /> : null}
      {post.comment ? <Text>{t('feed.post.quote', { text: post.comment })}</Text> : null}
      {uri ? <Image source={{ uri }} style={styles.photo} resizeMode="cover" accessibilityLabel={t('feed.post.photoAlt')} accessibilityIgnoresInvertColors /> : null}
      <Text variant="caption" style={{ color: colors.textFaint }}>
        {t('feed.post.verified', { when: when(post.createdAt, now, t, i18n.language) })}
      </Text>
    </Pressable>
  );
}

const TREND_ICON: Record<Trend, React.ComponentProps<typeof Ionicons>['name']> = { up: 'trending-up', down: 'trending-down', same: 'remove', new: 'sparkles-outline' };
const TREND_COLOR: Record<Trend, string> = { up: colors.access.free.fg, down: colors.access.none.fg, same: colors.textMuted, new: colors.gold };

/** Riga di classifica: posizione, lounge, media in aerei, voti, andamento rispetto alla settimana prima. */
export function WeeklyRowView({ row }: { row: WeeklyRow }) {
  const { t } = useTranslation();
  const lounge = findLounge(row.loungeId);
  return (
    <Pressable onPress={() => openLounge(row.loungeId)} disabled={!lounge} accessibilityRole="button" style={({ pressed }) => [styles.rankRow, pressed && { opacity: 0.6 }]}>
      <Text variant="heading" style={styles.rank}>
        {row.rank}
      </Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="heading" numberOfLines={2}>
          {lounge?.name ?? row.loungeId}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <PlaneRating value={row.average} size={13} />
          <Text variant="caption" muted>
            {lounge?.airportIata} · {t('feed.ranking.votes', { count: row.count })}
          </Text>
        </View>
      </View>
      <View accessibilityRole="image" accessibilityLabel={t(`feed.ranking.${row.trend}`)}>
        <Ionicons name={TREND_ICON[row.trend]} size={20} color={TREND_COLOR[row.trend]} />
      </View>
    </Pressable>
  );
}

/** Card «Classifica della settimana» dentro «Per te»: le prime tre. */
export function RankingCard({ rows }: { rows: WeeklyRow[] }) {
  const { t } = useTranslation();
  return (
    <View style={styles.card}>
      <Overline label={t('feed.section.ranking')} tone={colors.gold} />
      <View>
        {rows.slice(0, 3).map((r) => (
          <WeeklyRowView key={r.loungeId} row={r} />
        ))}
      </View>
      <Text variant="caption" style={{ color: colors.textFaint }}>
        {t('feed.ranking.more')}
      </Text>
    </View>
  );
}

/** «Consiglio di viaggio»: card sponsorizzata, sempre etichettata. Senza testo nella lingua dell'app non si mostra. */
export function OfferCard({ offer }: { offer: FeedOffer }) {
  const { t, i18n } = useTranslation();
  const text = offerText(offer, i18n.language);
  if (!text) return null;
  return (
    <View style={[styles.card, styles.offer]}>
      <Overline label={t('feed.section.offer')} tag={`${t('feed.sponsored')} · ${offer.sponsor}`} tone={colors.gold} />
      <Text variant="heading">{text.title}</Text>
      <Text variant="label" muted>
        {text.body}
      </Text>
      <Pressable onPress={() => Linking.openURL(offer.url).catch(() => {})} accessibilityRole="link" style={({ pressed }) => [styles.cta, pressed && { opacity: 0.6 }]}>
        <Text variant="label">{text.cta}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.lg, gap: space.sm, backgroundColor: colors.surface },
  alert: { borderLeftWidth: 3, borderLeftColor: colors.access.none.fg },
  offer: { backgroundColor: colors.goldSoft, borderColor: colors.goldSoft },
  postHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  avatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, backgroundColor: colors.border },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm },
  rank: { width: 24, textAlign: 'center', color: colors.gold },
  cta: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: space.lg, borderWidth: 1, borderColor: colors.navy, borderRadius: radius.pill, marginTop: space.xs },
});
