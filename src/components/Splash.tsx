import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text as RNText, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, contentMaxWidth, font, space } from '@/theme/tokens';
import { L_LEN, MARK_VIEWBOX } from './brandGeometry';
import { playSfx } from '@/lib/sound';
import { LCMark } from './LCMark';

/** Altezza del monogramma nella barra in alto della home: il punto d'arrivo dell'animazione. */
export const HEADER_MARK_H = 34;
const BIG_H = 150;

/**
 * Ingresso (~1,9 s): la L si disegna, l'aereo traccia la C lasciando la rotta tratteggiata, compare «LoungeCompy»;
 * poi la scritta sfuma e il monogramma vola dal centro all'angolo in alto a sinistra, dove sta nella home. Si salta con un tocco.
 *
 * Le animazioni usano `Animated.Value` solo come orologio e copiano il valore nello stato (niente componenti
 * `Animated.*`, che su web aggiungono `collapsable={false}` al DOM e fanno scattare un avviso di React).
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [l, setL] = useState(0);
  const [c, setC] = useState(0);
  const [word, setWord] = useState(0);
  const [move, setMove] = useState(0);

  useEffect(() => {
    const vals = [new Animated.Value(0), new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)];
    const setters = [setL, setC, setWord, setMove];
    vals.forEach((v, i) => v.addListener(({ value }) => setters[i](value)));
    const [lv, cv, wv, mv] = vals;
    const t = (v: Animated.Value, to: number, duration: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(v, { toValue: to, duration, easing, useNativeDriver: false });

    const anim = Animated.sequence([
      Animated.parallel([
        t(lv, 1, 520),
        Animated.sequence([Animated.delay(280), t(cv, 1, 680, Easing.inOut(Easing.quad))]),
        Animated.sequence([Animated.delay(760), t(wv, 1, 280)]),
      ]),
      Animated.delay(260),
      Animated.parallel([t(wv, 0, 200), t(mv, 1, 520, Easing.inOut(Easing.cubic))]),
    ]);
    const sfx = setTimeout(() => playSfx('whoosh'), 1300);
    anim.start(({ finished }) => finished && onDone());
    return () => {
      anim.stop();
      clearTimeout(sfx);
      vals.forEach((v) => v.removeAllListeners());
    };
  }, [onDone]);

  // geometria: dal centro schermo al posto del monogramma nella barra della home
  const bigW = (BIG_H * MARK_VIEWBOX.w) / MARK_VIEWBOX.h;
  const innerW = Math.min(width - space.xl * 2, contentMaxWidth);
  const endX = (width - innerW) / 2 + (HEADER_MARK_H * MARK_VIEWBOX.w) / MARK_VIEWBOX.h / 2;
  const endY = insets.top + space.sm + 22;
  const startX = width / 2;
  const startY = height / 2 - 24;
  const cx = startX + (endX - startX) * move;
  const cy = startY + (endY - startY) * move;
  const scale = 1 + (HEADER_MARK_H / BIG_H - 1) * move;
  const bgOpacity = move < 0.75 ? 1 : 1 - (move - 0.75) / 0.25;

  return (
    <View style={styles.root} pointerEvents={move > 0.6 ? 'none' : 'auto'}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: bgOpacity }]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onDone} accessibilityRole="button" accessibilityLabel="LoungeCompy" />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: cx - bigW / 2,
          top: cy - BIG_H / 2,
          width: bigW,
          height: BIG_H,
          transform: [{ scale }],
        }}
      >
        <LCMark height={BIG_H} stroke={5} lProgress={l} cProgress={c} lLen={L_LEN} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: startY + BIG_H / 2 + 6, alignItems: 'center', opacity: word }}>
        <RNText style={{ fontFamily: font.medium, fontSize: 32, color: colors.navy, letterSpacing: 0.6 }}>
          Lounge<RNText style={{ fontFamily: font.regular, fontStyle: 'italic', color: colors.gold }}>Compy</RNText>
        </RNText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 50 },
});
