import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { convertMoney, isCurrencyChoice, parseRates, type CurrencyChoice, type Rates } from '@/domain/fx';
import { formatMoney, type Money } from '@/domain/money';

/**
 * Valuta di visualizzazione scelta dall'utente (salvata sul dispositivo) e tassi di riferimento BCE,
 * letti da Frankfurter (gratuito, senza chiave) al massimo una volta al giorno. Senza tassi i prezzi restano nella valuta originale.
 */
const CHOICE_KEY = 'lc.currency.v1';
const RATES_KEY = 'lc.fxRates.v1';
const RATES_URL = 'https://api.frankfurter.app/latest?from=EUR';

interface CurrencyCtx {
  choice: CurrencyChoice;
  setChoice: (c: CurrencyChoice) => void;
  rates: Rates | null;
}

const Ctx = createContext<CurrencyCtx>({ choice: 'ORIG', setChoice: () => {}, rates: null });

const today = () => new Date().toISOString().slice(0, 10);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<CurrencyChoice>('ORIG');
  const [rates, setRates] = useState<Rates | null>(null);
  const [fetchedOn, setFetchedOn] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const saved = await AsyncStorage.getItem(CHOICE_KEY);
        if (isCurrencyChoice(saved)) setChoiceState(saved);
        const cached = JSON.parse((await AsyncStorage.getItem(RATES_KEY)) ?? 'null') as { fetchedOn?: string; rates?: unknown } | null;
        const r = parseRates(cached?.rates);
        if (r) {
          setRates(r);
          setFetchedOn(cached?.fetchedOn ?? null);
        }
      } catch {
        // storage non disponibile: valuta originale, nessun tasso in cache
      }
    })();
  }, []);

  // tassi aggiornati solo se serve convertire e la cache non è di oggi
  useEffect(() => {
    if (choice === 'ORIG' || fetchedOn === today()) return;
    let alive = true;
    fetch(RATES_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const r = parseRates(json);
        if (!alive || !r) return;
        setRates(r);
        setFetchedOn(today());
        AsyncStorage.setItem(RATES_KEY, JSON.stringify({ fetchedOn: today(), rates: r })).catch(() => {});
      })
      .catch(() => {
        // rete assente: restano i tassi in cache, o la valuta originale
      });
    return () => {
      alive = false;
    };
  }, [choice, fetchedOn]);

  const setChoice = useCallback((c: CurrencyChoice) => {
    setChoiceState(c);
    AsyncStorage.setItem(CHOICE_KEY, c).catch(() => {});
  }, []);

  const value = useMemo(() => ({ choice, setChoice, rates }), [choice, setChoice, rates]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCurrency = () => useContext(Ctx);

/**
 * Formattatore di prezzi: se l'utente ha scelto una valuta e ci sono i tassi, «≈ 43 € (495 NOK)»;
 * altrimenti l'importo nella valuta della fonte, come sempre.
 */
export function useMoney() {
  const { i18n } = useTranslation();
  const { choice, rates } = useCurrency();
  return useCallback(
    (m: Money) => {
      const original = formatMoney(m, i18n.language);
      const converted = convertMoney(m, choice, rates);
      return converted ? `${formatMoney(converted, i18n.language)} (${original})` : original;
    },
    [i18n.language, choice, rates],
  );
}
