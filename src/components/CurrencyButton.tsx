import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { CURRENCIES, type CurrencyChoice } from '@/domain/fx';
import { formatDate } from '@/i18n';
import { playSfx } from '@/lib/sound';
import { useCurrency } from '@/state/currency';
import { colors, radius, space } from '@/theme/tokens';
import { Text } from './ui';

const MENU_W = 260;

/** Nome della valuta nella lingua dell'utente (Intl), con il codice come ripiego. */
function currencyName(code: string, lng: string) {
  try {
    const n = new Intl.DisplayNames([lng], { type: 'currency' }).of(code) ?? code;
    return n.charAt(0).toLocaleUpperCase(lng) + n.slice(1);
  } catch {
    return code;
  }
}

/** Pillola «€ EUR ▾» accanto alla lingua: menu a tendina con «Valuta originale» e le valute principali. */
export function CurrencyButton() {
  const { t, i18n } = useTranslation();
  const { choice, setChoice, rates } = useCurrency();
  const { width } = useWindowDimensions();
  const anchor = useRef<{ measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const open = () =>
    anchor.current?.measureInWindow((x, y, w, h) =>
      setPos({ top: y + h + 6, left: Math.min(Math.max(space.sm, x + w - MENU_W), width - MENU_W - space.sm) }),
    );
  const pick = (c: CurrencyChoice) => {
    playSfx('tick');
    setChoice(c);
    setPos(null);
  };
  const options: CurrencyChoice[] = ['ORIG', ...CURRENCIES];

  return (
    <>
      <Pressable
        ref={anchor as never}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={t('currency.title')}
        accessibilityState={{ expanded: pos !== null }}
        style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}
      >
        <Text variant="label" style={{ letterSpacing: 1, color: colors.navy, fontSize: 13 }}>
          {choice === 'ORIG' ? t('currency.origShort') : choice}
        </Text>
        <Ionicons name="chevron-down" size={13} color={colors.textMuted} />
      </Pressable>

      <Modal visible={pos !== null} transparent animationType="fade" onRequestClose={() => setPos(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPos(null)} accessibilityRole="button" accessibilityLabel={t('community.close')} />
        {pos && (
          <View style={[styles.menu, { top: pos.top, left: pos.left }]} accessibilityRole="menu">
            <ScrollView style={{ maxHeight: 380 }}>
              {options.map((c) => {
                const selected = choice === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => pick(c)}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.goldSoft }]}
                  >
                    <Text style={{ fontSize: 15, flex: 1, color: selected ? colors.gold : colors.navy }} numberOfLines={1}>
                      {c === 'ORIG' ? t('currency.orig') : currencyName(c, i18n.language)}
                    </Text>
                    <Text variant="caption" style={{ letterSpacing: 1.5, color: selected ? colors.gold : colors.textMuted }}>
                      {c === 'ORIG' ? '' : c}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text variant="caption" style={styles.note}>
              {rates ? t('currency.note', { date: formatDate(rates.date, i18n.language) }) : t('currency.noteNoRates')}
            </Text>
          </View>
        )}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 34,
    paddingHorizontal: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  menu: {
    position: 'absolute',
    width: MENU_W,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: space.xs,
    shadowColor: '#0B2545',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 11, paddingHorizontal: space.md },
  note: { color: colors.textFaint, paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.xs, borderTopWidth: 1, borderTopColor: colors.border },
});
