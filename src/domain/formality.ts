/**
 * Forma di cortesia (Tu/Lei, tú/usted, du/Sie, tu/vous) per italiano, spagnolo, tedesco e francese.
 * Nei file delle lingue la chiave `x` è la forma INFORMALE e `x_formal` (stessa convenzione del contesto di i18next)
 * è la variante formale; i plurali sono `x_formal_one`. A runtime `applyFormality` produce il bundle della lingua:
 * con la forma formale le varianti prendono il posto delle chiavi base, quindi nessun punto d'uso deve passare `context`.
 * Inglese e polacco non hanno varianti e ignorano l'impostazione.
 */
export const FORMAL_LANGS = ['it', 'es', 'de', 'fr'] as const;

export type Bundle = { [key: string]: string | Bundle };

export function supportsFormality(lng: string): boolean {
  return (FORMAL_LANGS as readonly string[]).includes(lng);
}

/** Il francese parte formale (vous), le altre lingue informali (come sono scritte). */
export function defaultFormal(lng: string): boolean {
  return lng === 'fr';
}

export function resolveFormal(lng: string, stored: Record<string, boolean> | null): boolean {
  if (!supportsFormality(lng)) return false;
  const v = stored?.[lng];
  return typeof v === 'boolean' ? v : defaultFormal(lng);
}

/** JSON salvato → scelte valide (solo lingue supportate, solo booleani); qualunque altra cosa → {}. */
export function parseFormality(raw: string | null): Record<string, boolean> {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, b] of Object.entries(v)) if (supportsFormality(k) && typeof b === 'boolean') out[k] = b;
    return out;
  } catch {
    return {};
  }
}

const FORMAL_KEY = /^(.+?)_formal((?:_(?:zero|one|two|few|many|other))?)$/;

/** `a_formal` → `a`, `a_formal_one` → `a_one`; altre chiavi → null. */
export function formalBase(key: string): string | null {
  const m = FORMAL_KEY.exec(key);
  return m ? `${m[1]}${m[2]}` : null;
}

/** Bundle della lingua con la forma scelta; le chiavi `_formal` non compaiono nel risultato. Non modifica l'originale. */
export function applyFormality(bundle: Bundle, formal: boolean): Bundle {
  const out: Bundle = {};
  const formalValues: Bundle = {};
  for (const [k, v] of Object.entries(bundle)) {
    const base = formalBase(k);
    if (typeof v === 'object') out[k] = applyFormality(v, formal);
    else if (base !== null) formalValues[base] = v;
    else out[k] = v;
  }
  if (formal) Object.assign(out, formalValues);
  return out;
}
