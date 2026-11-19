// Compone un record lounge completo (RawPilot: lounge + sources + access_rules + notes) da
// una entry grezza di db.json, usando le tre funzioni pure già approvate (Task 2-4).
// Non inventa dati: aree/lati/stati non riconosciuti diventano null/temp_closed, mai un default
// "comodo"; i prezzi diretti citati da una fonte non ufficiale (review/blog, o nessuna fonte)
// sono forzati a null.

import { parseDirectPrice } from './price.mjs';
import { mapProgramAccess } from './programAccess.mjs';
import { resolveSource } from './source.mjs';

// Valori reali di `area` nell'artefatto: schengen / extra / both / na. Tradotti nell'enum dell'app;
// "na" o qualsiasi valore mai visto → null (sconosciuto, mai indovinato). Gli id già canonici
// sono accettati così come sono.
const AREA_MAP = {
  schengen: 'schengen',
  extra: 'non_schengen',
  both: 'mixed',
  non_schengen: 'non_schengen',
  mixed: 'mixed',
};
const SIDES = new Set(['airside', 'landside']);

// Valori reali di `status` nell'artefatto: "aperta", "chiusa temporaneamente", "da verificare",
// oppure campo assente. "aperta" → active; un valore che segnala un problema → closed/temp_closed;
// un valore non vuoto mai visto → temp_closed (default sicuro: mai "active" per un valore non
// riconosciuto). Campo ASSENTE/vuoto → null: l'artefatto non afferma nulla sullo stato, e
// mergeAirportFile non deve leggerlo come un declassamento di una lounge curata attiva.
const STATUS_MAP = {
  aperta: 'active',
  chiusa: 'closed',
  sospesa: 'temp_closed',
  'chiusa temporaneamente': 'temp_closed',
  'da verificare': 'temp_closed',
};

function mapStatus(raw) {
  if (raw === undefined || raw === null) return null;
  const v = String(raw).trim().toLowerCase();
  if (v === '') return null;
  return STATUS_MAP[v] ?? 'temp_closed';
}

// Dominio della fonte che "parla" per ciascun programma: la regola di accesso di quel programma
// cita la riga di srcA che risolve a uno di questi url, non la prima riga a caso (che spesso è
// prioritypass.com anche per LoungeKey/Amex). Diners Club non ha una fonte dedicata nella tabella
// source-lookup: ricade sulla fonte primaria, come per ogni programma senza riga corrispondente.
const PROGRAM_SOURCE_URLS = {
  'priority-pass': ['https://www.prioritypass.com'],
  loungekey: ['https://airport.mastercard.com'],
  dragonpass: ['https://www.dragonpass.com'],
  'amex-platinum': ['https://www.americanexpress.com', 'https://www.americanexpress.ch'],
};

// Marcatori nel TESTO del prezzo che dicono esplicitamente che l'importo è approssimato, di un
// rivenditore, di una fonte secondaria o non riconfermato: in quel caso non è un prezzo esatto
// ufficiale, qualunque sia il tipo della fonte citata in srcP.
const UNOFFICIAL_PRICE_MARKERS = [/≈/, /rivendit/i, /non riconfermat/i, /fonte secondaria/i];
const EUR_PRICE_RE = /€\s?\d/;

// Il testo prezzo è spesso "prezzo ufficiale; confronto rivenditori" (es. "€44 online (sito Plaza
// Premium); rivenditori €37–40"). parseDirectPrice prende il PRIMO importo in euro: lo scarto va
// deciso guardando la clausola (fra ';' o '. ') che contiene quel primo importo, non l'intero
// testo — altrimenti un semplice confronto con i rivenditori cancellerebbe un listino ufficiale.
// Se non c'è un importo in euro, si guarda l'intero testo (tanto parseDirectPrice darà null).
function priceTextIsUnofficial(text) {
  const clauses = String(text).split(/;|\.\s+/);
  const clause = clauses.find((c) => EUR_PRICE_RE.test(c)) ?? String(text);
  return UNOFFICIAL_PRICE_MARKERS.some((re) => re.test(clause));
}

