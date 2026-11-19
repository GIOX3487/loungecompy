import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLoungeRecord } from './buildLounge.mjs';

// programIdByKey come definito dal Task 3 (vedi task-3-brief.md): chiave breve dell'artefatto
// -> program_id del repo.
const KEYS = { pp: 'priority-pass', lk: 'loungekey', dp: 'dragonpass', amex: 'amex-platinum', diners: 'diners-club' };

const AREAS = ['schengen', 'non_schengen', 'mixed', null];
const SIDES = ['airside', 'landside', null];
// null = l'artefatto non dice nulla sullo stato (campo assente): lo risolve mergeAirportFile.
const STATUS = ['active', 'closed', 'temp_closed', null];

// Asserzioni generiche di forma (le stesse verificate da src/domain/pilot.test.ts), riusate
// per ciascuna fixture.
function assertShape({ lounge, sources, access_rules: rules }) {
  assert.ok(AREAS.includes(lounge.area), `area non ammessa: ${lounge.area}`);
  assert.ok(SIDES.includes(lounge.side), `side non ammesso: ${lounge.side}`);
  assert.ok(STATUS.includes(lounge.status), `status non ammesso: ${lounge.status}`);
  const byKey = new Map(sources.map((s) => [s.key, s]));
  assert.ok(byKey.has(lounge.source_key), `lounge.source_key ${lounge.source_key} assente da sources`);
  for (const s of sources) {
    assert.match(s.url, /^https?:\/\//, `url non valido: ${s.url}`);
  }
  for (const r of rules) {
    assert.ok(byKey.has(r.source_key), `${r.program_id}: source_key ${r.source_key} assente da sources`);
    assert.equal(r.lounge_key, lounge.key);
    // niente prezzi da fonte non ufficiale (review/blog)
    if (r.cost_eur !== null && r.cost_eur > 0) {
      assert.ok(!['review', 'blog'].includes(byKey.get(r.source_key).type), `${r.program_id}: prezzo da fonte non ufficiale`);
    }
  }
}

// --- Fixture 1: aeroporto nuovo (ZRH, non ancora nel repo principale) -----------------------
// scripts/artifact-import/source/db.json, id "zrh-3".
const ZRH_3 = {
  id: 'zrh-3',
  ap: 'ZRH',
  name: 'Aspire Lounge E (Midfield)',
  ta: 'Dock E · 3° piano · airside · extra-Schengen · dopo i passaporti',
  area: 'extra', // valore reale dell'artefatto: tradotto in 'non_schengen' (AREA_MAP)
  side: 'airside',
  pos: 'Gate E52, 3° piano (ascensore/scale dal 2° piano partenze)',
  hours: '06:00-21:00',
  acc: {
    pp: 'Sì',
    lk: 'Sì',
    dp: 'Sì (fonte secondaria)',
    amex: 'Via Priority Pass',
    diners: 'Da verificare',
  },
  price: "CHF 48 adulti (da 10 anni), bambini 7–9 anni 24 CHF, fino a 6 anni gratis (sito dell'aeroporto)",
  stay: 'n.d.',
  food: 'Piatti caldi e freddi, vini regionali',
  bar: 'n.d.',
  beer: 'n.d.',
  shower: 'n.d.',
  other: 'Vista diretta sulla pista; sala fumatori; dress code',
  note: '',
  srcA: 'flughafen-zuerich.ch – letto 17/11/2026\nprioritypass.com – letto 17/11/2026',
  srcP: 'flughafen-zuerich.ch – letto 17/11/2026',
  srcS: 'LayoverIndex – 31/05/2026',
  checked: '2026-11-17',
  aliases: ['ZRH1', 'Aspire Lounge E'],
  operator: 'Swissport (Aspire)',
  status: 'aperta',
  contacts: { email: null, phone: '+41 43 815 09 68' },
};

test('ZRH-3: lounge.key è uno slug minuscolo univoco', () => {
  const { lounge } = buildLoungeRecord(ZRH_3, KEYS);
  assert.equal(lounge.key, 'zrh-aspire-lounge-e-midfield');
  assert.doesNotMatch(lounge.key, /[^a-z0-9-]/, 'lo slug contiene caratteri non [a-z0-9-]');
  assert.doesNotMatch(lounge.key, /--/, 'lo slug contiene un doppio trattino');
});

test('ZRH-3: area reale "extra" → tradotta in "non_schengen"; side valido mantenuto; status aperta → active', () => {
  const { lounge } = buildLoungeRecord(ZRH_3, KEYS);
  assert.equal(lounge.area, 'non_schengen');
  assert.equal(lounge.side, 'airside');
  assert.equal(lounge.status, 'active');
});

test('ZRH-3: una access_rule per ogni programma risolvibile (amex "Via Priority Pass" escluso) più la regola direct-ZRH', () => {
  const { access_rules: rules } = buildLoungeRecord(ZRH_3, KEYS);
  const byProgram = new Map(rules.map((r) => [r.program_id, r]));
  assert.deepEqual(
    [...byProgram.keys()].sort(),
    ['diners-club', 'direct-ZRH', 'dragonpass', 'loungekey', 'priority-pass'].sort(),
  );
  assert.equal(byProgram.get('priority-pass').cost_eur, 0);
  assert.equal(byProgram.get('loungekey').cost_eur, 0);
  assert.equal(byProgram.get('dragonpass').cost_eur, 0);
  assert.ok(byProgram.get('dragonpass').conditions.includes('fonte secondaria'));
  assert.equal(byProgram.get('diners-club').cost_eur, null);
});

test('ZRH-3: regola diretta — niente € nel prezzo (CHF) → cost_eur null, ma il testo resta in cost_note', () => {
  const { access_rules: rules } = buildLoungeRecord(ZRH_3, KEYS);
  const direct = rules.find((r) => r.program_id === 'direct-ZRH');
  assert.equal(direct.cost_eur, null);
  assert.equal(
    direct.cost_note,
    "CHF 48 adulti (da 10 anni), bambini 7–9 anni 24 CHF, fino a 6 anni gratis (sito dell'aeroporto)",
  );
});

test('ZRH-3: stay "n.d." → non viene aggiunto a nessuna conditions', () => {
  const { access_rules: rules } = buildLoungeRecord(ZRH_3, KEYS);
  for (const r of rules) {
    assert.ok(!r.conditions.includes('n.d.'), `${r.program_id}: "n.d." finito in conditions`);
  }
  // dragonpass ha comunque la sua condition originaria ("fonte secondaria"), non svuotata
  assert.deepEqual(rules.find((r) => r.program_id === 'dragonpass').conditions, ['fonte secondaria']);
  assert.deepEqual(rules.find((r) => r.program_id === 'priority-pass').conditions, []);
});

test('ZRH-3: sources — due citazioni su due righe in srcA, deduplicate con srcP per stesso url', () => {
  const { sources } = buildLoungeRecord(ZRH_3, KEYS);
  const urls = sources.map((s) => s.url);
  assert.deepEqual(new Set(urls).size, urls.length, 'url duplicati in sources');
  assert.ok(urls.includes('https://www.flughafen-zuerich.ch'));
  assert.ok(urls.includes('https://www.prioritypass.com'));
  assert.ok(urls.includes('https://layoverindex.com'));
  assert.equal(sources.length, 3, 'srcP cita lo stesso url di srcA: non deve generare una 4ª fonte');
});

test('ZRH-3: lounge.aliases combacia entry.aliases', () => {
  const { lounge } = buildLoungeRecord(ZRH_3, KEYS);
  assert.deepEqual(lounge.aliases, ['ZRH1', 'Aspire Lounge E']);
});

test('ZRH-3: notes — solo "Tel:" (note vuota, email assente)', () => {
  const { notes } = buildLoungeRecord(ZRH_3, KEYS);
  assert.deepEqual(notes, ['Tel: +41 43 815 09 68']);
});

test('ZRH-3: amenities raccoglie food/bar/beer/shower/other dell\'entry', () => {
  const { lounge } = buildLoungeRecord(ZRH_3, KEYS);
  assert.deepEqual(lounge.amenities, {
    food: 'Piatti caldi e freddi, vini regionali',
    bar: 'n.d.',
    beer: 'n.d.',
    shower: 'n.d.',
    other: 'Vista diretta sulla pista; sala fumatori; dress code',
  });
});

test('ZRH-3: forma complessiva valida (enum, url, source_key)', () => {
  assertShape(buildLoungeRecord(ZRH_3, KEYS));
});

// --- Fixture 2: aeroporto già nel repo principale (FCO) -------------------------------------
// scripts/artifact-import/source/db.json, id "fco-1".
const FCO_1 = {
  id: 'fco-1',
  ap: 'FCO',
  name: 'Plaza Premium Lounge (T1)',
  ta: 'T1 · molo A · airside · Schengen · nessun controllo passaporti',
  area: 'schengen',
  side: 'airside',
  pos: 'Partenze Schengen T1, dopo i controlli di sicurezza, livello mezzanino',
  hours: '04:30-21:30 tutti i giorni',
  acc: {
    pp: 'Sì',
    lk: 'Sì',
    dp: 'Da verificare',
    amex: 'Sì',
    diners: 'Da verificare',
  },
  price: "€44 online (sito Plaza Premium, prezzo 'da'); rivenditori €37–40 per 3 h. Sotto i 2 anni gratis",
  stay: 'Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)',
  food: 'Buffet caldo e freddo (fonte rivenditore); dettaglio orari pasti n.d.',
  bar: 'Alcolici standard inclusi; brand premium a pagamento (PP)',
  beer: 'alla spina',
  shower: 'Sì, a pagamento (importo n.d.) – soggetta a disponibilità',
  other: 'Accesso disabili; aria condizionata; carta digitale PP accettata',
  note: "PP descrive la posizione come 'Landside' ma poi 'dopo i controlli di sicurezza': è airside (vedi conflitti). Serve carta d'imbarco della stessa data.",
  srcA: 'prioritypass.com – letto 17/11/2026\nairport.mastercard.com – letto 17/11/2026',
  srcP: 'plazapremiumlounge.com – letto 17/11/2026',
  srcS: 'prioritypass.com – letto 17/11/2026\nplazapremiumlounge.com – letto 17/11/2026\nloungepair.com (rivenditore) – letto 17/11/2026',
  checked: '2026-11-17',
  aliases: ['Plaza Premium Lounge Schengen T1', 'FCO4 Plaza Premium Lounge'],
  operator: 'Plaza Premium Group',
  status: 'aperta',
  contacts: { email: null, phone: null },
};

test('FCO-1: lounge.key è lo slug atteso; area/side già validi vengono mantenuti', () => {
  const { lounge } = buildLoungeRecord(FCO_1, KEYS);
  assert.equal(lounge.key, 'fco-plaza-premium-lounge-t1');
  assert.equal(lounge.area, 'schengen');
  assert.equal(lounge.side, 'airside');
  assert.equal(lounge.status, 'active');
});

test('FCO-1: 5 access_rules di programma (nessun "No"/"Via") più la regola direct-FCO con il prezzo reale (44)', () => {
  const { access_rules: rules } = buildLoungeRecord(FCO_1, KEYS);
  const byProgram = new Map(rules.map((r) => [r.program_id, r]));
  assert.deepEqual(
    [...byProgram.keys()].sort(),
    ['amex-platinum', 'diners-club', 'direct-FCO', 'dragonpass', 'loungekey', 'priority-pass'].sort(),
  );
  assert.equal(byProgram.get('priority-pass').cost_eur, 0);
  assert.equal(byProgram.get('loungekey').cost_eur, 0);
  assert.equal(byProgram.get('amex-platinum').cost_eur, 0);
  assert.equal(byProgram.get('dragonpass').cost_eur, null);
  assert.equal(byProgram.get('diners-club').cost_eur, null);
  const direct = byProgram.get('direct-FCO');
  assert.equal(direct.cost_eur, 44, 'la fonte del prezzo (plazapremiumlounge.com) è operator_site: il prezzo trovato va mantenuto');
});

test('FCO-1: stay reale finisce in coda a conditions di OGNI regola, programma e diretta', () => {
  const { access_rules: rules } = buildLoungeRecord(FCO_1, KEYS);
  const stay = 'Massimo 2 ore con Priority Pass; con biglietto acquistato pacchetti 3/6/12 ore (fonte rivenditore)';
  assert.equal(rules.length, 6);
  for (const r of rules) {
    assert.equal(r.conditions.at(-1), stay, `${r.program_id}: stay non in coda a conditions`);
  }
  // priority-pass non aveva altre conditions prima dello stay
  assert.deepEqual(rules.find((r) => r.program_id === 'priority-pass').conditions, [stay]);
});

test('FCO-1: sources multi-riga (srcA/srcS) deduplicate per url', () => {
  const { sources } = buildLoungeRecord(FCO_1, KEYS);
  const urls = sources.map((s) => s.url);
  assert.deepEqual(new Set(urls).size, urls.length, 'url duplicati in sources');
  assert.ok(urls.includes('https://www.prioritypass.com'));
  assert.ok(urls.includes('https://airport.mastercard.com'));
  assert.ok(urls.includes('https://www.plazapremiumlounge.com'));
  assert.ok(urls.includes('https://loungepair.com'));
  // 4 url distinti nonostante 6 righe totali tra srcA/srcP/srcS (prioritypass e
  // plazapremiumlounge ricompaiono in srcS)
  assert.equal(sources.length, 4);
});

test('FCO-1: lounge.aliases combacia entry.aliases', () => {
  const { lounge } = buildLoungeRecord(FCO_1, KEYS);
  assert.deepEqual(lounge.aliases, ['Plaza Premium Lounge Schengen T1', 'FCO4 Plaza Premium Lounge']);
});

test('FCO-1: notes contiene solo entry.note (contatti entrambi null)', () => {
  const { notes } = buildLoungeRecord(FCO_1, KEYS);
  assert.deepEqual(notes, [
    "PP descrive la posizione come 'Landside' ma poi 'dopo i controlli di sicurezza': è airside (vedi conflitti). Serve carta d'imbarco della stessa data.",
  ]);
});

test('FCO-1: forma complessiva valida (enum, url, source_key)', () => {
  assertShape(buildLoungeRecord(FCO_1, KEYS));
});

// --- Fixture 3 (complementare, stesso aeroporto FCO): verifica puntuale del guard sul prezzo
// e delle note con Tel+Email entrambe presenti — nessuna delle due entry sopra attraversa
// questi due rami. scripts/artifact-import/source/db.json, id "fco-8".
const FCO_8 = {
  id: 'fco-8',
  ap: 'FCO',
  name: 'HelloSky Arrival Lounge & Air Rooms',
  ta: 'Edificio separato davanti ai T1/T3 · landside · prima dei controlli',
  area: 'na', // non nell'enum: deve diventare null
  side: 'landside',
  pos: "Livello superiore, passerella coperta seguendo 'Stazione' poi 'Arrival Lounge & Day Rooms'",
  hours: '06:00-22:00 (rivenditore); altre fonti 06:00-23:00',
  acc: {
    pp: 'No',
    lk: 'No',
    dp: 'Sì (fonte secondaria)',
    amex: 'No',
    diners: 'Da verificare',
  },
  price: '≈ €25 a persona (rivenditori); doccia premium €25. Listino ufficiale non trovato',
  stay: 'n.d.',
  food: 'Buffet; piatti caldi ordinabili per ogni esigenza alimentare (ADR)',
  bar: 'Alcolici e birra/vino (rivenditore)',
  beer: 'n.d.',
  shower: 'Sì, a pagamento (25 EUR secondo blog; da confermare)',
  other: '29 Air Rooms (camere a ore/notti), sale riunioni a pagamento, reception 24h, parcheggio executive. Unica lounge arrivi di FCO.',
  note: "Utilizzabile anche all'arrivo e senza carta d'imbarco: è prima della sicurezza.",
  srcA: 'adr.it – letto 17/11/2026\nloungepair.com (rivenditore) – letto 17/11/2026\nprioritypass.com – letto 17/11/2026\nlayoverindex.pages.dev (fonte secondaria) – letto 17/11/2026',
  srcP: 'loungepair.com (rivenditore) – letto 17/11/2026',
  srcS: 'adr.it – letto 17/11/2026\nlayoverindex.pages.dev (fonte secondaria) – letto 17/11/2026',
  checked: '2026-11-17',
  aliases: ['HelloSky Air Rooms & Lounge', 'HelloSky Lounge'],
  operator: 'HelloSky (GIS)',
  status: 'aperta',
  contacts: { email: 'inforoma@hellosky.travel', phone: '+39 0697150200' },
};

test('FCO-8: "No" su pp/lk/amex → nessuna regola; solo dragonpass e diners-club', () => {
  const { access_rules: rules } = buildLoungeRecord(FCO_8, KEYS);
  const programs = rules.map((r) => r.program_id).sort();
  assert.deepEqual(programs, ['diners-club', 'direct-FCO', 'dragonpass'].sort());
});

test('FCO-8: prezzo con € (25) ma fonte srcP di tipo "review" (loungepair.com) → regola diretta forzata a cost_eur null', () => {
  const { access_rules: rules, sources } = buildLoungeRecord(FCO_8, KEYS);
  const direct = rules.find((r) => r.program_id === 'direct-FCO');
  assert.equal(direct.cost_eur, null, 'il prezzo va scartato: la fonte è una review, non ufficiale');
  assert.equal(
    direct.cost_note,
    '≈ €25 a persona (rivenditori); doccia premium €25. Listino ufficiale non trovato',
    'il testo del prezzo resta comunque leggibile in cost_note',
  );
  const citedSource = sources.find((s) => s.key === direct.source_key);
  assert.equal(citedSource.type, 'review');
});

test('FCO-8: notes contiene note + Tel + Email (entrambi i contatti non null)', () => {
  const { notes } = buildLoungeRecord(FCO_8, KEYS);
  assert.deepEqual(notes, [
    "Utilizzabile anche all'arrivo e senza carta d'imbarco: è prima della sicurezza.",
    'Tel: +39 0697150200',
    'Email: inforoma@hellosky.travel',
  ]);
});

test('FCO-8: area "na" non nell\'enum → null', () => {
  const { lounge } = buildLoungeRecord(FCO_8, KEYS);
  assert.equal(lounge.area, null);
  assert.equal(lounge.side, 'landside');
});

test('FCO-8: forma complessiva valida (enum, url, source_key, niente prezzi da fonte non ufficiale)', () => {
  assertShape(buildLoungeRecord(FCO_8, KEYS));
});

// --- Fixture 4 (complementare, aeroporto nuovo AMS): il ramo del guard non ancora toccato —
// srcP = "—" (resolveSource(entry.srcP) è null, nessuna fonte prezzo) con un prezzo in € reale.
// scripts/artifact-import/source/db.json, id "ams-2".
const AMS_2 = {
  id: 'ams-2',
  ap: 'AMS',
  name: 'Aspire Lounge 41',
  ta: 'Departures 2 · Panorama Deck 3° piano · airside · extra-Schengen · dopo i passaporti',
  area: 'extra',
  side: 'airside',
  pos: '3° piano tra i gate D ed E; non accessibile dai gate M',
  hours: '06:00-21:00 (PP); 06:00-22:00 (altre fonti)',
  acc: {
    pp: 'Sì',
    lk: 'Da verificare',
    dp: 'Sì (fonte secondaria)',
    amex: 'Via Priority Pass',
    diners: 'Da verificare',
  },
  price: '≈ €50 (fonte secondaria); listino ufficiale non letto',
  stay: 'Ingresso fino a 3 ore prima',
  food: 'Cibo caldo e freddo (rivenditore)',
  bar: 'Alcolici, solo maggiorenni',
  beer: 'n.d.',
  shower: 'n.d.',
  other: '625 mq, 180 posti (blog)',
  note: '',
  srcA: 'prioritypass.com – letto 17/11/2026',
  srcP: '—',
  srcS: 'amsterdamtips.com (fonte secondaria) – letto 17/11/2026',
  checked: '2026-11-17',
  aliases: ['Aspire Lounge (No.41)', 'Lounge 41'],
  operator: 'Swissport (Aspire / Executive Lounges)',
  status: 'aperta',
  contacts: { email: null, phone: null },
};

test('AMS-2: srcP "—" (nessuna fonte per il prezzo) con un € reale (50) → regola diretta forzata a cost_eur null comunque', () => {
  const { access_rules: rules, lounge } = buildLoungeRecord(AMS_2, KEYS);
  const direct = rules.find((r) => r.program_id === 'direct-AMS');
  assert.equal(direct.cost_eur, null, 'senza fonte per il prezzo, il valore trovato non va tenuto');
  assert.equal(direct.cost_note, '≈ €50 (fonte secondaria); listino ufficiale non letto');
  // in assenza di una fonte propria per il prezzo, la regola ricade sulla fonte primaria
  // della lounge (quella di srcA), non resta senza alcun source_key
  assert.equal(direct.source_key, lounge.source_key);
});

test('AMS-2: forma complessiva valida (enum, url, source_key, niente prezzi da fonte non ufficiale)', () => {
  assertShape(buildLoungeRecord(AMS_2, KEYS));
});

// --- Fixture 5 (reale, trovata dal reviewer): srcA e srcS entrambi vuoti → senza fallback su
// srcP, lounge.source_key sarebbe null. scripts/artifact-import/source/db.json, id "cph-5".
const CPH_5 = {
  id: 'cph-5',
  ap: 'CPH',
  name: 'SAS Lounge',
  ta: 'Molo C · airside · Schengen',
  area: 'schengen',
  side: 'airside',
  pos: 'n.d.',
  hours: 'n.d.',
  acc: {
    pp: 'No',
    lk: 'No',
    dp: 'No',
    amex: 'No',
    diners: 'No',
  },
  price: "≈ DKK 199 online con carta d'imbarco SAS o SkyTeam (fonte secondaria)",
  stay: 'n.d.',
  food: 'n.d.',
  bar: 'n.d.',
  beer: 'n.d.',
  shower: 'n.d.',
  other: 'n.d.',
  note: '',
  srcA: '',
  srcP: 'layoverindex.com (fonte secondaria) – letto 17/11/2026',
  srcS: '',
  checked: '2026-11-17',
  aliases: [],
  operator: 'SAS',
  status: 'aperta',
  contacts: { email: null, phone: null },
};

test('CPH-5: srcA e srcS vuoti → lounge.source_key ricade su srcP (layoverindex.com), non null', () => {
  const { lounge, sources } = buildLoungeRecord(CPH_5, KEYS);
  assert.notEqual(lounge.source_key, null, 'srcP risolve: source_key non deve restare null');
  const cited = sources.find((s) => s.key === lounge.source_key);
  assert.equal(cited.url, 'https://layoverindex.com');
  assert.equal(cited.type, 'review');
});

test('CPH-5: forma complessiva valida (enum, url, source_key)', () => {
  assertShape(buildLoungeRecord(CPH_5, KEYS));
});

// --- Fixture 6 (SINTETICA — nessuna entry reale in db.json ha srcA/srcS/srcP tutti non
// risolvibili: verificato scansionando tutte le 123 entry con la stessa resolveLines/
// firstNonNull usata da buildLoungeRecord). Copre il ramo "nessuna fonte risolvibile" che deve
// lanciare un errore invece di produrre silenziosamente source_key: null.
const NO_SOURCE_SYNTHETIC = {
  id: 'zzz-synthetic-no-source',
  ap: 'ZZZ',
  name: 'Synthetic No-Source Lounge',
  ta: 'n.d.',
  area: 'schengen',
  side: 'airside',
  pos: 'n.d.',
  hours: 'n.d.',
  acc: { pp: 'No', lk: 'No', dp: 'No', amex: 'No', diners: 'No' },
  price: 'n.d.',
  stay: 'n.d.',
  food: 'n.d.',
  bar: 'n.d.',
  beer: 'n.d.',
  shower: 'n.d.',
  other: 'n.d.',
  note: '',
  srcA: '',
  srcP: '',
  srcS: '',
  checked: '2026-11-17',
  aliases: [],
  operator: null,
  status: 'aperta',
  contacts: { email: null, phone: null },
};

test('Synthetic: srcA, srcP e srcS tutti vuoti/non risolvibili → buildLoungeRecord lancia invece di scrivere source_key null', () => {
  assert.throws(
    () => buildLoungeRecord(NO_SOURCE_SYNTHETIC, KEYS),
    /nessuna fonte risolvibile/,
  );
});

// --- Fixtures 7-9 (reali — fix round 2, 2026-11-19): mapProgramAccess (Task 3, approvata,
// NON modificata) lancia 'valore acc non riconosciuto' per questi 3 valori acc reali, unici
// tra le 123 entry di db.json (verificato dal controller scansionando l'intero dataset: nessun
//'acc' con combinazioni diverse fallisce). buildLoungeRecord deve gestire questo per-chiave,
// senza abortire l'intero record: la chiave non classificabile produce una regola con
// cost_eur: null e il testo originale completo in conditions (oltre allo stay, non al suo
// posto); le altre chiavi della stessa entry restano classificate normalmente.
// scripts/artifact-import/source/db.json, id "fco-9".
const FCO_9 = {
  id: 'fco-9',
  ap: 'FCO',
  name: 'ITA Airways Lounge Piazza di Spagna',
  ta: "T3 · area E · airside · extra-Schengen · dopo i passaporti",
  area: 'extra',
  side: 'airside',
  pos: "Area d'imbarco E11-E24",
  hours: '06:00-23:00',
  acc: {
    pp: 'No',
    lk: 'No',
    dp: 'No',
    amex: 'Solo carte co-branded ITA Airways Amex (Platino; Oro 2 voucher/anno)',
    diners: 'No',
  },
  price: "≈ €49 (rivenditore); acquistabile solo con volo operato da ITA Airways, tariffe stagionali sul sito ITA",
  stay: 'n.d.',
  food: 'Colazione e servizio giornaliero; cucina (fonti di settore/blog)',
  bar: 'n.d.',
  beer: 'n.d.',
  shower: 'n.d.',
  other: "Circa 1.000 mq, 200 posti all'apertura (2022)",
  note: "Dal 1/4/2026 ITA è in Star Alliance: accesso Star Gold e business Star Alliance (blog). Lounge di compagnia: fuori dal perimetro carte di LoungeCompy.",
  srcA: 'adr.it – letto 17/11/2026\nita-airways.com – letto 17/11/2026',
  srcP: 'ita-airways.com – letto 17/11/2026',
  srcS: '',
  checked: '2026-11-17',
  aliases: ['Piazza di Spagna'],
  operator: 'ITA Airways',
  status: 'aperta',
  contacts: { email: null, phone: null },
};

test('FCO-9: acc.amex non riconosciuto ("Solo carte co-branded...") non lancia, produce cost_eur null con il testo originale in conditions', () => {
  const { access_rules: rules } = buildLoungeRecord(FCO_9, KEYS);
  const amex = rules.find((r) => r.program_id === 'amex-platinum');
  assert.ok(amex, 'nessuna regola amex-platinum prodotta');
  assert.equal(amex.cost_eur, null);
  assert.ok(
    amex.conditions.includes('Solo carte co-branded ITA Airways Amex (Platino; Oro 2 voucher/anno)'),
    'testo originale assente da conditions',
  );
});

test('FCO-9: pp/lk/dp/diners ("No") restano senza regola (comportamento invariato)', () => {
  const { access_rules: rules } = buildLoungeRecord(FCO_9, KEYS);
  const programs = rules.map((r) => r.program_id).sort();
  assert.deepEqual(programs, ['amex-platinum', 'direct-FCO'].sort());
});

test('FCO-9: forma complessiva valida (enum, url, source_key)', () => {
  assertShape(buildLoungeRecord(FCO_9, KEYS));
});

// scripts/artifact-import/source/db.json, id "fra-4".
const FRA_4 = {
  id: 'fra-4',
  ap: 'FRA',
  name: 'SkyTeam Lounge (T3)',
  ta: 'T3 · airside · extra-Schengen · dopo i passaporti',
  area: 'extra',
  side: 'airside',
  pos: 'T3, zona non Schengen, livello 4',
  hours: '06:30-22:00 (PP)',
  acc: {
    pp: 'Solo voli SkyTeam o codeshare SkyTeam',
    lk: 'Da verificare',
    dp: 'Da verificare',
    amex: 'Via Priority Pass',
    diners: 'Da verificare',
  },
  price: 'No',
  stay: 'Massimo 3 ore (PP)',
  food: 'Menu à la carte e buffet freddo (PP)',
  bar: 'Alcolici standard e premium (PP)',
  beer: 'n.d.',
  shower: 'n.d.',
  other: '1 bambino gratis per titolare',
  note: 'Prima lounge SkyTeam in Europa, aperta ad aprile 2026.',
  srcA: 'prioritypass.com – letto 17/11/2026',
  srcP: 'awardwallet.com (fonte secondaria) – letto 17/11/2026',
  srcS: 'prioritypass.com – letto 17/11/2026',
  checked: '2026-11-17',
  aliases: ['FRA16'],
  operator: 'SkyTeam',
  status: 'aperta',
  contacts: { email: null, phone: null },
};

test('FRA-4: acc.pp non riconosciuto ("Solo voli SkyTeam...") non lancia, produce cost_eur null con il testo originale in conditions (e lo stay in coda)', () => {
  const { access_rules: rules } = buildLoungeRecord(FRA_4, KEYS);
  const pp = rules.find((r) => r.program_id === 'priority-pass');
  assert.ok(pp, 'nessuna regola priority-pass prodotta');
  assert.equal(pp.cost_eur, null);
  assert.deepEqual(pp.conditions, ['Solo voli SkyTeam o codeshare SkyTeam', 'Massimo 3 ore (PP)']);
});

test('FRA-4: lk/dp/diners ("Da verificare") restano regole incerte normali, non toccate dal fallback', () => {
  const { access_rules: rules } = buildLoungeRecord(FRA_4, KEYS);
  const byProgram = new Map(rules.map((r) => [r.program_id, r]));
  for (const id of ['loungekey', 'dragonpass', 'diners-club']) {
    const r = byProgram.get(id);
    assert.ok(r, `nessuna regola ${id} prodotta`);
    assert.equal(r.cost_eur, null);
    assert.deepEqual(r.conditions, ['Massimo 3 ore (PP)']);
  }
  // amex "Via Priority Pass" resta senza regola propria
  assert.ok(!byProgram.has('amex-platinum'));
});

test('FRA-4: forma complessiva valida (enum, url, source_key)', () => {
  assertShape(buildLoungeRecord(FRA_4, KEYS));
});

// scripts/artifact-import/source/db.json, id "prg-1".
const PRG_1 = {
  id: 'prg-1',
  ap: 'PRG',
  name: 'Erste Premier Lounge T1 (ex Mastercard Lounge)',
  ta: 'T1 · livello 1 · airside · extra-Schengen · dopo i passaporti',
  area: 'extra',
  side: 'airside',
  pos: 'T1, dopo i passaporti, scala mobile a sinistra al livello 1',
  hours: '05:30-22:00',
  acc: {
    pp: 'Sì',
    lk: 'No (Mastercard ha chiuso la partnership dal 1/7/2026)',
    dp: 'Sì (fonte secondaria)',
    amex: 'Via Priority Pass',
    diners: 'Da verificare',
  },
  price: '≈ €35 (rivenditori); listino ufficiale del T1 non letto. Prenotazione gratuita dal 1/10/2026',
  stay: 'Ingresso fino a 3 ore prima',
  food: 'n.d.',
  bar: 'n.d.',
  beer: 'n.d.',
  shower: 'n.d.',
  other: 'n.d.',
  note: "Rinominata da Mastercard Lounge a Erste Premier Lounge il 1/7/2026; Priority Pass la chiama ancora 'Mastercard Lounge'. Unica lounge del T1.",
  srcA: 'prioritypass.com – letto 17/11/2026\nkb.cz (fonte secondaria) – letto 17/11/2026\nloungepair.com (rivenditore) – letto 17/11/2026',
  srcP: 'LayoverIndex – 27/06/2026',
  srcS: '—',
  checked: '2026-11-17',
  aliases: ['Mastercard Lounge', 'PRG9', 'ex Mastercard Lounge'],
  operator: 'Letiště Praha',
  status: 'aperta',
  contacts: { email: null, phone: null },
};

test('PRG-1: acc.lk non riconosciuto ("No (Mastercard ha chiuso...)") non lancia, produce cost_eur null con il testo originale in conditions (e lo stay in coda)', () => {
  const { access_rules: rules } = buildLoungeRecord(PRG_1, KEYS);
  const lk = rules.find((r) => r.program_id === 'loungekey');
  assert.ok(lk, 'nessuna regola loungekey prodotta');
  assert.equal(lk.cost_eur, null);
  assert.deepEqual(lk.conditions, [
    'No (Mastercard ha chiuso la partnership dal 1/7/2026)',
    'Ingresso fino a 3 ore prima',
  ]);
});

test('PRG-1: pp ("Sì") e dp ("Sì (fonte secondaria)") restano classificati normalmente, non toccati dal fallback', () => {
  const { access_rules: rules } = buildLoungeRecord(PRG_1, KEYS);
  const byProgram = new Map(rules.map((r) => [r.program_id, r]));
  const pp = byProgram.get('priority-pass');
  assert.ok(pp);
  assert.equal(pp.cost_eur, 0);
  assert.deepEqual(pp.conditions, ['Ingresso fino a 3 ore prima']);
  const dp = byProgram.get('dragonpass');
  assert.ok(dp);
  assert.equal(dp.cost_eur, 0);
  assert.deepEqual(dp.conditions, ['fonte secondaria', 'Ingresso fino a 3 ore prima']);
  // amex "Via Priority Pass" resta senza regola propria
  assert.ok(!byProgram.has('amex-platinum'));
});

test('PRG-1: forma complessiva valida (enum, url, source_key)', () => {
  assertShape(buildLoungeRecord(PRG_1, KEYS));
});
