/**
 * Feed: notizie sulle lounge (dati locali, ognuna con fonte e data), voti di chi è in aeroporto, classifica della settimana
 * e spazio sponsorizzato. Qui solo logica pura: validazione, pertinenza («Per te»), ordinamento, classifica, tempo relativo.
 * Regola fissa: mai più di una card sponsorizzata ogni cinque, sempre etichettata.
 */
import type { NetworkId } from './access.ts';

export const NETWORKS: readonly NetworkId[] = ['priority_pass', 'loungekey', 'dragonpass'];

type Base = {
  id: string;
  airport: string;
  /** id lounge dell'app; assente per le notizie sullo scalo */
  loungeId: string | null;
  /** giorno della verifica (YYYY-MM-DD) */
  date: string;
  /** fonte del dato, mostrata sulla card */
  source: string;
};

export type FeedEvent =
  | (Base & { type: 'access'; change: 'suspended' | 'ended' | 'confirmed'; networks: NetworkId[]; effectiveFrom: string | null })
  | (Base & { type: 'price'; price: { amount: number; currency: string }; stayHours: number | null; effectiveFrom: string | null })
  | (Base & { type: 'status'; status: 'opened' | 'reopened' | 'closed' | 'temp_closed'; until: string | null })
  | (Base & { type: 'hours'; hours: string })
  | (Base & { type: 'renamed'; oldName: string; newName: string })
  | (Base & { type: 'new_airport'; count: number });

/** «Allerta accessi» (regole e prezzi) oppure «Aperture e chiusure» (sale, orari, nomi, nuovi scali). */
export type EventSection = 'alert' | 'news';
export const eventSection = (e: FeedEvent): EventSection => (e.type === 'access' || e.type === 'price' ? 'alert' : 'news');

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v: unknown): v is string => typeof v === 'string' && DAY_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const str = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const dayOrNull = (v: unknown): string | null | undefined => (v === undefined || v === null ? null : isDay(v) ? v : undefined);

/** Una notizia valida oppure null: una riga malformata non deve mai arrivare a schermo. */
export function parseEvent(raw: unknown): FeedEvent | null {
  const r = obj(raw);
  if (!r || !str(r.id) || !str(r.airport) || !/^[A-Z]{3}$/.test(r.airport) || !isDay(r.date) || !str(r.source)) return null;
  if (r.loungeId !== undefined && r.loungeId !== null && !str(r.loungeId)) return null;
  const base: Base = { id: r.id, airport: r.airport, loungeId: (r.loungeId as string | undefined) ?? null, date: r.date, source: r.source };
  switch (r.type) {
    case 'access': {
      const nets = Array.isArray(r.networks) ? r.networks.filter((n): n is NetworkId => NETWORKS.includes(n as NetworkId)) : [];
      const from = dayOrNull(r.effectiveFrom);
      if (!base.loungeId || nets.length === 0 || from === undefined) return null;
      if (r.change !== 'suspended' && r.change !== 'ended' && r.change !== 'confirmed') return null;
      return { ...base, type: 'access', change: r.change, networks: nets, effectiveFrom: from };
    }
    case 'price': {
      const p = obj(r.price);
      const from = dayOrNull(r.effectiveFrom);
      const stay = r.stayHours === undefined || r.stayHours === null ? null : r.stayHours;
      if (!base.loungeId || !p || typeof p.amount !== 'number' || !(p.amount > 0) || !str(p.currency) || !/^[A-Z]{3}$/.test(p.currency)) return null;
      if (from === undefined || (stay !== null && (typeof stay !== 'number' || !(stay > 0)))) return null;
      return { ...base, type: 'price', price: { amount: p.amount, currency: p.currency }, stayHours: stay as number | null, effectiveFrom: from };
    }
    case 'status': {
      const until = dayOrNull(r.until);
      if (!base.loungeId || until === undefined) return null;
      if (r.status !== 'opened' && r.status !== 'reopened' && r.status !== 'closed' && r.status !== 'temp_closed') return null;
      return { ...base, type: 'status', status: r.status, until };
    }
    case 'hours':
      return base.loungeId && str(r.hours) ? { ...base, type: 'hours', hours: r.hours } : null;
    case 'renamed':
      return base.loungeId && str(r.oldName) && str(r.newName) ? { ...base, type: 'renamed', oldName: r.oldName, newName: r.newName } : null;
    case 'new_airport':
      return typeof r.count === 'number' && Number.isInteger(r.count) && r.count > 0 ? { ...base, loungeId: null, type: 'new_airport', count: r.count } : null;
    default:
      return null;
  }
}

/** Elenco pulito: righe non valide e id doppi scartati, più recenti prima. */
export function parseEvents(raw: unknown): FeedEvent[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: FeedEvent[] = [];
  for (const item of raw) {
    const e = parseEvent(item);
    if (e && !seen.has(e.id)) {
      seen.add(e.id);
      out.push(e);
    }
  }
  return out.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? 1 : -1));
}

