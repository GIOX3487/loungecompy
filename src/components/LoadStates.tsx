import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, space } from '@/theme/tokens';
import { Text } from './ui';

/** Indicatore di caricamento con etichetta per gli screen reader. */
export function Loading() {
  const { t } = useTranslation();
  return <ActivityIndicator color={colors.navy} accessibilityLabel={t('community.loading')} />;
}

/** Errore di caricamento con «Riprova». */
export function RetryLine({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.retry}>
      <Text muted accessibilityRole="alert" style={{ flex: 1 }}>
        {t('community.loadError')}
      </Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryBtn}>
        <Text style={{ color: colors.gold, textDecorationLine: 'underline' }}>{t('community.retry')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  retry: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  retryBtn: { minHeight: 44, justifyContent: 'center' },
});
