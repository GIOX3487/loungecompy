import { pressFx, Reveal } from "@/components/motion";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { AccessBadge } from "@/components/AccessBadge";
import { FavoriteButton } from "@/components/FavoriteButton";
import { StatusTag } from "@/components/StatusTag";
import { TopBar } from "@/components/TopBar";
import {
  Button,
  Card,
  Screen,
  Sheet,
  SectionTitle,
  Text,
} from "@/components/ui";
import type { AccessResult } from "@/domain/access";
import { isLoungeOpen, loungeAccess } from "@/domain/loungeStatus";
import { parseAsk, type FilterKey } from "@/domain/askParser";
import type { Lounge } from "@/domain/types";
import { getAirports, getLounges } from "@/data/repository";
import { useAsync } from "@/data/useAsync";
import { getAirportStats } from "@/data/community";
import { formatAverage, listRating } from "@/domain/community";
import { useLoader } from "@/components/useLoader";
import { communityAvailable } from "@/lib/supabase";
import { useLocalState } from "@/state/local";
import { useWallet } from "@/state/useWallet";
import { colors, font, radius, space } from "@/theme/tokens";

const FILTERS: { key: FilterKey; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "free", icon: "ticket-outline" },
  { key: "reachable", icon: "enter-outline" },
  { key: "schengen", icon: "flag-outline" },
  { key: "nonSchengen", icon: "globe-outline" },
  { key: "airside", icon: "airplane-outline" },
];

const GROUPS: { title: string; keys: FilterKey[] }[] = [
  { title: "filter.groupAccess", keys: ["free", "reachable"] },
  { title: "filter.groupZone", keys: ["schengen", "nonSchengen"] },
  { title: "filter.groupSide", keys: ["airside"] },
];

const matches = (f: FilterKey, l: Lounge, a: AccessResult) => {
  switch (f) {
    case "free":
      return a.status === "free";
    case "reachable":
      return a.status === "free" || a.status === "paid";
    case "schengen":
      return l.area === "schengen" || l.area === "mixed";
    case "nonSchengen":
      return l.area === "non_schengen" || l.area === "mixed";
    case "airside":
      return l.side === "airside";
  }
};

const ORDER = { free: 0, paid: 1, unknown: 2, none: 3 } as const;

