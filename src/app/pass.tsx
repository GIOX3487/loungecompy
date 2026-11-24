import { Reveal } from "@/components/motion";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { PartnerSlot } from "@/components/PartnerSlot";
import { TopBar } from "@/components/TopBar";
import { SectionTitle, Screen, Text, Toggle } from "@/components/ui";
import {
  CATALOG_GROUPS,
  groupCatalog,
  programReach,
  type Reach,
} from "@/domain/commercial";
import { localDay } from "@/domain/quota";
import type { Program } from "@/domain/types";
import { loungeCatalog, programCatalog } from "@/data/repository";
import { formatDate } from "@/i18n";
import { programName } from "@/lib/programName";
import { useLocalState } from "@/state/local";
import { colors, font, space } from "@/theme/tokens";

/**
 * «Pass e circuiti»: confronto di carte, conti e circuiti del catalogo, ordinati per quante lounge dell'app aprono gratis.
 * I numeri vengono dal motore d'accesso sulle regole verificate. Nessun canone annuale: non è nei dati verificati.
 * Gli spazi «In evidenza» e «Offerta speciale» sono per i partner (segnaposto finché non ce n'è uno).
 */
export default function PassScreen() {
  const { t } = useTranslation();
  const { walletIds, toggleProgram } = useLocalState();
  const today = localDay();
  const { reach, groups } = useMemo(() => {
    const lounges = loungeCatalog();
    const catalog = programCatalog();
    const r = new Map<string, Reach>(
      catalog.map((p) => [p.id, programReach(p, lounges, today)]),
    );
    return { reach: r, groups: groupCatalog(catalog, r) };
  }, [today]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t("nav.back")} />
      <Screen>
        <Text
          variant="title"
          accessibilityRole="header"
          style={{ marginTop: space.sm }}
        >
          {t("pass.title")}
        </Text>
        <Text muted variant="label" style={{ marginTop: space.sm }}>
          {t("pass.intro")}
        </Text>

        <View style={{ marginTop: space.lg }}>
          <PartnerSlot slot="featured" />
        </View>

        {CATALOG_GROUPS.map((g, i) => (
          <View key={g}>
            <SectionTitle>{t(`pass.group.${g}`)}</SectionTitle>
            <View style={{ marginTop: -space.sm }}>
              {groups[g].map((p, idx) => (
                <Reveal key={p.id} index={idx}>
                  <PassRow
                    program={p}
                    reach={reach.get(p.id)!}
                    owned={walletIds.includes(p.id)}
                    onToggle={() => toggleProgram(p.id)}
                  />
                </Reveal>
              ))}
            </View>
            {i === 0 && (
              <View style={{ marginTop: space.lg }}>
                <PartnerSlot slot="pass" />
              </View>
            )}
            {i === 1 && (
              <View style={{ marginTop: space.lg }}>
                <PartnerSlot slot="deal" />
              </View>
            )}
          </View>
        ))}
      </Screen>
    </View>
  );
}

function PassRow({
  program,
  reach,
  owned,
  onToggle,
}: {
  program: Program;
  reach: Reach;
  owned: boolean;
  onToggle: () => void;
}) {
  const { t, i18n } = useTranslation();
  const flagged =
    program.dataStatus === "to_reconfirm" ||
    program.dataStatus === "unverified";
  const net =
    program.type !== "network" &&
    program.network &&
    program.network !== "own" &&
    program.network !== "none"
      ? t(`wallet.network.${program.network}`)
      : null;
  const q = program.quota ?? null;
  const quota =
    program.type === "network"
      ? null
      : program.unlimited
        ? t("wallet.quota.noLimit")
        : q === null
          ? flagged
            ? t("wallet.quota.quotaUnknown")
            : null
          : q.entries === 0
            ? t("wallet.quota.none")
            : t(`wallet.quota.${q.period}`, { count: q.entries });
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="heading" style={{ fontSize: 16.5 }}>
          {programName(program, t)}
        </Text>
        <Text variant="caption" muted>
          {[program.issuer, net && t("pass.via", { network: net })]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        <Text
          style={[
            styles.reach,
            reach.free > 0
              ? { color: colors.access.free.fg }
              : { color: colors.textMuted },
          ]}
        >
          {reach.free > 0
            ? t("pass.reach", { free: reach.free, total: reach.total })
            : t("pass.reachNone")}
          {reach.paid > 0
            ? ` · ${t("pass.reachPaid", { count: reach.paid })}`
            : ""}
        </Text>
        {quota && (
          <Text variant="caption" muted>
            {quota}
          </Text>
        )}
        {flagged && (
          <Text variant="caption" style={{ color: colors.access.unknown.fg }}>
            {t("pass.reconfirm")}
          </Text>
        )}
        {program.source && (
          <Text variant="caption" style={{ color: colors.textFaint }}>
            {t("pass.source", { source: program.source })}
            {program.verifiedAt
              ? ` · ${t("access.verified", { date: formatDate(program.verifiedAt, i18n.language) })}`
              : ""}
          </Text>
        )}
      </View>
      <Pressable
        onPress={onToggle}
        accessibilityRole="switch"
        accessibilityState={{ checked: owned }}
        accessibilityLabel={`${t("pass.have")} · ${programName(program, t)}`}
        style={({ pressed }) => [styles.have, pressed && { opacity: 0.6 }]}
      >
        <Text variant="caption" muted>
          {t("pass.have")}
        </Text>
        <Toggle on={owned} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    paddingVertical: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  reach: { fontFamily: font.regular, fontSize: 14 },
  have: { alignItems: "center", gap: 4, minWidth: 56, minHeight: 44 },
});
