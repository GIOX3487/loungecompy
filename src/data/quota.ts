/**
 * Ingressi verificati dell'anno per circuito, da `my_year_visits()` (SOLO lettura, solo utenti collegati).
 * Il client può essere assente e la funzione mancante: in ogni caso si lancia un codice fisso (mai testi del server)
 * e l'app continua col solo contatore manuale. Nessun dato del wallet viene inviato: la chiamata non ha parametri.
 */
import { DEMO_YEAR_VISITS } from '@/demo/fixtures';
import { DEMO } from '@/demo/mode';
import { supabase } from '@/lib/supabase';
import { mapVisitsError, mapYearVisits, type YearVisits } from '@/domain/yearVisits';

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; promise: Promise<YearVisits> }>();

/** Una sola chiamata per utente ogni minuto, condivisa tra le schermate. Errori: 'network' | 'notAvailable' | 'generic'. */
export function getMyYearVisits(userId: string): Promise<YearVisits> {
  if (DEMO) return Promise.resolve({ ...DEMO_YEAR_VISITS });
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.promise;
  const client = supabase;
  const promise = (async () => {
    if (!client) throw new Error('notAvailable');
    try {
      const { data, error } = await client.rpc('my_year_visits');
      if (error) throw error;
      return mapYearVisits(data);
    } catch (e) {
      throw new Error(e instanceof Error && e.message === 'notAvailable' ? 'notAvailable' : mapVisitsError(e));
    }
  })();
  cache.set(userId, { at: Date.now(), promise });
  promise.catch(() => cache.delete(userId));
  return promise;
}

export function clearYearVisitsCache() {
  cache.clear();
}
