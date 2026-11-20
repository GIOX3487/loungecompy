/**
 * Dati di esempio della modalità demo. Tutto inventato e dichiarato tale a schermo: nomi di fantasia, commenti che sono
 * solo opinioni generiche (mai fatti su servizi, orari o prezzi di una lounge vera), immagini disegnate.
 * Le date sono relative ad «adesso», così la demo sembra sempre viva.
 */
import type { NetworkId } from '../domain/access.ts';
import type { FeedOffer, FeedPost, WeeklyVote } from '../domain/feed.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

type Activity = { user: number; lounge: string; stars: number; comment?: string; photo?: string; ago: number };

export const DEMO_PEOPLE = ['Giulia', 'Marco', 'Sofia', 'Luca', 'Anna', 'Paolo', 'Elena', 'Davide'] as const;

/** Voti, commenti e foto: stars 0 = solo foto. */
export const DEMO_ACTIVITY: readonly Activity[] = [
  { user: 0, lounge: 'fco-plaza-premium-t1', stars: 4, comment: 'Mi sono trovata bene, ci tornerei volentieri.', photo: 'demo/sala-1.svg', ago: 12 * MIN },
  { user: 1, lounge: 'mxp-montale', stars: 5, comment: 'La migliore in cui sono stato quest’anno.', photo: 'demo/sala-2.svg', ago: 40 * MIN },
  { user: 2, lounge: 'cph-pearl-lounge-ex-eventyr', stars: 5, photo: 'demo/sala-3.svg', ago: 90 * MIN },
  { user: 3, lounge: 'nap-pearl-lounge', stars: 4, comment: 'Tranquilla, proprio quello che cercavo prima del volo.', ago: 2 * HOUR },
  { user: 4, lounge: 'cph-carlsberg-aviator-lounge', stars: 0, photo: 'demo/sala-4.svg', ago: 3 * HOUR },
  { user: 5, lounge: 'fra-luxxlounge', stars: 3, comment: 'Nella media, senza infamia e senza lode.', ago: 5 * HOUR },
  { user: 6, lounge: 'mad-sala-vip-cibeles', stars: 4, comment: 'Muy a gusto, volvería sin dudarlo.', photo: 'demo/sala-5.svg', ago: 9 * HOUR },
  { user: 7, lounge: 'lhr-no1-lounge-heathrow-terminal-3', stars: 4, comment: 'Really enjoyed my time here.', ago: 1 * DAY },
  { user: 0, lounge: 'bcn-sala-vip-pau-casals', stars: 5, ago: 1 * DAY + 6 * HOUR },
  { user: 1, lounge: 'vce-marco-polo-lounge-marco-polo-club', stars: 4, comment: 'Bella sorpresa, non me l’aspettavo.', ago: 2 * DAY },
  { user: 2, lounge: 'fco-plaza-premium-t1', stars: 5, ago: 2 * DAY + 3 * HOUR },
  { user: 3, lounge: 'mxp-montale', stars: 4, ago: 3 * DAY },
  { user: 4, lounge: 'ams-aspire-lounge-26', stars: 3, comment: 'Va bene per un’ora, niente di più.', ago: 4 * DAY },
  { user: 5, lounge: 'cdg-extime-lounge-t1', stars: 4, ago: 5 * DAY },
  { user: 6, lounge: 'nap-pearl-lounge', stars: 5, ago: 6 * DAY },
  // settimana precedente: serve alle frecce della classifica
  { user: 7, lounge: 'fco-plaza-premium-t1', stars: 3, ago: 8 * DAY },
  { user: 0, lounge: 'mxp-montale', stars: 5, ago: 9 * DAY },
  { user: 1, lounge: 'cph-pearl-lounge-ex-eventyr', stars: 3, ago: 9 * DAY },
  { user: 2, lounge: 'fra-luxxlounge', stars: 5, ago: 10 * DAY },
  { user: 3, lounge: 'mad-sala-vip-cibeles', stars: 4, ago: 11 * DAY },
  { user: 4, lounge: 'lhr-no1-lounge-heathrow-terminal-3', stars: 2, ago: 12 * DAY },
];

const userId = (i: number) => `demo-user-${i}`;
const iso = (now: number, ago: number) => new Date(now - ago).toISOString();
const airportOf = (lounge: string) => lounge.slice(0, 3).toUpperCase();

/** Card «Sono qui» del feed (ultimi 7 giorni); con `airport` solo quelle dello scalo. */
export function demoPosts(now: number, airport?: string): FeedPost[] {
  return DEMO_ACTIVITY.filter((a) => a.ago <= 7 * DAY && (!airport || airportOf(a.lounge) === airport)).map((a) => ({
    kind: a.stars === 0 ? 'photo' : a.comment ? 'comment' : 'rating',
    userId: userId(a.user),
    loungeId: a.lounge,
    airport: airportOf(a.lounge),
    nickname: DEMO_PEOPLE[a.user],
    stars: a.stars,
    comment: a.comment ?? null,
    createdAt: iso(now, a.ago),
    photoPath: a.photo ?? null,
  }));
}

export function demoVotes(now: number): WeeklyVote[] {
  return DEMO_ACTIVITY.filter((a) => a.stars > 0).map((a) => ({ loungeId: a.lounge, stars: a.stars, createdAt: iso(now, a.ago) }));
}

export type DemoRating = { lounge: string; userId: string; nickname: string; stars: number; comment: string | null; createdAt: string };

