#!/usr/bin/env node
// Import del dataset del socio (repo nleone-p4b/loungecompy-web: data/lounges.json, airports.json,
// meta.json) nei dati dell'app. Idempotente: rieseguirlo sugli stessi file non cambia nulla.
//
// Uso:   node scripts/import-socio-data.mjs <cartella-del-clone-del-socio> [--report file.json]
// (senza argomento: ../loungecompy-web o la variabile LCW_SOCIO_DIR)
//
// Cosa fa (il formato del socio è lo stesso dell'artefatto già importato da import-artifact-pilot.mjs,
// quindi si riusano le funzioni di scripts/artifact-import/):
//   - data/pilot/raw/<IATA>.json  lounge, regole d'accesso (con fonte e data di verifica), fonti
//   - data/airports.json          aeroporti nuovi (coordinate dal socio, ICAO/fuso da airport-metadata.json)
//   - data/community-lounge-ids.json  id lounge dell'app → id lounge del database (gli id del socio SONO quelli del DB)
//   - data/pilot/socio-import.json    provenienza: data di aggiornamento del dataset importato
//   - src/data/pilotData.ts       indice dei file raw (rigenerato)
//
// Regole (CLAUDE.md §9): niente dato inventato. Un campo ambiguo o mancante diventa null e la nota
// originale resta in cost_note/conditions. Una lounge già nostra mantiene chiave, link, ospiti e
// dettagli curati; i campi che il socio ha verificato DOPO la nostra ultima verifica si aggiornano
// (vedi mergeAirportFile, opzione refresh) e ogni cambio finisce nel report. Una corrispondenza
// ambigua non viene fusa: si segnala e il record resta fuori.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { buildLoungeRecord } from './artifact-import/buildLounge.mjs';
import { findMatches, mergeAirportFile } from './artifact-import/mergeAirport.mjs';
import {
  PROGRAM_ID_BY_KEY,
  appendArrayEntries,
  compactObject,
  registerDirectPrograms,
} from './import-artifact-pilot.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.join(here, '..');

const ID_RE = /^([a-z]{3})-(\d{1,3})$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const readJsonIfExists = (p) => (fs.existsSync(p) ? readJson(p) : null);
const byKey = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Controlli sul dataset del socio: un errore qui ferma l'import, niente si scrive a metà. */
export function validateSocio({ lounges, airports }) {
  const problems = [];
  const iatas = new Set();
  for (const a of airports) {
    if (!/^[A-Z]{3}$/.test(a.iata ?? '')) problems.push(`aeroporto con IATA non valido: ${a.iata}`);
    if (iatas.has(a.iata)) problems.push(`aeroporto duplicato: ${a.iata}`);
    iatas.add(a.iata);
    const okCoord =
      typeof a.lat === 'number' && typeof a.lon === 'number' && Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180;
    if (!okCoord) problems.push(`${a.iata}: coordinate non valide (${a.lat}, ${a.lon})`);
  }
  const ids = new Set();
  for (const l of lounges) {
    const m = ID_RE.exec(l.id ?? '');
    if (!m) problems.push(`id lounge non valido: ${l.id}`);
    else if (m[1].toUpperCase() !== l.ap) problems.push(`${l.id}: l'id non corrisponde all'aeroporto ${l.ap}`);
    if (ids.has(l.id)) problems.push(`id lounge duplicato: ${l.id}`);
    ids.add(l.id);
    if (!l.name || !String(l.name).trim()) problems.push(`${l.id}: nome mancante`);
    if (!iatas.has(l.ap)) problems.push(`${l.id}: aeroporto ${l.ap} assente da airports.json`);
    if (!DAY_RE.test(l.checked ?? '')) problems.push(`${l.id}: data "checked" mancante o non valida (${l.checked})`);
  }
  if (problems.length > 0) throw new Error('dataset del socio non valido:\n- ' + problems.join('\n- '));
}

/** Aggiunge verified_at (= "checked" del socio) a lounge e regole del record: la data vera, non quella dell'import. */
function stamp(record, checked) {
  record.lounge.verified_at = checked;
  for (const r of record.access_rules) r.verified_at = checked;
  return record;
}

