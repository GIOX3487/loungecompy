/**
 * Stato di autenticazione della community (Supabase Auth), SOLO con il codice ricevuto per e-mail:
 * niente password, niente link di accesso (`detectSessionInUrl: false` in `src/lib/supabase.ts`).
 * Senza Supabase configurato (`!communityAvailable`) resta sempre `out` e le azioni lanciano 'unknown'.
 * Le azioni lanciano `Error` il cui `message` è un `AuthErrorCode`: mai testi del server, mai dati personali.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { validateEmail, validateNickname } from '@/domain/community';
import {
  codeRequestOutcome,
  mapAuthError,
  mapDeleteAccountError,
  mapSignOutError,
  type AuthErrorCode,
} from '@/lib/authErrors';
import { normalizeOtp, otpRequestOptions, validateOtp } from '@/lib/otp';
import { displayNameToSync } from '@/lib/profileName';
import { cleanupOwnData } from '@/data/accountCleanup';
import { communityAvailable, supabase } from '@/lib/supabase';

type Status = 'loading' | 'out' | 'in';

export type CodeMode = 'signIn' | 'signUp';

interface AuthState {
  status: Status;
  userId: string | null;
  nickname: string | null;
  /** true se `profiles.role` è 'admin'. */
  isAdmin: boolean;
  /** true quando il profilo dell'utente collegato è stato letto (riuscito o no): prima, `isAdmin` non è ancora affidabile. */
  roleReady: boolean;
  /** E-mail dell'utente collegato: serve solo a lui, nella schermata account. */
  email: string | null;
  /**
   * Chiede il codice per e-mail. «Accedi» non crea mai un utente; «Registrati» lo crea con il nome pubblico.
   * ANTI-ENUMERAZIONE: con Supabase configurato lancia solo 'network' (indirizzo inesistente, limite di invio e ogni
   * altro errore sono neutri); lancia 'nicknameInvalid' se il nome non è valido (registrazione); 'unknown' senza backend.
   */
  requestCode: (email: string, mode: CodeMode, nickname?: string) => Promise<void>;
  /**
   * Verifica il codice: a successo la sessione arriva da `onAuthStateChange`. Errori: invalidCode, rateLimited, network, unknown.
   * In registrazione si passa il nome digitato: se il profilo ha un nome diverso (scelto dal trigger) lo si allinea.
   */
  verifyCode: (email: string, code: string, nickname?: string) => Promise<void>;
  /** Errori: solo 'network' o 'unknown'. */
  signOut: () => Promise<void>;
  /** Cambia il proprio nome pubblico (3–20 caratteri). Errori: nicknameInvalid, network, unknown. */
  updateNickname: (nickname: string) => Promise<void>;
  /**
   * Elimina l'account chiamando `delete_my_account` sul server, poi esce in locale.
   * Errori: 'network', 'notAvailable' (funzione assente sul server), 'unknown'.
   */
  deleteAccount: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

const fail = (code: AuthErrorCode): never => {
  throw new Error(code);
};

