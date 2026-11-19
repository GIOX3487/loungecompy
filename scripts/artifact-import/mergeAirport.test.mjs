import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeAirportFile } from './mergeAirport.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// Dati REALI del pilota, come stanno nel repo oggi (non copie a mano): se questi file cambiano
// forma, questi test lo segnalano.
const existingFCO = readJson(path.join(here, '../../data/pilot/raw/FCO.json'));
const existingBGY = readJson(path.join(here, '../../data/pilot/raw/BGY.json'));

// -----------------------------------------------------------------------------------------
// Fixture: output REALE di buildLoungeRecord (Task 5, già approvato) per entry REALI di
// scripts/artifact-import/source/db.json, generate una volta con un mini-script throwaway
// (node scripts/artifact-import/_gen_fixtures.mjs, poi cancellato) e incollate qui come dati
// letterali — questo file di test non importa buildLounge.mjs, resta indipendente dal Task 5.
// programIdByKey usata per generarle: { pp: 'priority-pass', lk: 'loungekey', dp: 'dragonpass',
// amex: 'amex-platinum', diners: 'diners-club' } (Task 3).
// -----------------------------------------------------------------------------------------

// db.json id "fco-1": "Plaza Premium Lounge (T1)" — nome quasi identico a quello esistente
// "Plaza Premium Lounge T1" (fco-plaza-premium-t1): deve riconoscerla come la stessa lounge.
const FCO_1_PLAZA_T1 = {
  lounge: {
    key: 'fco-plaza-premium-lounge-t1',
    name: 'Plaza Premium Lounge (T1)',
    terminal_code: null,
    operator: 'Plaza Premium Group',
    area: 'schengen',
    side: 'airside',
    location_note:
      'T1 · molo A · airside · Schengen · nessun controllo passaporti — Partenze Schengen T1, dopo i controlli di sicurezza, livello mezzanino',
    opening_hours_note: '04:30-21:30 tutti i giorni',
    status: 'active',
    source_key: 's1',
    aliases: ['Plaza Premium Lounge Schengen T1', 'FCO4 Plaza Premium Lounge'],
    amenities: {
      food: 'Buffet caldo e freddo (fonte rivenditore); dettaglio orari pasti n.d.',
      bar: 'Alcolici standard inclusi; brand premium a pagamento (PP)',
      beer: 'alla spina',
      shower: 'Sì, a pagamento (importo n.d.) – soggetta a disponibilità',
      other: 'Accesso disabili; aria condizionata; carta digitale PP accettata',
    },
  },
  sources: [
    { key: 's1', type: 'network', url: 'https://www.prioritypass.com', note: 'prioritypass.com – letto 17/11/2026' },
    { key: 's2', type: 'network', url: 'https://airport.mastercard.com', note: 'airport.mastercard.com – letto 17/11/2026' },
    { key: 's3', type: 'operator_site', url: 'https://www.plazapremiumlounge.com', note: 'plazapremiumlounge.com – letto 17/11/2026' },
    { key: 's4', type: 'review', url: 'https://loungepair.com', note: 'loungepair.com (rivenditore) – letto 17/11/2026' },
  ],
  access_rules: [
    { lounge_key: 'fco-plaza-premium-lounge-t1', program_id: 'priority-pass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ["Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)"], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t1', program_id: 'loungekey', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ["Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)"], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t1', program_id: 'dragonpass', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ["Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)"], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t1', program_id: 'amex-platinum', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ["Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)"], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t1', program_id: 'diners-club', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ["Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)"], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t1', program_id: 'direct-FCO', cost_eur: 44, cost_note: "€44 online (sito Plaza Premium, prezzo 'da'); rivenditori €37–40 per 3 h. Sotto i 2 anni gratis", guests_allowed: null, guest_cost_eur: null, conditions: ["Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)"], valid_from: null, valid_to: null, source_key: 's3' },
  ],
  notes: ["PP descrive la posizione come 'Landside' ma poi 'dopo i controlli di sicurezza': è airside (vedi conflitti). Serve carta d'imbarco della stessa data."],
};

