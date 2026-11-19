/**
 * Stato di autenticazione della community (Supabase Auth), SOLO con il codice ricevuto per e-mail:
 * niente password, niente link di accesso (`detectSessionInUrl: false` in `src/lib/supabase.ts`).
 * Senza Supabase configurato (`!communityAvailable`) resta sempre `out` e le azioni lanciano 'unknown'.
 * Le azioni lanciano `Error` il cui `message` è un `AuthErrorCode`: mai testi del server, mai dati personali.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { validateEmail, validateNickname } from '@/domain/community';
import { codeRequestOutcome, mapAuthError, type AuthErrorCode } from '@/lib/authErrors';
import { normalizeOtp, otpRequestOptions, validateOtp } from '@/lib/otp';
import { communityAvailable, supabase } from '@/lib/supabase';

type Status = 'loading' | 'out' | 'in';

export type CodeMode = 'signIn' | 'signUp';

interface AuthState {
  status: Status;
  userId: string | null;
  nickname: string | null;
  /** true se `profiles.role` è 'admin'. */
  isAdmin: boolean;
  /** E-mail dell'utente collegato: serve solo a lui, nella schermata account. */
  email: string | null;
  /**
   * Chiede il codice per e-mail. «Accedi» non crea mai un utente; «Registrati» lo crea con il nome pubblico.
   * ANTI-ENUMERAZIONE: con Supabase configurato lancia solo 'network' (indirizzo inesistente, limite di invio e ogni
   * altro errore sono neutri); lancia 'nicknameInvalid' se il nome non è valido (registrazione); 'unknown' senza backend.
   */
  requestCode: (email: string, mode: CodeMode, nickname?: string) => Promise<void>;
  /** Verifica il codice: a successo la sessione arriva da `onAuthStateChange`. Errori: invalidCode, rateLimited, network, unknown. */
  verifyCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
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

  // Nome pubblico e ruolo dal profilo (colonne esplicite, mai `*`).
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    supabase
      .from('profiles')
      .select('display_name, role')
      .eq('id', userId)
      .maybeSingle()
      .then(
        ({ data }) => {
          if (!active) return;
          setNickname(typeof data?.display_name === 'string' ? data.display_name : null);
          setIsAdmin(data?.role === 'admin');
        },
        () => {},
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
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: mail.trim(),
        options: otpRequestOptions(mode, nick),
      });
      if (error) throw error;
    } catch (e) {
      // Solo la rete è visibile: vedi codeRequestOutcome (anti-enumerazione).
      const code = mapAuthError(e as { message?: string; status?: number; code?: string });
      if (codeRequestOutcome(code) === 'network') throw new Error('network');
    }
  }, []);

  const verifyCode = useCallback(async (mail: string, code: string) => {
    if (!supabase) return fail('unknown');
    const token = normalizeOtp(code);
    if (validateOtp(token) !== null || validateEmail(mail) !== null) return fail('invalidCode');
    try {
      // Solo il tipo 'email': GoTrue lo accetta anche per gli utenti non ancora confermati (il codice di
      // «Registrati» conferma l'indirizzo e collega), quindi non serve distinguere 'signup'.
      const { error } = await supabase.auth.verifyOtp({ email: mail.trim(), token, type: 'email' });
      if (error) throw error;
    } catch (e) {
      throw toCodeError(e);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return fail('unknown');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (e) {
      throw toCodeError(e);
    }
  }, []);

  const value = useMemo<AuthState>(
    () => ({ status, userId, nickname, isAdmin, email, requestCode, verifyCode, signOut }),
    [status, userId, nickname, isAdmin, email, requestCode, verifyCode, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuori da AuthProvider');
  return v;
}
