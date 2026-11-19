import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import { formatMoney } from '@/domain/money';
import AsyncStorage from '@react-native-async-storage/async-storage';

import it from './locales/it.json';
import en from './locales/en.json';
import fr from './locales/fr.json';
import de from './locales/de.json';
import es from './locales/es.json';
import pl from './locales/pl.json';

export const LANGUAGES = [
  { code: 'it', label: 'Italiano' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'pl', label: 'Polski' },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]['code'];

const STORAGE_KEY = 'lc.language';
const supported = LANGUAGES.map((l) => l.code) as string[];

function deviceLanguage(): LanguageCode {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return (supported.includes(code) ? code : 'en') as LanguageCode;
}

i18n.use(initReactI18next).init({
  resources: { it: { translation: it }, en: { translation: en }, fr: { translation: fr }, de: { translation: de }, es: { translation: es }, pl: { translation: pl } },
  lng: deviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

/** Applica la lingua scelta dall'utente (se diversa da quella del dispositivo). */
export async function restoreLanguage() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved && supported.includes(saved)) await i18n.changeLanguage(saved);
  } catch {
    // storage non disponibile: resta la lingua del dispositivo
  }
}

export async function setLanguage(code: LanguageCode) {
  await i18n.changeLanguage(code);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, code);
  } catch {}
}

export function formatPrice(eur: number, lng: string) {
  return formatMoney({ amount: eur, currency: 'EUR' }, lng);
}

/** Importo nella sua valuta di origine (SEK, DKK…), mai convertito. */
export { formatMoney };

export function formatDate(iso: string, lng: string) {
  return new Intl.DateTimeFormat(lng, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

export default i18n;
