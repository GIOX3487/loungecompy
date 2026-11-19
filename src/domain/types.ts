import type { AccessRule, ProgramType } from './access';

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
  network: 'priority_pass' | 'loungekey' | 'dragonpass' | 'own' | 'none' | null;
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
}
