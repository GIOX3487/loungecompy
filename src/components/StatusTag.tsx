import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Lounge } from '@/domain/types';
import { colors, radius } from '@/theme/tokens';
import { Text } from './ui';

/** «Chiusa» / «Chiusa temporaneamente»: nulla se la lounge è aperta. Il testo basta da solo (non solo il colore). */
export function StatusTag({ status }: { status: Lounge['status'] }) {
  const { t } = useTranslation();
  if (status === 'active') return null;
  return (
    <View style={styles.tag}>
      <Text variant="caption" style={{ color: colors.access.none.fg }}>
        {t(`lounge.status.${status}`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.access.none.fg,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: 10,
  },
});
