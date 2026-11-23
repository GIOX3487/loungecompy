/**
 * Dati del pilota (data/pilot/raw/<IATA>.json, formato in docs/pilot/research-spec.md)
 * convertiti nel modello dell'app. Usati quando Supabase non è configurato.
 * Funzioni pure: niente import di file qui, così i test girano in Node.
 */
import type { ProgramType } from '../domain/access';
import { moneyFromNote } from '../domain/money.ts';
import type { Lounge, LoungeLinkType, Program } from '../domain/types';

export interface RawPilot {
  airport: string;
  fetched_on: string;
  sources: { key: string; type: string; url: string; note?: string | null }[];
  terminals?: { code: string; name: string | null }[];
  lounges: {
    key: string;
    name: string;
    terminal_code: string | null;
    operator: string | null;
    area: 'schengen' | 'non_schengen' | 'mixed' | null;
    side: 'airside' | 'landside' | null;
    location_note: string | null;
    opening_hours_note: string | null;
    status: 'active' | 'closed' | 'temp_closed';
    source_key: string;
    /** ultima verifica della lounge (YYYY-MM-DD, data «checked» del dataset del socio); assente = fetched_on del file */
    verified_at?: string | null;
    amenities?: { shower: string | null; bar: string | null; beer: string | null; food: string | null; other: string | null } | null;
    /** foto e descrizione concesse dal gestore (percorsi relativi a public/) */
    media?: { photos: string[]; description: Record<string, string>; credit: string; source_key: string } | null;
  }[];
  access_rules: {
    lounge_key: string;
    program_id: string;
    cost_eur: number | null;
    cost_note: string | null;
    guests_allowed: number | null;
    guest_cost_eur: number | null;
    conditions: string[];
    /** validità indicata dalla fonte (YYYY-MM-DD); scaduta = il motore la ignora */
    valid_from?: string | null;
    valid_to?: string | null;
    /** verifica di questa regola (YYYY-MM-DD); assente = fetched_on del file */
    verified_at?: string | null;
    source_key: string;
  }[];
  new_programs?: { id: string; type: ProgramType; name: string; issuer: string | null; network: Program['network'] }[];
  links?: { lounge_key: string; type: LoungeLinkType; url: string; publisher: string | null }[];
  notes?: Record<string, string[]>;
}

/** Toglie i riferimenti interni alle fonti, es. "(s1)" o "(s7, fonte terza…)": sono note per chi cura i dati. */
const clean = (t: string | null) => (t ? t.replace(/\s*\(s\d+[^)]*\)/g, '').trim() || null : null);

export function pilotPrograms(raws: RawPilot[], base: Program[]): Program[] {
  const byId = new Map(base.map((p) => [p.id, p]));
  for (const r of raws) for (const p of r.new_programs ?? []) if (!byId.has(p.id)) byId.set(p.id, p);
  return [...byId.values()];
}

export function pilotLounges(raws: RawPilot[], programs: Program[]): Lounge[] {
  const progById = new Map(programs.map((p) => [p.id, p]));
  return raws.flatMap((r) => {
    const src = new Map(r.sources.map((s) => [s.key, s.url]));
    const day = (d: string | null | undefined) => `${d ?? r.fetched_on}T00:00:00Z`;
    return r.lounges.map<Lounge>((l) => ({
      id: l.key,
      airportIata: r.airport,
      terminalCode: l.terminal_code,
      name: l.name,
      operator: l.operator,
      area: l.area,
      side: l.side,
      locationNote: clean(l.location_note),
      openingHours: l.opening_hours_note ? { note: clean(l.opening_hours_note) } : null,
      status: l.status,
      lastVerifiedAt: day(l.verified_at),
      rules: r.access_rules
        .filter((a) => a.lounge_key === l.key)
        .map((a) => {
          const prog = progById.get(a.program_id);
          return {
            programId: a.program_id,
            programType: prog?.type ?? (a.program_id.startsWith('direct-') ? 'direct' : 'network'),
            programName: prog?.name ?? a.program_id,
            costEur: a.cost_eur,
            // Fonte non in euro: prezzo nella valuta di origine letto dalla nota (mai convertito).
            price: a.cost_eur === null ? (moneyFromNote(a.cost_note)?.price ?? null) : null,
            includedVisitsPerYear: null,
            costAfterAllowanceEur: null,
            conditions: (a.conditions ?? []).map(clean).filter((c): c is string => !!c),
            validFrom: a.valid_from ?? null,
            validTo: a.valid_to ?? null,
            sourceId: a.source_key,
            sourceUrl: src.get(a.source_key) ?? null,
            verifiedAt: day(a.verified_at),
          };
        }),
      links: (r.links ?? [])
        .filter((k) => k.lounge_key === l.key)
        .map((k) => ({ type: k.type, url: k.url, publisher: k.publisher, title: null, rating: null, ratingCount: null })),
      amenities: l.amenities ?? undefined,
      media: l.media ? { photos: l.media.photos, description: l.media.description, credit: l.media.credit, sourceUrl: src.get(l.media.source_key) ?? null } : undefined,
    }));
  });
}
