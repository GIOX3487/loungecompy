import type { AccessRule, ProgramType } from './access';
import type { Money } from './money';
import type { QuotaSpec } from './quota';

export interface Airport {
  iata: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  timezone: string;
  /** pagina partenze ufficiale dell'aeroporto (gate e stato voli): niente API voli */
  flight_status_url: string | null;
}

export type LoungeLinkType = 'official' | 'photos' | 'review' | 'maps' | 'booking';

/** Link esterno: mai contenuti di terzi copiati, solo rimandi con attribuzione. */
export interface LoungeLink {
  type: LoungeLinkType;
  url: string;
  publisher: string | null;
  title: string | null;
  rating: number | null;
  ratingCount: number | null;
}

export interface Program {
  id: string;
  type: ProgramType;
  name: string;
  issuer: string | null;
  /** circuito che dà l'accesso (per carte e conti: es. N26 Metal → dragonpass); own/none/null = nessun circuito */
  network: 'priority_pass' | 'loungekey' | 'dragonpass' | 'own' | 'none' | null;
  /** ingressi gratis per periodo; assente/null = nessun limite nei dati (mai un tetto inventato) */
  quota?: QuotaSpec | null;
  /** true solo se la fonte dichiara ingressi illimitati; `quota: null` senza questo flag = quota non nota */
  unlimited?: boolean;
  /** tariffa per ingresso a quota finita; null = non verificata */
  afterQuota?: Money | null;
  /** testo della fonte sulla tariffa dopo la quota (mostrato com'è) */
  afterNote?: string | null;
  /** fonte e data di verifica (YYYY-MM-DD) dei dati di quota */
  source?: string | null;
  verifiedAt?: string | null;
  /** verified (default) · to_reconfirm = fonte secondaria o dato mancante · unverified = nessun dato */
  dataStatus?: 'verified' | 'to_reconfirm' | 'unverified';
}

export type LoungeArea = 'schengen' | 'non_schengen' | 'mixed';
export type LoungeSide = 'airside' | 'landside';

export interface Lounge {
  id: string;
  airportIata: string;
  terminalCode: string | null;
  name: string;
  operator: string | null;
  area: LoungeArea | null;
  side: LoungeSide | null;
  locationNote: string | null;
  openingHours: Record<string, unknown> | null;
  status: 'active' | 'closed' | 'temp_closed';
  lastVerifiedAt: string | null;
  rules: (AccessRule & { programName: string; sourceUrl: string | null })[];
  links: LoungeLink[];
  amenities?: { shower: string | null; bar: string | null; beer: string | null; food: string | null; other: string | null };
  /** Foto e testo forniti dal gestore con permesso d'uso (mai inventati): percorsi in public/, testo per lingua. */
  media?: LoungeMedia;
}

export interface LoungeMedia {
  photos: string[];
  /** descrizione ufficiale per codice lingua (es. de, en); in app: lingua dell'utente, poi en, poi la prima disponibile */
  description: Record<string, string>;
  credit: string;
  sourceUrl: string | null;
}
