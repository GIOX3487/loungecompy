import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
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

  const access = computeAccess(lounge.rules, { programIds: walletIds });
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
        {lounge.rules.map((r) => (
          <Card key={`${r.programId}-${r.verifiedAt}`}>
            <Text variant="heading">{r.programName}</Text>
            <Text>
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
        ))}
      </Screen>
    </>
  );
}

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
