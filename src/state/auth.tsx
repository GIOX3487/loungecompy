/**
 * Stato di autenticazione della community (Supabase Auth).
 * Senza Supabase configurato (`!communityAvailable`) resta sempre `out` e le azioni lanciano 'unknown'.
 * Le azioni lanciano `Error` il cui `message` è un `AuthErrorCode`: mai testi del server, mai dati personali.
 */
import * as Linking from 'expo-linking';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { validateEmail, validateNickname, validatePassword } from '@/domain/community';
import { mapAuthError, type AuthErrorCode } from '@/lib/authErrors';
import { parseAuthUrl, type AuthLink } from '@/lib/authLinks';
import { communityAvailable, supabase } from '@/lib/supabase';

type Status = 'loading' | 'out' | 'in';

interface AuthState {
  status: Status;
  userId: string | null;
  nickname: string | null;
  /** E-mail dell'utente collegato: serve solo a lui, nella schermata account. */
  email: string | null;
  /** true se è arrivato un link di ritorno con errore (la UI mostra solo un testo fisso). */
  linkError: boolean;
  dismissLinkError: () => void;
  signUp: (email: string, password: string, nickname: string) => Promise<{ needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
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

function redirectUrl(): string {
  if (Platform.OS === 'web') return typeof window !== 'undefined' ? window.location.origin : '';
  return Linking.createURL('account');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(communityAvailable ? 'loading' : 'out');
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [nickname, setNickname] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);

  // Sessione all'avvio + cambi di stato.
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const apply = (session: { user: { id: string; email?: string } } | null) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
      setEmail(session?.user.email ?? null);
      setStatus(session ? 'in' : 'out');
      if (!session) setNickname(null);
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

  // Nickname dal profilo pubblico (colonne esplicite, mai `*`).
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    supabase
      .from('member_profiles')
      .select('nickname')
      .eq('user_id', userId)
      .maybeSingle()
      .then(
        ({ data }) => {
          if (active) setNickname(typeof data?.nickname === 'string' ? data.nickname : null);
        },
        () => {},
      );
    return () => {
      active = false;
    };
  }, [userId]);

  const handleAuthUrl = useCallback(async (url: string): Promise<AuthLink> => {
    const link = parseAuthUrl(url);
    if (!link || !supabase) return link;
    if (link.kind === 'error') {
      setLinkError(true);
      return link;
    }
    const { error } = await supabase.auth.setSession({
      access_token: link.accessToken,
      refresh_token: link.refreshToken,
    });
    if (error) {
      setLinkError(true);
      throw toCodeError(error);
    }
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
    // Validazione locale prima di ogni chiamata (nickname_available risponde false anche per nickname non valido).
    if (validateNickname(nick) !== null) return fail('nicknameInvalid');
    if (validatePassword(password) !== null) return fail('weakPassword');
    if (validateEmail(mail) !== null) return fail('unknown');
    const nickTrim = nick.trim();
    try {
      const { data: free, error: rpcError } = await supabase.rpc('nickname_available', { p_nickname: nickTrim });
      if (rpcError) throw rpcError;
      if (free === false) return fail('nicknameTaken');
      const { data, error } = await supabase.auth.signUp({
        email: mail.trim(),
        password,
        options: { data: { nickname: nickTrim }, emailRedirectTo: redirectUrl() },
      });
      if (error) throw error;
      return { needsConfirmation: data.session === null };
    } catch (e) {
      throw toCodeError(e);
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
      throw toCodeError(e);
    }
  }, []);

  const dismissLinkError = useCallback(() => setLinkError(false), []);

  const value = useMemo<AuthState>(
    () => ({
      status,
      userId,
      nickname,
      email,
      linkError,
      dismissLinkError,
      signUp,
      signIn,
      signOut,
      resendConfirmation,
      handleAuthUrl,
    }),
    [status, userId, nickname, email, linkError, dismissLinkError, signUp, signIn, signOut, resendConfirmation, handleAuthUrl],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuori da AuthProvider');
  return v;
}