/** Voti di una lounge, più recenti prima (uno per persona: vale l'ultimo). */
export function demoRatings(lounge: string, now: number): DemoRating[] {
  const seen = new Set<number>();
  const out: DemoRating[] = [];
  for (const a of [...DEMO_ACTIVITY].sort((x, y) => x.ago - y.ago)) {
    if (a.lounge !== lounge || a.stars === 0 || seen.has(a.user)) continue;
    seen.add(a.user);
    out.push({ lounge, userId: userId(a.user), nickname: DEMO_PEOPLE[a.user], stars: a.stars, comment: a.comment ?? null, createdAt: iso(now, a.ago) });
  }
  return out;
}

export function demoStats(lounge: string): { average: number | null; count: number; visits30d: number } {
  const stars = demoRatings(lounge, 0).map((r) => r.stars);
  const count = stars.length;
  return { average: count ? stars.reduce((s, n) => s + n, 0) / count : null, count, visits30d: count ? count * 6 + 5 : 0 };
}

export function demoPhotos(lounge: string, now: number): { id: string; path: string; userId: string; createdAt: string }[] {
  return DEMO_ACTIVITY.filter((a) => a.lounge === lounge && a.photo).map((a) => ({ id: `demo-${a.photo}`, path: a.photo as string, userId: userId(a.user), createdAt: iso(now, a.ago) }));
}

/** Presenti nelle ultime 3 ore: solo dove qualcuno ha pubblicato da poco. */
export function demoPresence(lounge: string): number | null {
  const recent = DEMO_ACTIVITY.filter((a) => a.lounge === lounge && a.ago <= 3 * HOUR).length;
  return recent ? recent * 4 + 3 : null;
}

/** Il viaggiatore della demo: wallet, scali, preferiti, visite. */
export const DEMO_WALLET = ['amex-gold', 'revolut-ultra', 'n26-metal'] as const;
export const DEMO_RECENT_AIRPORTS = ['FCO', 'CPH'] as const;
export const DEMO_FAVORITES = ['fco-plaza-premium-t1', 'mxp-montale', 'cph-pearl-lounge-ex-eventyr', 'nap-pearl-lounge'] as const;
/** Ingressi dell'anno per circuito: l'unico di N26 Metal è già usato, di Amex Oro ne resta uno su due. */
export const DEMO_YEAR_VISITS: Partial<Record<NetworkId, number>> = { priority_pass: 1, loungekey: 6, dragonpass: 1 };

export const DEMO_VISITS: readonly { lounge: string; visits: number; ago: number }[] = [
  { lounge: 'fco-plaza-premium-t1', visits: 3, ago: 2 * DAY },
  { lounge: 'mxp-montale', visits: 2, ago: 9 * DAY },
  { lounge: 'cph-pearl-lounge-ex-eventyr', visits: 1, ago: 20 * DAY },
  { lounge: 'nap-pearl-lounge', visits: 2, ago: 35 * DAY },
  { lounge: 'fra-luxxlounge', visits: 1, ago: 60 * DAY },
  { lounge: 'mad-sala-vip-cibeles', visits: 1, ago: 80 * DAY },
];
/** Paesi degli scali visitati (IT, DK, DE, ES). */
export const DEMO_COUNTRIES = 4;
export const DEMO_MY_RATINGS = 5;

export const DEMO_RANKING: Record<'visits' | 'favorites', readonly { lounge: string; score: number }[]> = {
  visits: [
    { lounge: 'fco-plaza-premium-t1', score: 41 },
    { lounge: 'mxp-montale', score: 33 },
    { lounge: 'lhr-no1-lounge-heathrow-terminal-3', score: 27 },
    { lounge: 'cph-pearl-lounge-ex-eventyr', score: 22 },
    { lounge: 'mad-sala-vip-cibeles', score: 19 },
    { lounge: 'fra-luxxlounge', score: 16 },
    { lounge: 'nap-pearl-lounge', score: 12 },
    { lounge: 'bcn-sala-vip-pau-casals', score: 9 },
  ],
  favorites: [
    { lounge: 'mxp-montale', score: 18 },
    { lounge: 'fco-plaza-premium-t1', score: 15 },
    { lounge: 'cph-pearl-lounge-ex-eventyr', score: 11 },
    { lounge: 'nap-pearl-lounge', score: 8 },
    { lounge: 'vce-marco-polo-lounge-marco-polo-club', score: 6 },
    { lounge: 'mad-sala-vip-cibeles', score: 5 },
  ],
};

/** Card sponsorizzata di esempio: nessun partner vero, lo dice il nome stesso. */
export const DEMO_OFFERS: FeedOffer[] = [
  {
    id: 'demo-offer',
    sponsor: 'Partner (esempio)',
    url: 'https://lounge-compy.com',
    airports: [],
    text: {
      it: { title: 'Qui va l’offerta di un partner', body: 'Una proposta legata al momento del viaggio: eSIM, parcheggio, fast track. Al massimo una ogni cinque card.', cta: 'Esempio' },
      en: { title: 'A partner offer goes here', body: 'An offer tied to the moment of travel: eSIM, parking, fast track. At most one every five cards.', cta: 'Example' },
      es: { title: 'Aquí va la oferta de un socio', body: 'Una propuesta ligada al momento del viaje: eSIM, aparcamiento, fast track. Como máximo una cada cinco tarjetas.', cta: 'Ejemplo' },
      fr: { title: 'Ici, l’offre d’un partenaire', body: 'Une proposition liée au moment du voyage : eSIM, parking, fast track. Au maximum une toutes les cinq cartes.', cta: 'Exemple' },
      de: { title: 'Hier steht das Angebot eines Partners', body: 'Ein Angebot passend zum Reisemoment: eSIM, Parken, Fast Track. Höchstens eines je fünf Karten.', cta: 'Beispiel' },
      pl: { title: 'Tu pojawi się oferta partnera', body: 'Propozycja dopasowana do momentu podróży: eSIM, parking, fast track. Najwyżej jedna na pięć kart.', cta: 'Przykład' },
    },
  },
];
