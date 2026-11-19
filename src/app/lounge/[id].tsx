import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { Lounge, LoungeLinkType } from '@/domain/types';
import { useTranslation } from 'react-i18next';
import { AccessBadge } from '@/components/AccessBadge';
import { Card, SectionTitle, Screen, Text } from '@/components/ui';
import { computeAccess } from '@/domain/access';
import { getLounge } from '@/data/repository';
import { useAsync } from '@/data/useAsync';
import { formatDate, formatPrice } from '@/i18n';
import { useLocalState } from '@/state/local';
import { colors, space } from '@/theme/tokens';

export default function LoungeScreen() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { walletIds } = useLocalState();
  const { data: lounge, loading } = useAsync(() => getLounge(id), [id]);

  if (loading) return <ActivityIndicator style={{ marginTop: space.xxl }} color={colors.navy} />;
  if (!lounge)
    return (
      <Screen>
        <Text>{t('lounge.notFound')}</Text>
      </Screen>
    );

  const today = new Date().toISOString().slice(0, 10);
  const access = computeAccess(lounge.rules, { programIds: walletIds }, today);
  const missing = t('lounge.missing');

  return (
    <>
      <Stack.Screen options={{ title: lounge.name }} />
      <Screen>
        <Text variant="title">{lounge.name}</Text>
        <AccessBadge result={access} />

        <Card>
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
        </Card>

        <SectionTitle>{t('lounge.accessTitle')}</SectionTitle>
        {lounge.rules.map((r) => {
          const expired = r.validTo !== null && r.validTo < today;
          return (
          <Card key={`${r.programId}-${r.verifiedAt}`}>
            <Text variant="heading">{r.programName}</Text>
            {expired && (
              <Text variant="label" style={{ color: colors.access.unknown.fg }}>
                {t('access.expired', { date: formatDate(r.validTo!, i18n.language) })}
              </Text>
            )}
            <Text style={expired && { textDecorationLine: 'line-through', color: colors.textMuted }}>
              {r.costEur === null ? t('access.unknown') : r.costEur === 0 ? t('access.free') : formatPrice(r.costEur, i18n.language)}
              {r.includedVisitsPerYear !== null ? ` · ${t('access.limited', { count: r.includedVisitsPerYear })}` : ''}
            </Text>
            {r.conditions.length > 0 && (
              <Text variant="caption" muted>
                {r.conditions.join(' · ')}
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
              <Text variant="caption" muted>
                {t('access.verified', { date: formatDate(r.verifiedAt, i18n.language) })}
              </Text>
              {r.sourceUrl && (
                <Pressable accessibilityRole="link" onPress={() => Linking.openURL(r.sourceUrl!)}>
                  <Text variant="caption" style={{ textDecorationLine: 'underline' }}>
                    {t('access.source')}
                  </Text>
                </Pressable>
              )}
            </View>
          </Card>
          );
        })}

        {hasAmenities(lounge.amenities) && (
          <>
            <SectionTitle>{t('lounge.amenitiesTitle')}</SectionTitle>
            <Card>
              {AMENITY_KEYS.filter((k) => isRealAmenityValue(lounge.amenities![k])).map((k) => (
                <Info key={k} label={t(`lounge.amenity.${k}`)} value={lounge.amenities![k]!} />
              ))}
            </Card>
          </>
        )}

        {lounge.links.length > 0 && (
          <>
            <SectionTitle>{t('lounge.links')}</SectionTitle>
            <Card style={{ padding: 0, gap: 0 }}>
              {lounge.links.map((l, i) => (
                <Pressable
                  key={l.url}
                  accessibilityRole="link"
                  onPress={() => Linking.openURL(l.url)}
                  style={({ pressed }) => [
                    styles.linkRow,
                    i < lounge.links.length - 1 && styles.divider,
                    pressed && { backgroundColor: colors.bg },
                  ]}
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
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}

// "n.d." (non documentato) non è un valore reale da mostrare: equivale ad assente, come null.
const AMENITY_KEYS = ['shower', 'bar', 'beer', 'food', 'other'] as const;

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

const styles = StyleSheet.create({
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, minHeight: 56 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Text>{value}</Text>
    </View>
  );
}
