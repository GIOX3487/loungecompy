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
  const newNameNorm = normalizeName(newLounge.name);
  const aliasNorms = (newLounge.aliases ?? []).map(normalizeName);

  const exactIdx = lounges.findIndex((existingLounge) => {
    const existingNorm = normalizeName(existingLounge.name);
    return existingNorm === newNameNorm || aliasNorms.includes(existingNorm);
  });
  if (exactIdx !== -1) return exactIdx;

  return lounges.findIndex((existingLounge) => {
    const existingNorm = normalizeName(existingLounge.name);
    return (
      isWordBoundaryPrefix(existingNorm, newNameNorm) || isWordBoundaryPrefix(newNameNorm, existingNorm)
    );
  });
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

/**
 * @param {import('../../src/data/pilot.ts').RawPilot | null} existing
 * @param {ReturnType<typeof import('./buildLounge.mjs').buildLoungeRecord>[]} newRecords
 * @param {string} iata
 * @param {string} fetchedOn
 * @returns {import('../../src/data/pilot.ts').RawPilot}
 */
export function mergeAirportFile(existing, newRecords, iata, fetchedOn) {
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
    const matchIdx = findMatchIndex(originalLounges, newLounge);

    if (matchIdx === -1) {
      // Non trovata → aggiungere lounge/access_rules/sources/notes del nuovo record così come
      // sono. `aliases` è un campo ausiliario usato solo per il matching di questo modulo (Task
      // 6): non fa parte dello schema RawPilot e non viene persistito.
      const { aliases: _aliases, ...loungeRest } = newLounge;
      const loungeSourceKey = resolveSourceKey(newLounge.source_key, recSources);
      lounges.push({ ...loungeRest, source_key: loungeSourceKey });

      for (const rule of recRules) {
        accessRules.push({
          ...rule,
          lounge_key: newLounge.key,
          source_key: resolveSourceKey(rule.source_key, recSources),
        });
      }

      if (recNotes.length > 0) notes[newLounge.key] = [...recNotes];
      continue;
    }

    // Trovata → non toccare le access_rules esistenti di questa lounge salvo le eccezioni (a)-(e)
    // del brief.
    const existingLounge = lounges[matchIdx];

    // (a) se il nuovo record non è 'active' e l'esistente lo è, aggiorna lo status.
    if (newLounge.status !== 'active' && existingLounge.status === 'active') {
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

    // (b)+(c) aggiungi solo le access_rules il cui program_id non esiste già per questa
    // lounge_key (confronto per program_id, non per valore: evita duplicati a ogni rerun);
    // registra/deduplica (per url) solo le fonti effettivamente citate dalle regole aggiunte.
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
  return {
    ...(existing ?? {}),
    airport: iata,
    fetched_on: fetchedOn,
    sources,
    lounges,
    access_rules: accessRules,
    notes,
  };
}
