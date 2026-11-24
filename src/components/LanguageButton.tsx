import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { playSfx, useSoundEnabled } from '@/lib/sound';
import { isFormal, LANGUAGES, setFormal, setLanguage, supportsFormality } from '@/i18n';
import { colors, radius, space } from '@/theme/tokens';
import { Sheet, Text, Toggle } from './ui';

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
                  playSfx('tick');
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
        {supportsFormality(i18n.language) && (
          <View style={{ marginTop: space.lg }}>
            <Text variant="label" muted>
              {t('language.formality')}
            </Text>
            <View style={styles.formality} accessibilityRole="radiogroup">
              {([false, true] as const).map((formal) => {
                const selected = isFormal(i18n.language) === formal;
                const label = t(formal ? 'language.formal' : 'language.informal');
                return (
                  <Pressable
                    key={String(formal)}
                    onPress={() => setFormal(i18n.language, formal)}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: selected }}
                    style={({ pressed }) => [styles.formalChoice, selected && { borderColor: colors.gold }, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={{ fontSize: 15, color: selected ? colors.gold : colors.navy }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        <SoundRow />
      </Sheet>
    </>
  );
}

/** Suoni dell'interfaccia: acceso/spento, salvato sul dispositivo. */
function SoundRow() {
  const { t } = useTranslation();
  const [on, setOn] = useSoundEnabled();
  return (
    <Pressable
      onPress={() => setOn(!on)}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={t('sound.label')}
      style={({ pressed }) => [styles.soundRow, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15 }}>{t('sound.label')}</Text>
        <Text variant="caption" muted>
          {t('sound.hint')}
        </Text>
      </View>
      <Toggle on={on} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  soundRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xl, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: colors.border },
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
  formality: { flexDirection: 'row', gap: 8, marginTop: space.sm },
  formalChoice: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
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
