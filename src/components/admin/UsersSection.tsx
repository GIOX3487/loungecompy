import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { adminUsers } from '@/data/admin';
import { colors, space } from '@/theme/tokens';
import { LoadGate, formatDate } from './common';

export function UsersSection() {
  const { t, i18n } = useTranslation();
  const { status, data, loaded, reload } = useLoader(() => adminUsers(50), 'users');
  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      <View>
        {data?.length === 0 && <Text muted>{t('admin.empty')}</Text>}
        {data?.map((u) => (
          <Card flat key={u.id}>
            <Text>
              {u.name ?? ''}
              {u.isAdmin ? <Text variant="caption" style={{ color: colors.gold }}>{`  ${t('admin.users.adminBadge')}`}</Text> : null}
            </Text>
            <Text variant="caption" muted>
              {u.email} · {formatDate(u.createdAt, i18n.language)}
            </Text>
            <Text variant="caption" muted style={{ marginTop: space.xs }}>
              {t('admin.users.counts', { checkins: u.checkins, ratings: u.ratings })}
            </Text>
          </Card>
        ))}
      </View>
    </LoadGate>
  );
}
