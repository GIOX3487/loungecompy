import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import { applyFormality, FORMAL_LANGS, parseFormality, resolveFormal, supportsFormality, type Bundle } from '@/domain/formality';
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

const SOURCES: Record<LanguageCode, Bundle> = { it, en, fr, de, es, pl } as Record<LanguageCode, Bundle>;
const FORMALITY_KEY = 'lc.formality.v1';
/** Scelte dell'utente (solo locale) per lingua; senza scelta vale il predefinito (francese formale). */
let formality: Record<string, boolean> = {};

/** Bundle della lingua con la forma di cortesia in vigore (vedi `src/domain/formality.ts`). */
const bundleFor = (code: LanguageCode): Bundle => applyFormality(SOURCES[code], resolveFormal(code, formality));
const resource = (code: LanguageCode) => ({ translation: bundleFor(code) });

i18n.use(initReactI18next).init({
  resources: { it: resource('it'), en: resource('en'), fr: resource('fr'), de: resource('de'), es: resource('es'), pl: resource('pl') },
  lng: deviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

/** Ricarica i bundle con la forma di cortesia in vigore e fa ridisegnare l'interfaccia. */
async function refreshFormality() {
  for (const code of FORMAL_LANGS) i18n.addResourceBundle(code, 'translation', bundleFor(code), true, true);
  await i18n.changeLanguage(i18n.language);
}

/** true se per questa lingua è in vigore la forma formale (sempre false per inglese e polacco). */
export function isFormal(lng: string): boolean {
  return resolveFormal(lng, formality);
}

export { supportsFormality };

/** Sceglie Tu/Lei per una lingua (solo it/es/de/fr); la scelta resta su questo dispositivo. */
export async function setFormal(lng: string, formal: boolean) {
  if (!supportsFormality(lng)) return;
  formality = { ...formality, [lng]: formal };
  try {
    await AsyncStorage.setItem(FORMALITY_KEY, JSON.stringify(formality));
  } catch {}
  await refreshFormality();
}

/** Applica la lingua scelta dall'utente (se diversa da quella del dispositivo) e la forma di cortesia salvata. */
export async function restoreLanguage() {
  try {
    formality = parseFormality(await AsyncStorage.getItem(FORMALITY_KEY));
    await refreshFormality();
  } catch {
    // storage non disponibile: restano i predefiniti
  }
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
