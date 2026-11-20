/**
 * Modalità demo: l'app mostra dati di esempio (voti, foto, visite, wallet) per far vedere il prodotto a pieno uso.
 * Si attiva solo sul web con `?demo=1` e resta attiva finché la scheda è aperta. In demo non si legge né si scrive
 * nulla di personale sul server e una fascia fissa dice che i dati non sono reali.
 */
const FLAG = 'lc.demo';

function detect(): boolean {
  try {
    const loc = (globalThis as { location?: { search?: string } }).location;
    const store = (globalThis as { sessionStorage?: Storage }).sessionStorage;
    if (!loc || !store) return false; // app nativa o test: mai demo
    const asked = new URLSearchParams(loc.search ?? '').get('demo');
    if (asked === '1') store.setItem(FLAG, '1');
    if (asked === '0') store.removeItem(FLAG);
    return store.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

/** Deciso una volta all'avvio: per entrare o uscire la pagina si ricarica. */
export const DEMO: boolean = detect();

export function exitDemo(): void {
  try {
    (globalThis as { sessionStorage?: Storage }).sessionStorage?.removeItem(FLAG);
    const loc = (globalThis as { location?: { assign?: (u: string) => void } }).location;
    loc?.assign?.('/');
  } catch {
    // senza finestra non c'è niente da ricaricare
  }
}

/** Le scritture (voti, check-in, foto, preferiti sul server) in demo non partono mai. */
export function demoBlocksWrite(): void {
  if (DEMO) throw new Error('notAvailable');
}
