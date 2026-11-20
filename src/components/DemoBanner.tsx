import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { DEMO, exitDemo } from '@/demo/mode';
import { colors, font, space } from '@/theme/tokens';
import { Text } from './ui';

/** Fascia fissa su ogni schermata della demo: i dati mostrati sono di esempio, e si può uscire con un tocco. */
export function DemoBanner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  if (!DEMO) return null;
  return (
    <View style={[styles.bar, { paddingTop: insets.top + space.xs }]} accessibilityRole="alert">
      <Text style={styles.text}>{t('demo.banner')}</Text>
      <Pressable onPress={exitDemo} accessibilityRole="button" hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <Text style={[styles.text, styles.exit]}>{t('demo.exit')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, backgroundColor: colors.navy, paddingBottom: space.xs, paddingHorizontal: space.lg },
  text: { color: '#fff', fontFamily: font.regular, fontSize: 13 },
  exit: { textDecorationLine: 'underline' },
});
