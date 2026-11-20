import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { loadB2bReport } from '@/data/b2bReport';
import { MIN_RATINGS_FOR_AVERAGE, buildCsv, filterByAirport } from '@/domain/b2bReport';
import { exportCsv } from '@/lib/exportCsv';
import { colors, space } from '@/theme/tokens';
import { LoadGate, Notice } from './common';

/** Report B2B: numeri aggregati e anonimi per lounge (mai utenti, e-mail o commenti), filtrabili per aeroporto, con export CSV. */
export function B2bSection() {
  const { t } = useTranslation();
  const { status, data, loaded, reload } = useLoader(loadB2bReport, 'b2b');
  const [airport, setAirport] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rows = data ? filterByAirport(data.rows, airport) : [];

  const headers = [
    t('admin.b2b.col.id'), t('admin.b2b.col.name'), t('admin.b2b.col.airport'), t('admin.b2b.col.ratings'),
    t('admin.b2b.col.avg'), t('admin.b2b.col.checkins'), t('admin.b2b.col.shares'), t('admin.b2b.col.views'),
  ];

  const onExport = async () => {
    setNotice(null);
    const ok = await exportCsv(buildCsv(rows, headers), `loungecompy-report-${airport ?? 'all'}.csv`, t('admin.b2b.export'));
    setNotice(ok ? t('admin.b2b.exported') : t('admin.b2b.exportFailed'));
  };

  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      <View style={{ gap: space.md }}>
        <Text variant="caption" muted>
          {t('admin.b2b.privacy', { min: MIN_RATINGS_FOR_AVERAGE })}
        </Text>
        {data?.truncated && <Text variant="caption" style={{ color: colors.access.unknown.fg }}>{t('admin.b2b.truncated')}</Text>}
        {data && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
            {[null, ...data.airports].map((a) => (
              <Pressable
                key={a ?? 'all'}
                onPress={() => setAirport(a)}
                accessibilityRole="button"
                accessibilityState={{ selected: airport === a }}
                style={{
                  minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.md,
                  borderBottomWidth: 2, borderBottomColor: airport === a ? colors.gold : 'transparent',
                }}
              >
                <Text variant="label" style={{ color: airport === a ? colors.navy : colors.textMuted }}>
                  {a ?? t('admin.b2b.allAirports')}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        <Button label={t('admin.b2b.export')} kind="secondary" onPress={onExport} disabled={rows.length === 0} />
        <Notice text={notice} />
        {data && rows.length === 0 && <Text muted>{t('admin.empty')}</Text>}
        {rows.map((r) => (
          <Card flat key={r.id}>
            <Text>{r.name}</Text>
            <Text variant="caption" muted>
              {r.airport}
              {' · '}
              {r.avgStars === null
                ? t('admin.b2b.ratingsHidden', { count: r.ratingsCount })
                : t('admin.b2b.ratingsAvg', { count: r.ratingsCount, avg: r.avgStars })}
            </Text>
            <Text variant="caption" muted>
              {t('admin.b2b.counts', { checkins: r.checkins30d, shares: r.shares30d, views: r.views30d })}
            </Text>
          </Card>
        ))}
      </View>
    </LoadGate>
  );
}
