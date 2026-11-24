import { playSfx } from '@/lib/sound';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { pageFromOffset } from '@/domain/dashboard';
import { colors, space } from '@/theme/tokens';
import { Text } from './ui';

/**
 * Sezioni scorrevoli in orizzontale: si passa da una all'altra con lo swipe (touch, trackpad) oppure con i pulsanti in alto,
 * quindi funziona anche sul web con il solo mouse. Ogni pagina occupa tutta la larghezza.
 */
export function Pager({ labels, children }: { labels: string[]; children: ReactNode[] }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = pageFromOffset(e.nativeEvent.contentOffset.x, width);
    if (next !== page) setPage(next);
  };
  const go = (i: number) => {
    if (i !== page) playSfx('tick');
    setPage(i);
    ref.current?.scrollTo({ x: i * width, animated: true });
  };

  return (
    <View style={{ gap: space.lg }}>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {labels.map((label, i) => (
          <Pressable
            key={label}
            onPress={() => go(i)}
            accessibilityRole="tab"
            accessibilityState={{ selected: page === i }}
            style={[styles.tab, page === i && styles.tabOn]}
          >
            <Text variant="label" numberOfLines={1} style={{ color: page === i ? colors.navy : colors.textMuted }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View onLayout={onLayout}>
        <ScrollView
          ref={ref}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
          keyboardShouldPersistTaps="handled"
        >
          {children.map((child, i) => (
            <View key={labels[i]} style={{ width: width || '100%', alignSelf: 'flex-start' }} accessibilityElementsHidden={page !== i} importantForAccessibility={page === i ? 'auto' : 'no-hide-descendants'}>
              {child}
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: colors.gold },
});
