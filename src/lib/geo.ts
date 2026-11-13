import type { Airport } from '@/domain/types';

const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function nearestAirport(lat: number, lon: number, airports: Airport[]) {
  let best: { airport: Airport; km: number } | null = null;
  for (const airport of airports) {
    const km = distanceKm(lat, lon, airport.lat, airport.lon);
    if (!best || km < best.km) best = { airport, km };
  }
  return best;
}

/** Ricerca tollerante: IATA, ICAO, città, nome; senza accenti e maiuscole. */
export function searchAirports(query: string, airports: Airport[]) {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const q = norm(query.trim());
  if (!q) return [];
  return airports
    .map((a) => {
      const iata = a.iata.toLowerCase();
      const score =
        iata === q ? 0 : iata.startsWith(q) ? 1 : norm(a.city).startsWith(q) ? 2 : norm(`${a.name} ${a.city} ${a.icao}`).includes(q) ? 3 : -1;
      return { a, score };
    })
    .filter((x) => x.score >= 0)
    .sort((x, y) => x.score - y.score)
    .map((x) => x.a);
}
