import { Reveal } from "../motion";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import {
  getAirportPosts,
  getFeedEvents,
  getFeedOffers,
  getRecentPosts,
  getWeeklyVotes,
} from "@/data/feed";
import { airportCatalog, findAirport, getLounges } from "@/data/repository";
import {
  buildFeed,
  followedAirports,
  HERE_RADIUS_KM,
  HERE_WINDOW_HOURS,
  offerText,
  walletNetworks,
  weeklyRanking,
  type FeedPost,
  type WeeklyVote,
} from "@/domain/feed";
import type { Airport } from "@/domain/types";
import { nearestAirport } from "@/lib/geo";
import { readPosition } from "@/lib/position";
import { DEMO_RECENT_AIRPORTS } from "@/demo/fixtures";
import { DEMO } from "@/demo/mode";
import { communityAvailable as backendAvailable } from "@/lib/supabase";
import { useFavorites } from "@/state/favorites";
import { useLocalState } from "@/state/local";
import { useWallet } from "@/state/useWallet";
import { colors, font, space } from "@/theme/tokens";
import { RankingPage } from "../DashboardPages";
import { HereNowOffers } from "../HereNowOffers";
import { Loading, RetryLine } from "../LoadStates";
import { useLoader } from "../useLoader";
import { Button, SectionTitle, Text } from "../ui";
import {
  EventCard,
  OfferCard,
  PostCard,
  RankingCard,
  WeeklyRowView,
} from "./FeedCards";

/** In demo i dati dal vivo sono di esempio: ci sono anche senza server. */
const communityAvailable = DEMO || backendAvailable;

const NO_POSTS: FeedPost[] = [];
const NO_VOTES: WeeklyVote[] = [];

/** «Per te»: notizie, voti dal vivo e classifica; in cima ciò che tocca le carte del wallet e gli scali seguiti. */
export function ForYouPage() {
  const { t, i18n } = useTranslation();
  const { recent } = useLocalState();
  const { ids: favorites } = useFavorites();
  const { wallet } = useWallet();
  const [now] = useState(() => Date.now());
  const posts = useLoader<FeedPost[]>(
    getRecentPosts,
    "posts",
    communityAvailable,
  );
  const votes = useLoader<WeeklyVote[]>(
    () => getWeeklyVotes(now),
    "votes",
    communityAvailable,
  );

  const me = useMemo(
    () => ({
      airports: followedAirports(recent, favorites),
      networks: walletNetworks(wallet),
    }),
    [recent, favorites, wallet],
  );
  const ranking = useMemo(
    () => weeklyRanking(votes.data ?? NO_VOTES, now),
    [votes.data, now],
  );
  const feed = useMemo(
    () =>
      buildFeed({
        events: getFeedEvents(),
        posts: posts.data ?? NO_POSTS,
        offers: getFeedOffers().filter(
          (o) => offerText(o, i18n.language) !== null,
        ),
        me,
        hasRanking: ranking.length > 0,
      }),
    [posts.data, me, ranking, i18n.language],
  );
  const noInterests = me.airports.length === 0 && me.networks.length === 0;

  return (
    <View style={styles.page}>
      {noInterests && (
        <Text variant="label" muted>
          {t("feed.forYou.hint")}
        </Text>
      )}
      {!communityAvailable && (
        <Text variant="caption" muted>
          {t("feed.forYou.liveOff")}
        </Text>
      )}
      {communityAvailable && posts.status === "error" && (
        <RetryLine onRetry={posts.reload} />
      )}
      {feed.length === 0 && <Text muted>{t("feed.forYou.empty")}</Text>}
      {feed.map((item, idx) => (
        <Reveal key={item.key} index={idx}>
          {item.kind === "event" ? (
            <EventCard event={item.event} relevance={item.relevance} />
          ) : item.kind === "post" ? (
            <PostCard post={item.post} now={now} />
          ) : item.kind === "ranking" ? (
            <RankingCard rows={ranking} />
          ) : (
            <OfferCard offer={item.offer} />
          )}
        </Reveal>
      ))}
      {communityAvailable && posts.status === "loading" && <Loading />}
    </View>
  );
}

type Here =
  | { kind: "idle" }
  | { kind: "locating" }
  | { kind: "denied" }
  | { kind: "error" }
  | { kind: "far"; airport: Airport; km: number }
  | { kind: "at"; airport: Airport };