// db.json id "fco-4": "Prima Vista Lounge – Domus (T1)", status "da verificare" nell'artefatto.
// NB: nessuna entry di db.json ha letteralmente status "chiusa" — usiamo lo stato realmente
// presente nei dati ("da verificare" → buildLoungeRecord lo forza a 'temp_closed', mai 'active'
// per un valore non riconosciuto): verifica comunque la stessa regola di merge (a) del brief,
// "se il nuovo non è active e l'esistente lo è, aggiorna lo status".
const FCO_4_DOMUS = {
  lounge: {
    key: 'fco-prima-vista-lounge-domus-t1',
    name: 'Prima Vista Lounge – Domus (T1)',
    terminal_code: null,
    operator: 'Aviapartner',
    area: 'schengen',
    side: 'airside',
    location_note:
      'T1 · molo A · airside · Schengen · nessun controllo passaporti — Mezzanino vicino alla food court e ai gate A11-A86 (rivenditore)',
    opening_hours_note: 'n.d.',
    status: 'temp_closed',
    source_key: 's1',
    aliases: ['Prima Vista Domus', 'Prima Vista Lounge T1 (vecchia)'],
    amenities: { food: 'n.d.', bar: 'n.d.', beer: 'n.d.', shower: 'n.d.', other: 'n.d.' },
  },
  sources: [
    { key: 's1', type: 'network', url: 'https://www.prioritypass.com', note: 'prioritypass.com – letto 17/11/2026' },
    { key: 's2', type: 'review', url: 'https://theflightclub.it', note: 'theflightclub.it (fonte secondaria) – letto 17/11/2026' },
    { key: 's3', type: 'review', url: 'https://layoverindex.com', note: 'LayoverIndex – 30/05/2026' },
  ],
  access_rules: [
    { lounge_key: 'fco-prima-vista-lounge-domus-t1', program_id: 'dragonpass', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-prima-vista-lounge-domus-t1', program_id: 'diners-club', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-prima-vista-lounge-domus-t1', program_id: 'direct-FCO', cost_eur: null, cost_note: 'Da verificare', guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's3' },
  ],
  notes: ["Probabilmente chiusa: non è più su Priority Pass né su LoungeKey ed è stata sostituita dalla nuova Prima Vista T1 (da confermare con ADR o Aviapartner). Non compare più nelle liste Priority Pass e LoungeKey di FCO (17/11/2026). A settembre 2025 un blog annunciava la chiusura imminente della vecchia Prima Vista T1. Probabilmente chiusa/sostituita: serve conferma da ADR o Aviapartner."],
};

// db.json id "fco-6": "Plaza Premium Lounge (T3)" — caso letterale del brief: nome quasi
// identico a "Plaza Premium Lounge T3" (fco-plaza-premium-t3), case/spazi/parentesi-insensitive.
const FCO_6_PLAZA_T3 = {
  lounge: {
    key: 'fco-plaza-premium-lounge-t3',
    name: 'Plaza Premium Lounge (T3)',
    terminal_code: null,
    operator: 'Plaza Premium Group',
    area: null,
    side: 'airside',
    location_note:
      'T3 · area E (Tax Free Mall) · airside · extra-Schengen · dopo i passaporti — Partenze extra-Schengen, zona E, livello superiore (secondo piano)',
    opening_hours_note: '05:00-22:30 tutti i giorni (sito Plaza Premium 17/11/2026)',
    status: 'active',
    source_key: 's1',
    aliases: ['FCO2 Plaza Premium Lounge', 'Plaza Premium Lounge Extra Schengen'],
    amenities: {
      food: 'Cibo fresco, snack (rivenditore)',
      bar: 'Alcolici standard; brand premium a pagamento (PP)',
      beer: 'alla spina',
      shower: 'Sì, a pagamento (importo n.d.)',
      other: 'Circa 1.000 mq, 300 posti (blog); accesso disabili',
    },
  },
  sources: [
    { key: 's1', type: 'network', url: 'https://www.prioritypass.com', note: 'prioritypass.com – letto 17/11/2026' },
    { key: 's2', type: 'operator_site', url: 'https://www.plazapremiumlounge.com', note: 'plazapremiumlounge.com – letto 17/11/2026' },
    { key: 's3', type: 'airport_site', url: 'https://www.adr.it', note: 'adr.it – letto 17/11/2026' },
    { key: 's4', type: 'network', url: 'https://airport.mastercard.com', note: 'airport.mastercard.com – letto 17/11/2026' },
  ],
  access_rules: [
    { lounge_key: 'fco-plaza-premium-lounge-t3', program_id: 'priority-pass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 2 ore con PP'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t3', program_id: 'loungekey', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 2 ore con PP'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t3', program_id: 'dragonpass', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 2 ore con PP'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t3', program_id: 'amex-platinum', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 2 ore con PP'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t3', program_id: 'diners-club', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 2 ore con PP'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-plaza-premium-lounge-t3', program_id: 'direct-FCO', cost_eur: 53, cost_note: '€53 (pagina offerte Plaza Premium, promo €42,40); rivenditori ≈ €45 per 3 h, €83 per 6 h. Sotto i 2 anni gratis', guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 2 ore con PP'], valid_from: null, valid_to: null, source_key: 's2' },
  ],
  notes: ['Solo voli extra-Schengen. Carta d’imbarco della stessa data. ADR elenca compagnie convenzionate per i passeggeri premium.'],
};