export default function AirportScreen() {
  const { t, i18n } = useTranslation();
  const { iata = "" } = useLocalSearchParams<{ iata: string }>();
  const code = iata.toUpperCase();
  const { walletIds } = useLocalState();
  const { wallet, programs } = useWallet();
  const airports = useAsync(getAirports, []);
  const lounges = useAsync(() => getLounges(code), [code]);
  // Medie voti: una sola chiamata per aeroporto, dopo l'elenco; un errore resta silenzioso (nessuna media).
  const loungeIds = lounges.data?.map((l) => l.id) ?? [];
  const stats = useLoader(
    () => getAirportStats(code, loungeIds),
    code,
    communityAvailable && !!lounges.data && loungeIds.length > 0,
  );
  const [active, setActive] = useState<FilterKey[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [askText, setAskText] = useState("");
  const [askNoMatch, setAskNoMatch] = useState(false);
  const [example, setExample] = useState(0);

  // L'esempio nel campo cambia ogni pochi secondi (3 frasi, nella lingua corrente).
  useEffect(() => {
    const id = setInterval(() => setExample((e) => (e + 1) % 3), 3500);
    return () => clearInterval(id);
  }, []);

  const airport = airports.data?.find((a) => a.iata === code);

  const rows = useMemo(() => {
    const list = (lounges.data ?? []).map((l) => ({
      lounge: l,
      access: loungeAccess(l, wallet),
    }));
    // Le lounge chiuse restano nell'elenco (con l'etichetta) ma in fondo, dopo quelle in cui si può entrare.
    const rank = (r: (typeof list)[number]) =>
      isLoungeOpen(r.lounge) ? ORDER[r.access.status] : 4;
    return list
      .filter(({ lounge, access }) =>
        active.every((f) => matches(f, lounge, access)),
      )
      .sort(
        (x, y) =>
          rank(x) - rank(y) ||
          (x.access.costEur ?? 0) - (y.access.costEur ?? 0),
      );
  }, [lounges.data, wallet, active]);

  const toggle = (f: FilterKey) =>
    setActive((a) => (a.includes(f) ? a.filter((x) => x !== f) : [...a, f]));

  // Parole chiave → filtri esistenti. Nessuna AI e nessun invio di dati (vedi domain/askParser.ts).
  const submitAsk = () => {
    const found = parseAsk(askText);
    setAskNoMatch(found.length === 0 && askText.trim() !== "");
    if (found.length === 0) return;
    setActive((a) => [...new Set([...a, ...found])]);
    setAskText("");
  };

  if (airports.data && !airport) {
    return (
      <>
        <TopBar backLabel={t("nav.back")} />
        <Screen>
          <Text>{t("airport.notFound")}</Text>
        </Screen>
      </>
    );
  }

  const total = lounges.data?.length ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t("nav.back")} />
      <Screen>
        <View style={{ marginTop: space.sm }}>
          <Text variant="hero" accessibilityRole="header">
            {code}
          </Text>
          {airport && (
            <Text muted style={{ marginTop: 6, fontSize: 15 }}>
              {airport.city} · {airport.name}
            </Text>
          )}
        </View>

        {/* Niente API voli: rimandiamo alla pagina partenze ufficiale dell'aeroporto */}
        {airport?.flight_status_url && (
          <Pressable
            accessibilityRole="link"
            accessibilityHint={t("airport.flightStatusHint")}
            onPress={() => Linking.openURL(airport.flight_status_url!)}
            style={({ pressed }) => [
              styles.flightBtn,
              pressed && { backgroundColor: colors.goldSoft },
            ]}
          >
            <Ionicons name="airplane-outline" size={22} color={colors.gold} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.regular, fontSize: 15.5 }}>
                {t("airport.flightStatus")}
              </Text>
              <Text variant="caption" muted numberOfLines={1}>
                {hostOf(airport.flight_status_url)}
              </Text>
            </View>
            <Ionicons name="open-outline" size={16} color={colors.navy} />
          </Pressable>
        )}

        {/* "Cosa ti serve?": per ora parole chiave → filtri; la ricerca AI vera arriva con la beta */}
        <View style={styles.ask}>
          <Text variant="overline" style={{ color: colors.gold }}>
            {t("airport.aiLabel")}
          </Text>
          <View style={styles.askRow}>
            <TextInput
              value={askText}
              onChangeText={(v) => {
                setAskText(v);
                setAskNoMatch(false);
              }}
              placeholder={t(`airport.aiExample${example + 1}`)}
              placeholderTextColor={colors.textFaint}
              onSubmitEditing={submitAsk}
              returnKeyType="search"
              multiline={false}
              autoCorrect={false}
              accessibilityLabel={t("airport.aiLabel")}
              style={styles.askInput}
            />
            <Pressable
              onPress={submitAsk}
              accessibilityRole="button"
              accessibilityLabel={t("airport.aiSend")}
              style={({ pressed }) => [
                styles.send,
                pressed && { transform: [{ scale: 0.92 }] },
              ]}
            >
              <Ionicons
                name="arrow-forward"
                size={20}
                color={colors.textOnNavy}
              />
            </Pressable>
          </View>
        </View>
        <Text
          variant="caption"
          style={{
            color: askNoMatch ? colors.gold : colors.textMuted,
            marginTop: -space.sm,
          }}
        >
          {askNoMatch ? t("airport.aiNoMatch") : t("airport.aiHint")}
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingVertical: 2 }}
          style={styles.moods}
        >
          {FILTERS.map(({ key, icon }) => {
            const on = active.includes(key);
            return (
              <Pressable
                key={key}
                onPress={() => toggle(key)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [
                  styles.mood,
                  on && styles.moodOn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Ionicons
                  name={icon}
                  size={24}
                  color={on ? colors.gold : colors.navy}
                />
                <Text
                  style={{
                    fontSize: 14,
                    lineHeight: 17,
                    color: on ? colors.textOnNavy : colors.navy,
                  }}
                >
                  {t(`filter.${key}`)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.appliedWrap}>
          <View style={styles.applied}>
            {active.map((f) => (
              <Pressable
                key={f}
                onPress={() => toggle(f)}
                accessibilityRole="button"
                accessibilityLabel={`${t(`filter.${f}`)} ✕`}
                style={styles.tag}
              >
                <Text style={{ color: colors.gold, fontSize: 13.5 }}>
                  {t(`filter.${f}`)}
                </Text>
                <Ionicons name="close" size={14} color={colors.gold} />
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => setSheetOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.fbtn, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="options-outline" size={16} color={colors.navy} />
            <Text style={{ fontSize: 14 }}>{t("filter.label")}</Text>
            {active.length > 0 && (
              <View style={styles.fcount}>
                <Text style={{ color: "#fff", fontSize: 11, lineHeight: 14 }}>
                  {active.length}
                </Text>
              </View>
            )}
          </Pressable>
        </View>

        {walletIds.length === 0 && (
          <Pressable
            onPress={() => router.push("/wallet")}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.walletCta,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons name="wallet-outline" size={22} color={colors.gold} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15 }}>{t("airport.walletCta")}</Text>
              <Text variant="caption" muted>
                {t("airport.walletHint")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#B9C0CB" />
          </Pressable>
        )}

        <View style={styles.countRow}>
          <SectionTitle>
            {lounges.loading
              ? t("airport.lounges")
              : t("airport.loungeCount", { count: rows.length })}
          </SectionTitle>
          <View style={styles.legend}>
            <Legend
              color={colors.access.free.dot}
              label={t("airport.legendFree")}
            />
            <Legend
              color={colors.access.paid.dot}
              label={t("airport.legendPaid")}
            />
            <Legend color={colors.access.unknown.dot} label="?" />
            <Legend
              color={colors.access.none.dot}
              label={t("airport.legendNo")}
            />
          </View>
        </View>

        {lounges.loading ? (
          <ActivityIndicator color={colors.navy} />
        ) : total === 0 ? (
          <Card style={{ alignItems: "center", paddingVertical: space.xxl }}>
            <Ionicons
              name="shield-checkmark-outline"
              size={34}
              color={colors.gold}
            />
            <Text variant="heading" style={{ textAlign: "center" }}>
              {t("airport.emptyTitle")}
            </Text>
            <Text muted style={{ textAlign: "center" }}>
              {t("airport.emptyBody", { iata: code })}
            </Text>
          </Card>
        ) : rows.length === 0 ? (
          <Text
            muted
            style={{ textAlign: "center", paddingVertical: space.xl }}
          >
            {t("airport.noMatch")}
          </Text>
        ) : (
          <View style={{ marginTop: -space.sm }}>
            {rows.map(({ lounge, access }, idx) => (
              <Reveal key={lounge.id} index={idx}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: "/lounge/[id]",
                      params: { id: lounge.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.lounge,
                    pressFx(pressed),
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text
                      style={{
                        fontFamily: font.regular,
                        fontSize: 18,
                        lineHeight: 23,
                      }}
                    >
                      {lounge.name}
                    </Text>
                    <StatusTag status={lounge.status} />
                    <Text variant="caption" muted>
                      {[
                        lounge.terminalCode,
                        lounge.area && t(`lounge.area.${lounge.area}`),
                        lounge.side && t(`lounge.side.${lounge.side}`),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    <ListRating
                      stats={stats.data?.get(lounge.id)}
                      lng={i18n.language}
                      label={(r) =>
                        `${t("community.ofFive", { n: formatAverage(r.average, i18n.language) })}, ${t("community.ratingCount", { count: r.count })}`
                      }
                    />
                  </View>
                  <View style={{ maxWidth: 150, flexShrink: 0 }}>
                    <AccessBadge
                      result={access}
                      programs={programs}
                      align="right"
                    />
                  </View>
                  <FavoriteButton localKey={lounge.id} />
                </Pressable>
              </Reveal>
            ))}
          </View>
        )}
      </Screen>

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)}>
        <View style={styles.sheetHead}>
          <Text variant="title">{t("filter.label")}</Text>
          <Pressable
            onPress={() => setActive([])}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={{ color: colors.gold, fontSize: 14 }}>
              {t("filter.reset")}
            </Text>
          </Pressable>
        </View>
        {GROUPS.map((g) => (
          <View key={g.title} style={{ marginTop: space.xl, gap: 10 }}>
            <Text variant="overline" muted>
              {t(g.title)}
            </Text>
            <View style={styles.opts}>
              {g.keys.map((k) => {
                const on = active.includes(k);
                return (
                  <Pressable
                    key={k}
                    onPress={() => toggle(k)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.opt, on && styles.optOn]}
                  >
                    <Text
                      style={{
                        fontSize: 14.5,
                        color: on ? colors.textOnNavy : colors.navy,
                      }}
                    >
                      {t(`filter.${k}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <View style={{ marginTop: space.xxl }}>
          <Button
            label={`${t("filter.show")} · ${rows.length}`}
            onPress={() => setSheetOpen(false)}
          />
        </View>
      </Sheet>
    </View>
  );
}

function ListRating({
  stats,
  lng,
  label,
}: {
  stats: Parameters<typeof listRating>[0];
  lng: string;
  label: (r: { average: number; count: number }) => string;
}) {
  const r = listRating(stats);
  if (!r) return null;
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
      accessible
      accessibilityLabel={label(r)}
    >
      <Ionicons name="airplane" size={14} color={colors.gold} />
      <Text variant="caption" muted>
        {formatAverage(r.average, lng)} ({r.count})
      </Text>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View
        style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }}
      />
      <Text variant="caption" muted>
        {label}
      </Text>
    </View>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const styles = StyleSheet.create({
  flightBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  ask: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    paddingTop: 16,
    paddingBottom: 12,
    paddingLeft: 18,
    paddingRight: 14,
    marginTop: space.sm,
  },
  askRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  askInput: {
    flex: 1,
    fontFamily: font.light,
    fontSize: 19,
    color: colors.text,
    minHeight: 48,
    outlineStyle: "none",
  } as never,
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  moods: {
    marginHorizontal: -space.xl,
    paddingHorizontal: space.xl,
    flexGrow: 0,
  },
  mood: {
    width: 104,
    height: 96,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 12,
    justifyContent: "space-between",
  },
  moodOn: { borderColor: colors.navy, backgroundColor: colors.navy },
  appliedWrap: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  applied: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    minHeight: 34,
    alignItems: "center",
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingLeft: 12,
    paddingRight: 8,
  },
  fbtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  fcount: {
    backgroundColor: colors.gold,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  walletCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.gold,
    paddingVertical: 14,
  },
  countRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 10,
  },
  legend: { flexDirection: "row", gap: 10, flexShrink: 1 },
  lounge: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  opts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  opt: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  optOn: { borderColor: colors.navy, backgroundColor: colors.navy },
});
