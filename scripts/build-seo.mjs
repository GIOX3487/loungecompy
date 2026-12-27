// Pagine statiche per motori di ricerca e assistenti AI (SEO + GEO), generate dagli stessi dati dell'app.
//
// Uso: dopo `expo export --platform web --output-dir dist`
//   node scripts/build-seo.mjs dist
//
// Scrive nella cartella della build:
//   index.html      shell dell'app + vetrina leggibile senza JavaScript (meta, Open Graph, JSON-LD)
//   404.html        shell originale (rotte dell'app su hosting statico)
//   a/<IATA>.html   scheda aeroporto        l/<id>.html   scheda lounge        p/<id>.html   scheda programma
//   a/index.html, p/index.html   indici     l/<vecchio-id>.html   redirect dalle pagine precedenti
//   sitemap.xml, robots.txt, llms.txt
//
// Regole: nessun dato inventato. Ogni prezzo e regola esce dal motore d'accesso dell'app, con fonte e data di verifica.
// Testi in italiano (lingua dei dati); le stringhe stanno in T qui sotto, pronte per altre lingue.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pilotLounges, pilotPrograms } from '../src/data/pilot.ts';
import { programReach, soloWallet } from '../src/domain/commercial.ts';
import { loungeAccess } from '../src/domain/loungeStatus.ts';
import { formatMoney } from '../src/domain/money.ts';

export const SITE = 'https://lounge-compy.com';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LNG = 'it';
const MARK = '<!-- lc-seo -->';

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

export function loadData() {
  const dir = join(ROOT, 'data/pilot/raw');
  const raws = readdirSync(dir).filter((f) => /^[A-Z]{3}\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  const programs = pilotPrograms(raws, readJson('data/programs.json'));
  const lounges = pilotLounges(raws, programs);
  const airports = readJson('data/airports.json');
  const legacy = readJson('data/seo/legacy-lounge-ids.json');
  return { raws, programs, lounges, airports, legacy };
}

// ---------- testo ----------

const T = {
  area: { schengen: 'Schengen', non_schengen: 'extra-Schengen', mixed: 'Schengen ed extra-Schengen' },
  side: { airside: 'airside (dopo i controlli di sicurezza)', landside: 'landside (prima dei controlli di sicurezza)' },
  status: { closed: 'Chiusa', temp_closed: 'Temporaneamente chiusa' },
  group: { network: 'Circuiti lounge', card: 'Carte', bank_account: 'Conti e banche digitali' },
  period: { year: "l'anno", quarter: 'a trimestre' },
  network: { priority_pass: 'Priority Pass', loungekey: 'LoungeKey', dragonpass: 'DragonPass' },
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const date = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const known = (s) => (s && !/^n\.?d\.?$/i.test(s.trim()) ? s.trim() : null);
const clip = (s, n = 158) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);
const host = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const cleanNote = (t) => (t ? t.replace(/\s*\(s\d+[^)]*\)/g, '').trim() : null);
const airportLabel = (a) => `${a.city} ${a.iata}`;
const validOn = (r, day) => (r.validFrom === null || r.validFrom <= day) && (r.validTo === null || r.validTo >= day);

const urlA = (iata) => `/a/${iata}.html`;
const urlL = (id) => `/l/${id}.html`;
const urlP = (id) => `/p/${id}.html`;

/** Costo di una regola così come lo dice la fonte: mai una conversione, mai un prezzo dedotto. */
function ruleCost(rule, note) {
  if (rule.costEur === 0) return 'Ingresso incluso';
  if (rule.costEur !== null) return formatMoney({ amount: rule.costEur, currency: 'EUR' }, LNG);
  if (rule.price) return formatMoney(rule.price, LNG);
  return note ? null : 'Prezzo non verificato';
}

/** Esito d'accesso con il solo programma `p` (stesso calcolo della schermata «Pass e circuiti» dell'app). */
export function outcome(lounge, p, today) {
  const r = loungeAccess(lounge, soloWallet(p), today);
  const mine = r.viaProgramId === p.id;
  const status = mine ? r.status : 'none';
  const via = mine && r.rule && r.rule.programId !== p.id && p.network && T.network[p.network] ? ` tramite ${T.network[p.network]}` : '';
  const flag = mine && r.reconfirm ? ' (dato da riconfermare)' : '';
  let text;
  if (status === 'free') {
    const q = r.quota
      ? `: ${plural(r.quota.entries, 'ingresso gratuito', 'ingressi gratuiti')} ${T.period[r.quota.period]}`
      : p.unlimited
        ? ': ingressi illimitati'
        : '';
    text = `🟢 Entri gratis${via}${q}`;
  } else if (status === 'paid') {
    const price = r.price ? formatMoney(r.price, LNG) : null;
    const zero = r.quotaExhausted && r.quota && r.quota.entries === 0 ? 'nessun ingresso gratuito incluso; ' : '';
    text = `🟡 Entri pagando${via}: ${zero}${price ?? cleanNote(p.afterNote) ?? 'prezzo non pubblicato'}`;
  } else if (status === 'unknown') {
    text = `⚪ Da verificare${via}: programma accettato, ingressi inclusi o prezzo non pubblicati`;
  } else {
    text = '🔴 Non entri con questo programma';
  }
  return { status, text: text + flag, verifiedAt: mine ? (r.rule?.verifiedAt ?? null) : null };
}

