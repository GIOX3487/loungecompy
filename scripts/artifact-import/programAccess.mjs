// Mappa i flag di accesso per programma dell'artefatto pilota in frammenti di regola.
// Regola non negoziabile: un valore incerto diventa costEur: null, mai 0 (gratis).
// Un valore non riconosciuto lancia un errore, non viene ignorato né inventato.

const UNCERTAIN = new Set(['Sospeso', 'Da verificare', 'n.d.']);
const SECONDARY_SOURCE = '(fonte secondaria)';

/**
 * @param {Record<string,string>} acc                 flag per chiave breve (es. { pp: 'Sì' })
 * @param {Record<string,string>} programIdByKey      chiave breve -> program_id del repo
 * @returns {{ programId: string, costEur: number|null, conditions: string[] }[]}
 */
export function mapProgramAccess(acc, programIdByKey) {
  const rules = [];
  for (const [key, raw] of Object.entries(acc)) {
    const valore = String(raw).trim();
    const programId = programIdByKey[key];
    if (!programId) {
      throw new Error('chiave programma sconosciuta: ' + key);
    }

    if (valore === 'No' || valore.startsWith('Via ')) {
      continue;
    }

    if (valore.startsWith('Sì')) {
      const conditions = [];
      if (valore.includes(SECONDARY_SOURCE)) {
        conditions.push('fonte secondaria');
      }
      rules.push({ programId, costEur: 0, conditions });
      continue;
    }

    if (UNCERTAIN.has(valore)) {
      rules.push({ programId, costEur: null, conditions: [] });
      continue;
    }

    throw new Error('valore acc non riconosciuto: ' + valore);
  }
  return rules;
}
