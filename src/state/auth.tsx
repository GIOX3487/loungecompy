/**
 * Stato di autenticazione della community (Supabase Auth).
 * Senza Supabase configurato (`!communityAvailable`) resta sempre `out` e le azioni lanciano 'unknown'.
 * Le azioni lanciano `Error` il cui `message` è un `AuthErrorCode`: mai testi del server, mai dati personali.
 */
import * as Linking from 'expo-linking';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { validateEmail, validateNickname, validatePassword } from '@/domain/community';
import { mapAuthError, resetRequestOutcome, signUpErrorOutcome, type AuthErrorCode } from '@/lib/authErrors';
import { authLinkAction, parseAuthUrl, type AuthLink } from '@/lib/authLinks';
import { signUpOptions } from '@/lib/authRequests';
import { communityAvailable, supabase } from '@/lib/supabase';

type Status = 'loading' | 'out' | 'in';

interface AuthState {
  status: Status;
  userId: string | null;
  nickname: string | null;
  /** true se `profiles.role` è 'admin'. */
  isAdmin: boolean;
  /** E-mail dell'utente collegato: serve solo a lui, nella schermata account. */
  email: string | null;
  /** true se è arrivato un link di ritorno con errore (la UI mostra solo un testo fisso). */
  linkError: boolean;
  dismissLinkError: () => void;
  /** true dopo il ritorno dal link di recupero: la UI chiede la nuova password invece della vista normale. */
  recovery: boolean;
  dismissRecovery: () => void;
  /** «Utente già registrato» risponde come una registrazione da confermare (anti-enumerazione). */
  signUp: (email: string, password: string, nickname: string) => Promise<{ needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Come il recupero: limite di richieste e altri errori restano neutri, lancia solo 'network' (o 'unknown' senza backend). */
  resendConfirmation: (email: string) => Promise<void>;
  /**
   * Invia l'e-mail di recupero. Non rivela se l'indirizzo esiste: con Supabase configurato lancia solo 'network';
   * senza backend configurato lancia 'unknown'.
   */
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  /** Applica un link di ritorno secondo `authLinkAction`; restituisce il link applicato (null se ignorato o vuoto). */
  handleAuthUrl: (url: string) => Promise<AuthLink>;
}

const Ctx = createContext<AuthState | null>(null);

const fail = (code: AuthErrorCode): never => {
  throw new Error(code);
};

/** Converte qualunque errore (risposta di Supabase o eccezione di rete) in un codice, scartando il testo. */
function toCodeError(e: unknown): Error {
  if (e instanceof Error && e.message === 'unknown') return e;
  return new Error(mapAuthError(e as { message?: string; status?: number; code?: string }));
}

/** Indirizzo di ritorno del solo recupero password: sul web porta direttamente a /account. */
function resetRedirectUrl(): string {
  if (Platform.OS === 'web') return typeof window !== 'undefined' ? `${window.location.origin}/account` : '';
  return Linking.createURL('account');
}

/** Ritorno della conferma di registrazione: sul web con la barra finale, così corrisponde a `http://localhost:8081/**`. */
function redirectUrl(): string {
  if (Platform.OS === 'web') return typeof window !== 'undefined' ? `${window.location.origin}/` : '';
  return Linking.createURL('account');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(communityAvailable ? 'loading' : 'out');
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [nickname, setNickname] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const [recovery, setRecovery] = useState(false);

  // Sessione all'avvio + cambi di stato.
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const apply = (session: { user: { id: string; email?: string } } | null, event?: string) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setUserId(session?.user.id ?? null);
      setEmail(session?.user.email ?? null);
      setStatus(session ? 'in' : 'out');
      if (!session) {
        setRecovery(false);
        setNickname(null);
        setIsAdmin(false);
      }
    };
    supabase.auth
      .getSession()
      .then(({ data }) => apply(data.session))
      .catch(() => apply(null));
    // Il callback resta sincrono: chiamare Supabase da qui dentro può bloccare il client.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => apply(session, event));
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