// ---------- impaginazione ----------

const CSS = `
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:Montserrat,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0B2545;background:#fff;line-height:1.55}
a{color:#0B2545}a:hover{color:#B37800}
.w{max-width:860px;margin:0 auto;padding:0 20px}
header.t{border-bottom:1px solid #E6EAF0}header.t .w{display:flex;align-items:center;justify-content:space-between;height:60px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;text-decoration:none;font-size:17px}.brand img{width:30px;height:30px;border-radius:7px}
.cta{display:inline-block;background:#0B2545;color:#fff!important;text-decoration:none;font-weight:600;border-radius:999px;padding:10px 18px;font-size:14px}
.cta.big{padding:14px 24px;font-size:16px;margin:8px 0 4px}
nav.bc{font-size:13px;color:#5B6B82;margin:22px 0 6px}nav.bc a{color:#5B6B82}
h1{font-size:30px;line-height:1.2;margin:8px 0 12px;letter-spacing:-.01em}
h2{font-size:21px;margin:36px 0 10px;padding-top:6px}h3{font-size:16px;margin:20px 0 6px}
p{margin:8px 0}.lead{font-size:17px;color:#24364F}
.meta{font-size:13px;color:#5B6B82}
dl.f{display:grid;grid-template-columns:150px 1fr;gap:8px 16px;margin:14px 0}dl.f dt{color:#5B6B82;font-size:14px}dl.f dd{margin:0}
.tb{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14.5px}th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #E6EAF0;vertical-align:top}
th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#5B6B82;font-weight:600}
ul.l{padding-left:20px}ul.l li{margin:5px 0}
ul.g{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px}
ul.g a{display:block;border:1px solid #E6EAF0;border-radius:12px;padding:12px 14px;text-decoration:none}ul.g a:hover{border-color:#F0A202}
ul.g b{display:block}ul.g span{font-size:13px;color:#5B6B82}
.box{border:1px solid #E6EAF0;border-left:4px solid #F0A202;border-radius:10px;padding:14px 16px;margin:18px 0;background:#FFFCF5}
.badge{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:3px 10px;background:#FDECEC;color:#9B1C1C}
img.ph{width:100%;max-height:380px;object-fit:cover;border-radius:14px;margin:14px 0 4px}
footer{margin-top:56px;border-top:1px solid #E6EAF0;padding:22px 0 40px;font-size:13px;color:#5B6B82}footer a{color:#5B6B82}
@media(max-width:560px){h1{font-size:24px}dl.f{grid-template-columns:1fr;gap:2px 0}dl.f dd{margin-bottom:8px}}
`.replace(/\n/g, '');

const ld = (graph) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;

function headTags({ title, desc, path, image, graph }) {
  const url = SITE + path;
  const img = SITE + (image ?? '/icons/icon-512.png');
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:site_name" content="LoungeCompy">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:locale" content="it_IT">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${img}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    ld(graph),
  ].join('\n');
}

const crumbs = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })),
});
const faqLd = (faq) => ({
  '@type': 'FAQPage',
  mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});
const faqHtml = (faq) => `<h2>Domande frequenti</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}`;
const bcHtml = (items) => `<nav class="bc">${items.map(([n, p], i) => (i < items.length - 1 ? `<a href="${p}">${esc(n)}</a> › ` : esc(n))).join('')}</nav>`;

// The Travel Letter: blocco nel footer di ogni pagina; in home sta prima del footer, che tiene solo il link.
const NL_URL = 'https://thetravelletter.substack.com/subscribe?utm_source=loungecompy&amp;utm_medium=site_block&amp;utm_campaign=travel_2027q1';
const NL_TITLE = 'The Travel Letter';
const NL_TEXT = 'One lounge question answered properly, every Thursday: guests, passes, terminals, hours.';
const NL_BTN = `<a class="cta" href="${NL_URL}" target="_blank" rel="noopener">Subscribe</a>`;
const NL_HOME = `<div class="box" lang="en"><h2 style="margin-top:0;padding-top:0">${NL_TITLE}</h2><p>${NL_TEXT}</p><p>${NL_BTN}</p></div>`;
const NL_FOOT = `<div lang="en"><p><b>${NL_TITLE}</b><br>${NL_TEXT}</p><p>${NL_BTN}</p></div>`;
const NL_LINK = ` · <a href="${NL_URL}" target="_blank" rel="noopener">${NL_TITLE}</a>`;

const FOOT = (today, home = false) =>
  `<footer><div class="w">${home ? '' : NL_FOOT}<p><b>LoungeCompy</b> confronta le lounge aeroportuali e calcola se entri, e a che prezzo, con le carte e i conti che hai già. Ogni prezzo e regola d'accesso riporta la fonte e la data di verifica; quello che non è verificato è indicato come tale.</p><p>Pagina generata il ${date(today)} · <a href="/">Home</a> · <a href="/a/">Aeroporti</a> · <a href="/p/">Carte, conti e circuiti</a> · <a href="/privacy.html">Privacy</a> · <a href="/termini.html">Termini</a>${home ? NL_LINK : ''}</p></div></footer>`;