function stripAccents(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// minuscolo, spazi/accenti/punteggiatura → '-', trim dei '-' iniziali/finali, niente doppi '-'.
function slug(name) {
  return stripAccents(String(name))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Un campo srcA/srcP/srcS può contenere più citazioni separate da '\n' (una per riga).
// Risolve ogni riga con resolveSource; una riga "—" o non risolta (url: null) resta null
// nell'array risultante, nella stessa posizione (per poter trovare "la prima risolta").
function resolveLines(field) {
  if (!field) return [];
  return String(field)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => resolveSource(line));
}

// Registro delle fonti per questa lounge: dedup per url, assegna chiavi s1, s2, ... in ordine
// di prima comparsa (srcA, poi srcP, poi srcS).
function registerSource(registry, resolved) {
  if (!resolved) return null;
  const existing = registry.byUrl.get(resolved.url);
  if (existing) return existing.key;
  const key = `s${registry.list.length + 1}`;
  const entry = { key, type: resolved.type, url: resolved.url, note: resolved.note };
  registry.list.push(entry);
  registry.byUrl.set(resolved.url, entry);
  return key;
}

function firstNonNull(arr) {
  return arr.find((v) => v !== null) ?? null;
}

// mapProgramAccess (Task 3, approvata, mai modificata qui) lancia se il valore di UNA chiave
// non rientra nella taxonomy Sì/No/Via/incerto (es. testo libero come "Solo carte co-branded
// ITA Airways Amex..."). Un valore anomalo su una chiave non deve far abortire l'intero record:
// lo isoliamo chiamando mapProgramAccess una chiave alla volta, e solo l'errore specifico
// "valore acc non riconosciuto" per QUELLA chiave viene trasformato in una regola di fallback
// (stesso trattamento del ramo "incerto": cost_eur null, mai 0), con il testo originale intero
// in conditions così non si perde l'informazione. Una chiave di programma sconosciuta
// (programIdByKey[key] assente) resta un errore fatale, non viene mai silenziata qui.
function mapProgramAccessPerKey(acc, programIdByKey) {
  const rules = [];
  for (const [key, raw] of Object.entries(acc ?? {})) {
    try {
      rules.push(...mapProgramAccess({ [key]: raw }, programIdByKey));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.startsWith('valore acc non riconosciuto: ')) {
        throw err;
      }
      rules.push({
        programId: programIdByKey[key],
        costEur: null,
        conditions: [String(raw).trim()],
      });
    }
  }
  return rules;
}

/**
 * @param {object} entry             una entry di scripts/artifact-import/source/db.json
 * @param {Record<string,string>} programIdByKey  chiave breve acc -> program_id del repo
 * @returns {{ lounge: object, sources: object[], access_rules: object[], notes: string[] }}
 */
