// Rigenera src/data/pilotData.ts con l'elenco dei file in data/pilot/raw/ (Metro non supporta import dinamici).
// Uso: npm run pilot:index
import { readdirSync, writeFileSync } from 'node:fs';

const dir = new URL('../data/pilot/raw/', import.meta.url);
const files = readdirSync(dir).filter((f) => /^[A-Z]{3}\.json$/.test(f)).sort();

const out = `// GENERATO da scripts/gen-pilot-index.mjs — non modificare a mano.
import type { RawPilot } from './pilot';
${files.map((f) => `import ${f.slice(0, 3)} from '../../data/pilot/raw/${f}';`).join('\n')}

export const pilotRaw = [${files.map((f) => f.slice(0, 3)).join(', ')}] as unknown as RawPilot[];
`;
writeFileSync(new URL('../src/data/pilotData.ts', import.meta.url), out);
console.log(`pilotData.ts: ${files.length} scali (${files.map((f) => f.slice(0, 3)).join(', ')})`);
