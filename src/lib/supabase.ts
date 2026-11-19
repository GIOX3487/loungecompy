import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isAllowedSupabaseUrl } from './supabaseUrl';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Un segnaposto (es. "INCOLLA_QUI_IL_URL") non deve far crashare l'app; `http:` solo verso localhost/127.0.0.1 esatti.
const validUrl = isAllowedSupabaseUrl(url);

/**
 * Client Supabase con sessione persistente, oppure null se la community non è configurata (.env).
 * Serve solo per account, voti e commenti: la directory delle lounge è sempre locale (/data).
 */
export const supabase: SupabaseClient | null =
  validUrl && anonKey.length > 0
    ? createClient(url, anonKey, {
        auth: {
          storage: AsyncStorage,
          persistSession: true,
          autoRefreshToken: true,
          // Mai token dall'URL: l'accesso avviene solo con il codice ricevuto per e-mail (verifyOtp).
          detectSessionInUrl: false,
        },
      })
    : null;

export const communityAvailable: boolean = supabase !== null;
