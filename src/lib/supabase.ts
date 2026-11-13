import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Client Supabase, oppure null se il progetto non è ancora configurato (.env).
 * Senza backend l'app usa solo i dati di riferimento in /data (aeroporti, programmi)
 * e non mostra lounge: nessun dato inventato.
 * Auth/sessione verranno attivate in Fase 3 (account opzionale).
 */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { persistSession: false } }) : null;
