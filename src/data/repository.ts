import airportsJson from '../../data/airports.json';
import programsJson from '../../data/programs.json';
import type { Airport, Lounge, Program } from '@/domain/types';
import { pilotLounges, pilotPrograms } from './pilot';
import { pilotRaw } from './pilotData';

const localAirports = airportsJson as Airport[];
// Directory sempre locale: dati del pilota (data/pilot/raw), ognuno con fonte e data di verifica.
const localPrograms = pilotPrograms(pilotRaw, programsJson as Program[]);
const localLounges = pilotLounges(pilotRaw, localPrograms);

export async function getAirports(): Promise<Airport[]> {
  return localAirports;
}

/** Catalogo programmi, sincrono (dati locali): serve ai calcoli d'accesso nelle schermate. */
export const programCatalog = (): Program[] => localPrograms;

export async function getPrograms(): Promise<Program[]> {
  return localPrograms;
}

/**
 * Lounge di uno scalo con le regole di accesso (fonte + verified_at sempre inclusi).
 * Le lounge chiuse ci sono, con status 'closed' / 'temp_closed': le schermate le mostrano come chiuse (🔴) invece di nasconderle.
 */
export async function getLounges(iata: string): Promise<Lounge[]> {
  return localLounges
    .filter((l) => l.airportIata === iata)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Versioni sincrone (i dati sono locali): servono dove si compongono molte righe insieme, come nel feed. */
export const findLounge = (id: string): Lounge | null => localLounges.find((l) => l.id === id) ?? null;
export const findAirport = (iata: string): Airport | null => localAirports.find((a) => a.iata === iata) ?? null;
export const airportCatalog = (): Airport[] => localAirports;

export async function getLounge(id: string): Promise<Lounge | null> {
  return localLounges.find((l) => l.id === id) ?? null;
}

/** Tutte le lounge in app (sincrono): serve a contare quante ne apre un programma in «Pass e circuiti». */
export const loungeCatalog = (): Lounge[] => localLounges;