/** «Qui ora»: solo in aeroporto (stesso raggio del check-in). La posizione si chiede al tocco e non si salva. */
export function HereNowPage() {
  const { t } = useTranslation();
  // in demo ci si trova già in aeroporto (il primo degli scali di esempio), senza chiedere la posizione
  const [here, setHere] = useState<Here>(() => {
    const demoAirport = DEMO ? findAirport(DEMO_RECENT_AIRPORTS[0]) : null;
    return demoAirport
      ? { kind: "at", airport: demoAirport }
      : { kind: "idle" };
  });

  const locate = async () => {
    setHere({ kind: "locating" });
    const pos = await readPosition();
    if ("error" in pos)
      return setHere({ kind: pos.error === "permission" ? "denied" : "error" });
    const best = nearestAirport(
      pos.coords.lat,
      pos.coords.lon,
      airportCatalog(),
    );
    if (!best) return setHere({ kind: "error" });
    setHere(
      best.km <= HERE_RADIUS_KM
        ? { kind: "at", airport: best.airport }
        : { kind: "far", airport: best.airport, km: Math.round(best.km) },
    );
  };

  return (
    <View style={styles.page}>
      <Text muted>{t("feed.here.intro")}</Text>
      <Pressable
        onPress={locate}
        disabled={here.kind === "locating"}
        accessibilityRole="button"
        style={({ pressed }) => [styles.geo, pressed && { opacity: 0.6 }]}
      >
        {here.kind === "locating" ? (
          <ActivityIndicator color={colors.gold} size="small" />
        ) : (
          <Ionicons name="navigate-outline" size={18} color={colors.gold} />
        )}
        <Text
          style={{ color: colors.gold, fontFamily: font.regular, fontSize: 15 }}
        >
          {here.kind === "locating"
            ? t("home.locating")
            : t("home.useLocation")}
        </Text>
      </Pressable>
      {here.kind === "denied" && (
        <Text muted variant="label" accessibilityRole="alert">
          {t("feed.here.denied")}
        </Text>
      )}
      {here.kind === "error" && (
        <Text muted variant="label" accessibilityRole="alert">
          {t("home.locationError")}
        </Text>
      )}
      {here.kind === "far" && (
        <Text muted>
          {t("feed.here.far", { city: here.airport.city, km: here.km })}
        </Text>
      )}
      {here.kind === "at" && <HereAirport airport={here.airport} />}
    </View>
  );
}

function HereAirport({ airport }: { airport: Airport }) {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  const posts = useLoader<FeedPost[]>(
    async () =>
      getAirportPosts(
        (await getLounges(airport.iata)).map((l) => l.id),
        HERE_WINDOW_HOURS,
        now,
      ),
    airport.iata,
    communityAvailable,
  );
  let body;
  if (!communityAvailable) body = <Text muted>{t("feed.forYou.liveOff")}</Text>;
  else if (posts.status === "error" && posts.data === null)
    body = <RetryLine onRetry={posts.reload} />;
  else if (posts.data === null) body = <Loading />;
  else if (posts.data.length === 0)
    body = (
      <Text muted>{t("feed.here.empty", { hours: HERE_WINDOW_HOURS })}</Text>
    );
  else
    body = posts.data.map((p) => (
      <PostCard
        key={`${p.kind}|${p.userId}|${p.loungeId}`}
        post={p}
        now={now}
      />
    ));
  return (
    <View style={{ gap: space.md }}>
      <SectionTitle>
        {t("feed.here.at", { city: airport.city, iata: airport.iata })}
      </SectionTitle>
      <View style={{ gap: space.md, marginTop: space.md }}>{body}</View>
      <Button
        kind="secondary"
        label={t("feed.here.open", { iata: airport.iata })}
        onPress={() =>
          router.push({
            pathname: "/airport/[iata]",
            params: { iata: airport.iata },
          })
        }
      />
      <View style={{ marginTop: space.lg }}>
        <HereNowOffers airport={airport} title={false} />
      </View>
    </View>
  );
}

/** «Classifica»: la settimana sui voti verificati, poi la classifica live già esistente (30 giorni e preferiti). */
export function WeeklyRankingPage() {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  const votes = useLoader<WeeklyVote[]>(
    () => getWeeklyVotes(now),
    "votes",
    communityAvailable,
  );
  const rows = useMemo(
    () => weeklyRanking(votes.data ?? NO_VOTES, now),
    [votes.data, now],
  );
  let body;
  if (!communityAvailable) body = <Text muted>{t("feed.forYou.liveOff")}</Text>;
  else if (votes.status === "error" && votes.data === null)
    body = <RetryLine onRetry={votes.reload} />;
  else if (votes.data === null) body = <Loading />;
  else if (rows.length === 0)
    body = <Text muted>{t("feed.ranking.empty")}</Text>;
  else body = rows.map((r) => <WeeklyRowView key={r.loungeId} row={r} />);
  return (
    <View style={styles.page}>
      <View style={{ gap: space.xs }}>
        <Text variant="heading">{t("feed.section.ranking")}</Text>
        <Text variant="caption" muted>
          {t("feed.ranking.note")}
        </Text>
      </View>
      <View>{body}</View>
      <View style={styles.live}>
        <RankingPage />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, paddingBottom: space.xl },
  live: {
    marginTop: space.lg,
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  geo: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    alignSelf: "flex-start",
    minHeight: 44,
  },
});