function importAirports(rootDir, socioAirports, usedIatas, metadata, report) {
  const filePath = path.join(rootDir, 'data/airports.json');
  const existing = readJson(filePath);
  const known = new Map(existing.map((a) => [a.iata, a]));

  const toAdd = [];
  for (const a of socioAirports) {
    if (!usedIatas.has(a.iata) || known.has(a.iata)) continue;
    const meta = metadata[a.iata];
    if (!meta) throw new Error(`manca ${a.iata} in scripts/artifact-import/airport-metadata.json (ICAO e fuso orario)`);
    toAdd.push({
      iata: a.iata,
      icao: meta.icao,
      name: a.name,
      city: a.city,
      country: a.country,
      lat: a.lat,
      lon: a.lon,
      timezone: meta.timezone,
      flight_status_url: a.departures ?? null,
    });
  }
  report.newAirports = toAdd.map((a) => a.iata);

  // Solo i campi null di un aeroporto nostro si riempiono dal socio (mai sovrascrivere un dato nostro).
  let text = fs.readFileSync(filePath, 'utf8');
  for (const a of socioAirports) {
    const mine = known.get(a.iata);
    if (mine && mine.flight_status_url === null && a.departures) {
      const lines = text.split('\n');
      const i = lines.findIndex((l) => l.includes(`"iata":"${a.iata}"`));
      if (i !== -1 && lines[i].includes('"flight_status_url":null')) {
        lines[i] = lines[i].replace('"flight_status_url":null', `"flight_status_url":${JSON.stringify(a.departures)}`);
        text = lines.join('\n');
        report.filledFlightUrls.push(a.iata);
      }
    }
  }
  if (text !== fs.readFileSync(filePath, 'utf8')) fs.writeFileSync(filePath, text);
  appendArrayEntries(filePath, toAdd, compactObject);
}

/**
 * @param {{ rootDir?: string, socioDir: string, refresh?: boolean }} options
 *   rootDir: radice del repo (default: quella reale; i test usano una copia temporanea)
 *   socioDir: clone del repo del socio (legge data/lounges.json, airports.json, meta.json)
 */
export function run({ rootDir = defaultRoot, socioDir, refresh = true }) {
  if (!socioDir) throw new Error('socioDir obbligatorio');
  const lounges = readJson(path.join(socioDir, 'data/lounges.json'));
  const airports = readJson(path.join(socioDir, 'data/airports.json'));
  const meta = readJson(path.join(socioDir, 'data/meta.json'));
  validateSocio({ lounges, airports });

  const metadata = readJson(path.join(rootDir, 'scripts/artifact-import/airport-metadata.json'));
  const idsPath = path.join(rootDir, 'data/community-lounge-ids.json');
  const idMap = readJsonIfExists(idsPath) ?? {}; // chiave lounge app → id DB
  const keyByDbId = new Map(Object.entries(idMap).map(([k, id]) => [id, k]));

  const report = {
    updated: meta.updated ?? null,
    airports: 0,
    lounges: 0,
    newAirports: [],
    filledFlightUrls: [],
    newLounges: [], // { id, key }
    matchedLounges: 0,
    refreshed: [], // { key, field, from, to }
    ambiguous: [], // { id, name, candidates }
    skipped: [], // ids non importati
    oursOnly: [], // chiavi nostre senza corrispondente nel dataset del socio
    idConflicts: [], // mapping esistente in disaccordo con la corrispondenza trovata
    unmapped: [], // chiavi nostre senza id DB
    mappedAdded: [],
  };

  const rawDir = path.join(rootDir, 'data/pilot/raw');
  fs.mkdirSync(rawDir, { recursive: true });

  const byAirport = new Map();
  for (const l of lounges) byAirport.set(l.ap, [...(byAirport.get(l.ap) ?? []), l]);

  const resolvedKeyByDbId = new Map(); // id DB → chiave app (dopo il merge)
  const touchedKeys = new Set();

  for (const [iata, entries] of [...byAirport].sort(([a], [b]) => byKey(a, b))) {
    const filePath = path.join(rawDir, `${iata}.json`);
    const existing = readJsonIfExists(filePath);
    const original = existing?.lounges ?? [];

    // 1) record + corrispondenze. Prima l'id del database già mappato, poi nome/alias; più candidati = ambiguo.
    const records = [];
    const claimed = new Map(); // indice lounge nostra → id socio che l'ha rivendicata
    for (const entry of entries) {
      const record = stamp(buildLoungeRecord(entry, PROGRAM_ID_BY_KEY), entry.checked);
      record.id = entry.id;
      const mappedKey = keyByDbId.get(entry.id);
      const mappedIdx = mappedKey ? original.findIndex((l) => l.key === mappedKey) : -1;
      if (mappedIdx !== -1) {
        record.matchKey = mappedKey;
        claimed.set(mappedIdx, [...(claimed.get(mappedIdx) ?? []), entry.id]);
      } else {
        const { indexes } = findMatches(original, record.lounge);
        if (indexes.length > 1) {
          report.ambiguous.push({
            id: entry.id,
            name: entry.name,
            candidates: indexes.map((i) => original[i].key),
          });
          report.skipped.push(entry.id);
          continue;
        }
        if (indexes.length === 1) claimed.set(indexes[0], [...(claimed.get(indexes[0]) ?? []), entry.id]);
      }
      records.push(record);
    }
    // Due record del socio sulla stessa lounge nostra, senza id mappato: non si fonde alla cieca.
    const contested = new Set(
      [...claimed].filter(([, ids]) => ids.length > 1).flatMap(([, ids]) => ids),
    );
    const usable = records.filter((r) => {
      if (!contested.has(r.id) || r.matchKey) return true;
      report.ambiguous.push({ id: r.id, name: r.lounge.name, candidates: ['più record del socio sulla stessa lounge'] });
      report.skipped.push(r.id);
      return false;
    });

    // 2) merge. fetched_on solo per un aeroporto nuovo: la data più recente tra i "checked".
    const fetchedOn = entries.map((e) => e.checked).sort().at(-1);
    const changes = [];
    const merged = mergeAirportFile(existing, usable, iata, fetchedOn, {
      refresh,
      changes,
      onResolved: (record, key, kind) => {
        resolvedKeyByDbId.set(record.id, key);
        touchedKeys.add(key);
        if (kind === 'new') report.newLounges.push({ id: record.id, key });
        else report.matchedLounges += 1;
      },
    });
    registerDirectPrograms(merged);
    report.refreshed.push(...changes.map((c) => ({ ...c, iata })));

    fs.writeFileSync(filePath, JSON.stringify(merged, null, 2) + '\n');
    for (const l of merged.lounges) if (!touchedKeys.has(l.key)) report.oursOnly.push(l.key);
  }

  // Lounge nostre in aeroporti che il socio non ha: tutte "solo nostre".
  for (const f of fs.readdirSync(rawDir).filter((x) => /^[A-Z]{3}\.json$/.test(x))) {
    const iata = f.slice(0, 3);
    if (byAirport.has(iata)) continue;
    for (const l of readJson(path.join(rawDir, f)).lounges) report.oursOnly.push(l.key);
  }
  report.oursOnly = [...new Set(report.oursOnly)].filter((k) => !touchedKeys.has(k)).sort(byKey);

  // 3) aeroporti
  importAirports(rootDir, airports, new Set(byAirport.keys()), metadata, report);

  // 4) mapping chiave app → id DB. Si aggiunge, non si riscrive: un disaccordo è un conflitto da segnalare.
  const nextMap = { ...idMap };
  const dbIdUsedBy = new Map(Object.entries(idMap).map(([k, id]) => [id, k]));
  for (const [dbId, key] of resolvedKeyByDbId) {
    if (nextMap[key] === dbId) continue;
    if (Object.hasOwn(nextMap, key) || dbIdUsedBy.has(dbId)) {
      report.idConflicts.push({ id: dbId, key, mappedKey: dbIdUsedBy.get(dbId) ?? null, mappedId: nextMap[key] ?? null });
      continue;
    }
    nextMap[key] = dbId;
    dbIdUsedBy.set(dbId, key);
    report.mappedAdded.push({ key, id: dbId });
  }
  const sorted = Object.fromEntries(Object.entries(nextMap).sort(([a], [b]) => byKey(a, b)));
  fs.writeFileSync(idsPath, JSON.stringify(sorted, null, 2) + '\n');

  // 5) provenienza
  fs.writeFileSync(
    path.join(rootDir, 'data/pilot/socio-import.json'),
    JSON.stringify(
      {
        source: 'nleone-p4b/loungecompy-web (data/lounges.json, airports.json, meta.json)',
        updated: meta.updated ?? null,
        airports: airports.length,
        lounges: lounges.length,
      },
      null,
      2,
    ) + '\n',
  );

  // 6) riepilogo (dopo i merge: conteggi reali dell'app)
  const allRaw = fs.readdirSync(rawDir).filter((x) => /^[A-Z]{3}\.json$/.test(x));
  report.airports = allRaw.length;
  report.lounges = allRaw.reduce((n, f) => n + readJson(path.join(rawDir, f)).lounges.length, 0);
  const allKeys = allRaw.flatMap((f) => readJson(path.join(rawDir, f)).lounges.map((l) => l.key));
  report.unmapped = allKeys.filter((k) => !Object.hasOwn(sorted, k)).sort(byKey);
  return report;
}