// db.json id "fco-7": "Prima Vista Lounge – Portus (T3)" — il secondo test del brief: la
// lounge esistente "fco-prima-vista-portus" non deve perdere le sue access_rules originali.
const FCO_7_PORTUS = {
  lounge: {
    key: 'fco-prima-vista-lounge-portus-t3',
    name: 'Prima Vista Lounge – Portus (T3)',
    terminal_code: null,
    operator: 'Aviapartner',
    area: null,
    side: 'airside',
    location_note:
      "T3 · area E · airside · extra-Schengen · dopo i passaporti — Piano terra, vicino ai gate E51-61 (PP); ADR: area d'imbarco E31-61",
    opening_hours_note: '05:45-22:45 tutti i giorni',
    status: 'active',
    source_key: 's1',
    aliases: ['Prima Vista Portus', 'FCO6'],
    amenities: {
      food: "Cibo e bevande, opzioni vegetariane (ADR); 'food corner' dal caffè alla cena",
      bar: 'Alcolici standard e premium (PP: extra a pagamento)',
      beer: 'n.d.',
      shower: 'Sì (ADR: toilette e docce); se a pagamento n.d.',
      other: 'Wi-Fi, stampante, TV, prese di ricarica, info voli; strutture per conferenze. 550 mq, 146 posti (blog)',
    },
  },
  sources: [
    { key: 's1', type: 'network', url: 'https://www.prioritypass.com', note: 'prioritypass.com – letto 17/11/2026' },
    { key: 's2', type: 'network', url: 'https://airport.mastercard.com', note: 'airport.mastercard.com – letto 17/11/2026' },
    { key: 's3', type: 'airport_site', url: 'https://www.adr.it', note: 'adr.it – letto 17/11/2026' },
    { key: 's4', type: 'review', url: 'https://airtravelgenius.com', note: 'airtravelgenius.com (fonte secondaria) – letto 17/11/2026' },
  ],
  access_rules: [
    { lounge_key: 'fco-prima-vista-lounge-portus-t3', program_id: 'priority-pass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore; ingresso fino a 3 ore prima; solo voli non Schengen'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-prima-vista-lounge-portus-t3', program_id: 'loungekey', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore; ingresso fino a 3 ore prima; solo voli non Schengen'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-prima-vista-lounge-portus-t3', program_id: 'dragonpass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['fonte secondaria', 'Massimo 3 ore; ingresso fino a 3 ore prima; solo voli non Schengen'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-prima-vista-lounge-portus-t3', program_id: 'diners-club', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore; ingresso fino a 3 ore prima; solo voli non Schengen'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-prima-vista-lounge-portus-t3', program_id: 'direct-FCO', cost_eur: 40, cost_note: '€40 adulti, bambini 2–12 anni €15, sotto i 2 anni gratis (ADR)', guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore; ingresso fino a 3 ore prima; solo voli non Schengen'], valid_from: null, valid_to: null, source_key: 's3' },
  ],
  notes: [],
};

