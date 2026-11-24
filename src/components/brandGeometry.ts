/**
 * Geometria del monogramma LC: la L a tratto continuo e la C come rotta di un aereo (tratteggio + aereo in testa).
 * Funzioni pure, usate sia dal marchio statico sia dall'animazione d'ingresso.
 */
export const L_PATH = 'M70 22 L70 104 C70 116 61 120 55 115 C49 110 55 101 70 104 L104 104';
/** lunghezza approssimata della L (per l'animazione a tratto) */
export const L_LEN = 175;

type P = { x: number; y: number };
// C: cubica da (178,52) a (178,92)… disegnata in due tratti come nel prototipo
const C1: [P, P, P, P] = [{ x: 178, y: 52 }, { x: 162, y: 30 }, { x: 120, y: 34 }, { x: 118, y: 70 }];
const C2: [P, P, P, P] = [{ x: 118, y: 70 }, { x: 116, y: 104 }, { x: 158, y: 112 }, { x: 178, y: 92 }];

const bez = (c: [P, P, P, P], t: number): P => {
  const u = 1 - t;
  return {
    x: u * u * u * c[0].x + 3 * u * u * t * c[1].x + 3 * u * t * t * c[2].x + t * t * t * c[3].x,
    y: u * u * u * c[0].y + 3 * u * u * t * c[1].y + 3 * u * t * t * c[2].y + t * t * t * c[3].y,
  };
};

/** Punti della C campionati a lunghezza d'arco quasi uniforme (0 = inizio in alto, 1 = fine in basso a destra). */
const SAMPLES: P[] = (() => {
  const raw: P[] = [];
  for (let i = 0; i <= 200; i++) raw.push(i <= 100 ? bez(C1, i / 100) : bez(C2, (i - 100) / 100));
  const acc = [0];
  for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  const total = acc[acc.length - 1];
  const out: P[] = [];
  let j = 0;
  for (let k = 0; k <= 120; k++) {
    const target = (k / 120) * total;
    while (j < acc.length - 2 && acc[j + 1] < target) j++;
    const f = (target - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]);
    out.push({ x: raw[j].x + (raw[j + 1].x - raw[j].x) * f, y: raw[j].y + (raw[j + 1].y - raw[j].y) * f });
  }
  return out;
})();

const at = (p: number): P => SAMPLES[Math.round(Math.min(1, Math.max(0, p)) * (SAMPLES.length - 1))];

/** Trattini della rotta: ogni trattino ha inizio/fine in frazione di percorso e il suo `d` SVG. */
export const TRAIL: { start: number; end: number; d: string }[] = (() => {
  const n = 13;
  const dashes = [];
  for (let i = 0; i < n; i++) {
    const start = i / n;
    const end = start + 0.62 / n;
    const pts = [];
    for (let k = 0; k <= 4; k++) pts.push(at(start + ((end - start) * k) / 4));
    dashes.push({ start, end, d: `M${pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' L')}` });
  }
  return dashes;
})();

/** Aereo (vista dall'alto, muso verso +x), da ruotare lungo la rotta. */
export const PLANE_PATH =
  'M8 0 L2.5 -1.2 L-1 -7 L-3.4 -7 L-1.2 -1.2 L-5.2 -1.2 L-6.6 -3.6 L-8 -3.6 L-7.2 0 L-8 3.6 L-6.6 3.6 L-5.2 1.2 L-1.2 1.2 L-3.4 7 L-1 7 L2.5 1.2 Z';

/** Posizione e angolo (gradi) dell'aereo a una frazione p del percorso. */
export function planeAt(p: number): { x: number; y: number; angle: number } {
  const a = at(Math.max(0, p - 0.02));
  const b = at(Math.min(1, p + 0.02));
  const c = at(p);
  return { x: c.x, y: c.y, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
}

/** Riquadro che contiene L, C e aereo. */
export const MARK_VIEWBOX = { x: 44, y: 16, w: 150, h: 108 };
