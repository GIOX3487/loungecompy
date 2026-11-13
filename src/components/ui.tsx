import type { ReactNode } from 'react';
import {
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
import { colors, contentMaxWidth, radius, space, type } from '@/theme/tokens';

type Variant = keyof typeof type;

export function Text({ variant = 'body', muted, style, ...rest }: TextProps & { variant?: Variant; muted?: boolean }) {
  return <RNText {...rest} style={[type[variant], { color: muted ? colors.textMuted : colors.text }, style]} />;
}

/** Contenitore pagina: colonna centrata a larghezza massima (mobile e web). */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const inner = <View style={styles.column}>{children}</View>;
  return scroll ? (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      {inner}
    </ScrollView>
  ) : (
    <View style={[styles.screen, styles.scrollContent]}>{inner}</View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <Text variant="label" muted style={styles.sectionTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Button({
  label,
  kind = 'primary',
  icon,
  ...rest
}: PressableProps & { label: string; kind?: 'primary' | 'secondary' | 'ghost'; icon?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && styles.buttonPrimary,
        kind === 'secondary' && styles.buttonSecondary,
        kind === 'ghost' && styles.buttonGhost,
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
        rest.disabled && { opacity: 0.5 },
      ]}
    >
      {icon}
      <Text
        variant="heading"
        style={{ color: kind === 'primary' ? colors.textOnNavy : colors.navy, fontSize: 15 }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.8 }]}
    >
      <Text variant="label" style={{ color: selected ? colors.textOnNavy : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      autoCorrect={false}
      {...props}
      style={[styles.field, props.style]}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.xxxl },
  column: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', gap: space.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  sectionTitle: { textTransform: 'uppercase', letterSpacing: 0.8, marginTop: space.sm },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonPrimary: { backgroundColor: colors.navy },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  buttonGhost: { backgroundColor: 'transparent' },
  chip: {
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.navy, borderColor: colors.navy },
  field: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space.lg,
    fontFamily: type.body.fontFamily,
    fontSize: 16, // ≥16 evita lo zoom automatico su iOS Safari
    color: colors.text,
  },
});