/** Converte qualunque errore (risposta di Supabase o eccezione di rete) in un codice, scartando il testo. */
function toCodeError(e: unknown): Error {
  return new Error(mapAuthError(e as { message?: string; status?: number; code?: string }));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(communityAvailable ? 'loading' : 'out');
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [nickname, setNickname] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profileFor, setProfileFor] = useState<string | null>(null);

  // Sessione all'avvio + cambi di stato.
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const apply = (session: { user: { id: string; email?: string } } | null) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
      setEmail(session?.user.email ?? null);
      setStatus(session ? 'in' : 'out');
      if (!session) {
        setNickname(null);
        setIsAdmin(false);
      }
    };
    supabase.auth
      .getSession()
      .then(({ data }) => apply(data.session))
      .catch(() => apply(null));
    // Il callback resta sincrono: chiamare Supabase da qui dentro può bloccare il client.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Nome pubblico e ruolo dal profilo (colonne esplicite, mai `*`). Solo l'ultima richiesta applica il risultato.
  const profileSeq = useRef(0);
  const loadProfile = useCallback(async (id: string) => {
    if (!supabase) return;
    const seq = ++profileSeq.current;
    try {
      const { data } = await supabase.from('profiles').select('display_name, role').eq('id', id).maybeSingle();
      if (seq !== profileSeq.current) return;
      setNickname(typeof data?.display_name === 'string' ? data.display_name : null);
      setIsAdmin(data?.role === 'admin');
    } catch {
      // il profilo resta com'è
    }
  }, []);

  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    const seq = ++profileSeq.current;
    supabase
      .from('profiles')
      .select('display_name, role')
      .eq('id', userId)
      .maybeSingle()
      .then(
        ({ data }) => {
          if (!active || seq !== profileSeq.current) return;
          setNickname(typeof data?.display_name === 'string' ? data.display_name : null);
          setIsAdmin(data?.role === 'admin');
          setProfileFor(userId);
        },
        () => {
          if (active && seq === profileSeq.current) setProfileFor(userId);
        },
      );
    return () => {
      active = false;
    };
  }, [userId]);

  const requestCode = useCallback(async (mail: string, mode: CodeMode, nick?: string) => {
    if (!supabase) return fail('unknown');
    // Validazione locale prima di ogni chiamata: sul backend esistente non c'è controllo di unicità dei nomi.
    if (mode === 'signUp' && validateNickname(nick ?? '') !== null) return fail('nicknameInvalid');
    // Indirizzo non valido: nessuna chiamata, esito neutro (la UI lo valida già prima).
    if (validateEmail(mail) !== null) return;
    // Fuori dal try: un errore di configurazione (nome mancante) non deve diventare un falso «inviato».
    const options = otpRequestOptions(mode, nick);
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: mail.trim(), options });
      if (error) throw error;
    } catch (e) {
      // Solo la rete è visibile: vedi codeRequestOutcome (anti-enumerazione).
      const code = mapAuthError(e as { message?: string; status?: number; code?: string });
      if (codeRequestOutcome(code) === 'network') throw new Error('network');
    }
  }, []);

  const verifyCode = useCallback(async (mail: string, code: string, nick?: string) => {
    if (!supabase) return fail('unknown');
    const token = normalizeOtp(code);
    if (validateOtp(token) !== null || validateEmail(mail) !== null) return fail('invalidCode');
    let verifiedId: string | null = null;
    try {
      // Solo il tipo 'email': GoTrue lo accetta anche per gli utenti non ancora confermati (il codice di
      // «Registrati» conferma l'indirizzo e collega), quindi non serve distinguere 'signup'.
      const { data, error } = await supabase.auth.verifyOtp({ email: mail.trim(), token, type: 'email' });
      if (error) throw error;
      verifiedId = data?.user?.id ?? null;
    } catch (e) {
      throw toCodeError(e);
    }
    // Registrazione: il nome pubblico è quello digitato, anche se il trigger ne ha scelto un altro.
    // Best effort: qualunque errore qui è ignorato (il codice è già stato accettato).
    if (nick !== undefined && verifiedId) {
      try {
        const { data: row } = await supabase.from('profiles').select('display_name').eq('id', verifiedId).maybeSingle();
        const current = typeof row?.display_name === 'string' ? row.display_name : null;
        const wanted = displayNameToSync(nick, current);
        if (wanted) {
          const { error } = await supabase.from('profiles').update({ display_name: wanted }).eq('id', verifiedId);
          if (!error) await loadProfile(verifiedId);
        }
      } catch {
        // ignorato di proposito
      }
    }
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    if (!supabase) return fail('unknown');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (e) {
      throw new Error(mapSignOutError(e as { message?: string; status?: number; code?: string }));
    }
  }, []);

  const updateNickname = useCallback(
    async (name: string) => {
      if (!supabase || !userId) return fail('unknown');
      const nick = name.trim();
      if (validateNickname(nick) !== null) return fail('nicknameInvalid');
      try {
        // `select` per accorgersi di un aggiornamento che la RLS ha scartato senza errore (0 righe).
        const { data, error } = await supabase
          .from('profiles')
          .update({ display_name: nick })
          .eq('id', userId)
          .select('display_name');
        if (error) throw error;
        if (!data || data.length === 0) return fail('unknown');
      } catch (e) {
        if (e instanceof Error && e.message === 'unknown') throw e;
        throw new Error(mapSignOutError(e as { message?: string; status?: number; code?: string }));
      }
      await loadProfile(userId);
    },
    [userId, loadProfile],
  );

  const deleteAccount = useCallback(async () => {
    if (!supabase) return fail('unknown');
    // Prima i propri file e le proprie righe (best effort: non bloccano), poi la funzione sul server.
    if (userId) await cleanupOwnData(userId).catch(() => {});
    try {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;
    } catch (e) {
      throw new Error(mapDeleteAccountError(e as { message?: string; status?: number; code?: string }));
    }
    // L'utente non esiste più: si chiude la sessione solo in locale (può fallire, il token è già invalido).
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // tollerato
    }
    profileSeq.current++;
    setUserId(null);
    setEmail(null);
    setNickname(null);
    setIsAdmin(false);
    setStatus('out');
  }, [userId]);

  const value = useMemo<AuthState>(
    () => ({ status, userId, nickname, isAdmin, roleReady: userId !== null && profileFor === userId, email, requestCode, verifyCode, signOut, updateNickname, deleteAccount }),
    [status, userId, nickname, isAdmin, profileFor, email, requestCode, verifyCode, signOut, updateNickname, deleteAccount],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuori da AuthProvider');
  return v;
}
