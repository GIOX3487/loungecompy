import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { legalUrl, type LegalKind } from '@/lib/legalLinks';
import { colors, space } from '@/theme/tokens';
import { Text } from './ui';

const KINDS: LegalKind[] = ['privacy', 'terms'];

function open(kind: LegalKind, lng: string) {
  // Su web react-native-web apre in una nuova scheda (target _blank).
  Linking.openURL(legalUrl(kind, lng)).catch(() => {});
}

/** Collegamenti «Privacy» e «Termini» (si aprono sul sito). */
export function LegalLinks() {
  const { t, i18n } = useTranslation();
  const link = (kind: LegalKind) => (
    <Text
      key={kind}
      variant="caption"
      accessibilityRole="link"
      onPress={() => open(kind, i18n.language)}
      style={{ color: colors.navy, textDecorationLine: 'underline' }}
    >
      {t(`legal.${kind}`)}
    </Text>
  );
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: space.lg }}>{KINDS.map(link)}</View>
    </View>
  );
}
