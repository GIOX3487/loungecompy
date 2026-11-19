import airportsJson from '../../data/airports.json';
import programsJson from '../../data/programs.json';
import { supabase } from '@/lib/supabase';
import type { Airport, Lounge, Program } from '@/domain/types';
import { pilotLounges, pilotPrograms } from './pilot';
import { pilotRaw } from './pilotData';

const localAirports = airportsJson as Airport[];
// Senza Supabase: dati del pilota (data/pilot/raw), ognuno con fonte e data di verifica.
const localPrograms = pilotPrograms(pilotRaw, programsJson as Program[]);
const localLounges = pilotLounges(pilotRaw, localPrograms);

export async function getAirports(): Promise<Airport[]> {
  if (!supabase) return localAirports;
  const { data, error } = await supabase.from('airports').select('*').order('iata');
  if (error) throw error;
  return data as Airport[];
}

export async function getPrograms(): Promise<Program[]> {
  if (!supabase) return localPrograms;
  const { data, error } = await supabase.from('programs').select('*').order('name');
  if (error) throw error;
  return data as Program[];
}

/** Lounge di uno scalo con le regole di accesso (fonte + verified_at sempre inclusi). */
export async function getLounges(iata: string): Promise<Lounge[]> {
  if (!supabase)
    return localLounges
      .filter((l) => l.airportIata === iata && l.status !== 'closed')
      .sort((a, b) => a.name.localeCompare(b.name));
  const { data, error } = await supabase
    .from('lounges')
    .select(
      `id, airport_iata, name, operator, area, side, location_note, opening_hours, status, last_verified_at,
       terminals ( code ),
       access_rules ( program_id, cost_eur, included_visits_per_year, cost_after_allowance_eur, conditions,
                      valid_from, valid_to, source_id, verified_at,
                      programs ( type, name ), sources ( url ) ),
       lounge_links ( type, url, publisher, title, rating, rating_count )`,
    )
    .eq('airport_iata', iata)
    .neq('status', 'closed')
    .order('name');
  if (error) throw error;
  return (data ?? []).map(mapLounge);
}

export async function getLounge(id: string): Promise<Lounge | null> {
  if (!supabase) return localLounges.find((l) => l.id === id) ?? null;
  const { data, error } = await supabase
    .from('lounges')
    .select(
      `id, airport_iata, name, operator, area, side, location_note, opening_hours, status, last_verified_at,
       terminals ( code ),
       access_rules ( program_id, cost_eur, included_visits_per_year, cost_after_allowance_eur, conditions,
                      valid_from, valid_to, source_id, verified_at,
                      programs ( type, name ), sources ( url ) ),
       lounge_links ( type, url, publisher, title, rating, rating_count )`,
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapLounge(data) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapLounge(row: any): Lounge {
  return {
    id: row.id,
    airportIata: row.airport_iata,
    terminalCode: row.terminals?.code ?? null,
    name: row.name,
    operator: row.operator,
    area: row.area,
    side: row.side,
    locationNote: row.location_note,
    openingHours: row.opening_hours,
    status: row.status,
    lastVerifiedAt: row.last_verified_at,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rules: (row.access_rules ?? []).map((r: any) => ({
      programId: r.program_id,
      programType: r.programs?.type,
      programName: r.programs?.name ?? r.program_id,
      costEur: r.cost_eur === null ? null : Number(r.cost_eur),
      includedVisitsPerYear: r.included_visits_per_year,
      costAfterAllowanceEur: r.cost_after_allowance_eur === null ? null : Number(r.cost_after_allowance_eur),
      conditions: r.conditions ?? [],
      validFrom: r.valid_from,
      validTo: r.valid_to,
      sourceId: r.source_id,
      sourceUrl: r.sources?.url ?? null,
      verifiedAt: r.verified_at,
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    links: (row.lounge_links ?? []).map((l: any) => ({
      type: l.type,
      url: l.url,
      publisher: l.publisher,
      title: l.title,
      rating: l.rating === null ? null : Number(l.rating),
      ratingCount: l.rating_count,
    })),
    // Supabase non ha ancora questo campo (schema non toccato in questa fase, Task 9):
    // niente amenities mostrate lato Supabase finché lo schema non cambia.
    amenities: undefined,
  };
}
