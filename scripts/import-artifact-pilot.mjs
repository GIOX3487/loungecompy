#!/usr/bin/env node
// CLI di import: legge il dataset grezzo dell'artefatto del socio
// (scripts/artifact-import/source/{db.json,airports.json,programs.json} + airport-metadata.json)
// e lo trasforma, tramite le funzioni pure già approvate (Task 2-6), in:
//   - data/pilot/raw/<IATA>.json  (uno per ciascuno dei 31 aeroporti del dataset)
//   - data/airports.json          (aggiunge i 26 aeroporti nuovi, non tocca i 5 esistenti)
//   - data/programs.json          (aggiunge amex-platinum/diners-club, idempotente)
//
// Non inventa dati: ogni campo scritto viene letto da una fonte della fixture
// (db.json/airports.json/airport-metadata.json) o da una delle 5 mappature fisse
// chiave-breve→program_id indicate nel brief del Task 7.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildLoungeRecord } from './artifact-import/buildLounge.mjs';
import { mergeAirportFile } from './artifact-import/mergeAirport.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.join(here, '..');

// Le uniche 5 chiavi brevi presenti in scripts/artifact-import/source/programs.json; la
// mappatura verso i program_id del repo è fissa (brief Task 7, punto 1), non derivata dal
// contenuto del file (che porta solo id/nome/gruppo, non il program_id del repo).
export const PROGRAM_ID_BY_KEY = {
  pp: 'priority-pass',
  lk: 'loungekey',
  dp: 'dragonpass',
  amex: 'amex-platinum',
  diners: 'diners-club',
};

const NEW_BASE_PROGRAMS = [
  { id: 'amex-platinum', type: 'card', name: 'Amex Platinum', issuer: 'American Express', network: null },
  { id: 'diners-club', type: 'card', name: 'Diners Club', issuer: 'Diners Club International', network: null },
];

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function readJsonIfExists(p) {
  return fs.existsSync(p) ? readJson(p) : null;
}

// Serializza un oggetto come singola riga compatta `{"a":1,"b":2}` (nessuno spazio), lo stile
// già usato per le entry di data/airports.json.
export function compactObject(obj) {
  return JSON.stringify(obj);
}

// Serializza un oggetto come singola riga con spazi `{ "a": 1, "b": 2 }`, lo stile già usato
// per le entry di data/programs.json.
function spacedObject(obj) {
  const body = Object.entries(obj)
    .map(([k, v]) => `"${k}": ${JSON.stringify(v)}`)
    .join(', ');
  return `{ ${body} }`;
}

// Appende nuove entry a un array JSON su disco formattato "un'entry per riga", senza
// toccare un solo byte delle entry già presenti: le 5/6 originali devono restare
// byte-identiche. `format` sceglie lo stile della entry (compactObject o spacedObject) in
// modo da restare coerenti con lo stile già in uso in quel file.
export function appendArrayEntries(filePath, newEntries, format) {
  if (newEntries.length === 0) return;
  const text = fs.readFileSync(filePath, 'utf8');
  const closeIdx = text.lastIndexOf(']');
  const head = text.slice(0, closeIdx).replace(/\s+$/, '');
  const body = newEntries.map((e) => '  ' + format(e)).join(',\n');
  fs.writeFileSync(filePath, `${head},\n${body}\n]\n`);
}

// Le regole dirette (program_id `direct-<IATA>`, prodotte da buildLoungeRecord/Task 5 per i
// prezzi non legati a un programma) non corrispondono a nessuno degli 8 program_id base né a
// un new_programs esistente per un aeroporto nuovo: senza una entry in new_programs,
// src/domain/pilot.test.ts le rifiuterebbe come "programma sconosciuto". Qui si registra, per
// ogni aeroporto, solo gli id effettivamente usati da una access_rule e non ancora noti — mai
// un id inventato, sempre lo stesso schema già usato a mano per direct-FCO/direct-MXP/
// direct-NAP ("Acquisto diretto <IATA>"), idempotente (un id già presente non viene duplicato).
export function registerDirectPrograms(merged) {
  const known = new Set((merged.new_programs ?? []).map((p) => p.id));
  const used = new Set(
    merged.access_rules.filter((r) => r.program_id.startsWith('direct-')).map((r) => r.program_id),
  );
  const toAdd = [...used].filter((id) => !known.has(id)).sort();
  if (toAdd.length === 0) return;
  merged.new_programs = [
    ...(merged.new_programs ?? []),
    ...toAdd.map((id) => ({
      id,
      type: 'direct',
      name: `Acquisto diretto ${id.slice('direct-'.length)}`,
      issuer: null,
      network: null,
    })),
  ];
}

