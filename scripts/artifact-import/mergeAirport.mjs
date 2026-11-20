// Unisce i record prodotti da buildLoungeRecord (Task 5) nel RawPilot esistente di un
// aeroporto (data/pilot/raw/<IATA>.json), senza mai perdere dati già presenti nel repo.
// Non inventa corrispondenze: una lounge nuova senza un match chiaro (nome o alias) viene
// aggiunta come lounge separata, non fusa a forza con una esistente solo "simile".

// minuscolo, ogni sequenza di caratteri non lettera/cifra (parentesi, punteggiatura, trattini,
// '&', ecc.) diventa un singolo spazio, poi trim. Confronto case/spazi/parentesi-insensitive,
// come richiesto dal brief ("Plaza Premium Lounge T3" ~ "Plaza Premium Lounge (T3)").
function normalizeName(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Vero se `shorter` è un prefisso di `longer` che finisce su un confine di parola (il carattere
// successivo è uno spazio, oppure `shorter` e `longer` sono identici). Usata dal matching
// secondario sotto: regola validata contro l'intero dataset reale (vedi findMatchIndex).
function isWordBoundaryPrefix(shorter, longer) {
  if (shorter.length === 0) return false;
  return (
    shorter === longer.slice(0, shorter.length) &&
    (longer.length === shorter.length || longer[shorter.length] === ' ')
  );
}

// Trova l'indice della lounge esistente che combacia con newLounge.
//
// 1) Match primario: nome o alias normalizzato identico (in entrambe le direzioni:
//    nome-esistente↔nome-nuovo, nome-esistente↔alias-nuovo).
// 2) Solo se (1) non trova nulla, match secondario: il nome normalizzato esistente è un
//    prefisso-a-confine-di-parola del nome normalizzato nuovo, o viceversa (es. "Emirates
//    Lounge" ~ "Emirates Lounge (T3)", "Plaza Premium First" ~ "Plaza Premium First Rome").
//    Copre i casi in cui un nome reale è l'altro più un suffisso tipo terminal/città tra
//    parentesi o in coda, che normalizeName da solo non collassa (le parentesi diventano uno
//    spazio, non vengono rimosse). Non confronta con gli alias: la regola è stata validata (zero
//    falsi positivi, zero ambiguità) solo sul confronto nome↔nome contro l'intero dataset reale.
// -1 se nessuna delle due trova un match.
function findMatchIndex(lounges, newLounge) {
  return findMatches(lounges, newLounge).indexes[0] ?? -1;
}

/**
 * Come findMatchIndex, ma restituisce TUTTI i candidati dello stadio che ha trovato qualcosa
 * (stage 'exact' | 'prefix' | null). Più di un candidato = corrispondenza ambigua: chi chiama
 * (scripts/import-socio-data.mjs) la segnala invece di fondere alla cieca.
 */
export function findMatches(lounges, newLounge) {
  const newNameNorm = normalizeName(newLounge.name);
  const aliasNorms = (newLounge.aliases ?? []).map(normalizeName);

  const collect = (pred) => lounges.flatMap((l, i) => (pred(normalizeName(l.name)) ? [i] : []));

  const exact = collect((existingNorm) => existingNorm === newNameNorm || aliasNorms.includes(existingNorm));
  if (exact.length > 0) return { stage: 'exact', indexes: exact };

  const prefix = collect(
    (existingNorm) => isWordBoundaryPrefix(existingNorm, newNameNorm) || isWordBoundaryPrefix(newNameNorm, existingNorm),
  );
  if (prefix.length > 0) return { stage: 'prefix', indexes: prefix };
  return { stage: null, indexes: [] };
}

// Registro delle fonti condiviso per l'intero merge di un aeroporto: dedup per url; se l'url è
// nuovo ma la key locale del record (es. "s1") è già occupata nel registro, assegna la prima key
// libera "sN" per evitare collisioni fra citazioni diverse dei vari newRecords.
function createSourceResolver(sources) {
  const byUrl = new Map(sources.map((s) => [s.url, s]));
  const usedKeys = new Set(sources.map((s) => s.key));

  function nextFreeKey() {
    let i = 1;
    while (usedKeys.has(`s${i}`)) i++;
    return `s${i}`;
  }

  return function resolve(localKey, recordSources) {
    const src = recordSources.find((s) => s.key === localKey);
    if (!src) return localKey; // non dovrebbe accadere: nessuna fonte da registrare, key invariata
    const existing = byUrl.get(src.url);
    if (existing) return existing.key;
    const key = usedKeys.has(localKey) ? nextFreeKey() : localKey;
    usedKeys.add(key);
    const entry = { key, type: src.type, url: src.url, note: src.note ?? null };
    sources.push(entry);
    byUrl.set(src.url, entry);
    return key;
  };
}

// Status che il nuovo record AFFERMA esplicitamente come problema: solo questi possono declassare
// una lounge curata attiva. status null (artefatto silente sullo stato) non declassa mai nulla.
const NON_ACTIVE_STATUSES = new Set(['closed', 'temp_closed']);

/**
 * @param {import('../../src/data/pilot.ts').RawPilot | null} existing
 * @param {ReturnType<typeof import('./buildLounge.mjs').buildLoungeRecord>[]} newRecords
 * @param {string} iata
 * @param {string} fetchedOn
 * @param {{ refresh?: boolean, changes?: object[] }} [options]
 *   refresh: per una lounge GIÀ presente, se il record nuovo porta `lounge.verified_at` più recente
 *   dell'ultima verifica nota (lounge.verified_at, altrimenti fetched_on del file), i campi che il
 *   record afferma (operatore, area, lato, posizione, orari, stato, prezzo diretto) sostituiscono
 *   quelli vecchi. Senza refresh (default) il comportamento resta quello storico: nulla si sovrascrive.
 *   onResolved(record, key, 'new' | 'matched'): chiamata per ogni record, con la chiave della lounge dell'app.
 *   changes: se passato, riceve una riga { key, field, from, to } per ogni campo cambiato dal refresh.
 * @returns {import('../../src/data/pilot.ts').RawPilot}
 */
export function mergeAirportFile(existing, newRecords, iata, fetchedOn, options = {}) {
  const base = existing ?? {
    airport: iata,
    fetched_on: fetchedOn,
    sources: [],
    lounges: [],
    access_rules: [],
    notes: {},
  };

  const sources = [...base.sources];
  const lounges = base.lounges.map((l) => ({ ...l }));
  const accessRules = base.access_rules.map((r) => ({ ...r }));
  const notes = { ...(base.notes ?? {}) };

  const resolveSourceKey = createSourceResolver(sources);

  // Snapshot delle sole lounge ORIGINALI (quelle già nel repo prima di questo merge), congelato
  // prima del loop: findMatchIndex deve cercare solo qui, mai nell'array mutabile `lounges` che
  // cresce durante il loop. Altrimenti due record nuovi dello stesso batch (entrambi senza match
  // tra le lounge originali) potrebbero combaciare fra loro via il match secondario a
  // prefisso-a-confine-di-parola (findMatchIndex), anche se sono due lounge fisicamente distinte
  // (bug reale: GVA "Marhaba Lounge" / "Marhaba Lounge East Wing", vedi Task 6 report, fix round
  // 2). Le nuove entry vengono sempre appese in coda a `lounges` (mai inserite altrove), quindi
  // ogni indice valido nello snapshot resta un indice valido nell'array mutabile.
  const originalLounges = lounges.slice();

  for (const record of newRecords) {
    const { lounge: newLounge, sources: recSources, access_rules: recRules, notes: recNotes } = record;
    // record.matchKey (facoltativo, messo da scripts/import-socio-data.mjs): la lounge dell'app già
    // associata a questo record tramite l'id del database → corrispondenza esplicita, senza euristiche sul nome.
    const forcedIdx = record.matchKey ? originalLounges.findIndex((l) => l.key === record.matchKey) : -1;
    const matchIdx = forcedIdx !== -1 ? forcedIdx : findMatchIndex(originalLounges, newLounge);

    if (matchIdx === -1) {
      // Non trovata → aggiungere lounge/access_rules/sources/notes del nuovo record così come
      // sono. `aliases` è un campo ausiliario usato solo per il matching di questo modulo (Task
      // 6): non fa parte dello schema RawPilot e non viene persistito.
      const { aliases: _aliases, ...loungeRest } = newLounge;
      if (lounges.some((l) => l.key === newLounge.key)) {
        throw new Error(`mergeAirportFile: chiave lounge duplicata ${newLounge.key} (${iata})`);
      }
      const loungeSourceKey = resolveSourceKey(newLounge.source_key, recSources);
      // status null = l'artefatto non dice nulla sullo stato: per una lounge NUOVA non c'è uno
      // stato curato da preservare, e l'artefatto la elenca come lounge esistente → 'active'.
      // Uno status esplicito (anche temp_closed/closed) resta quello del record.
      lounges.push({ ...loungeRest, status: newLounge.status ?? 'active', source_key: loungeSourceKey });

      for (const rule of recRules) {
        accessRules.push({
          ...rule,
          lounge_key: newLounge.key,
          source_key: resolveSourceKey(rule.source_key, recSources),
        });
      }

      if (recNotes.length > 0) notes[newLounge.key] = [...recNotes];
      options.onResolved?.(record, newLounge.key, 'new');
      continue;
    }

    // Trovata → non toccare le access_rules esistenti di questa lounge salvo le eccezioni (a)-(e)
    // del brief.
    const existingLounge = lounges[matchIdx];
    options.onResolved?.(record, existingLounge.key, 'matched');

    // Refresh (opt-in): la verifica del socio è più recente di quella che abbiamo → i campi che
    // afferma sostituiscono i nostri. Un campo null/vuoto nel record nuovo non cancella mai nulla
    // (il silenzio non è un'affermazione). Tutto ciò che il refresh cambia finisce in options.changes.
    const incomingVerified = newLounge.verified_at ?? null;
    const lastKnown = existingLounge.verified_at ?? base.fetched_on ?? null;
    const refreshing = options.refresh === true && incomingVerified !== null && (lastKnown === null || incomingVerified > lastKnown);
    const log = (field, from, to) => options.changes?.push({ key: existingLounge.key, field, from, to });
    if (refreshing) {
      for (const field of ['operator', 'area', 'side', 'location_note', 'opening_hours_note', 'status']) {
        const next = newLounge[field];
        if (next === null || next === undefined || next === '' || next === existingLounge[field]) continue;
        log(field, existingLounge[field] ?? null, next);
        existingLounge[field] = next;
      }
      existingLounge.verified_at = incomingVerified;
    }

    // (a) se il nuovo record AFFERMA uno stato non attivo (closed/temp_closed) e l'esistente è
    // attivo, aggiorna lo status. Uno status null (campo assente nell'artefatto) non è
    // un'affermazione: la lounge curata resta com'è.
    if (NON_ACTIVE_STATUSES.has(newLounge.status) && existingLounge.status === 'active') {
      existingLounge.status = newLounge.status;
    }

    // (d) rinomina: il nome del nuovo record vince se diverso (è il più recente), stessa key.
    if (newLounge.name !== existingLounge.name) {
      existingLounge.name = newLounge.name;
    }

    // amenities (Task 9): campo nuovo, nessuna lounge pre-esistente nel repo lo aveva prima di
    // questo import — puramente additivo, nessun conflitto da risolvere (a differenza di
    // access_rules, dove va preservato il dettaglio curato esistente). Se il nuovo record la
    // riporta, sovrascrive sempre quella esistente (è la fonte più recente).
    if (newLounge.amenities) {
      existingLounge.amenities = newLounge.amenities;
    }

    // (f) program_id VALUTATI dall'artefatto per questa lounge (evaluated_program_ids: i 5
    // programmi di `acc`, sempre presenti anche quando il valore è "No"): la verifica
    // dell'artefatto è più recente di quella curata, quindi per QUESTI program_id prevale.
    //   - il nuovo record non ha regola (acc "No" / "Via <altro>") → si rimuovono le regole
    //     curate di quel program_id: "No" significa non accessibile con quel programma, quindi
    //     nessuna regola (come per una lounge nuova). Mai lasciare un "gratis" smentito.
    //   - il nuovo record ha una regola gratuita (cost_eur 0) e TUTTE le regole curate di quel
    //     program_id sono già gratuite → si tengono le curate: stesso fatto, ma con il dettaglio
    //     curato (es. "solo voli extra-Schengen", ospiti, bambini) che la regola dell'artefatto non
    //     ha. Sostituirle cancellerebbe restrizioni reali.
    //   - altrimenti (nuova regola incerta, o in disaccordo con le curate) → le curate di quel
    //     program_id vengono sostituite dalla nuova regola.
    // Program_id fuori da evaluated_program_ids (revolut-ultra, direct-..., amex locale, ecc.):
    // mai toccati qui.
    const newRulesByProgram = new Map();
    for (const rule of recRules) {
      newRulesByProgram.set(rule.program_id, [...(newRulesByProgram.get(rule.program_id) ?? []), rule]);
    }
    for (const programId of record.evaluated_program_ids ?? []) {
      const isCurated = (r) => r.lounge_key === existingLounge.key && r.program_id === programId;
      const curated = accessRules.filter(isCurated);
      if (curated.length === 0) continue; // nessuna regola curata: ci pensa (b)+(c) sotto
      const incoming = newRulesByProgram.get(programId) ?? [];
      const agreeFree =
        incoming.length > 0 &&
        incoming.every((r) => r.cost_eur === 0) &&
        curated.every((r) => r.cost_eur === 0);
      if (agreeFree) continue;
      // Sostituzione SUL POSTO (alla posizione della prima regola curata): così un secondo run
      // sullo stesso export rimette le stesse regole nello stesso punto → zero diff (idempotenza).
      const at = accessRules.findIndex(isCurated);
      for (let i = accessRules.length - 1; i >= 0; i--) {
        if (isCurated(accessRules[i])) accessRules.splice(i, 1);
      }
      if (refreshing && JSON.stringify(curated.map((r) => r.cost_eur)) !== JSON.stringify(incoming.map((r) => r.cost_eur))) {
        log(`accesso ${programId}`, curated.map((r) => r.cost_eur), incoming.map((r) => r.cost_eur));
      }
      const replacements = incoming.map((rule) => ({
        ...rule,
        lounge_key: existingLounge.key,
        source_key: resolveSourceKey(rule.source_key, recSources),
      }));
      accessRules.splice(at, 0, ...replacements);
    }

    // Refresh del prezzo diretto: la regola direct-<IATA> del record nuovo sostituisce SUL POSTO quella
    // vecchia se è diversa (stessa posizione → rerun a zero diff). Se il record non ha prezzo non si tocca nulla.
    if (refreshing) {
      for (const rule of recRules) {
        if (!rule.program_id.startsWith('direct-')) continue;
        const at = accessRules.findIndex((r) => r.lounge_key === existingLounge.key && r.program_id === rule.program_id);
        if (at === -1) continue;
        const old = accessRules[at];
        const next = { ...rule, lounge_key: existingLounge.key, source_key: resolveSourceKey(rule.source_key, recSources) };
        const same =
          old.cost_eur === next.cost_eur &&
          old.cost_note === next.cost_note &&
          JSON.stringify(old.conditions) === JSON.stringify(next.conditions);
        if (same) continue;
        log(`prezzo ${rule.program_id}`, old.cost_note ?? old.cost_eur ?? null, next.cost_note ?? next.cost_eur ?? null);
        accessRules[at] = next;
      }
    }

    // (b)+(c) aggiungi solo le access_rules il cui program_id non esiste già per questa
    // lounge_key (confronto per program_id, non per valore: evita duplicati a ogni rerun);
    // registra/deduplica (per url) solo le fonti effettivamente citate dalle regole aggiunte.
    // Il prezzo diretto (direct-<IATA>) resta in questo ramo "solo se assente": un prezzo curato
    // non viene sovrascritto da quello dell'artefatto (decisione di prodotto aperta, vedi
    // Important #4 della review finale).
    const existingProgramIds = new Set(
      accessRules.filter((r) => r.lounge_key === existingLounge.key).map((r) => r.program_id),
    );
    for (const rule of recRules) {
      if (existingProgramIds.has(rule.program_id)) continue;
      const sourceKey = resolveSourceKey(rule.source_key, recSources);
      accessRules.push({ ...rule, lounge_key: existingLounge.key, source_key: sourceKey });
      existingProgramIds.add(rule.program_id);
    }

    // (e) unisci notes[lounge.key] esistenti con quelle nuove, deduplicando per testo uguale.
    if (recNotes.length > 0) {
      const merged = [...(notes[existingLounge.key] ?? [])];
      for (const n of recNotes) {
        if (!merged.includes(n)) merged.push(n);
      }
      notes[existingLounge.key] = merged;
    }
  }

  // Si parte da existing (se c'è) così qualsiasi chiave top-level non conosciuta da questo modulo
  // (es. "effort", presente in ogni file reale ma fuori dallo schema RawPilot) attraversa il
  // merge intatta, anche in un merge no-op; poi si sovrascrivono solo i campi che calcoliamo
  // davvero qui.
  //
  // fetched_on: per un file GIÀ ESISTENTE resta la sua data originale. src/data/pilot.ts applica
  // fetched_on come data di verifica a OGNI regola del file: spostarla alla data dell'artefatto
  // farebbe apparire "verificate il 17/11" anche le regole curate che questo import non ha
  // ricontrollato. Meglio sotto-dichiarare la freschezza delle poche regole nuove/sostituite che
  // sovra-dichiarare quella di tutte le altre. Solo per un aeroporto nuovo si usa fetchedOn.
  return {
    ...(existing ?? {}),
    airport: iata,
    fetched_on: existing?.fetched_on ?? fetchedOn,
    sources,
    lounges,
    access_rules: accessRules,
    notes,
  };
}
