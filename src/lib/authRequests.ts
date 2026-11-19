/** Opzioni di `supabase.auth.signUp`. */
export type SignUpOptions = { data: { full_name: string }; emailRedirectTo: string };

/**
 * PRIVACY: `full_name` va sempre inviato. Il trigger del database lo usa come nome pubblico (`profiles.display_name`);
 * senza, userebbe la parte prima della `@` dell'e-mail, rendendola pubblica.
 */
export function signUpOptions(nickname: string, redirectTo: string): SignUpOptions {
  return { data: { full_name: nickname.trim() }, emailRedirectTo: redirectTo };
}
