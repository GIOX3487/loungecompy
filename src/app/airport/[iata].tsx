import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AccessBadge } from '@/components/AccessBadge';
import { Button, Card, Chip, Field, SectionTitle, Screen, Text } from '@/components/ui';
import { computeAccess, type AccessResult } from '@/domain/access';
import type { Lounge } from '@/domain/types';
import { getAirports, getLounges } from '@/data/repository';
import { useAsync } from '@/data/useAsync';
import { useLocalState } from '@/state/local';
import { colors, space } from '@/theme/tokens';

type FilterKey = 'free' | 'reachable' | 'schengen' | 'nonSchengen' | 'airside';
const FILTERS: FilterKey[] = ['free', 'reachable', 'schengen', 'nonSchengen', 'airside'];

const matches = (f: FilterKey, l: Lounge, a: AccessResult) => {
  switch (f) {
    case 'free':
      return a.status === 'free';
    case 'reachable':
      return a.status === 'free' || a.status === 'paid';
    case 'schengen':
      return l.area === 'schengen' || l.area === 'mixed';
    case 'nonSchengen':
      return l.area === 'non_schengen' || l.area === 'mixed';
    case 'airside':
      return l.side === 'airside';
  }
};

const ORDER = { free: 0, paid: 1, unknown: 2, none: 3 } as const;

export default function AirportScreen() {
  const { t } = useTranslation();
  const { iata = '' } = useLocalSearchParams<{ iata: string }>();
  const code = iata.toUpperCase();
  const { walletIds } = useLocalState();
  const airports = useAsync(getAirports, []);
  const lounges = useAsync(() => getLounges(code), [code]);
  const [active, setActive] = useState<FilterKey[]>([]);

  const airport = airports.data?.find((a) => a.iata === code);

  const rows = useMemo(() => {
    const list = (lounges.data ?? []).map((l) => ({ lounge: l, access: computeAccess(l.rules, { programIds: walletIds }) }));
    return list
      .filter(({ lounge, access }) => active.every((f) => matches(f, lounge, access)))
      .sort((x, y) => ORDER[x.access.status] - ORDER[y.access.status] || (x.access.costEur ?? 0) - (y.access.costEur ?? 0));
  }, [lounges.data, walletIds, active]);

  const toggle = (f: FilterKey) => setActive((a) => (a.includes(f) ? a.filter((x) => x !== f) : [...a, f]));

  if (airports.data && !airport) {
    return (
      <Screen>
        <Text>{t('airport.notFound')}</Text>
      </Screen>
    );
  }

  const total = lounges.data?.length ?? 0;

  return (
    <>
      <Stack.Screen options={{ title: airport ? `${airport.city} · ${airport.iata}` : code }} />
      <Screen>
        {airport && (
          <Text variant="caption" muted>
            {airport.name}
          </Text>
        )}

        {/* Niente API voli: rimandiamo alla pagina partenze ufficiale dell'aeroporto */}
        {airport?.flight_status_url && (
          <Button
            kind="secondary"
            label={t('airport.flightStatus')}
            accessibilityRole="link"
            accessibilityHint={t('airport.flightStatusHint')}
            onPress={() => Linking.openURL(airport.flight_status_url!)}
            icon={<Ionicons name="airplane-outline" size={18} color={colors.navy} />}
          />
        )}

        {/* Ricerca AI in linguaggio naturale: arriva in Fase 3 */}
        <View>
          <Field placeholder={t('airport.aiPlaceholder')} editable={false} accessibilityHint={t('airport.aiSoon')} />
          <View style={styles.aiTag}>
            <Ionicons name="sparkles-outline" size={14} color={colors.textMuted} />
            <Text variant="caption" muted>
              {t('airport.aiSoon')}
            </Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {FILTERS.map((f) => (
            <Chip key={f} label={t(`filter.${f}`)} selected={active.includes(f)} onPress={() => toggle(f)} />
          ))}
        </ScrollView>

        {walletIds.length === 0 && (
          <Card style={{ backgroundColor: colors.navy, borderColor: colors.navy }}>
            <Text style={{ color: colors.textOnNavy }}>{t('airport.walletHint')}</Text>
            <Button kind="secondary" label={t('airport.walletCta')} onPress={() => router.push('/wallet')} />
          </Card>
        )}

        <SectionTitle>{t('airport.lounges')}</SectionTitle>

        {lounges.loading ? (
          <ActivityIndicator color={colors.navy} />
        ) : total === 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: space.xxl }}>
            <Ionicons name="shield-checkmark-outline" size={32} color={colors.textMuted} />
            <Text variant="heading" style={{ textAlign: 'center' }}>
              {t('airport.emptyTitle')}
            </Text>
            <Text muted style={{ textAlign: 'center' }}>
              {t('airport.emptyBody', { iata: code })}
            </Text>
          </Card>
        ) : rows.length === 0 ? (
          <Text muted>{t('airport.noMatch')}</Text>
        ) : (
          rows.map(({ lounge, access }) => (
            <Pressable
              key={lounge.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/lounge/[id]', params: { id: lounge.id } })}
              style={({ pressed }) => pressed && { opacity: 0.85 }}
            >
              <Card>
                <Text variant="heading">{lounge.name}</Text>
                <Text variant="caption" muted>
                  {[
                    lounge.terminalCode,
                    lounge.area && t(`lounge.area.${lounge.area}`),
                    lounge.side && t(`lounge.side.${lounge.side}`),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <AccessBadge result={access} />
              </Card>
            </Pressable>
          ))
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  aiTag: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs },
});