function page({ head, body, appPath, today }) {
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0B2545">
${head}
<link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<style>${CSS}</style>
</head>
<body>
<header class="t"><div class="w"><a class="brand" href="/"><img src="/icons/icon-192.png" alt="" width="30" height="30">LoungeCompy</a><a class="cta" href="${appPath}">Apri l'app</a></div></header>
<main class="w">
${body}
</main>
${FOOT(today)}
</body>
</html>
`;
}

// ---------- pagine ----------

function loungePage(ctx, lounge) {
  const { today, airportBy, rawLoungeBy, rawRuleBy, notesBy, catalog } = ctx;
  const a = airportBy.get(lounge.airportIata);
  const raw = rawLoungeBy.get(lounge.id);
  const path = urlL(lounge.id);
  const rules = lounge.rules.filter((r) => validOn(r, today));
  const hours = known(lounge.openingHours?.note);
  const where = known(lounge.locationNote?.replace(/\s*—\s*n\.?d\.?\s*$/i, ''));
  const direct = rules.filter((r) => r.programType === 'direct');
  const included = rules.filter((r) => r.programType !== 'direct' && r.costEur === 0);
  const noteOf = (r) => cleanNote(rawRuleBy.get(`${lounge.id}|${r.programId}`)?.cost_note);
  const priceText = (r) => [ruleCost(r, noteOf(r)), noteOf(r)].filter(Boolean).join(' — ');
  const closed = lounge.status !== 'active';

  const facts = [
    ['Aeroporto', `<a href="${urlA(a.iata)}">${esc(a.name)} (${a.iata})</a>`],
    where && ['Dove si trova', esc(where)],
    lounge.area && ['Area', T.area[lounge.area]],
    lounge.side && ['Lato', T.side[lounge.side]],
    hours && ['Orari', esc(hours)],
    lounge.operator && ['Gestore', esc(lounge.operator)],
    lounge.lastVerifiedAt && ['Ultima verifica', date(lounge.lastVerifiedAt)],
  ].filter(Boolean);

  const ruleRows = rules
    .map((r) => {
      const h = r.sourceUrl ? host(r.sourceUrl) : null;
      const src = h ? `<a href="${esc(r.sourceUrl)}" rel="nofollow noopener">${esc(h)}</a>` : 'fonte non indicata';
      const prog = r.programType === 'direct' ? 'Ingresso a pagamento (acquisto diretto)' : `<a href="${urlP(r.programId)}">${esc(r.programName)}</a>`;
      const name = ctx.programPages.has(r.programId) || r.programType === 'direct' ? prog : esc(r.programName);
      return `<tr><td>${name}</td><td>${esc(priceText(r))}</td><td>${esc(r.conditions.join(' · ')) || '—'}</td><td>${date(r.verifiedAt)}<br><span class="meta">${src}</span></td></tr>`;
    })
    .join('');

  const cards = catalog.filter((p) => p.type !== 'network');
  const cardRows = closed
    ? ''
    : cards
        .map((p) => ({ p, o: outcome(lounge, p, today) }))
        // i programmi aggiunti da un singolo scalo compaiono solo dove danno accesso
        .filter(({ p, o }) => ctx.baseIds.has(p.id) || o.status !== 'none')
        .map(({ p, o }) => `<tr><td><a href="${urlP(p.id)}">${esc(p.name)}</a></td><td>${esc(o.text)}</td></tr>`)
        .join('');

  const am = lounge.amenities ?? {};
  const services = [
    ['Cibo', known(am.food)],
    ['Bar e bevande', known(am.bar)],
    ['Birra', known(am.beer)],
    ['Docce', known(am.shower)],
    ['Altro', known(am.other)],
  ].filter(([, v]) => v);

  const faq = [];
  if (!closed) {
    faq.push([
      `Quanto costa entrare alla ${lounge.name}?`,
      direct.length
        ? `${direct.map((r) => priceText(r).replace(/\.?$/, '.')).join(' ')} Dato verificato il ${date(direct[0].verifiedAt)}.`
        : 'Nei dati verificati da LoungeCompy non risulta una tariffa per l\'ingresso a pagamento diretto.',
    ]);
    if (included.length)
      faq.push([
        `Con quali programmi si entra alla ${lounge.name}?`,
        `La lounge accetta ${included.map((r) => r.programName).join(', ')}. Quanti ingressi hai inclusi dipende dal tuo piano o dalla carta che ti dà il programma.`,
      ]);
  }
  if (hours) faq.push([`Che orari fa la ${lounge.name}?`, hours]);
  if (where) faq.push([`Dove si trova la ${lounge.name}?`, `${where}. Aeroporto: ${a.name} (${a.iata}).`]);

  const short = (t) => t.replace(/\s*\([^)]*\)/g, '').replace(/^Tutti i giorni /, 'tutti i giorni ');
  const full =
    [
      `${lounge.name}, aeroporto di ${airportLabel(a)}`,
      closed ? T.status[lounge.status].toLowerCase() : null,
      direct.length && ruleCost(direct[0], noteOf(direct[0])) ? `ingresso ${ruleCost(direct[0], noteOf(direct[0]))}` : null,
      included.length ? `si entra con ${included.map((r) => r.programName).join(', ')}` : null,
      hours ? `orari ${short(hours)}` : null,
      where ? short(where) : null,
      'fonte e data di verifica su LoungeCompy',
    ]
      .filter(Boolean)
      .join(' · ');
  const desc = clip(full);
  const title = `${lounge.name} · ${airportLabel(a)} — prezzi, orari e come entrare | LoungeCompy`;
  const bc = [['LoungeCompy', '/'], [`Lounge a ${airportLabel(a)}`, urlA(a.iata)], [lounge.name, path]];
  const photo = lounge.media?.photos?.[0] ? `/${lounge.media.photos[0].replace(/^\/?(public\/)?/, '')}` : null;
  const official = lounge.media ? (lounge.media.description.it ?? lounge.media.description.en ?? Object.values(lounge.media.description)[0]) : null;
  const notes = (notesBy.get(lounge.id) ?? []).map(cleanNote).filter(Boolean);

  const place = {
    '@type': 'LocalBusiness',
    '@id': `${SITE + path}#lounge`,
    name: lounge.name,
    url: SITE + path,
    description: desc,
    containedInPlace: { '@type': 'Airport', name: a.name, iataCode: a.iata, icaoCode: a.icao, address: { '@type': 'PostalAddress', addressLocality: a.city, addressCountry: a.country } },
    geo: { '@type': 'GeoCoordinates', latitude: a.lat, longitude: a.lon },
    ...(photo ? { image: SITE + photo } : {}),
  };

  const body = `${bcHtml(bc)}
<h1>${esc(lounge.name)} — aeroporto di ${esc(airportLabel(a))}</h1>
${closed ? `<p><span class="badge">${T.status[lounge.status]}</span></p>` : ''}
<p class="lead">${esc(full)}.</p>
${photo ? `<img class="ph" src="${esc(photo)}" alt="${esc(lounge.name)}" loading="lazy"><p class="meta">Foto: ${esc(lounge.media.credit)}</p>` : ''}
<dl class="f">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
<a class="cta big" href="/lounge/${encodeURIComponent(lounge.id)}">Calcola il tuo accesso nell'app</a>
<h2>Come si entra e quanto costa</h2>
${ruleRows ? `<div class="tb"><table><thead><tr><th>Programma</th><th>Costo</th><th>Condizioni</th><th>Verificato</th></tr></thead><tbody>${ruleRows}</tbody></table></div>` : '<p>Nessuna regola d\'accesso verificata per questa lounge.</p>'}
${notes.length ? `<div class="box">${notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
${cardRows ? `<h2>Con le carte e i conti che hai</h2><p>Esito con il solo programma indicato, calcolato sulle regole qui sopra.</p><div class="tb"><table><thead><tr><th>Carta o conto</th><th>Esito</th></tr></thead><tbody>${cardRows}</tbody></table></div>` : ''}
${services.length ? `<h2>Servizi</h2><dl class="f">${services.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
${official ? `<h2>Descrizione del gestore</h2><p>${esc(official)}</p><p class="meta">Testo originale: ${esc(lounge.media.credit)}</p>` : ''}
${faq.length ? faqHtml(faq) : ''}
<h2>Altre lounge a ${esc(airportLabel(a))}</h2>
<p><a href="${urlA(a.iata)}">Tutte le lounge dell'aeroporto di ${esc(airportLabel(a))}</a></p>`;

  const graph = [crumbs(bc), place, ...(faq.length ? [faqLd(faq)] : [])];
  const lastmod = [lounge.lastVerifiedAt, ...rules.map((r) => r.verifiedAt)].filter(Boolean).sort().pop()?.slice(0, 10) ?? today;
  return { path, lastmod, html: page({ head: headTags({ title, desc, path, image: photo, graph }), body, appPath: `/lounge/${encodeURIComponent(lounge.id)}`, today }) };
}

function airportPage(ctx, a) {
  const { today, loungesBy, catalog, rawRuleBy } = ctx;
  const list = loungesBy.get(a.iata) ?? [];
  const open = list.filter((l) => l.status === 'active');
  const path = urlA(a.iata);
  const directOf = (l) => {
    const r = l.rules.find((x) => x.programType === 'direct' && validOn(x, today));
    if (!r) return '—';
    const note = cleanNote(rawRuleBy.get(`${l.id}|${r.programId}`)?.cost_note);
    return ruleCost(r, note) ?? note;
  };
  const rows = list
    .map((l) => {
      const inc = [...new Set(l.rules.filter((r) => validOn(r, today) && r.programType !== 'direct' && r.costEur === 0).map((r) => r.programName))];
      return `<tr><td><a href="${urlL(l.id)}"><b>${esc(l.name)}</b></a>${l.status !== 'active' ? ` <span class="badge">${T.status[l.status]}</span>` : ''}<br><span class="meta">${esc([l.terminalCode, l.area && T.area[l.area]].filter(Boolean).join(' · '))}</span></td><td>${esc(known(l.openingHours?.note) ?? '—')}</td><td>${esc(directOf(l))}</td><td>${esc(inc.join(', ') || '—')}</td></tr>`;
    })
    .join('');

  const byProgram = catalog
    .map((p) => {
      const res = open.map((l) => ({ l, o: outcome(l, p, today) }));
      return { p, free: res.filter((x) => x.o.status === 'free'), paid: res.filter((x) => x.o.status === 'paid'), unknown: res.filter((x) => x.o.status === 'unknown') };
    })
    .filter((x) => x.free.length + x.paid.length + x.unknown.length > 0);
  const names = (xs) => xs.map((x) => x.l.name).join(', ');
  const progHtml = byProgram
    .map(({ p, free, paid, unknown }) => {
      const parts = [free.length && `🟢 entri gratis in: ${names(free)}`, paid.length && `🟡 entri pagando in: ${names(paid)}`, unknown.length && `⚪ da verificare: ${names(unknown)}`].filter(Boolean);
      return `<li><a href="${urlP(p.id)}"><b>${esc(p.name)}</b></a> — ${esc(parts.join('; '))}</li>`;
    })
    .join('');

  const faq = [[`Quante lounge ci sono all'aeroporto di ${airportLabel(a)}?`, `LoungeCompy ne censisce ${list.length}${open.length !== list.length ? `, di cui ${open.length} aperte` : ''}: ${list.map((l) => l.name).join(', ')}.`]];
  for (const id of ['priority-pass', 'dragonpass', 'loungekey']) {
    const x = byProgram.find((b) => b.p.id === id);
    if (x && x.free.length) faq.push([`In quali lounge di ${airportLabel(a)} si entra con ${x.p.name}?`, `${names(x.free)}. Quanti ingressi hai inclusi dipende dal tuo piano ${x.p.name}.`]);
  }

  const title = `Lounge aeroporto ${a.city} ${a.iata}: prezzi, orari e con quali carte entri | LoungeCompy`;
  const desc = clip(`${plural(list.length, 'lounge', 'lounge')} all'aeroporto di ${a.name} (${a.iata}): ${list.map((l) => l.name).join(', ')}. Prezzi d'ingresso, orari e accesso con Priority Pass, DragonPass, LoungeKey, carte e conti.`);
  const bc = [['LoungeCompy', '/'], ['Aeroporti', '/a/'], [`${a.city} ${a.iata}`, path]];
  const body = `${bcHtml(bc)}
<h1>Lounge all'aeroporto di ${esc(a.city)} (${a.iata})</h1>
<p class="lead">${esc(a.name)}: ${plural(list.length, 'lounge censita', 'lounge censite')}${open.length !== list.length ? `, ${open.length} aperte` : ''}. Per ognuna trovi prezzo d'ingresso, orari, programmi accettati, fonte e data di verifica.</p>
<a class="cta big" href="/airport/${a.iata}">Apri ${esc(a.city)} ${a.iata} nell'app</a>
<h2>Elenco e confronto</h2>
<div class="tb"><table><thead><tr><th>Lounge</th><th>Orari</th><th>Ingresso a pagamento</th><th>Programmi accettati</th></tr></thead><tbody>${rows}</tbody></table></div>
${progHtml ? `<h2>Con quale carta entri a ${esc(a.city)} ${a.iata}</h2><ul class="l">${progHtml}</ul>` : ''}
${faqHtml(faq)}
${a.flight_status_url ? `<p class="meta">Partenze e gate in tempo reale: <a href="${esc(a.flight_status_url)}" rel="nofollow noopener">sito ufficiale dell'aeroporto</a>.</p>` : ''}`;
  const graph = [
    crumbs(bc),
    { '@type': 'ItemList', name: `Lounge all'aeroporto di ${airportLabel(a)}`, itemListElement: list.map((l, i) => ({ '@type': 'ListItem', position: i + 1, name: l.name, url: SITE + urlL(l.id) })) },
    faqLd(faq),
  ];
  const lastmod = list.flatMap((l) => [l.lastVerifiedAt, ...l.rules.map((r) => r.verifiedAt)]).filter(Boolean).sort().pop()?.slice(0, 10) ?? today;
  return { path, lastmod, html: page({ head: headTags({ title, desc, path, graph }), body, appPath: `/airport/${a.iata}`, today }) };
}

function programFacts(p) {
  if (p.type === 'network') return 'Circuito di lounge: quanti ingressi hai inclusi, e a che prezzo gli altri, dipende dal tuo piano o dalla carta che te lo dà.';
  const via = p.network && T.network[p.network] ? ` L'accesso passa dal circuito ${T.network[p.network]}.` : '';
  let q;
  if (p.unlimited) q = 'Ingressi illimitati secondo la fonte.';
  else if (p.quota && p.quota.entries === 0) return `Nessun ingresso gratuito incluso: ogni ingresso si paga${cleanNote(p.afterNote) ? ` (${cleanNote(p.afterNote)})` : ''}.${via}`;
  else if (p.quota) q = `${plural(p.quota.entries, 'ingresso gratuito', 'ingressi gratuiti')} ${T.period[p.quota.period]}.`;
  else if (p.network) q = 'Numero di ingressi inclusi non pubblicato.';
  else q = "L'accesso vale nelle lounge che citano direttamente questa carta.";
  const after = cleanNote(p.afterNote) ? ` Oltre gli ingressi inclusi: ${cleanNote(p.afterNote)}.` : '';
  return `${q}${after}${via}`;
}

function programPage(ctx, p) {
  const { today, lounges, airports, loungesBy } = ctx;
  const path = urlP(p.id);
  const reach = programReach(p, lounges, today);
  const groups = airports
    .map((a) => ({ a, rows: (loungesBy.get(a.iata) ?? []).filter((l) => l.status === 'active').map((l) => ({ l, o: outcome(l, p, today) })).filter((x) => x.o.status !== 'none') }))
    .filter((g) => g.rows.length);
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  const reconfirm = p.dataStatus === 'to_reconfirm' || p.dataStatus === 'unverified';
  const facts = programFacts(p);
  const sections = groups
    .map((g) => `<h3><a href="${urlA(g.a.iata)}">${esc(g.a.city)} (${g.a.iata})</a></h3><ul class="l">${g.rows.map(({ l, o }) => `<li><a href="${urlL(l.id)}">${esc(l.name)}</a> — ${esc(o.text)}</li>`).join('')}</ul>`)
    .join('');
  const freeCities = groups.filter((g) => g.rows.some((r) => r.o.status === 'free')).map((g) => `${g.a.city} ${g.a.iata}`);
  const faq = [
    [`In quante lounge entro con ${p.name}?`, `Su ${reach.total} lounge aperte censite da LoungeCompy in ${airports.length} aeroporti europei, con ${p.name} entri gratis in ${reach.free} e pagando in ${reach.paid}.`],
    [`Quanti ingressi in lounge include ${p.name}?`, facts],
  ];
  if (freeCities.length) faq.push([`In quali aeroporti entro gratis in lounge con ${p.name}?`, `${freeCities.join(', ')}.`]);

  const title = `${p.name}: in quali lounge aeroportuali entri e quanto costa | LoungeCompy`;
  const desc = clip(`${p.name}: ${reach.free} lounge dove entri gratis e ${reach.paid} dove entri pagando, su ${reach.total} censite in ${airports.length} aeroporti europei. ${facts}`);
  const bc = [['LoungeCompy', '/'], ['Carte, conti e circuiti', '/p/'], [p.name, path]];
  const body = `${bcHtml(bc)}
<h1>${esc(p.name)}: in quali lounge entri</h1>
<p class="lead">Su ${reach.total} lounge aperte censite in ${airports.length} aeroporti europei, con ${esc(p.name)} entri gratis in <b>${reach.free}</b> e pagando in <b>${reach.paid}</b>.</p>
<dl class="f">
${p.issuer ? `<dt>Emittente</dt><dd>${esc(p.issuer)}</dd>` : ''}
<dt>Tipo</dt><dd>${T.group[p.type] ?? esc(p.type)}</dd>
<dt>Ingressi</dt><dd>${esc(facts)}</dd>
${p.source ? `<dt>Fonte</dt><dd>${esc(p.source)}</dd>` : ''}
${p.verifiedAt ? `<dt>Verificato il</dt><dd>${date(p.verifiedAt)}</dd>` : ''}
</dl>
${reconfirm ? '<div class="box"><p>Dati del programma da riconfermare: la fonte è secondaria o incompleta. Controlla le condizioni sul sito dell\'emittente prima di partire.</p></div>' : ''}
<a class="cta big" href="/pass">Aggiungilo al wallet nell'app</a>
<h2>Lounge per aeroporto</h2>
${total ? sections : `<p>Nessuna delle lounge censite risulta accessibile con ${esc(p.name)} nei dati verificati.</p>`}
${faqHtml(faq)}`;
  const graph = [crumbs(bc), faqLd(faq)];
  return { path, lastmod: today, html: page({ head: headTags({ title, desc, path, graph }), body, appPath: '/pass', today }) };
}

function hubs(ctx) {
  const { today, airports, loungesBy, catalog, lounges } = ctx;
  const aItems = airports.map((a) => `<li><a href="${urlA(a.iata)}"><b>${esc(a.city)} ${a.iata}</b><span>${esc(a.name)} · ${plural((loungesBy.get(a.iata) ?? []).length, 'lounge', 'lounge')}</span></a></li>`).join('');
  const pGroup = (type) =>
    catalog
      .filter((p) => p.type === type)
      .map((p) => {
        const r = programReach(p, lounges, today);
        return `<li><a href="${urlP(p.id)}"><b>${esc(p.name)}</b><span>gratis in ${r.free} lounge · a pagamento in ${r.paid}</span></a></li>`;
      })
      .join('');
  const pBody = ['network', 'card', 'bank_account'].map((t) => `<h2>${T.group[t]}</h2><ul class="g">${pGroup(t)}</ul>`).join('');
  const bcA = [['LoungeCompy', '/'], ['Aeroporti', '/a/']];
  const bcP = [['LoungeCompy', '/'], ['Carte, conti e circuiti', '/p/']];
  const a = {
    path: '/a/',
    file: 'a/index.html',
    lastmod: today,
    html: page({
      head: headTags({ title: 'Lounge aeroportuali in Europa: elenco per aeroporto | LoungeCompy', desc: `Le lounge di ${airports.length} aeroporti in Italia e in Europa: prezzi d'ingresso, orari e programmi accettati, con fonte e data di verifica.`, path: '/a/', graph: [crumbs(bcA)] }),
      body: `${bcHtml(bcA)}<h1>Lounge aeroportuali per aeroporto</h1><p class="lead">${lounges.length} lounge in ${airports.length} aeroporti, in Italia e in Europa.</p><ul class="g">${aItems}</ul>`,
      appPath: '/',
      today,
    }),
  };
  const p = {
    path: '/p/',
    file: 'p/index.html',
    lastmod: today,
    html: page({
      head: headTags({ title: 'Carte, conti e circuiti: in quali lounge entri | LoungeCompy', desc: 'Priority Pass, DragonPass, LoungeKey, Revolut, N26, HYPE, Amex, Nexi e altri: per ogni programma, in quali lounge europee entri gratis o pagando.', path: '/p/', graph: [crumbs(bcP)] }),
      body: `${bcHtml(bcP)}<h1>Carte, conti e circuiti: in quali lounge entri</h1><p class="lead">Per ogni programma, le lounge dove entri gratis o pagando, calcolate sulle regole verificate.</p>${pBody}`,
      appPath: '/pass',
      today,
    }),
  };
  return { a, p, aItems, pBody };
}

function homeParts(ctx, hub) {
  const { airports, lounges, catalog } = ctx;
  const title = 'LoungeCompy — lounge aeroportuali: scopri se entri con la tua carta e quanto costa';
  const desc = `Confronta ${lounges.length} lounge in ${airports.length} aeroporti europei e scopri se entri, e a che prezzo, con Priority Pass, DragonPass, Revolut, N26, HYPE, Amex e le altre carte che hai. Con fonte e data di verifica.`;
  const faq = [
    ['Cos\'è LoungeCompy?', `LoungeCompy è un comparatore di lounge aeroportuali per chi vola dall'Italia e dall'Europa. Dato un aeroporto, mostra le lounge disponibili e calcola se puoi entrare, e a che prezzo, con le carte, i conti e le membership che hai già.`],
    ['Come faccio a sapere se entro in lounge con la mia carta?', 'Aggiungi al wallet le carte e i conti che hai. Ogni lounge viene marcata 🟢 entri gratis, 🟡 entri pagando (con il prezzo accanto) oppure 🔴 non entri. Il wallet resta sul tuo dispositivo e non serve registrarsi.'],
    ['Quali aeroporti copre?', `${airports.length} aeroporti in Italia e in Europa, per ${lounges.length} lounge: ${airports.map((a) => `${a.city} ${a.iata}`).join(', ')}.`],
    ['Quali carte e programmi conosce?', `${catalog.map((p) => p.name).join(', ')}, oltre all'ingresso a pagamento venduto direttamente dalla lounge o dall'aeroporto.`],
    ['Da dove arrivano prezzi e regole d\'accesso?', 'Da siti ufficiali di aeroporti, gestori e circuiti, e dalle conferme scritte dei gestori delle lounge. Ogni prezzo e regola riporta la fonte e la data di verifica; quando un dato non è verificato viene indicato come tale, mai stimato.'],
  ];
  const graph = [
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'LoungeCompy', url: `${SITE}/`, logo: `${SITE}/icons/icon-512.png` },
    { '@type': 'WebSite', '@id': `${SITE}/#site`, name: 'LoungeCompy', url: `${SITE}/`, inLanguage: ['it', 'en', 'fr', 'de', 'es'], publisher: { '@id': `${SITE}/#org` } },
    { '@type': 'WebApplication', name: 'LoungeCompy', url: `${SITE}/`, applicationCategory: 'TravelApplication', operatingSystem: 'Web', description: desc, publisher: { '@id': `${SITE}/#org` } },
    faqLd(faq),
  ];
  const body = `<main class="w">
<h1>LoungeCompy: scopri in quali lounge aeroportuali entri, e quanto ti costa davvero</h1>
<p class="lead">Dato un aeroporto, LoungeCompy mostra le lounge, le confronta e calcola l'accesso con quello che hai in tasca: carte, conti, membership e status.</p>
<ul class="l"><li>🟢 <b>Entri gratis</b> con un programma che hai già</li><li>🟡 <b>Entri pagando</b>, con il prezzo reale accanto</li><li>🔴 <b>Non entri</b></li></ul>
<p>${lounges.length} lounge in ${airports.length} aeroporti europei. Ogni prezzo e regola d'accesso ha fonte e data di verifica.</p>
<h2>Aeroporti</h2><ul class="g">${hub.aItems}</ul>
${hub.pBody}
${faqHtml(faq)}
${NL_HOME}
</main>${FOOT(ctx.today, true)}`;
  return { title, desc, graph, body };
}

