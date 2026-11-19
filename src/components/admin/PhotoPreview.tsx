import { Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui';
import { photoUrl } from '@/data/admin';
import { colors, radius } from '@/theme/tokens';

/** Anteprima dal bucket pubblico; un percorso non sicuro non genera nessun indirizzo. */
export function PhotoPreview({ path }: { path: string }) {
  const { t } = useTranslation();
  const uri = photoUrl(path);
  if (!uri) {
    return (
      <Text variant="caption" muted>
        {t('admin.photos.unavailable')}
      </Text>
    );
  }
  return (
    <View style={{ backgroundColor: colors.border, borderRadius: radius.md, overflow: 'hidden' }}>
      <Image source={{ uri }} style={{ width: '100%', aspectRatio: 4 / 3 }} resizeMode="contain" accessibilityIgnoresInvertColors />
    </View>
  );
}
