import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { Lounge, LoungeLinkType } from '@/domain/types';
import { useTranslation } from 'react-i18next';
import { AccessBadge } from '@/components/AccessBadge';
import { TopBar } from '@/components/TopBar';
import { CommunitySection } from '@/components/CommunitySection';
import { FavoriteButton } from '@/components/FavoriteButton';
import { OperatorMedia } from '@/components/OperatorMedia';
import { PartnerSlot } from '@/components/PartnerSlot';
import { StatusTag } from '@/components/StatusTag';
import { Button, Screen, SectionTitle, Text } from '@/components/ui';
import { buyLink } from '@/domain/b2bReport';
import { missingPrograms } from '@/domain/commercial';
import { loungeAccess } from '@/domain/loungeStatus';
import { getLounge, programCatalog } from '@/data/repository';
import { useAsync } from '@/data/useAsync';
import { formatDate } from '@/i18n';
import { useMoney } from '@/state/currency';
import { programName } from '@/lib/programName';
import { useWallet } from '@/state/useWallet';
import { colors, font, space } from '@/theme/tokens';

export default function LoungeScreen() {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { wallet, programs } = useWallet();
  const { data: lounge, loading } = useAsync(() => getLounge(id), [id]);

  if (loading)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <TopBar backLabel={t('nav.back')} />
        <ActivityIndicator style={{ marginTop: space.xxl }} color={colors.navy} />
      </View>
    );
  if (!lounge)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <TopBar backLabel={t('nav.back')} />
        <Screen>
          <Text>{t('lounge.notFound')}</Text>
        </Screen>
      </View>
    );

  const today = new Date().toISOString().slice(0, 10);
  const access = loungeAccess(lounge, wallet, today);
  const missing = t('lounge.missing');
  const tone = colors.access[access.status];
  const buyUrl = buyLink(lounge.links);
  const missingCards = missingPrograms(lounge, wallet, programCatalog(), today);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={lounge.airportIata} />
      <Screen>
        <View style={styles.hero}>
          {lounge.operator && (
            <Text variant="overline" style={{ color: colors.gold }}>
              {lounge.operator}
            </Text>
          )}
          <Text variant="title" accessibilityRole="header" style={{ marginTop: 8 }}>
            {lounge.name}
          </Text>
          <StatusTag status={lounge.status} />
          <FavoriteButton localKey={lounge.id} withLabel />
          <View style={styles.bigv}>
            <View style={[styles.ring, { borderColor: tone.dot }]}>
              <View style={[styles.ringDot, { backgroundColor: tone.dot }]} />
            </View>
            <View style={{ flex: 1 }}>
              <AccessBadge result={access} programs={programs} />
            </View>
          </View>
        </View>

        {lounge.media && <OperatorMedia media={lounge.media} name={lounge.name} />}

        {/* «Ti manca la carta giusta»: solo programmi che, secondo le regole verificate qui sotto, farebbero entrare gratis. */}
        {missingCards.length > 0 && (
          <View style={styles.missing}>
            <Text variant="overline" style={{ color: colors.gold }}>
              {t('lounge.missingCard.title')}
            </Text>
            <Text variant="label" muted>
              {t('lounge.missingCard.body')}
            </Text>
            {missingCards.map((p) => (
              <View key={p.id} style={styles.missingRow}>
                <View style={[styles.ringDot, { backgroundColor: colors.access.free.dot }]} />
                <Text style={{ flex: 1, fontSize: 15 }}>
                  {programName(p, t)}
                  {p.issuer && p.type !== 'network' ? <Text variant="caption" muted>{`  ${p.issuer}`}</Text> : null}
                </Text>
              </View>
            ))}
            <Pressable accessibilityRole="link" onPress={() => router.push('/pass')} style={({ pressed }) => [styles.missingMore, pressed && { opacity: 0.6 }]}>
              <Text variant="label" style={{ textDecorationLine: 'underline' }}>
                {t('lounge.missingCard.more')}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.navy} />
            </Pressable>
          </View>
        )}

        <View style={styles.kv}>
          <Info label={t('lounge.terminal')} value={lounge.terminalCode ?? missing} />
          <Info label={t('lounge.operator')} value={lounge.operator ?? missing} />
          <Info
            label={t('lounge.location')}
            value={
              [lounge.area && t(`lounge.area.${lounge.area}`), lounge.side && t(`lounge.side.${lounge.side}`), lounge.locationNote]
                .filter(Boolean)
                .join(' · ') || missing
            }
          />
        </View>

        <SectionTitle>{t('lounge.accessTitle')}</SectionTitle>
        <View style={{ marginTop: -space.sm }}>
          {lounge.rules.map((r) => {
            const expired = r.validTo !== null && r.validTo < today;
            return (
              <View key={`${r.programId}-${r.verifiedAt}`} style={styles.rule}>
                <View style={styles.ruleHead}>
                  <Text style={{ fontFamily: font.regular, fontSize: 15, flex: 1 }}>{r.programName}</Text>
                  <Text
                    style={[
                      { fontFamily: font.regular, fontSize: 15, textAlign: 'right' },
                      expired && { textDecorationLine: 'line-through', color: colors.textMuted },
                    ]}
                  >
                    {r.costEur === null
                      ? r.price
                        ? money(r.price)
                        : t('access.unknown')
                      : r.costEur === 0
                        ? t('access.free')
                        : money({ amount: r.costEur, currency: 'EUR' })}
                  </Text>
                </View>
                {expired && (
                  <Text variant="caption" style={{ color: colors.access.unknown.fg }}>
                    {t('access.expired', { date: formatDate(r.validTo!, i18n.language) })}
                  </Text>
                )}
                {r.includedVisitsPerYear !== null && (
                  <Text variant="caption" muted>
                    {t('access.limited', { count: r.includedVisitsPerYear })}
                  </Text>
                )}
                {r.conditions.length > 0 && (
                  <Text variant="caption" muted>
                    {r.conditions.join(' · ')}
                  </Text>
                )}
                <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                  <Text variant="caption" style={{ color: colors.textFaint }}>
                    {t('access.verified', { date: formatDate(r.verifiedAt, i18n.language) })}
                  </Text>
                  {r.sourceUrl && (
                    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(r.sourceUrl!)}>
                      <Text variant="caption" style={{ textDecorationLine: 'underline', color: colors.textMuted }}>
                        {t('access.source')}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        {(buyUrl || isLoungeOpenNow(lounge.status)) && <SectionTitle>{t('lounge.buyPass.title')}</SectionTitle>}
        {buyUrl && (
          <View style={{ gap: space.xs, marginTop: -space.sm, marginBottom: space.lg }}>
            <Button
              label={t('lounge.buy.cta')}
              icon={<Ionicons name="ticket-outline" size={20} color={colors.textOnNavy} />}
              onPress={() => Linking.openURL(buyUrl).catch(() => {})}
              accessibilityHint={t('lounge.buy.note')}
            />
            <Text variant="caption" muted>
              {t('lounge.buy.note')}
            </Text>
          </View>
        )}

        {isLoungeOpenNow(lounge.status) && <PartnerSlot slot="pass" where={`${lounge.airportIata} · ${lounge.name}`} />}

        {hasAmenities(lounge.amenities) && (
          <>
            <SectionTitle>{t('lounge.amenitiesTitle')}</SectionTitle>
            <View style={{ marginTop: -space.sm }}>
              {AMENITY_KEYS.filter((k) => isRealAmenityValue(lounge.amenities![k])).map((k) => (
                <View key={k} style={styles.amenity}>
                  <Ionicons name={AMENITY_ICON[k]} size={22} color={colors.navy} style={{ opacity: 0.75 }} />
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" muted>
                      {t(`lounge.amenity.${k}`)}
                    </Text>
                    <Text style={{ fontSize: 15 }}>{lounge.amenities![k]!}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <CommunitySection localKey={lounge.id} airportIata={lounge.airportIata} loungeName={lounge.name} />

        {lounge.links.filter((l) => !(buyUrl && l.type === 'booking')).length > 0 && (
          <>
            <SectionTitle>{t('lounge.links')}</SectionTitle>
            <View style={{ marginTop: -space.sm }}>
              {lounge.links.filter((l) => !(buyUrl && l.type === 'booking')).map((l) => (
                <Pressable
                  key={l.url}
                  accessibilityRole="link"
                  onPress={() => Linking.openURL(l.url)}
                  style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name={LINK_ICON[l.type]} size={20} color={colors.navy} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="heading">{t(`lounge.linkType.${l.type}`)}</Text>
                    <Text variant="caption" muted numberOfLines={1}>
                      {l.rating !== null && l.publisher
                        ? t('lounge.rating', { rating: l.rating, publisher: l.publisher, count: l.ratingCount ?? 0 })
                        : (l.publisher ?? l.title ?? l.url)}
                    </Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
          </>
        )}
      </Screen>
    </View>
  );
}

// "n.d." (non documentato) non è un valore reale da mostrare: equivale ad assente, come null.
const AMENITY_KEYS = ['shower', 'bar', 'beer', 'food', 'other'] as const;

const AMENITY_ICON: Record<(typeof AMENITY_KEYS)[number], keyof typeof Ionicons.glyphMap> = {
  shower: 'water-outline',
  bar: 'wine-outline',
  beer: 'beer-outline',
  food: 'restaurant-outline',
  other: 'ellipsis-horizontal-circle-outline',
};

const isLoungeOpenNow = (status: Lounge['status']) => status === 'active';

function isRealAmenityValue(value: string | null): value is string {
  return value !== null && value.trim() !== '' && value.trim().toLowerCase() !== 'n.d.';
}

function hasAmenities(amenities: Lounge['amenities']): amenities is NonNullable<Lounge['amenities']> {
  return !!amenities && AMENITY_KEYS.some((k) => isRealAmenityValue(amenities[k]));
}

const LINK_ICON: Record<LoungeLinkType, keyof typeof Ionicons.glyphMap> = {
  official: 'globe-outline',
  photos: 'images-outline',
  review: 'reader-outline',
  maps: 'map-outline',
  booking: 'ticket-outline',
};

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text variant="caption" muted style={{ width: 110, paddingTop: 2 }}>
        {label}
      </Text>
      <Text style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: space.xl },
  bigv: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg },
  ring: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ringDot: { width: 10, height: 10, borderRadius: 5 },
  kv: { gap: space.md },
  missing: { marginTop: space.lg, marginBottom: space.lg, padding: space.lg, gap: space.sm, borderRadius: 16, backgroundColor: colors.goldSoft },
  missingRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 },
  missingMore: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 40 },
  infoRow: { flexDirection: 'row', gap: 10 },
  rule: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 3 },
  ruleHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.lg },
  amenity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
