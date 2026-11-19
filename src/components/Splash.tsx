import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme/tokens';
import { Wordmark } from './Logo';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const L_PATH = 'M70 22 L70 104 C70 116 61 120 55 115 C49 110 55 101 70 104 L104 104';
const C_PATH = 'M178 52 C 162 30, 120 34, 118 70 C 116 104, 158 112, 178 92';
const DASH = 420;

/**
 * Splash d'avvio: la L (navy) e poi la C (oro) si disegnano a tratto continuo, compare il marchio, poi sfuma.
 * Si salta con un tocco. Dura ~2,6 s e viene mostrata una sola volta per avvio.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const [l] = useState(() => new Animated.Value(DASH));
  const [c] = useState(() => new Animated.Value(DASH));
  const [word] = useState(() => new Animated.Value(0));
  const [out] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(l, { toValue: 0, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.sequence([
          Animated.delay(600),
          Animated.timing(c, { toValue: 0, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        ]),
        Animated.sequence([Animated.delay(1700), Animated.timing(word, { toValue: 1, duration: 700, useNativeDriver: true })]),
      ]),
      Animated.delay(300),
      Animated.timing(out, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => finished && onDone());
    return () => anim.stop();
  }, [l, c, word, out, onDone]);

  return (
    <Animated.View style={[styles.root, { opacity: out }]} pointerEvents="auto">
      <Pressable style={styles.center} onPress={onDone} accessibilityRole="button" accessibilityLabel="LoungeCompy">
        <Svg width={220} height={140} viewBox="0 0 240 160" style={{ overflow: 'visible' }}>
          <AnimatedPath
            d={L_PATH}
            fill="none"
            stroke={colors.navy}
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeDasharray={DASH}
            strokeDashoffset={l}
          />
          <AnimatedPath
            d={C_PATH}
            fill="none"
            stroke={colors.gold}
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeDasharray={DASH}
            strokeDashoffset={c}
          />
        </Svg>
        <Animated.View style={{ opacity: word, marginTop: 4 }}>
          <Wordmark size={30} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#FFFFFF', zIndex: 50 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