export function buildLoungeRecord(entry, programIdByKey) {
  const iata = entry.ap;
  const registry = { list: [], byUrl: new Map() };

  const srcAResolved = resolveLines(entry.srcA);
  const srcPResolved = resolveLines(entry.srcP);
  const srcSResolved = resolveLines(entry.srcS);

  const srcAKeys = srcAResolved.map((r) => registerSource(registry, r));
  const srcPKeys = srcPResolved.map((r) => registerSource(registry, r));
  const srcSKeys = srcSResolved.map((r) => registerSource(registry, r));

  // source_key della lounge: la fonte di srcA, poi quella di srcS, infine (fallback) quella di
  // srcP — la citazione del prezzo può essere l'unica fonte disponibile per l'intera entry (es.
  // cph-5, dove srcA e srcS sono entrambi vuoti). Se nessuna delle tre risolve, non scriviamo
  // silenziosamente source_key: null: è un dato mancante, non un default accettabile.
  const primaryKey = firstNonNull(srcAKeys) ?? firstNonNull(srcSKeys) ?? firstNonNull(srcPKeys);
  if (primaryKey === null) {
    throw new Error(`buildLoungeRecord: nessuna fonte risolvibile per ${entry.name} (${entry.id})`);
  }
  // fonte citata dalla regola diretta: quella di srcP; se non risolve, ricade sulla fonte
  // primaria della lounge (meglio una fonte generica che una regola senza alcuna fonte).
  const priceSourceKey = firstNonNull(srcPKeys) ?? primaryKey;
  const priceSourcesResolved = srcPResolved.filter((r) => r !== null);

  // fonte citata dalla regola di ciascun programma: la riga di srcA del dominio di quel
  // programma (vedi PROGRAM_SOURCE_URLS), altrimenti la fonte primaria come prima.
  const programSourceKey = (programId) => {
    const urls = PROGRAM_SOURCE_URLS[programId] ?? [];
    const idx = srcAResolved.findIndex((r) => r !== null && urls.includes(r.url));
    return idx === -1 ? primaryKey : srcAKeys[idx];
  };

  const area = AREA_MAP[entry.area] ?? null;
  const side = SIDES.has(entry.side) ? entry.side : null;
  const status = mapStatus(entry.status);

  const locationNote =
    [entry.ta, entry.pos]
      .map((v) => (v ? String(v).trim() : ''))
      .filter(Boolean)
      .join(' — ') || null;

  const loungeKey = `${String(iata).toLowerCase()}-${slug(entry.name)}`;

  const lounge = {
    key: loungeKey,
    name: entry.name,
    terminal_code: null,
    operator: entry.operator ?? null,
    area,
    side,
    location_note: locationNote,
    opening_hours_note: entry.hours ?? null,
    status,
    source_key: primaryKey,
    // extra rispetto al RawPilot standard: usato solo dal matching del Task 6.
    aliases: entry.aliases ?? [],
    // extra rispetto al RawPilot standard: usato dal Task 9.
    amenities: {
      food: entry.food ?? null,
      bar: entry.bar ?? null,
      beer: entry.beer ?? null,
      shower: entry.shower ?? null,
      other: entry.other ?? null,
    },
  };

  // Permanenza valida per l'intera lounge: va in coda a ogni regola (programma e diretta).
  const stayTrimmed = entry.stay ? String(entry.stay).trim() : '';
  const stayText = stayTrimmed !== '' && stayTrimmed !== 'n.d.' ? stayTrimmed : null;
  const withStay = (conditions) => (stayText ? [...conditions, stayText] : conditions);

  const accessRules = [];

  for (const rule of mapProgramAccessPerKey(entry.acc ?? {}, programIdByKey)) {
    accessRules.push({
      lounge_key: loungeKey,
      program_id: rule.programId,
      cost_eur: rule.costEur,
      cost_note: null,
      guests_allowed: null,
      guest_cost_eur: null,
      conditions: withStay(rule.conditions),
      valid_from: null,
      valid_to: null,
      source_key: programSourceKey(rule.programId),
    });
  }

  const direct = parseDirectPrice(entry.price ?? null);
  if (direct.note !== null) {
    // Niente prezzi esatti se: nessuna fonte prezzo risolta; QUALSIASI riga di srcP è una fonte
    // non ufficiale (review/blog — la stessa citazione nomina anche un rivenditore); oppure il
    // testo stesso segna l'importo come approssimato/rivenditore/secondario/non riconfermato.
    // Il valore trovato da parseDirectPrice viene scartato, non il testo (resta in cost_note).
    const unofficial =
      priceSourcesResolved.length === 0 ||
      priceSourcesResolved.some((r) => r.type === 'review' || r.type === 'blog') ||
      priceTextIsUnofficial(entry.price);
    accessRules.push({
      lounge_key: loungeKey,
      program_id: `direct-${iata}`,
      cost_eur: unofficial ? null : direct.costEur,
      cost_note: direct.note,
      guests_allowed: null,
      guest_cost_eur: null,
      conditions: withStay([]),
      valid_from: null,
      valid_to: null,
      source_key: priceSourceKey,
    });
  }

  const notes = [];
  if (entry.note && String(entry.note).trim() !== '') notes.push(entry.note);
  if (entry.contacts?.phone) notes.push('Tel: ' + entry.contacts.phone);
  if (entry.contacts?.email) notes.push('Email: ' + entry.contacts.email);

  // Program_id che l'artefatto ha VALUTATO per questa lounge (una chiave per ogni flag in `acc`,
  // anche se il valore è "No"/"Via ..."): mergeAirportFile li tratta come affermazioni correnti
  // che sostituiscono le regole curate per quegli stessi program_id. Un program_id fuori da questo
  // elenco (es. revolut-ultra, direct-...) non è mai toccato: il silenzio non è un'affermazione.
  const evaluatedProgramIds = Object.keys(entry.acc ?? {})
    .map((k) => programIdByKey[k])
    .filter(Boolean);

  return {
    lounge,
    sources: registry.list,
    access_rules: accessRules,
    notes,
    evaluated_program_ids: evaluatedProgramIds,
  };
}
