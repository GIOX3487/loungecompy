import { DEMO, demoAvailable, enterDemo } from "@/demo/mode";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Field, SectionTitle, Screen, Text } from "@/components/ui";
import { LCMark } from "@/components/LCMark";
import { pressFx, SplitFlap } from "@/components/motion";
import { HEADER_MARK_H } from "@/components/Splash";
import { AirportRow } from "@/components/AirportRow";
import { CurrencyButton } from "@/components/CurrencyButton";
import { HereNowOffers } from "@/components/HereNowOffers";
import { HERE_RADIUS_KM } from "@/domain/feed";
import { DEMO_RECENT_AIRPORTS } from "@/demo/fixtures";
import { LanguageButton } from "@/components/LanguageButton";
import { getAirports, loungeCatalog } from "@/data/repository";
import { useAsync } from "@/data/useAsync";
import { nearestAirport, searchAirports } from "@/lib/geo";
import { useLocalState } from "@/state/local";
import type { Airport } from "@/domain/types";
import { colors, contentMaxWidth, font, radius, space } from "@/theme/tokens";

type GeoState =
  | { kind: "idle" }
  | { kind: "locating" }
  | { kind: "found"; airport: Airport; km: number }
  | { kind: "denied" }
  | { kind: "error" };

export default function Home() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { recent, pushRecent, walletIds } = useLocalState();
  const { data: airports } = useAsync(getAirports, []);
  const [query, setQuery] = useState("");
  const [geo, setGeo] = useState<GeoState>({ kind: "idle" });

  const results = useMemo(
    () => searchAirports(query, airports ?? []),
    [query, airports],
  );
  const loungeCount = useMemo(
    () => loungeCatalog().filter((l) => l.status === "active").length,
    [],
  );
  const byIata = useMemo(
    () => new Map((airports ?? []).map((a) => [a.iata, a])),
    [airports],
  );
  const recentAirports = recent
    .map((i) => byIata.get(i))
    .filter((a): a is Airport => !!a);

  // «Qui ora» in home solo a chi è davvero in aeroporto; in demo si è a Fiumicino.
  const hereAirport =
    geo.kind === "found" && geo.km <= HERE_RADIUS_KM
      ? geo.airport
      : DEMO
        ? (byIata.get(DEMO_RECENT_AIRPORTS[0]) ?? null)
        : null;

  const open = (a: Airport) => {
    pushRecent(a.iata);
    router.push({ pathname: "/airport/[iata]", params: { iata: a.iata } });
  };

  // Permesso chiesto solo al tap, mai all'avvio.
  const locate = async () => {
    if (!airports) return;
    setGeo({ kind: "locating" });
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return setGeo({ kind: "denied" });
      const pos =
        (await Location.getLastKnownPositionAsync({
          maxAge: 10 * 60 * 1000,
        })) ??
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }));
      const best = nearestAirport(
        pos.coords.latitude,
        pos.coords.longitude,
        airports,
      );
      setGeo(
        best
          ? { kind: "found", airport: best.airport, km: Math.round(best.km) }
          : { kind: "error" },
      );
    } catch {
      setGeo({ kind: "error" });
    }
  };

  // Titolo su due righe; la parola chiave di `home.titleEm` va in corsivo oro (in ogni lingua).
  const title2 = t("home.title2");
  const em = t("home.titleEm");
  const emAt = title2.indexOf(em);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.topInner}>
          <LCMark height={HEADER_MARK_H} />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space.xs,
            }}
          >
            <CurrencyButton />
            <LanguageButton />
            <Pressable
              onPress={() => router.push("/dashboard")}
              accessibilityRole="button"
              accessibilityLabel={t("dashboard.title")}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconBtn,
                pressed && { backgroundColor: colors.goldSoft },
              ]}
            >
              <Ionicons
                name="stats-chart-outline"
                size={22}
                color={colors.navy}
              />
            </Pressable>
            <Pressable
              onPress={() => router.push("/account")}
              accessibilityRole="button"
              accessibilityLabel={t("nav.account")}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconBtn,
                pressed && { backgroundColor: colors.goldSoft },
              ]}
            >
              <Ionicons
                name="person-circle-outline"
                size={24}
                color={colors.navy}
              />
            </Pressable>
            <Pressable
              onPress={() => router.push("/wallet")}
              accessibilityRole="button"
              accessibilityLabel={t("nav.wallet")}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconBtn,
                pressed && { backgroundColor: colors.goldSoft },
              ]}
            >
              <Ionicons name="wallet-outline" size={22} color={colors.navy} />
              {walletIds.length > 0 && <View style={styles.badge} />}
            </Pressable>
          </View>
        </View>
      </View>

      <Screen>
        <View style={{ marginTop: space.xxl, gap: space.md }}>
          <Text variant="display" accessibilityRole="header">
            {t("home.title1")}
            {"\n"}
            {emAt >= 0 ? (
              <>
                {title2.slice(0, emAt)}
                <Text
                  variant="display"
                  style={{ fontFamily: font.lightItalic, color: colors.gold }}
                >
                  {em}
                </Text>
                {title2.slice(emAt + em.length)}
              </>
            ) : (
              title2
            )}
          </Text>
          <Text muted>{t("home.subtitle")}</Text>
          {airports && airports.length > 1 && (
            <View style={styles.boardRow} accessibilityRole="text">
              <SplitFlap codes={airports.map((a) => a.iata)} />
              <Text variant="caption" muted style={{ flex: 1 }}>
                {t("home.board", {
                  airports: airports.length,
                  lounges: loungeCount,
                })}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.search}>
          <Ionicons name="search-outline" size={22} color={colors.navy} />
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder={t("home.searchPlaceholder")}
            accessibilityLabel={t("home.searchLabel")}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => results[0] && open(results[0])}
            style={styles.searchInput}
          />
        </View>

        {query.trim() ? (
          <>
            <SectionTitle>{t("home.results")}</SectionTitle>
            <View style={{ marginTop: space.sm }}>
              {results.length > 0 ? (
                results.map((a) => (
                  <AirportRow
                    key={a.iata}
                    airport={a}
                    onPress={() => open(a)}
                  />
                ))
              ) : (
                <Text muted>{t("home.noResults")}</Text>
              )}
            </View>
          </>
        ) : (
          <>
            <Pressable
              onPress={locate}
              disabled={geo.kind === "locating" || !airports}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.geo,
                pressed && { opacity: 0.6 },
                !airports && { opacity: 0.5 },
              ]}
            >
              {geo.kind === "locating" ? (
                <ActivityIndicator color={colors.gold} size="small" />
              ) : (
                <Ionicons
                  name="navigate-outline"
                  size={18}
                  color={colors.gold}
                />
              )}
              <Text
                style={{
                  color: colors.gold,
                  fontFamily: font.regular,
                  fontSize: 15,
                }}
              >
                {geo.kind === "locating"
                  ? t("home.locating")
                  : t("home.useLocation")}
              </Text>
            </Pressable>
            {geo.kind === "found" && (
              <AirportRow
                airport={geo.airport}
                hint={t("home.nearest", { name: geo.airport.city, km: geo.km })}
                onPress={() => open(geo.airport)}
              />
            )}
            {(geo.kind === "denied" || geo.kind === "error") && (
              <Text muted variant="label">
                {t(
                  geo.kind === "denied"
                    ? "home.locationDenied"
                    : "home.locationError",
                )}
              </Text>
            )}

            {/* Voce ben visibile verso la dashboard (visite, preferiti, classifica, statistiche). */}
            <Pressable
              onPress={() => router.push("/dashboard")}
              accessibilityRole="button"
              accessibilityLabel={t("dashboard.title")}
              style={({ pressed }) => [
                styles.statsRow,
                pressFx(pressed),
                pressed && { backgroundColor: colors.goldSoft },
              ]}
            >
              <Ionicons
                name="stats-chart-outline"
                size={22}
                color={colors.gold}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.regular, fontSize: 16 }}>
                  {t("dashboard.title")}
                </Text>
                <Text muted variant="label">
                  {t("dashboard.entry")}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textFaint}
              />
            </Pressable>

            {/* Feed, subito sotto la dashboard: foto, commenti e voti dei viaggiatori, novità sulle lounge. */}
            <Pressable
              onPress={() => router.push("/feed")}
              accessibilityRole="button"
              accessibilityLabel={t("feed.title")}
              style={({ pressed }) => [
                styles.statsRow,
                pressFx(pressed),
                pressed && { backgroundColor: colors.goldSoft },
              ]}
            >
              <Ionicons
                name="newspaper-outline"
                size={22}
                color={colors.gold}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.regular, fontSize: 16 }}>
                  {t("feed.title")}
                </Text>
                <Text muted variant="label">
                  {t("feed.entry")}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textFaint}
              />
            </Pressable>

            {/* Pass e circuiti: confronto carte/conti/circuiti per lounge aperte gratis, con gli spazi partner. */}
            <Pressable
              onPress={() => router.push("/pass")}
              accessibilityRole="button"
              accessibilityLabel={t("pass.title")}
              style={({ pressed }) => [
                styles.statsRow,
                pressFx(pressed),
                pressed && { backgroundColor: colors.goldSoft },
              ]}
            >
              <Ionicons name="card-outline" size={22} color={colors.gold} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.regular, fontSize: 16 }}>
                  {t("pass.title")}
                </Text>
                <Text muted variant="label">
                  {t("pass.entry")}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textFaint}
              />
            </Pressable>

            {/* Qui ora: solo per chi è in aeroporto (posizione entro il raggio dello scalo); in demo a Fiumicino. */}
            {hereAirport && (
              <View style={{ marginTop: space.lg }}>
                <HereNowOffers airport={hereAirport} />
              </View>
            )}

            {/* Demo: la stessa app piena di dati di esempio, per vederla a pieno uso. Sparisce quando la demo è attiva. */}
            {!DEMO && demoAvailable() && (
              <Pressable
                onPress={enterDemo}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.statsRow,
                  pressFx(pressed),
                  pressed && { backgroundColor: colors.goldSoft },
                ]}
              >
                <Ionicons
                  name="play-circle-outline"
                  size={22}
                  color={colors.gold}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: font.regular, fontSize: 16 }}>
                    {t("demo.enter")}
                  </Text>
                  <Text muted variant="label">
                    {t("demo.enterHint")}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textFaint}
                />
              </Pressable>
            )}

            {recentAirports.length > 0 && (
              <>
                <SectionTitle>{t("home.recent")}</SectionTitle>
                <View style={{ marginTop: space.sm }}>
                  {recentAirports.map((a) => (
                    <AirportRow
                      key={a.iata}
                      airport={a}
                      onPress={() => open(a)}
                    />
                  ))}
                </View>
              </>
            )}

            <SectionTitle>{t("home.pilotAirports")}</SectionTitle>
            <View style={{ marginTop: space.sm }}>
              {(airports ?? []).map((a) => (
                <AirportRow key={a.iata} airport={a} onPress={() => open(a)} />
              ))}
            </View>
          </>
        )}

        <Text
          variant="caption"
          style={{ color: colors.textFaint, marginTop: space.lg }}
        >
          {t("home.footer")}
        </Text>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { backgroundColor: colors.bg, paddingHorizontal: space.xl },
  topInner: {
    width: "100%",
    maxWidth: contentMaxWidth,
    alignSelf: "center",
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  boardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    marginTop: space.sm,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.gold,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.navy,
    marginTop: space.sm,
  },
  searchInput: { flex: 1, borderBottomWidth: 0, minHeight: 48 },
  geo: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    alignSelf: "flex-start",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    marginTop: space.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
});
