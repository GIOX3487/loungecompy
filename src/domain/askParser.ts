/**
 * Riconoscimento a parole chiave per il campo "Cosa ti serve?" (6 lingue).
 * NON è ricerca AI: nessun modello, nessun dato inviato. Traduce poche parole in filtri già esistenti;
 * la ricerca AI in linguaggio naturale arriva con la beta (Fase 3).
 */
export type FilterKey = 'free' | 'reachable' | 'schengen' | 'nonSchengen' | 'airside';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[“”«»"'’-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const FREE = ['gratis', 'gratuit', 'gratuito', 'free', 'kostenlos', 'za darmo', 'darmo', 'incluso', 'incluid', 'included', 'inklusive'];
const REACHABLE = ['posso entrare', 'puedo entrar', 'can i get in', 'can i enter', 'komme ich rein', 'komme ich hinein', 'puis je entrer', 'czy wejde'];
const AIRSIDE = ['airside', 'cote piste', 'lato aria', 'lado aire', 'luftseite', 'strefa po odprawie'];
// "extra-Schengen", "non Schengen", "poza Schengen", "hors Schengen", "fuera de Schengen", "ausserhalb Schengen"…
const NON_SCHENGEN = /\b(extra|non|poza|hors|fuera|ausserhalb)[ -]*(de |du |von |dello |della )?schengen\b/;

export function parseAsk(text: string): FilterKey[] {
  const t = norm(text);
  if (!t) return [];
  const found: FilterKey[] = [];
  if (FREE.some((w) => t.includes(w))) found.push('free');
  if (REACHABLE.some((w) => t.includes(w))) found.push('reachable');
  if (NON_SCHENGEN.test(t)) found.push('nonSchengen');
  else if (t.includes('schengen')) found.push('schengen');
  if (AIRSIDE.some((w) => t.includes(w))) found.push('airside');
  return found;
}