/** Aeroporto di una lounge dall'id dell'app (`fco-plaza…` → `FCO`); null se l'id non ha il prefisso. */
export function airportOfLoungeKey(key: string): string | null {
  const m = /^([a-z]{3})-/.exec(key);
  return m ? m[1].toUpperCase() : null;
}

/** Aeroporti «seguiti»: ultimi cercati + scali delle lounge preferite (non esiste un elenco a parte). */
export function followedAirports(recent: readonly string[], favoriteLoungeKeys: readonly string[]): string[] {
  const out = new Set<string>();
  for (const iata of recent) if (/^[A-Z]{3}$/.test(iata)) out.add(iata);
  for (const key of favoriteLoungeKeys) {
    const iata = airportOfLoungeKey(key);
    if (iata) out.add(iata);
  }
  return [...out];
}

/** Circuiti coperti dal wallet: quelli scelti direttamente e quelli delle carte che ci passano. */
export function walletNetworks(wallet: { programIds: readonly string[]; programs?: readonly { id: string; network: NetworkId | null }[] }): NetworkId[] {
  const byProgramId: Record<string, NetworkId> = { 'priority-pass': 'priority_pass', loungekey: 'loungekey', dragonpass: 'dragonpass' };
  const out = new Set<NetworkId>();
  for (const id of wallet.programIds) if (Object.hasOwn(byProgramId, id)) out.add(byProgramId[id]);
  for (const p of wallet.programs ?? []) if (p.network && wallet.programIds.includes(p.id)) out.add(p.network);
  return NETWORKS.filter((n) => out.has(n));
}

export type Interests = { airports: readonly string[]; networks: readonly NetworkId[] };
/** Perché una card riguarda chi legge: una carta del wallet, uno scalo seguito, oppure niente. */
export type Relevance = 'wallet' | 'airport' | null;

export function eventRelevance(e: FeedEvent, me: Interests): Relevance {
  if (e.type === 'access' && e.networks.some((n) => me.networks.includes(n))) return 'wallet';
  return me.airports.includes(e.airport) ? 'airport' : null;
}

/** Ciò che pubblica chi è in aeroporto: voto, commento, foto (il server li accetta solo dopo un check-in con posizione). */
export type FeedPost = {
  /** commento (con voto), solo voto, oppure solo foto */
  kind: 'comment' | 'rating' | 'photo';
  userId: string;
  loungeId: string;
  airport: string;
  nickname: string;
  /** 1–5; 0 per una foto senza voto */
  stars: number;
  comment: string | null;
  createdAt: string;
  photoPath: string | null;
};

/** Card sponsorizzata: testo del partner nelle lingue che ha fornito, link solo https. */
export type FeedOffer = { id: string; sponsor: string; url: string; airports: string[]; text: Record<string, { title: string; body: string; cta: string }> };

export function parseOffers(raw: unknown): FeedOffer[] {
  if (!Array.isArray(raw)) return [];
  const out: FeedOffer[] = [];
  for (const item of raw) {
    const r = obj(item);
    const text = r ? obj(r.text) : null;
    if (!r || !text || !str(r.id) || !str(r.sponsor) || !str(r.url) || !/^https:\/\/[^\s]+$/.test(r.url)) continue;
    const clean: FeedOffer['text'] = {};
    for (const [lng, v] of Object.entries(text)) {
      const t = obj(v);
      if (t && str(t.title) && str(t.body) && str(t.cta)) clean[lng] = { title: t.title, body: t.body, cta: t.cta };
    }
    if (Object.keys(clean).length === 0) continue;
    const airports = Array.isArray(r.airports) ? r.airports.filter((a): a is string => typeof a === 'string' && /^[A-Z]{3}$/.test(a)) : [];
    out.push({ id: r.id, sponsor: r.sponsor, url: r.url, airports, text: clean });
  }
  return out;
}

/** Testo dell'offerta nella lingua dell'app; se manca, l'offerta non si mostra (mai una lingua a caso). */
export function offerText(offer: FeedOffer, lng: string): FeedOffer['text'][string] | null {
  const code = lng.split('-')[0];
  return Object.hasOwn(offer.text, code) ? offer.text[code] : null;
}

export type FeedItem =
  | { kind: 'event'; key: string; at: number; relevance: Relevance; event: FeedEvent }
  | { kind: 'post'; key: string; at: number; relevance: Relevance; post: FeedPost }
  | { kind: 'ranking'; key: string }
  | { kind: 'offer'; key: string; offer: FeedOffer };

/** Una card sponsorizzata ogni quante, al massimo. */
export const SPONSORED_EVERY = 5;
/** Posizione (da 0) della card «Classifica della settimana» tra quelle non sponsorizzate. */
const RANKING_SLOT = 2;

const dayMs = (day: string) => Date.parse(`${day}T12:00:00Z`);

/**
 * «Per te»: prima ciò che riguarda chi legge (carte del wallet, scali seguiti), poi il resto; dentro ogni gruppo le più
 * recenti prima. La classifica entra una volta sola, le sponsorizzate al massimo una ogni cinque card.
 */
