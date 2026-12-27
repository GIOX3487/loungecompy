import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildSite, homeHtml, loadData, outcome, scopeCss, SITE } from './build-seo.mjs';

const TODAY = '2026-11-24';
const data = loadData();
const site = buildSite(data, TODAY);
const SHELL = '<!doctype html><html lang="en"><head><title>LoungeCompy</title></head><body><noscript>JS</noscript><div id="root"></div><script src="/x.js" defer></script></body></html>';

test('ogni lounge, aeroporto con lounge e programma del catalogo ha la sua pagina', () => {
  for (const l of data.lounges) assert.ok(site.files.has(`l/${l.id}.html`), l.id);
  for (const iata of new Set(data.lounges.map((l) => l.airportIata))) assert.ok(site.files.has(`a/${iata}.html`), iata);
  for (const p of data.programs.filter((x) => x.type !== 'direct' && x.type !== 'airline_status')) assert.ok(site.files.has(`p/${p.id}.html`), p.id);
});

test('nessuna pagina mostra valori mancanti come testo', () => {
  for (const [path, html] of site.files) {
    if (!path.endsWith('.html')) continue;
    const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /\bundefined\b|\bnull\b|\bNaN\b|\[object /, path);
  }
});

test('ogni pagina indicizzabile ha title, description, canonical e JSON-LD valido', () => {
  for (const u of site.urls.filter((x) => x.path !== '/')) {
    const html = site.files.get(u.path.endsWith('/') ? `${u.path.slice(1)}index.html` : u.path.slice(1));
    assert.ok(html, u.path);
    assert.match(html, /<title>[^<]{20,}<\/title>/, u.path);
    assert.match(html, /<meta name="description" content="[^"]{50,}">/, u.path);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE}${u.path}">`), u.path);
    const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
    assert.ok(ld && JSON.parse(ld[1])['@graph'].length > 0, u.path);
  }
});

test('i link interni puntano a pagine generate', () => {
  for (const [path, html] of site.files) {
    if (!path.endsWith('.html')) continue;
    for (const m of html.matchAll(/href="\/(a|l|p)\/([^"]*)"/g)) {
      const target = `${m[1]}/${m[2] || 'index.html'}`;
      assert.ok(site.files.has(target), `${path} → /${target}`);
    }
  }
});

test('i vecchi indirizzi delle schede lounge rimandano a una scheda esistente', () => {
  for (const [old, id] of Object.entries(data.legacy)) {
    const html = site.files.get(`l/${old}.html`);
    assert.ok(html?.includes(`url=/l/${id}.html`) && site.files.has(`l/${id}.html`), old);
  }
});

test('esito per programma: quota a zero non diventa mai «gratis», quota inclusa sì', () => {
  const byId = new Map(data.programs.map((p) => [p.id, p]));
  const lounge = data.lounges.find((l) => l.id === 'waw-preludium-executive-lounge');
  assert.equal(outcome(lounge, byId.get('hype-premium'), TODAY).status, 'paid');
  assert.equal(outcome(lounge, byId.get('n26-metal'), TODAY).status, 'free');
  assert.equal(outcome(lounge, byId.get('amex-platinum-uk'), TODAY).status, 'none');
});

test('Varsavia: prezzi in PLN confermati dal gestore, mai convertiti', () => {
  const html = site.files.get('l/waw-etiuda-executive-lounge.html');
  assert.match(html, /PLN 210 online/);
  assert.match(html, /06:30–22:00/);
  assert.doesNotMatch(html, /€\s?\d+ \(rivenditori\)/);
});

test('home: la vetrina entra nella shell senza toccare gli script dell\'app', () => {
  const html = homeHtml(SHELL, site.home);
  assert.match(html, /<html lang="it">/);
  assert.match(html, /<div id="root"><div id="vetrina">/);
  assert.ok(html.includes('<script src="/x.js" defer></script>'));
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/">`));
  assert.throws(() => homeHtml('<html><body></body></html>', site.home));
});

test('il CSS della vetrina è limitato al suo contenitore', () => {
  assert.equal(scopeCss('body{a:1}h1,p{b:2}@media(max-width:5px){h1{c:3}}', '#v'), '#v{a:1}#v h1,#v p{b:2}@media(max-width:5px){#v h1{c:3}}');
});

test('The Travel Letter: blocco nel footer delle pagine, in home prima del footer', async () => {
  const { NEWSLETTER_URL } = await import('../src/lib/newsletter.ts');
  const cta = `href="${NEWSLETTER_URL.replace(/&/g, '&amp;')}"`;
  for (const u of site.urls.filter((x) => x.path !== '/')) {
    const html = site.files.get(u.path.endsWith('/') ? `${u.path.slice(1)}index.html` : u.path.slice(1));
    assert.equal(html.slice(html.indexOf('<footer>')).split(cta).length - 1, 1, u.path);
  }
  const [main, foot] = site.home.body.split('<footer>');
  assert.equal(main.split(cta).length - 1, 1);
  assert.equal(foot.split(cta).length - 1, 1);
});
