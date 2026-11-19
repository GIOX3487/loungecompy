import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme/tokens';
import { Wordmark } from './Logo';

const L_PATH = 'M70 22 L70 104 C70 116 61 120 55 115 C49 110 55 101 70 104 L104 104';
const C_PATH = 'M178 52 C 162 30, 120 34, 118 70 C 116 104, 158 112, 178 92';
const DASH = 420;

/**
 * Splash d'avvio: la L (navy) e poi la C (oro) si disegnano a tratto continuo, compare il marchio, poi sfuma.
 * Si salta con un tocco. Dura ~2,6 s e viene mostrata una sola volta per avvio.
 *
 * Le animazioni usano `Animated.Value` solo come "orologio" e ne copiano il valore nello stato: così non si usano
 * componenti `Animated.*`, che su web aggiungono `collapsable={false}` al DOM e fanno scattare un avviso di React.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const [lOffset, setLOffset] = useState(DASH);
  const [cOffset, setCOffset] = useState(DASH);
  const [wordOpacity, setWordOpacity] = useState(0);
  const [outOpacity, setOutOpacity] = useState(1);

  useEffect(() => {
    const l = new Animated.Value(DASH);
    const c = new Animated.Value(DASH);
    const word = new Animated.Value(0);
    const out = new Animated.Value(1);
    const subs = [
      () => l.removeAllListeners(),
      () => c.removeAllListeners(),
      () => word.removeAllListeners(),
      () => out.removeAllListeners(),
    ];
    l.addListener(({ value }) => setLOffset(value));
    c.addListener(({ value }) => setCOffset(value));
    word.addListener(({ value }) => setWordOpacity(value));
    out.addListener(({ value }) => setOutOpacity(value));

    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(l, { toValue: 0, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.sequence([
          Animated.delay(600),
          Animated.timing(c, { toValue: 0, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        ]),
        Animated.sequence([Animated.delay(1700), Animated.timing(word, { toValue: 1, duration: 700, useNativeDriver: false })]),
      ]),
      Animated.delay(300),
      Animated.timing(out, { toValue: 0, duration: 600, useNativeDriver: false }),
    ]);
    anim.start(({ finished }) => finished && onDone());
    return () => {
      anim.stop();
      subs.forEach((s) => s());
    };
  }, [onDone]);

  return (
    <View style={[styles.root, { opacity: outOpacity }]} pointerEvents="auto">
      <Pressable style={styles.center} onPress={onDone} accessibilityRole="button" accessibilityLabel="LoungeCompy">
        <Svg width={220} height={140} viewBox="0 0 240 160" style={{ overflow: 'visible' }}>
          <Path
            d={L_PATH}
            fill="none"
            stroke={colors.navy}
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeDasharray={DASH}
            strokeDashoffset={lOffset}
          />
          <Path
            d={C_PATH}
            fill="none"
            stroke={colors.gold}
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeDasharray={DASH}
            strokeDashoffset={cOffset}
          />
        </Svg>
        <View style={{ opacity: wordOpacity, marginTop: 4 }}>
          <Wordmark size={30} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#FFFFFF', zIndex: 50 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