export function buildFeed(input: {
  events: readonly FeedEvent[];
  posts: readonly FeedPost[];
  offers: readonly FeedOffer[];
  me: Interests;
  hasRanking: boolean;
}): FeedItem[] {
  type Organic = Extract<FeedItem, { kind: 'event' | 'post' }>;
  const organic: Organic[] = [
    ...input.events.map((event): Organic => ({ kind: 'event', key: `e:${event.id}`, at: dayMs(event.date), relevance: eventRelevance(event, input.me), event })),
    ...input.posts
      .filter((p) => Number.isFinite(Date.parse(p.createdAt)))
      .map(
        (post): Organic => ({
          kind: 'post',
          key: `p:${post.kind === 'photo' ? 'f' : 'v'}:${post.userId}|${post.loungeId}`,
          at: Date.parse(post.createdAt),
          relevance: input.me.airports.includes(post.airport) ? 'airport' : null,
          post,
        }),
      ),
  ];
  organic.sort((a, b) => Number(b.relevance !== null) - Number(a.relevance !== null) || b.at - a.at || a.key.localeCompare(b.key));

  const list: FeedItem[] = [...organic];
  if (input.hasRanking) list.splice(Math.min(RANKING_SLOT, list.length), 0, { kind: 'ranking', key: 'ranking' });

  const out: FeedItem[] = [];
  let nextOffer = 0;
  for (const item of list) {
    out.push(item);
    // dopo quattro card vere ne entra una sponsorizzata: così non supera mai una su cinque
    if (out.length % SPONSORED_EVERY === SPONSORED_EVERY - 1 && nextOffer < input.offers.length) {
      const offer = input.offers[nextOffer++];
      out.push({ kind: 'offer', key: `o:${offer.id}`, offer });
    }
  }
  return out;
}

export type WeeklyVote = { loungeId: string; stars: number; createdAt: string };
export type Trend = 'up' | 'down' | 'same' | 'new';
export type WeeklyRow = { loungeId: string; average: number; count: number; rank: number; trend: Trend };

const WEEK_MS = 7 * 24 * 3600 * 1000;

function rankWeek(votes: readonly WeeklyVote[], from: number, to: number): { loungeId: string; average: number; count: number }[] {
  const acc = new Map<string, { sum: number; n: number }>();
  for (const v of votes) {
    const at = Date.parse(v.createdAt);
    if (!Number.isFinite(at) || at < from || at >= to) continue;
    if (!Number.isInteger(v.stars) || v.stars < 1 || v.stars > 5) continue;
    const cur = acc.get(v.loungeId) ?? { sum: 0, n: 0 };
    cur.sum += v.stars;
    cur.n += 1;
    acc.set(v.loungeId, cur);
  }
  return [...acc.entries()]
    .map(([loungeId, { sum, n }]) => ({ loungeId, average: sum / n, count: n }))
    .sort((a, b) => b.average - a.average || b.count - a.count || a.loungeId.localeCompare(b.loungeId));
}

/**
 * Classifica della settimana sui voti verificati degli ultimi 7 giorni: media, poi numero di voti.
 * La freccia confronta la posizione con quella dei 7 giorni precedenti («nuova» se allora non c'era).
 */
export function weeklyRanking(votes: readonly WeeklyVote[], now: number, limit = 20): WeeklyRow[] {
  const current = rankWeek(votes, now - WEEK_MS, now + 1);
  const before = new Map(rankWeek(votes, now - 2 * WEEK_MS, now - WEEK_MS).map((r, i) => [r.loungeId, i + 1]));
  return current.slice(0, Math.max(0, limit)).map((r, i) => {
    const rank = i + 1;
    const was = before.get(r.loungeId);
    const trend: Trend = was === undefined ? 'new' : was > rank ? 'up' : was < rank ? 'down' : 'same';
    return { ...r, rank, trend };
  });
}

/** Tempo trascorso, in unità da tradurre: «adesso», minuti, ore, giorni; oltre la settimana si mostra la data. */
export type Ago = { unit: 'now' } | { unit: 'min' | 'hour' | 'day'; n: number } | { unit: 'date' };

export function ago(iso: string, now: number): Ago {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return { unit: 'date' };
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return { unit: 'now' }; // anche un orologio leggermente avanti non produce tempi negativi
  if (min < 60) return { unit: 'min', n: min };
  const hours = Math.floor(min / 60);
  if (hours < 24) return { unit: 'hour', n: hours };
  const days = Math.floor(hours / 24);
  return days <= 7 ? { unit: 'day', n: days } : { unit: 'date' };
}

/** Raggio entro cui «Qui ora» considera chi legge in aeroporto: lo stesso del check-in. */
export const HERE_RADIUS_KM = 6;
/** «Qui ora» mostra i voti delle ultime ore, non lo storico. */
export const HERE_WINDOW_HOURS = 12;