/** Limita il CSS delle pagine statiche al contenitore della vetrina, così non tocca gli stili dell'app. */
export const scopeCss = (css, scope) =>
  css.replace(/(^|[{}])([^{}@]+)\{/g, (_, pre, sel) => `${pre}${sel.split(',').map((x) => (/^(html|body)$/.test(x.trim()) ? scope : `${scope} ${x.trim()}`)).join(',')}{`);

/** Inserisce nella shell dell'app i meta e la vetrina: visibile a chi non esegue JavaScript, sostituita dall'app al caricamento. */
export function homeHtml(shell, parts) {
  // La vetrina compare solo se l'app non è ancora partita dopo 1,5 s (niente lampo di contenuto prima dello splash).
  const style = `<style>${scopeCss(CSS, '#vetrina')}#vetrina{font-family:Montserrat,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0B2545;line-height:1.55;width:100%;height:100%;overflow:auto;animation:lcv .3s 1.5s both}@keyframes lcv{from{opacity:0}to{opacity:1}}#vetrina h1{margin-top:36px}</style>`;
  const head = headTags({ title: parts.title, desc: parts.desc, path: '/', graph: parts.graph });
  let out = shell.replace(/<html lang="[^"]*">/, '<html lang="it">');
  out = out.replace(/<title>[^<]*<\/title>/, `${MARK}\n${head}\n<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">\n${style}`);
  out = out.replace(/<noscript>[\s\S]*?<\/noscript>/, '');
  out = out.replace('<div id="root"></div>', `<div id="root"><div id="vetrina">${parts.body}</div></div>`);
  if (!out.includes('id="vetrina"') || !out.includes(MARK)) throw new Error('shell dell\'app non riconosciuta: index.html ha cambiato struttura');
  return out;
}

const redirect = (to) => `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>LoungeCompy</title><link rel="canonical" href="${SITE}${to}"><meta http-equiv="refresh" content="0; url=${to}"><meta name="robots" content="noindex"></head><body><p><a href="${to}">La pagina si è spostata</a></p></body></html>\n`;

function llmsTxt(ctx) {
  const { airports, lounges, catalog, loungesBy, today } = ctx;
  return `# LoungeCompy

> Comparatore di lounge aeroportuali per chi vola dall'Italia e dall'Europa. Per ogni lounge: prezzo d'ingresso, orari, posizione, programmi accettati e l'esito d'accesso con carte, conti e circuiti (entri gratis, entri pagando, non entri). ${lounges.length} lounge in ${airports.length} aeroporti. Dati aggiornati al ${date(today)}.

Ogni prezzo e regola d'accesso riporta fonte e data di verifica. I dati non verificati sono indicati come tali e non vengono stimati. I prezzi sono nella valuta della fonte.

## Aeroporti

${airports.map((a) => `- [${a.city} ${a.iata} — ${a.name}](${SITE}${urlA(a.iata)}): ${(loungesBy.get(a.iata) ?? []).map((l) => l.name).join(', ')}`).join('\n')}

## Carte, conti e circuiti

${catalog.map((p) => `- [${p.name}](${SITE}${urlP(p.id)}): ${programFacts(p)}`).join('\n')}

## Altro

- [Elenco aeroporti](${SITE}/a/)
- [Elenco programmi](${SITE}/p/)
- [App](${SITE}/)
`;
}

/** Tutti i file da scrivere (percorso relativo → contenuto), esclusa la home che dipende dalla shell della build. */
export function buildSite(data, today) {
  const { raws, programs, lounges, airports, legacy } = data;
  const catalog = programs.filter((p) => p.type === 'network' || p.type === 'card' || p.type === 'bank_account');
  const loungesBy = new Map();
  for (const l of [...lounges].sort((x, y) => x.name.localeCompare(y.name))) loungesBy.set(l.airportIata, [...(loungesBy.get(l.airportIata) ?? []), l]);
  const withLounges = airports.filter((a) => loungesBy.has(a.iata));
  const ctx = {
    today,
    lounges,
    airports: withLounges,
    catalog,
    loungesBy,
    programPages: new Set(catalog.map((p) => p.id)),
    baseIds: new Set(readJson('data/programs.json').map((p) => p.id)),
    airportBy: new Map(airports.map((a) => [a.iata, a])),
    rawLoungeBy: new Map(raws.flatMap((r) => r.lounges.map((l) => [l.key, l]))),
    rawRuleBy: new Map(raws.flatMap((r) => r.access_rules.map((x) => [`${x.lounge_key}|${x.program_id}`, x]))),
    notesBy: new Map(raws.flatMap((r) => Object.entries(r.notes ?? {}))),
  };
  const hub = hubs(ctx);
  const pages = [
    ...withLounges.map((a) => airportPage(ctx, a)),
    ...lounges.filter((l) => ctx.airportBy.has(l.airportIata)).map((l) => loungePage(ctx, l)),
    ...catalog.map((p) => programPage(ctx, p)),
    hub.a,
    hub.p,
  ];
  const files = new Map(pages.map((p) => [p.file ?? p.path.slice(1), p.html]));
  const ids = new Set(lounges.map((l) => l.id));
  for (const [old, id] of Object.entries(legacy)) if (ids.has(id) && !files.has(`l/${old}.html`)) files.set(`l/${old}.html`, redirect(urlL(id)));

  const urls = [{ path: '/', lastmod: today }, ...pages.map((p) => ({ path: p.path, lastmod: p.lastmod }))];
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${SITE}${u.path}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  files.set('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /account\n\nSitemap: ${SITE}/sitemap.xml\n`);
  files.set('llms.txt', llmsTxt(ctx));
  return { files, home: homeParts(ctx, hub), urls };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = process.argv[2];
  if (!dist || !existsSync(join(dist, 'index.html'))) {
    console.error('Uso: node scripts/build-seo.mjs <cartella della build web con index.html>');
    process.exit(1);
  }
  const today = new Date().toISOString().slice(0, 10);
  const { files, home, urls } = buildSite(loadData(), today);
  // Shell originale: alla prima esecuzione è index.html; se la vetrina c'è già, la shell pulita è 404.html.
  const current = readFileSync(join(dist, 'index.html'), 'utf8');
  const shell = current.includes(MARK) ? readFileSync(join(dist, '404.html'), 'utf8') : current;
  files.set('404.html', shell);
  files.set('index.html', homeHtml(shell, home));
  for (const [rel, content] of files) {
    const out = join(dist, rel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, content);
  }
  console.log(`build-seo: ${files.size} file, ${urls.length} URL in sitemap → ${dist}`);
}
