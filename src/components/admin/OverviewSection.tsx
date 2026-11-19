import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, SectionTitle, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { adminOverviewAndStats } from '@/data/admin';
import { colors, space } from '@/theme/tokens';
import { LoadGate } from './common';

function Kpi({ label, value, hot }: { label: string; value: number; hot?: boolean }) {
  return (
    <Card style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Text variant="title" style={hot ? { color: colors.gold } : undefined}>
        {value}
      </Text>
      <Text variant="caption" muted>
        {label}
      </Text>
    </Card>
  );
}

export function OverviewSection() {
  const { t } = useTranslation();
  const { status, data, loaded, reload } = useLoader(adminOverviewAndStats, 'overview');
  const o = data?.overview;
  const s = data?.stats;
  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      {o && s && (
        <View style={{ gap: space.lg }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            <Kpi label={t('admin.overview.users')} value={o.users} />
            <Kpi label={t('admin.overview.users7d')} value={o.users7d} />
            <Kpi label={t('admin.overview.checkins7d')} value={o.checkins7d} />
            <Kpi label={t('admin.overview.ratings')} value={o.ratings} />
            <Kpi label={t('admin.overview.photosPending')} value={o.photosPending} hot={o.photosPending > 0} />
            <Kpi label={t('admin.overview.reportsOpen')} value={o.reportsOpen} hot={o.reportsOpen > 0} />
            <Kpi label={t('admin.overview.admins')} value={o.admins} />
          </View>

          <SectionTitle>{t('admin.overview.usage')}</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            <Kpi label={t('admin.overview.active7d')} value={s.active7d} />
            <Kpi label={t('admin.overview.visitors7d')} value={s.visitors7d} />
            <Kpi label={t('admin.overview.shares30d')} value={s.shares30d} />
            <Kpi label={t('admin.overview.installs')} value={s.installs} />
          </View>

          {s.checkinsByDay.length > 0 && (
            <View style={{ gap: space.sm }}>
              <Text variant="caption" muted>
                {t('admin.overview.checkinsByDay')}
              </Text>
              <Bars data={s.checkinsByDay} />
            </View>
          )}

          {s.topViews.length > 0 && (
            <>
              <SectionTitle>{t('admin.overview.topViews')}</SectionTitle>
              {s.topViews.map((v) => (
                <Card flat key={v.id || v.name}>
                  <Text>{v.name}</Text>
                  <Text variant="caption" muted>
                    {v.airport} · {v.n}
                  </Text>
                </Card>
              ))}
            </>
          )}
          <Terms title={t('admin.overview.topSearches')} items={s.topSearches} />
          <Terms title={t('admin.overview.emptySearches')} items={s.emptySearches} />
        </View>
      )}
    </LoadGate>
  );
}

function Bars({ data }: { data: { day: string; n: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 56 }}
      accessibilityLabel={data.map((d) => `${d.day}: ${d.n}`).join(', ')}
    >
      {data.map((d) => (
        <View
          key={d.day}
          style={{ flex: 1, height: `${Math.max(4, Math.round((100 * d.n) / max))}%`, backgroundColor: colors.navy, borderRadius: 2 }}
        />
      ))}
    </View>
  );
}

function Terms({ title, items }: { title: string; items: { q: string; n: number }[] }) {
  if (items.length === 0) return null;
  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle>{title}</SectionTitle>
      <Text>{items.map((i) => `${i.q} (${i.n})`).join(' · ')}</Text>
    </View>
  );
}