  /**
   * SICUREZZA (session fixation): un link con token altrui non deve sostituire in silenzio la sessione attiva, e la vista
   * «Nuova password» compare solo dopo che Supabase ha accettato i token. Sul web non si chiama mai `setSession`:
   * il frammento lo consuma già Supabase (`detectSessionInUrl`) e il recupero arriva con l'evento PASSWORD_RECOVERY.
   */
  const handleAuthUrl = useCallback(async (url: string): Promise<AuthLink> => {
    const link = parseAuthUrl(url);
    if (!link || !supabase) return null;
    const web = Platform.OS === 'web';
    // La sessione salvata, non lo stato React: all'avvio lo stato è ancora 'loading' anche con una sessione attiva.
    let signedIn = false;
    if (!web && link.kind === 'session') {
      try {
        const { data } = await supabase.auth.getSession();
        signedIn = data.session !== null;
      } catch {
        // Nel dubbio si considera attiva una sessione: il link non di recupero viene ignorato.
        signedIn = true;
      }
    }
    const action = authLinkAction(link, { web, signedIn });
    if (action === 'error') {
      setRecovery(false);
      setLinkError(true);
      return link;
    }
    if (link.kind !== 'session' || (action !== 'session' && action !== 'recovery')) return null;
    const { error } = await supabase.auth.setSession({
      access_token: link.accessToken,
      refresh_token: link.refreshToken,
    });
    if (error) {
      setRecovery(false);
      setLinkError(true);
      throw toCodeError(error);
    }
    if (action === 'recovery') setRecovery(true);
    return link;
  }, []);

  // Link di ritorno: URL iniziale e URL ricevuti ad app aperta.
  useEffect(() => {
    if (!supabase) return;
    const run = (url: string | null) => {
      if (url) handleAuthUrl(url).catch(() => {});
    };
    Linking.getInitialURL().then(run).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => run(url));
    return () => sub.remove();
  }, [handleAuthUrl]);

  const signUp = useCallback(async (mail: string, password: string, nick: string) => {
    if (!supabase) return fail('unknown');
    // Validazione locale prima di ogni chiamata: sul backend esistente non c'è controllo di unicità dei nomi.
    if (validateNickname(nick) !== null) return fail('nicknameInvalid');
    if (validatePassword(password) !== null) return fail('weakPassword');
    if (validateEmail(mail) !== null) return fail('unknown');
    try {
      const { data, error } = await supabase.auth.signUp({
        email: mail.trim(),
        password,
        options: signUpOptions(nick, redirectUrl()),
      });
      if (error) throw error;
      return { needsConfirmation: data.session === null };
    } catch (e) {
      const err = toCodeError(e);
      if (signUpErrorOutcome(err.message as AuthErrorCode) === 'checkMail') return { needsConfirmation: true };
      throw err;
    }
  }, []);

  const signIn = useCallback(async (mail: string, password: string) => {
    if (!supabase) return fail('unknown');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: mail.trim(), password });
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

  const resendConfirmation = useCallback(async (mail: string) => {
    if (!supabase) return fail('unknown');
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: mail.trim(),
        options: { emailRedirectTo: redirectUrl() },
      });
      if (error) throw error;
    } catch (e) {
      // Anti-enumerazione come il recupero: il limite di richieste (solo per indirizzi esistenti) resta neutro.
      const code = mapAuthError(e as { message?: string; status?: number; code?: string });
      if (resetRequestOutcome(code) === 'network') throw new Error('network');
    }
  }, []);

  const sendPasswordReset = useCallback(async (mail: string) => {
    if (!supabase) return fail('unknown');
    if (validateEmail(mail) !== null) return;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(mail.trim(), { redirectTo: resetRedirectUrl() });
      if (error) throw error;
    } catch (e) {
      // Solo la rete è visibile; limite di richieste e «utente non trovato» restano neutri (vedi resetRequestOutcome).
      const code = mapAuthError(e as { message?: string; status?: number; code?: string });
      if (resetRequestOutcome(code) === 'network') throw new Error('network');
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!supabase) return fail('unknown');
    if (validatePassword(newPassword) !== null) return fail('weakPassword');
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setRecovery(false);
    } catch (e) {
      throw toCodeError(e);
    }
  }, []);

  const dismissRecovery = useCallback(() => setRecovery(false), []);

  const dismissLinkError = useCallback(() => setLinkError(false), []);

  const value = useMemo<AuthState>(
    () => ({
      status,
      userId,
      nickname,
      isAdmin,
      email,
      linkError,
      dismissLinkError,
      recovery,
      dismissRecovery,
      sendPasswordReset,
      updatePassword,
      signUp,
      signIn,
      signOut,
      resendConfirmation,
      handleAuthUrl,
    }),
    [status, userId, nickname, isAdmin, email, linkError, dismissLinkError, recovery, dismissRecovery, sendPasswordReset, updatePassword, signUp, signIn, signOut, resendConfirmation, handleAuthUrl],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuori da AuthProvider');
  return v;
}
