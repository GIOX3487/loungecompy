import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { LoungeMedia } from '@/domain/types';
import { colors, radius, space } from '@/theme/tokens';
import { Text } from './ui';

/** Testo ufficiale nella lingua dell'utente se il gestore l'ha dato, altrimenti in inglese, altrimenti il primo disponibile. */
export function pickDescription(desc: Record<string, string>, lang: string): { text: string; lang: string } | null {
  const base = lang.slice(0, 2);
  const key = desc[base] ? base : desc.en ? 'en' : Object.keys(desc)[0];
  return key ? { text: desc[key], lang: key } : null;
}

const src = (path: string) => ({ uri: `/${path}` });

/** Foto e descrizione fornite dal gestore della lounge, con il credito e la fonte. */
export function OperatorMedia({ media, name }: { media: LoungeMedia; name: string }) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState<number | null>(null);
  const desc = pickDescription(media.description, i18n.language);
  const w = Math.min(width - space.lg * 2, 640) * 0.82;

  return (
    <View style={{ gap: space.sm, marginTop: space.lg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {media.photos.map((p, i) => (
          <Pressable key={p} onPress={() => setOpen(i)} accessibilityRole="imagebutton" accessibilityLabel={t('lounge.media.alt', { name, n: i + 1 })}>
            <Image source={src(p)} style={{ width: w, height: w * 0.66, borderRadius: radius.md, backgroundColor: colors.surface }} resizeMode="cover" accessibilityIgnoresInvertColors />
          </Pressable>
        ))}
      </ScrollView>
      <Text variant="caption" style={{ color: colors.textFaint }}>
        {t('lounge.media.credit', { credit: media.credit })}
      </Text>
      {desc && (
        <View style={styles.desc}>
          <Text variant="overline" style={{ color: colors.gold }}>
            {t('lounge.media.title')}
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 22 }}>{desc.text}</Text>
          {desc.lang !== i18n.language.slice(0, 2) && (
            <Text variant="caption" muted>
              {t('lounge.media.original', { lang: desc.lang.toUpperCase() })}
            </Text>
          )}
        </View>
      )}
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={styles.back} onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel={t('community.close')}>
          {open !== null && <Image source={src(media.photos[open])} style={styles.big} resizeMode="contain" accessibilityLabel={t('lounge.media.alt', { name, n: open + 1 })} />}
          <Ionicons name="close" size={28} color="#fff" style={{ position: 'absolute', top: 24, right: 24 }} />
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  desc: { gap: space.xs, paddingTop: space.sm },
  back: { flex: 1, backgroundColor: 'rgba(11,37,69,0.94)', alignItems: 'center', justifyContent: 'center' },
  big: { width: '94%', height: '80%' },
});
