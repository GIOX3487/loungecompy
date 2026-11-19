import { validateNickname } from '../domain/community.ts';

/**
 * Dopo la registrazione il trigger del database può aver scelto un nome pubblico diverso da quello digitato.
 * Restituisce il nome da scrivere in `profiles.display_name`, oppure `null` se non serve aggiornare
 * (nome già uguale o nome digitato non valido: 3–20 caratteri, validazione locale).
 */
export function displayNameToSync(typed: string | undefined, current: string | null): string | null {
  const nick = (typed ?? '').trim();
  if (validateNickname(nick) !== null) return null;
  return current === nick ? null : nick;
}