function summarize(r) {
  const lines = [
    `import-socio-data (dataset del ${r.updated}): ${r.airports} aeroporti, ${r.lounges} lounge nell'app.`,
    `  aeroporti nuovi: ${r.newAirports.join(' ') || '-'}`,
    `  lounge nuove: ${r.newLounges.length}; già presenti e riconosciute: ${r.matchedLounges}; campi aggiornati: ${r.refreshed.length}`,
    `  corrispondenze ambigue (non importate): ${r.ambiguous.length}`,
    `  solo nostre (non nel dataset del socio): ${r.oursOnly.length} ${r.oursOnly.join(' ')}`,
    `  senza id database: ${r.unmapped.length} ${r.unmapped.join(' ')}`,
    `  conflitti sugli id: ${r.idConflicts.length}`,
  ];
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const reportAt = args.indexOf('--report');
  const reportFile = reportAt === -1 ? null : args.splice(reportAt, 2)[1];
  const socioDir = path.resolve(args[0] ?? process.env.LCW_SOCIO_DIR ?? path.join(defaultRoot, '../loungecompy-web'));
  const report = run({ socioDir });
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
  // Indice dei file raw per Metro (non supporta import dinamici).
  execFileSync(process.execPath, [path.join(here, 'gen-pilot-index.mjs')], { stdio: 'inherit' });
  console.log(summarize(report));
  if (report.ambiguous.length > 0) console.log(JSON.stringify(report.ambiguous, null, 2));
}
