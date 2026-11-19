import { useEffect, useState } from 'react';

export type LoadStatus = 'loading' | 'ok' | 'error';

/**
 * Carica un dato asincrono legato a una "identità" (lounge / utente). Un cambio di identità riparte da zero;
 * `reload()` rilegge in silenzio tenendo i dati precedenti. Risultati arrivati dopo lo smontaggio o dopo un
 * cambio di identità vengono scartati. `loaded` dice se per questa identità c'è già stato un caricamento riuscito:
 * un `reload()` fallito dopo di esso non deve far sparire ciò che è già a schermo.
 */
export function useLoader<T>(fn: () => Promise<T>, identity: string, enabled = true) {
  const [state, setState] = useState<{ identity: string; status: LoadStatus; data: T | null; loaded: boolean } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fn().then(
      (data) => alive && setState({ identity, status: 'ok', data, loaded: true }),
      () =>
        alive &&
        setState((p) => {
          const same = p?.identity === identity;
          return { identity, status: 'error', data: same ? p.data : null, loaded: same ? p.loaded : false };
        }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, enabled, tick]);

  const current = state && state.identity === identity ? state : null;
  return {
    status: (enabled ? (current?.status ?? 'loading') : 'loading') as LoadStatus,
    data: current?.data ?? null,
    loaded: enabled && (current?.loaded ?? false),
    reload: () => {
      setState((p) => (p && p.status === 'error' ? { ...p, status: 'loading' } : p));
      setTick((n) => n + 1);
    },
  };
}
