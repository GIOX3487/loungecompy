import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Platform,
  Text,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors, font } from "@/theme/tokens";

/**
 * Movimento dell'interfaccia: entrate morbide (dissolvenza + leggera salita), comparsa a cascata delle liste,
 * pressione «fisica» delle card e il tabellone a palette dell'aeroporto. Su web con animazioni CSS
 * (react-native-web le compila solo dentro StyleSheet.create); su iOS/Android le transizioni di schermata
 * le fa lo Stack nativo. Chi ha chiesto meno movimento al sistema non vede animazioni.
 */
const isWeb = Platform.OS === "web";
const reduced =
  isWeb &&
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
const animate = isWeb && !reduced;

const anim = StyleSheet.create({
  enter: {
    // @ts-expect-error proprietà solo react-native-web
    animationKeyframes: [
      {
        "0%": { opacity: 0, transform: "translateY(10px)" },
        "100%": { opacity: 1, transform: "translateY(0px)" },
      },
    ],
    animationDuration: "420ms",
    animationTimingFunction: "cubic-bezier(0.2, 0.7, 0.2, 1)",
    animationFillMode: "both",
  },
  flap: {
    // @ts-expect-error proprietà solo react-native-web
    animationKeyframes: [
      {
        "0%": { transform: "perspective(120px) rotateX(-90deg)" },
        "60%": { transform: "perspective(120px) rotateX(12deg)" },
        "100%": { transform: "perspective(120px) rotateX(0deg)" },
      },
    ],
    animationDuration: "380ms",
    animationTimingFunction: "cubic-bezier(0.3, 0.6, 0.3, 1)",
    animationFillMode: "both",
  },
});

/** Stile d'entrata, con ritardo opzionale (ms) per le cascate. */
export function enterStyle(delay = 0): StyleProp<ViewStyle> {
  if (!animate) return null;
  return [
    anim.enter,
    delay ? ({ animationDelay: `${delay}ms` } as ViewStyle) : null,
  ];
}

/** Contenitore che entra con dissolvenza; `index` scala il ritardo per le liste (max ~0,4 s). */
export function Reveal({
  children,
  index = 0,
  style,
}: {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[style, enterStyle(Math.min(index, 8) * 45)]}>{children}</View>
  );
}

/** Pressione delle card: leggero affondo, con transizione su web. */
export function pressFx(pressed: boolean): ViewStyle {
  return {
    ...(isWeb
      ? ({
          transitionProperty: "transform, background-color, box-shadow",
          transitionDuration: "160ms",
        } as ViewStyle)
      : null),
    transform: [{ scale: pressed ? 0.985 : 1 }],
  };
}

/**
 * Tabellone a palette: codici IATA che si alternano come sulle partenze, una lettera per volta.
 * `codes` gira ogni `every` ms; si ferma se il componente non è visibile.
 */
export function SplitFlap({
  codes,
  every = 2600,
}: {
  codes: string[];
  every?: number;
}) {
  const [i, setI] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (codes.length < 2) return;
    timer.current = setInterval(
      () => setI((x) => (x + 1) % codes.length),
      every,
    );
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [codes.length, every]);
  const code = (codes[i] ?? "").padEnd(3, " ").slice(0, 3);
  return (
    <View style={styles.board} accessibilityLabel={code.trim()}>
      {code.split("").map((ch, k) => (
        <View
          key={`${i}-${k}`}
          style={[
            styles.tile,
            animate
              ? [anim.flap, { animationDelay: `${k * 70}ms` } as ViewStyle]
              : null,
          ]}
        >
          <Text style={styles.char}>{ch}</Text>
          <View style={styles.hinge} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: "row", gap: 3 },
  tile: {
    width: 26,
    height: 34,
    borderRadius: 4,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  char: {
    fontFamily: font.medium,
    fontSize: 19,
    color: colors.gold,
    letterSpacing: 0,
  },
  hinge: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    height: 1,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
});
