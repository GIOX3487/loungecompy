import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, setLanguage } from '@/i18n';
import { colors, radius, space } from '@/theme/tokens';
import { Sheet, Text } from './ui';

/** Pillola con il codice lingua (es. "IT"); al tocco apre il pannello di scelta lingua. */
export function LanguageButton() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('language.title')}
        style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name="globe-outline" size={16} color={colors.gold} />
        <Text variant="label" style={{ letterSpacing: 1, color: colors.navy, fontSize: 13 }}>
          {i18n.language.slice(0, 2).toUpperCase()}
        </Text>
      </Pressable>

      <Sheet visible={open} onClose={() => setOpen(false)}>
        <Text variant="title" accessibilityRole="header">
          {t('language.title')}
        </Text>
        <View style={{ marginTop: space.md }}>
          {LANGUAGES.map((l) => {
            const selected = i18n.language === l.code;
            return (
              <Pressable
                key={l.code}
                onPress={() => {
                  setLanguage(l.code);
                  setOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}
              >
                <Text style={{ fontSize: 17, color: selected ? colors.gold : colors.navy }}>{l.label}</Text>
                <Text variant="caption" style={{ letterSpacing: 2, color: selected ? colors.gold : colors.textMuted }}>
                  {l.code.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
