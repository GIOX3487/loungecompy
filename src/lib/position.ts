import * as Location from 'expo-location';
import type { Position } from '@/domain/publishFlow';

const POSITION_TIMEOUT_MS = 15000;

/** Chiede il permesso (solo al tocco) e legge la posizione con un tetto di 15 s. Non registra né salva nulla. */
export async function readPosition(): Promise<Position> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { error: 'permission' };
  } catch {
    return { error: 'permission' };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), POSITION_TIMEOUT_MS);
    });
    const pos = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), timeout]);
    return { coords: { lat: pos.coords.latitude, lon: pos.coords.longitude } };
  } catch {
    return { error: 'position' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
