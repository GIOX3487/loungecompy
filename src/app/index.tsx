import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Button, Field, SectionTitle, Screen, Text } from '@/components/ui';
import { Wordmark } from '@/components/Logo';
import { AirportRow } from '@/components/AirportRow';
import { getAirports } from '@/data/repository';
import { useAsync } from '@/data/useAsync';
import { nearestAirport, searchAirports } from '@/lib/geo';
import { useLocalState } from '@/state/local';
import type { Airport } from '@/domain/types';
import { colors, contentMaxWidth, radius, space } from '@/theme/tokens';

type GeoState =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'found'; airport: Airport; km: number }
  | { kind: 'denied' }
  | { kind: 'error' };

export default function Home() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { recent, pushRecent } = useLocalState();
  const { data: airports } = useAsync(getAirports, []);
  const [query, setQuery] = useState('');
  const [geo, setGeo] = useState<GeoState>({ kind: 'idle' });

  const results = useMemo(() => searchAirports(query, airports ?? []), [query, airports]);
  const byIata = useMemo(() => new Map((airports ?? []).map((a) => [a.iata, a])), [airports]);
  const recentAirports = recent.map((i) => byIata.get(i)).filter((a): a is Airport => !!a);

  const open = (a: Airport) => {
    pushRecent(a.iata);
    router.push({ pathname: '/airport/[iata]', params: { iata: a.iata } });
  };

  // Permesso chiesto solo al tap, mai all'avvio.
  const locate = async () => {
    if (!airports) return;
    setGeo({ kind: 'locating' });
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setGeo({ kind: 'denied' });
      const pos =
        (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 })) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const best = nearestAirport(pos.coords.latitude, pos.coords.longitude, airports);
      setGeo(best ? { kind: 'found', airport: best.airport, km: Math.round(best.km) } : { kind: 'error' });
    } catch {
      setGeo({ kind: 'error' });
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.hero, { paddingTop: insets.top + space.lg }]}>
        <View style={styles.heroInner}>
          <View style={styles.topBar}>
            <Wordmark />
            <View style={{ flexDirection: 'row', gap: space.xs }}>
              <IconLink icon="wallet-outline" label={t('nav.wallet')} onPress={() => router.push('/wallet')} />
              <IconLink icon="settings-outline" label={t('nav.settings')} onPress={() => router.push('/settings')} />
            </View>
          </View>
          <Text variant="display" style={{ color: colors.textOnNavy, marginTop: space.xl }}>
            {t('home.title')}
          </Text>
          <Text style={{ color: colors.textOnNavyMuted }}>{t('home.subtitle')}</Text>
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder={t('home.searchPlaceholder')}
            accessibilityLabel={t('home.searchLabel')}
            autoCapitalize="characters"
            returnKeyType="search"
            onSubmitEditing={() => results[0] && open(results[0])}
            style={{ marginTop: space.lg }}
          />
        </View>
      </View>

      <Screen>
        {query.trim() ? (
          <>
            <SectionTitle>{t('home.results')}</SectionTitle>
            {results.length > 0 ? (
              results.map((a) => <AirportRow key={a.iata} airport={a} onPress={() => open(a)} />)
            ) : (
              <Text muted>{t('home.noResults')}</Text>
            )}
          </>
        ) : (
          <>
            <Button
              kind="secondary"
              label={geo.kind === 'locating' ? t('home.locating') : t('home.useLocation')}
              onPress={locate}
              disabled={geo.kind === 'locating' || !airports}
              icon={
                geo.kind === 'locating' ? (
                  <ActivityIndicator color={colors.navy} />
                ) : (
                  <Ionicons name="navigate-outline" size={18} color={colors.navy} />
                )
              }
            />
            {geo.kind === 'found' && (
              <AirportRow
                airport={geo.airport}
                hint={t('home.nearest', { name: geo.airport.city, km: geo.km })}
                onPress={() => open(geo.airport)}
              />
            )}
            {(geo.kind === 'denied' || geo.kind === 'error') && (
              <Text muted variant="label">
                {t(geo.kind === 'denied' ? 'home.locationDenied' : 'home.locationError')}
              </Text>
            )}

            {recentAirports.length > 0 && (
              <>
                <SectionTitle>{t('home.recent')}</SectionTitle>
                {recentAirports.map((a) => (
                  <AirportRow key={a.iata} airport={a} onPress={() => open(a)} />
                ))}
              </>
            )}

            <SectionTitle>{t('home.pilotAirports')}</SectionTitle>
            {(airports ?? []).map((a) => (
              <AirportRow key={a.iata} airport={a} onPress={() => open(a)} />
            ))}
          </>
        )}
      </Screen>
    </View>
  );
}

function IconLink({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.iconLink, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={22} color={colors.textOnNavy} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.navy,
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  heroInner: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', gap: space.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconLink: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
});
