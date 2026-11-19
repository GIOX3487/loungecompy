import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { adminLog } from '@/data/admin';
import { LoadGate, formatDate } from './common';

export function LogSection() {
  const { t, i18n } = useTranslation();
  const { status, data, loaded, reload } = useLoader(() => adminLog(50), 'log');
  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      <View>
        {data?.length === 0 && <Text muted>{t('admin.log.empty')}</Text>}
        {data?.map((x, i) => (
          <Card flat key={`${x.createdAt}-${i}`}>
            <Text>{t(`admin.log.action.${x.action}`, { defaultValue: x.action })}</Text>
            <Text variant="caption" muted>
              {[formatDate(x.createdAt, i18n.language), x.admin, x.targetRef?.slice(0, 40)].filter(Boolean).join(' · ')}
            </Text>
          </Card>
        ))}
      </View>
    </LoadGate>
  );
}