// db.json id "fco-8": "HelloSky Arrival Lounge & Air Rooms" — genuinely nuova: non esiste
// nessuna lounge "HelloSky" in data/pilot/raw/FCO.json (è solo citata nelle note come "non
// inclusa, da verificare se operativa").
const FCO_8_HELLOSKY = {
  lounge: {
    key: 'fco-hellosky-arrival-lounge-air-rooms',
    name: 'HelloSky Arrival Lounge & Air Rooms',
    terminal_code: null,
    operator: 'HelloSky (GIS)',
    area: null,
    side: 'landside',
    location_note:
      "Edificio separato davanti ai T1/T3 · landside · prima dei controlli — Livello superiore, passerella coperta seguendo 'Stazione' poi 'Arrival Lounge & Day Rooms'",
    opening_hours_note: '06:00-22:00 (rivenditore); altre fonti 06:00-23:00',
    status: 'active',
    source_key: 's1',
    aliases: ['HelloSky Air Rooms & Lounge', 'HelloSky Lounge'],
    amenities: {
      food: 'Buffet; piatti caldi ordinabili per ogni esigenza alimentare (ADR)',
      bar: 'Alcolici e birra/vino (rivenditore)',
      beer: 'n.d.',
      shower: 'Sì, a pagamento (25 EUR secondo blog; da confermare)',
      other: '29 Air Rooms (camere a ore/notti), sale riunioni a pagamento, reception 24h, parcheggio executive. Unica lounge arrivi di FCO.',
    },
  },
  sources: [
    { key: 's1', type: 'airport_site', url: 'https://www.adr.it', note: 'adr.it – letto 17/11/2026' },
    { key: 's2', type: 'review', url: 'https://loungepair.com', note: 'loungepair.com (rivenditore) – letto 17/11/2026' },
    { key: 's3', type: 'network', url: 'https://www.prioritypass.com', note: 'prioritypass.com – letto 17/11/2026' },
    { key: 's4', type: 'review', url: 'https://layoverindex.pages.dev', note: 'layoverindex.pages.dev (fonte secondaria) – letto 17/11/2026' },
  ],
  access_rules: [
    { lounge_key: 'fco-hellosky-arrival-lounge-air-rooms', program_id: 'dragonpass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['fonte secondaria'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-hellosky-arrival-lounge-air-rooms', program_id: 'diners-club', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-hellosky-arrival-lounge-air-rooms', program_id: 'direct-FCO', cost_eur: null, cost_note: '≈ €25 a persona (rivenditori); doccia premium €25. Listino ufficiale non trovato', guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's2' },
  ],
  notes: ["Utilizzabile anche all'arrivo e senza carta d'imbarco: è prima della sicurezza.", 'Tel: +39 0697150200', 'Email: inforoma@hellosky.travel'],
};

// db.json id "fco-9" e "fco-10": nomi identici (non solo "quasi") a due lounge già presenti in
// FCO.json (fco-ita-piazza-di-spagna, fco-ita-hangar) — buon controllo aggiuntivo che il match
// esatto funzioni e aggiunga solo le nuove access_rules (nuovi program_id amex-platinum/direct-FCO,
// diversi dagli id originali direct-ITA-FCO/ita-volare-*), senza duplicare le lounge.
// NB: il brief descrive "ITA Airways Hangar Lounge" come lounge "nuova" per FCO — in realtà è già
// in data/pilot/raw/FCO.json (key fco-ita-hangar): la teniamo comunque, come caso di match esatto.
const FCO_9_ITA_PIAZZA = {
  lounge: {
    key: 'fco-ita-airways-lounge-piazza-di-spagna',
    name: 'ITA Airways Lounge Piazza di Spagna',
    terminal_code: null,
    operator: 'ITA Airways',
    area: null,
    side: 'airside',
    location_note: 'T3 · area E · airside · extra-Schengen · dopo i passaporti — Area d\'imbarco E11-E24',
    opening_hours_note: '06:00-23:00',
    status: 'active',
    source_key: 's1',
    aliases: ['Piazza di Spagna'],
    amenities: {
      food: 'Colazione e servizio giornaliero; cucina (fonti di settore/blog)',
      bar: 'n.d.',
      beer: 'n.d.',
      shower: 'n.d.',
      other: "Circa 1.000 mq, 200 posti all'apertura (2022)",
    },
  },
  sources: [
    { key: 's1', type: 'airport_site', url: 'https://www.adr.it', note: 'adr.it – letto 17/11/2026' },
    { key: 's2', type: 'operator_site', url: 'https://www.ita-airways.com', note: 'ita-airways.com – letto 17/11/2026' },
  ],
  access_rules: [
    { lounge_key: 'fco-ita-airways-lounge-piazza-di-spagna', program_id: 'amex-platinum', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Solo carte co-branded ITA Airways Amex (Platino; Oro 2 voucher/anno)'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-ita-airways-lounge-piazza-di-spagna', program_id: 'direct-FCO', cost_eur: 49, cost_note: '≈ €49 (rivenditore); acquistabile solo con volo operato da ITA Airways, tariffe stagionali sul sito ITA', guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's2' },
  ],
  notes: ['Dal 1/4/2026 ITA è in Star Alliance: accesso Star Gold e business Star Alliance (blog). Lounge di compagnia: fuori dal perimetro carte di LoungeCompy.'],
};

const FCO_10_ITA_HANGAR = {
  lounge: {
    key: 'fco-ita-airways-hangar-lounge',
    name: 'ITA Airways Hangar Lounge',
    terminal_code: null,
    operator: 'ITA Airways',
    area: 'schengen',
    side: 'airside',
    location_note: 'T1 · molo A · airside · Schengen — Mezzanino T1 (blog); gate A61-A83 (fonte secondaria)',
    opening_hours_note: '05:30-23:00 (fonte secondaria)',
    status: 'active',
    source_key: 's1',
    aliases: ['Hangar by ITA Airways'],
    amenities: { food: 'Open kitchen e bancone bar (blog)', bar: 'n.d.', beer: 'n.d.', shower: 'n.d.', other: 'n.d.' },
  },
  sources: [
    { key: 's1', type: 'operator_site', url: 'https://www.ita-airways.com', note: 'ita-airways.com – letto 17/11/2026' },
    { key: 's2', type: 'review', url: 'https://aeropuertosdelmundo.net', note: 'aeropuertosdelmundo.net (fonte secondaria) – letto 17/11/2026' },
  ],
  access_rules: [
    { lounge_key: 'fco-ita-airways-hangar-lounge', program_id: 'amex-platinum', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'fco-ita-airways-hangar-lounge', program_id: 'direct-FCO', cost_eur: null, cost_note: 'No', guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
  ],
  notes: ['Business ITA/Lufthansa Group, élite Miles&More, Star Alliance Gold.'],
};

const newRecordsForFCO = [FCO_1_PLAZA_T1, FCO_4_DOMUS, FCO_6_PLAZA_T3, FCO_7_PORTUS, FCO_8_HELLOSKY, FCO_9_ITA_PIAZZA, FCO_10_ITA_HANGAR];

// db.json id "bgy-2": "Check-in Lounge (ex Landside VIP Lounge)", aliases ["Landside VIP
// Lounge", "BGY Landside VIP Lounge"] — IL caso reale di rinomina: data/pilot/raw/BGY.json ha
// oggi una lounge chiamata letteralmente "Landside VIP Lounge" (key "bgy-landside-vip").
const BGY_2_CHECKIN = {
  lounge: {
    key: 'bgy-check-in-lounge-ex-landside-vip-lounge',
    name: 'Check-in Lounge (ex Landside VIP Lounge)',
    terminal_code: null,
    operator: 'SACBO (aeroporto)',
    area: null,
    side: 'landside',
    location_note:
      'Terminal unico · area partenze/check-in · landside · prima della sicurezza — Area partenze accanto ai controlli di sicurezza, di fronte alla biglietteria, vicino alla nuova area negozi',
    opening_hours_note: '04:30-21:30 (SACBO); PP/LoungeKey 04:30-20:00, variabili secondo i voli',
    status: 'active',
    source_key: 's1',
    aliases: ['Landside VIP Lounge', 'BGY Landside VIP Lounge'],
    amenities: {
      food: 'Bevande analcoliche e rinfreschi (PP)',
      bar: 'Analcolici (PP); alcolici n.d.',
      beer: 'n.d.',
      shower: 'n.d.',
      other: 'Check-in gratuito in lounge con PP; postazioni di lavoro; accesso disabili; Wi-Fi',
    },
  },
  sources: [
    { key: 's1', type: 'network', url: 'https://www.prioritypass.com', note: 'prioritypass.com – letto 17/11/2026' },
    { key: 's2', type: 'network', url: 'https://airport.mastercard.com', note: 'airport.mastercard.com – letto 17/11/2026' },
    { key: 's3', type: 'airport_site', url: 'https://www.milanbergamoairport.it', note: 'milanbergamoairport.it – letto 17/11/2026' },
  ],
  access_rules: [
    { lounge_key: 'bgy-check-in-lounge-ex-landside-vip-lounge', program_id: 'priority-pass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'bgy-check-in-lounge-ex-landside-vip-lounge', program_id: 'loungekey', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'bgy-check-in-lounge-ex-landside-vip-lounge', program_id: 'dragonpass', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'bgy-check-in-lounge-ex-landside-vip-lounge', program_id: 'diners-club', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'bgy-check-in-lounge-ex-landside-vip-lounge', program_id: 'direct-BGY', cost_eur: 18, cost_note: '≈ €18 online / €20 in aeroporto (dato in archivio, non riconfermato il 17/11/2026). Inclusa anche nel servizio BGY TOP (adulto 155 EUR, dal secondo 115 EUR)', guests_allowed: null, guest_cost_eur: null, conditions: ['Massimo 3 ore'], valid_from: null, valid_to: null, source_key: 's3' },
  ],
  notes: ['Da fine 2025, con la nuova area controlli, non esiste più il passaggio diretto lounge→sicurezza che faceva da fast track (blog 02/2026).'],
};

const newRecordsForBGY = [BGY_2_CHECKIN];

// db.json id "zrh-3": "Aspire Lounge E (Midfield)" — ZRH non è tra i 31 aeroporti già in
// data/airports.json: caso reale di "aeroporto nuovo".
const ZRH_3_ASPIRE = {
  lounge: {
    key: 'zrh-aspire-lounge-e-midfield',
    name: 'Aspire Lounge E (Midfield)',
    terminal_code: null,
    operator: 'Swissport (Aspire)',
    area: null,
    side: 'airside',
    location_note: "Dock E · 3° piano · airside · extra-Schengen · dopo i passaporti — Gate E52, 3° piano (ascensore/scale dal 2° piano partenze)",
    opening_hours_note: '06:00-21:00',
    status: 'active',
    source_key: 's1',
    aliases: ['ZRH1', 'Aspire Lounge E'],
    amenities: { food: 'Piatti caldi e freddi, vini regionali', bar: 'n.d.', beer: 'n.d.', shower: 'n.d.', other: 'Vista diretta sulla pista; sala fumatori; dress code' },
  },
  sources: [
    { key: 's1', type: 'airport_site', url: 'https://www.flughafen-zuerich.ch', note: 'flughafen-zuerich.ch – letto 17/11/2026' },
    { key: 's2', type: 'network', url: 'https://www.prioritypass.com', note: 'prioritypass.com – letto 17/11/2026' },
    { key: 's3', type: 'review', url: 'https://layoverindex.com', note: 'LayoverIndex – 31/05/2026' },
  ],
  access_rules: [
    { lounge_key: 'zrh-aspire-lounge-e-midfield', program_id: 'priority-pass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'zrh-aspire-lounge-e-midfield', program_id: 'loungekey', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'zrh-aspire-lounge-e-midfield', program_id: 'dragonpass', cost_eur: 0, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: ['fonte secondaria'], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'zrh-aspire-lounge-e-midfield', program_id: 'diners-club', cost_eur: null, cost_note: null, guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
    { lounge_key: 'zrh-aspire-lounge-e-midfield', program_id: 'direct-ZRH', cost_eur: null, cost_note: "CHF 48 adulti (da 10 anni), bambini 7–9 anni 24 CHF, fino a 6 anni gratis (sito dell'aeroporto)", guests_allowed: null, guest_cost_eur: null, conditions: [], valid_from: null, valid_to: null, source_key: 's1' },
  ],
  notes: ['Tel: +41 43 815 09 68'],
};

const newRecordsForZRH = [ZRH_3_ASPIRE];

// ===========================================================================================

test('aeroporto nuovo (existing=null): avvolge semplicemente i nuovi record', () => {
  const out = mergeAirportFile(null, newRecordsForZRH, 'ZRH', '2026-11-19');
  assert.equal(out.airport, 'ZRH');
  assert.equal(out.fetched_on, '2026-11-19');
  assert.equal(out.lounges.length, newRecordsForZRH.length);
  assert.equal(out.lounges[0].key, 'zrh-aspire-lounge-e-midfield');
  assert.equal(out.access_rules.length, newRecordsForZRH[0].access_rules.length);
  // Solo le fonti effettivamente citate da lounge.source_key o da una access_rule vengono
  // unite (brief, Step 3, punto c: "unire le nuove sources[] referenced"); in questa fixture
  // lounge e tutte le regole citano solo "s1" (flughafen-zuerich.ch), quindi le altre due fonti
  // del record (s2, s3, citate solo nelle condizioni testuali) non compaiono in sources.
  assert.equal(out.sources.length, 1);
  assert.equal(out.sources[0].url, 'https://www.flughafen-zuerich.ch');
});

test('aeroporto esistente: le lounge già presenti non perdono le loro access_rules originali (fco-prima-vista-portus)', () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const prima = existingFCO.access_rules.filter((r) => r.lounge_key === 'fco-prima-vista-portus');
  const dopo = out.access_rules.filter((r) => r.lounge_key === 'fco-prima-vista-portus');
  assert.ok(prima.length > 0);
  assert.ok(dopo.length >= prima.length); // mai di meno
  for (const r of prima) {
    assert.ok(
      dopo.some((d) => d.program_id === r.program_id && d.cost_eur === r.cost_eur && d.cost_note === r.cost_note),
      `regola originale persa: ${r.program_id}`,
    );
  }
});

test("lounge nuova nell'artefatto (assente nel repo) viene aggiunta: HelloSky Arrival Lounge & Air Rooms", () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  assert.ok(out.lounges.some((l) => l.name.includes('HelloSky')));
  assert.equal(existingFCO.lounges.some((l) => l.name.includes('HelloSky')), false, 'precondizione: non doveva già esserci');
});

test('nomi quasi identici si riconoscono come la stessa lounge (case/spazi/parentesi-insensitive: "Plaza Premium Lounge T3" / "(T3)")', () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const key = 'fco-plaza-premium-t3';
  assert.equal(out.lounges.filter((l) => l.key === key).length, 1); // non duplicata
  // il nome aggiornato (artefatto, più recente) vince
  assert.equal(out.lounges.find((l) => l.key === key).name, 'Plaza Premium Lounge (T3)');
});

test('lounge rinominata: il nome esistente combacia con un alias del nuovo record (caso reale BGY: "Landside VIP Lounge" → "Check-in Lounge (ex Landside VIP Lounge)")', () => {
  const landside = existingBGY.lounges.find((l) => /landside/i.test(l.name));
  assert.ok(landside, 'precondizione: data/pilot/raw/BGY.json deve avere una lounge "Landside..."');

  const out = mergeAirportFile(existingBGY, newRecordsForBGY, 'BGY', '2026-11-19');

  // non deve comparire due volte (una volta come lounge vecchia intatta, una come nuova "Check-in Lounge")
  assert.equal(out.lounges.filter((l) => l.key === landside.key || /check-in lounge/i.test(l.name)).length, 1);
  // il nome aggiornato vince (è il più recente)
  assert.match(out.lounges.find((l) => l.key === landside.key).name, /check-in lounge/i);
  // stessa key, nessuna lounge aggiuntiva creata per il rename
  assert.equal(out.lounges.length, existingBGY.lounges.length);
  // le access_rules originali della lounge rinominata restano, più quelle nuove non duplicate per program_id
  const originalProgramIds = new Set(
    existingBGY.access_rules.filter((r) => r.lounge_key === landside.key).map((r) => r.program_id),
  );
  const afterProgramIds = out.access_rules.filter((r) => r.lounge_key === landside.key).map((r) => r.program_id);
  for (const id of originalProgramIds) assert.ok(afterProgramIds.includes(id));
  assert.equal(new Set(afterProgramIds).size, afterProgramIds.length, 'program_id duplicato per la stessa lounge_key');
  // l'altra lounge BGY (HelloSky Milan Bergamo Lounge), assente da newRecordsForBGY, resta intatta
  const hellosky = existingBGY.lounges.find((l) => l.key === 'bgy-hellosky');
  assert.deepEqual(out.lounges.find((l) => l.key === 'bgy-hellosky'), hellosky);
});

test(
  "una lounge esistente attiva passa a non-attiva quando l'artefatto la segna con uno status diverso da 'active' " +
    "(caso reale: fco-4 \"Prima Vista Lounge – Domus (T1)\" ha status artefatto \"da verificare\" → buildLoungeRecord " +
    "lo forza a 'temp_closed', mai 'active' per un valore non riconosciuto; nessuna entry reale di db.json ha " +
    "letteralmente status \"chiusa\", quindi verifichiamo la stessa regola di merge (a) con lo stato realmente presente)",
  () => {
    const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
    const l = out.lounges.find((x) => x.key === 'fco-prima-vista-domus');
    assert.ok(l, 'precondizione: fco-prima-vista-domus deve esistere in FCO.json');
    assert.equal(existingFCO.lounges.find((x) => x.key === 'fco-prima-vista-domus').status, 'active');
    assert.notEqual(l.status, 'active');
    assert.equal(l.status, 'temp_closed');
  },
);

test('lounge presenti solo nel repo (nessun corrispettivo nell\'artefatto) restano intatte', () => {
  // fixture di test dedicata (brief): una lounge sintetica, estranea a newRecordsForFCO, aggiunta
  // a una copia di existingFCO, per verificare che il merge non la tocchi né la perda.
  const soloRepoLounge = {
    key: 'fco-una-lounge-solo-repo',
    name: 'Una Lounge Solo Repo',
    terminal_code: null,
    operator: null,
    area: null,
    side: null,
    location_note: null,
    opening_hours_note: null,
    status: 'active',
    source_key: existingFCO.sources[0].key,
  };
  const existingWithExtra = {
    ...existingFCO,
    lounges: [...existingFCO.lounges, soloRepoLounge],
  };

  const out = mergeAirportFile(existingWithExtra, newRecordsForFCO, 'FCO', '2026-11-19');

  assert.deepEqual(out.lounges.find((l) => l.key === 'fco-una-lounge-solo-repo'), soloRepoLounge);
});

test('idempotenza: unire due volte lo stesso export non duplica nulla', () => {
  const once = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const twice = mergeAirportFile(once, newRecordsForFCO, 'FCO', '2026-11-19');
  assert.equal(twice.lounges.length, once.lounges.length);
  assert.equal(twice.access_rules.length, once.access_rules.length);
  assert.equal(twice.sources.length, once.sources.length);
  assert.deepEqual(twice, once);
});

test('idempotenza: anche il caso di rinomina BGY non duplica al secondo merge', () => {
  const once = mergeAirportFile(existingBGY, newRecordsForBGY, 'BGY', '2026-11-19');
  const twice = mergeAirportFile(once, newRecordsForBGY, 'BGY', '2026-11-19');
  assert.equal(twice.lounges.length, once.lounges.length);
  assert.equal(twice.access_rules.length, once.access_rules.length);
  assert.deepEqual(twice, once);
});

test('sources: deduplica per url e riassegna key solo quando serve evitare collisioni', () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const urls = out.sources.map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length, 'url duplicati in sources');
  const keys = out.sources.map((s) => s.key);
  assert.equal(new Set(keys).size, keys.length, 'key duplicate in sources');
  // prioritypass.com è citata sia da existingFCO (s13) che da più newRecords (s1 locale ciascuno):
  // deve restare una sola entry.
  assert.equal(out.sources.filter((s) => s.url === 'https://www.prioritypass.com').length, 1);
});

test('notes: le note del nuovo record vengono aggiunte sotto notes[lounge.key], senza perdere le note esistenti dell\'aeroporto', () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  // le categorie di note editoriali pre-esistenti (reliable_sources, blocked, ...) restano
  for (const existingKey of Object.keys(existingFCO.notes)) {
    assert.deepEqual(out.notes[existingKey], existingFCO.notes[existingKey]);
  }
  // le note della nuova lounge HelloSky sono state aggiunte sotto la sua lounge_key
  const helloskyKey = out.lounges.find((l) => l.name.includes('HelloSky')).key;
  assert.deepEqual(out.notes[helloskyKey], FCO_8_HELLOSKY.notes);
});
