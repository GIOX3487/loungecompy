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

// Trova l'indice della lounge esistente che combacia con newLounge per nome o alias (confronto
// in entrambe le direzioni: nome-esistente↔nome-nuovo, nome-esistente↔alias-nuovo). -1 se nessuna.
function findMatchIndex(lounges, newLounge) {
  const newNameNorm = normalizeName(newLounge.name);
  const aliasNorms = (newLounge.aliases ?? []).map(normalizeName);
  return lounges.findIndex((existingLounge) => {
    const existingNorm = normalizeName(existingLounge.name);
    return existingNorm === newNameNorm || aliasNorms.includes(existingNorm);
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

  for (const record of newRecords) {
    const { lounge: newLounge, sources: recSources, access_rules: recRules, notes: recNotes } = record;
    const matchIdx = findMatchIndex(lounges, newLounge);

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

  return {
    airport: iata,
    fetched_on: fetchedOn,
    sources,
    ...(base.terminals ? { terminals: base.terminals } : {}),
    lounges,
    access_rules: accessRules,
    ...(base.new_programs ? { new_programs: base.new_programs } : {}),
    ...(base.links ? { links: base.links } : {}),
    notes,
  };
}
