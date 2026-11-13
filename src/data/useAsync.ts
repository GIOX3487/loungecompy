import { useEffect, useState } from 'react';

/**
 * Hook minimo per caricare dati asincroni (sostituibile con TanStack Query quando servirà cache/sync).
 * `loading` è derivato confrontando la chiave delle dipendenze con quella del risultato.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const key = JSON.stringify(deps);
  const [result, setResult] = useState<{ key: string; data: T | null; error: Error | null } | null>(null);

  useEffect(() => {
    let alive = true;
    fn()
      .then((data) => alive && setResult({ key, data, error: null }))
      .catch((error: Error) => alive && setResult({ key, data: null, error }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = result?.key === key ? result : null;
  return { data: current?.data ?? null, error: current?.error ?? null, loading: current === null };
}
