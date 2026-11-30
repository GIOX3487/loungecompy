/**
 * Modalità demo: l'app mostra dati di esempio (voti, foto, visite, wallet) per far vedere il prodotto a pieno uso.
 * Si attiva solo sul web, dalla voce in home o con `?demo=1`. In demo non si legge né si scrive
 * nulla di personale sul server e una fascia fissa dice che i dati non sono reali.
 */
const FLAG = 'lc.demo';

type Win = { location?: { search?: string; assign?: (u: string) => void }; localStorage?: Storage };
const win = () => globalThis as Win;

function detect(): boolean {
  // La demo pubblica è chiusa: si entra solo nell'app reale. Ripuliamo il flag di chi l'aveva attivata.
  try {
    win().localStorage?.removeItem(FLAG);
  } catch {
    // niente storage: niente da pulire
  }
  return false;
}

/**
 * Deciso una volta all'avvio: per entrare o uscire la pagina si ricarica. Resta attiva anche riaprendo l'app installata
 * sulla Home (che parte sempre da «/»), finché non si esce dalla fascia in alto.
 */
export const DEMO: boolean = detect();

function switchTo(on: boolean): void {
  try {
    const { location: loc, localStorage: store } = win();
    if (on) store?.setItem(FLAG, '1');
    else store?.removeItem(FLAG);
    loc?.assign?.('/');
  } catch {
    // senza finestra non c'è niente da ricaricare
  }
}

export const enterDemo = (): void => switchTo(true);
export const exitDemo = (): void => switchTo(false);
/** Solo il web può ospitare la demo: nell'app nativa la voce non compare. */
export const demoAvailable = (): boolean => false;

/** Le scritture (voti, check-in, foto, preferiti sul server) in demo non partono mai. */
export function demoBlocksWrite(): void {
  if (DEMO) throw new Error('notAvailable');
}
