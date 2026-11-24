import { enterStyle } from './motion';
import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, contentMaxWidth, font, radius, space, type } from '@/theme/tokens';

type Variant = keyof typeof type;

export function Text({ variant = 'body', muted, style, ...rest }: TextProps & { variant?: Variant; muted?: boolean }) {
  return <RNText {...rest} style={[type[variant], { color: muted ? colors.textMuted : colors.text }, style]} />;
}

/** Contenitore pagina: colonna centrata a larghezza massima (mobile e web). */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const inner = <View style={[styles.column, enterStyle()]}>{children}</View>;
  return scroll ? (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      {inner}
    </ScrollView>
  ) : (
    <View style={[styles.screen, styles.scrollContent]}>{inner}</View>
  );
}

/** `flat`: riga senza riquadro, separata da una linea sottile (elenchi). Default: riquadro con bordo sottile. */
export function Card({ children, style, flat }: { children: ReactNode; style?: StyleProp<ViewStyle>; flat?: boolean }) {
  return <View style={[flat ? styles.cardFlat : styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <Text variant="overline" muted style={styles.sectionTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Button({
  label,
  kind = 'primary',
  icon,
  ...rest
}: PressableProps & { label: string; kind?: 'primary' | 'secondary' | 'ghost' | 'destructive'; icon?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && styles.buttonPrimary,
        kind === 'secondary' && styles.buttonSecondary,
        kind === 'ghost' && styles.buttonGhost,
        kind === 'destructive' && styles.buttonDestructive,
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
        rest.disabled && { opacity: 0.5 },
      ]}
    >
      {icon}
      <Text
        variant="heading"
        style={{
          color: kind === 'primary' ? colors.textOnNavy : kind === 'destructive' ? colors.access.none.fg : colors.navy,
          fontSize: 16,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Campo di testo "a linea": solo bordo inferiore, come nel prototipo. */
export function Field(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.textFaint}
      autoCorrect={false}
      {...props}
      style={[styles.field, props.style]}
    />
  );
}

/** Interruttore oro (wallet). Solo visivo: l'azione sta nella riga che lo contiene. */
export function Toggle({ on }: { on: boolean }) {
  return (
    <View style={[styles.tog, on && styles.togOn]}>
      <View style={[styles.knob, on && styles.knobOn]} />
    </View>
  );
}

/** Pannello che sale dal basso, con velo scuro; si chiude toccando il velo. */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('community.close')} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.grab} />
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.xxxl },
  column: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', gap: space.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  cardFlat: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: space.lg,
    gap: space.sm,
  },
  sectionTitle: { marginTop: space.lg, marginBottom: -space.sm },
  button: {
    minHeight: 50,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonPrimary: { backgroundColor: colors.navy },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.navy, borderRadius: radius.lg },
  buttonGhost: { backgroundColor: 'transparent' },
  buttonDestructive: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.access.none.fg, borderRadius: radius.lg },
  field: {
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: colors.navy,
    paddingHorizontal: 0,
    fontFamily: font.light,
    fontSize: 19, // ≥16 evita lo zoom automatico su iOS Safari
    color: colors.text,
  },
  tog: {
    width: 44,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    flexShrink: 0,
  },
  togOn: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  knob: { position: 'absolute', left: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: '#C5CBD4' },
  knobOn: { left: 21, backgroundColor: colors.gold },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  sheet: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: contentMaxWidth,
    maxHeight: '86%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: space.xl,
    paddingTop: 10,
  },
  grab: { width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.md },
});
