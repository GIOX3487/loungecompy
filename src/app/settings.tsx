import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Card, SectionTitle, Screen, Text } from '@/components/ui';
import { LANGUAGES, setLanguage } from '@/i18n';
import { colors, space } from '@/theme/tokens';

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  return (
    <Screen>
      <SectionTitle>{t('settings.language')}</SectionTitle>
      <Card style={{ padding: 0, gap: 0 }}>
        {LANGUAGES.map((l, i) => {
          const selected = i18n.language === l.code;
          return (
            <Pressable
              key={l.code}
              onPress={() => setLanguage(l.code)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={({ pressed }) => [
                styles.row,
                i < LANGUAGES.length - 1 && styles.divider,
                pressed && { backgroundColor: colors.bg },
              ]}
            >
              <Text variant="heading" style={{ flex: 1 }}>
                {l.label}
              </Text>
              {selected && <Ionicons name="checkmark" size={20} color={colors.navy} />}
            </Pressable>
          );
        })}
      </Card>

      <SectionTitle>{t('settings.about')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.navy} />
          <Text style={{ flex: 1 }}>{t('settings.dataPolicy')}</Text>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: space.lg, minHeight: 52 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});