function importRawFiles(rootDir, db, programIdByKey) {
  const rawDir = path.join(rootDir, 'data/pilot/raw');
  fs.mkdirSync(rawDir, { recursive: true });

  const byAirport = new Map();
  for (const entry of db) {
    const list = byAirport.get(entry.ap) ?? [];
    list.push(entry);
    byAirport.set(entry.ap, list);
  }

  for (const [iata, entries] of byAirport) {
    const newRecords = entries.map((entry) => buildLoungeRecord(entry, programIdByKey));
    // fetched_on: la data più recente tra i "checked" delle entry di questo aeroporto nel
    // dataset dell'artefatto — riflette quando i dati sono stati davvero verificati, non la
    // data di esecuzione di questo script.
    const fetchedOn = entries.map((e) => e.checked).sort().at(-1);

    const filePath = path.join(rawDir, `${iata}.json`);
    const existing = readJsonIfExists(filePath);
    const merged = mergeAirportFile(existing, newRecords, iata, fetchedOn);
    registerDirectPrograms(merged);

    fs.writeFileSync(filePath, JSON.stringify(merged, null, 2) + '\n');
  }

  return [...byAirport.keys()];
}

function updateAirportsRegistry(rootDir, artifactAirports, metadata) {
  const filePath = path.join(rootDir, 'data/airports.json');
  const existing = readJson(filePath);
  const existingIatas = new Set(existing.map((a) => a.iata));

  const toAdd = artifactAirports
    .filter((a) => !existingIatas.has(a.iata))
    .map((a) => {
      const meta = metadata[a.iata];
      return {
        iata: a.iata,
        icao: meta.icao,
        name: a.name,
        city: a.city,
        country: a.country,
        lat: meta.lat,
        lon: meta.lon,
        timezone: meta.timezone,
        flight_status_url: a.departures ?? null,
      };
    });

  appendArrayEntries(filePath, toAdd, compactObject);
}

function updateProgramsRegistry(rootDir) {
  const filePath = path.join(rootDir, 'data/programs.json');
  const existing = readJson(filePath);
  const existingIds = new Set(existing.map((p) => p.id));
  const toAdd = NEW_BASE_PROGRAMS.filter((p) => !existingIds.has(p.id));
  appendArrayEntries(filePath, toAdd, spacedObject);
}

/**
 * @param {{ rootDir?: string }} [options]  rootDir: radice del repo (default: quella reale);
 *   usato dal test della CLI per lavorare su una copia in una directory temporanea.
 */
export function run({ rootDir = defaultRoot } = {}) {
  const sourceDir = path.join(rootDir, 'scripts/artifact-import/source');
  const db = readJson(path.join(sourceDir, 'db.json'));
  const artifactAirports = readJson(path.join(sourceDir, 'airports.json'));
  const metadata = readJson(path.join(rootDir, 'scripts/artifact-import/airport-metadata.json'));

  const iatas = importRawFiles(rootDir, db, PROGRAM_ID_BY_KEY);
  updateAirportsRegistry(rootDir, artifactAirports, metadata);
  updateProgramsRegistry(rootDir);

  return { airportCount: iatas.length, loungeCount: db.length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { airportCount, loungeCount } = run();
  console.log(`import-artifact-pilot: ${airportCount} aeroporti, ${loungeCount} lounge importate.`);
}
