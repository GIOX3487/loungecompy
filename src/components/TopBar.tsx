import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, contentMaxWidth, space } from '@/theme/tokens';
import { CurrencyButton } from './CurrencyButton';
import { LanguageButton } from './LanguageButton';
import { Text } from './ui';

/** Barra superiore delle schermate interne: "‹ etichetta" a sinistra, lingua a destra (e altro se serve). */
export function TopBar({ backLabel, right }: { backLabel: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.bar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          hitSlop={8}
          style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="chevron-back" size={22} color={colors.navy} />
          <Text style={{ color: colors.navy, fontSize: 15 }}>{backLabel}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          {right}
          <CurrencyButton />
          <LanguageButton />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.bg, paddingHorizontal: space.xl },
  bar: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -6 },
});
