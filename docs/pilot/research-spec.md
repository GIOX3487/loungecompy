# Specifica di ricerca per scalo (pilota)

Usata per raccogliere i dati di uno scalo, a mano o con un agente. Output: `data/pilot/raw/<IATA>.json`.

## Regole non negoziabili
1. **Nessun dato inventato o ricordato.** Ogni valore deve comparire in una pagina effettivamente letta. Se non lo trovi: `null`.
2. Ogni lounge, regola di accesso e link cita una fonte (`source_key`) presente in `sources`.
3. **Prezzi solo se scritti nella pagina letta**, in euro. Se la pagina dice "a partire da", metti il prezzo e scrivilo in `cost_note`.
4. Priorità fonti: sito aeroporto → sito operatore della lounge → network (Priority Pass, LoungeKey, DragonPass) → blog/recensioni (solo per link e note, mai per prezzi).
5. Rispetta robots.txt e termini: se un sito blocca le richieste automatiche, annotalo in `notes.blocked` e vai avanti.
6. Recensioni e foto: **solo link**, mai copiare testo o immagini.
7. Lounge delle compagnie aeree: elencale, ma metti regole di accesso solo se la pagina ufficiale indica chiaramente come si entra (es. acquisto, network).

## Formato JSON
```json
{
  "airport": "FCO",
  "fetched_on": "2026-11-13",
  "sources": [
    { "key": "s1", "type": "airport_site|operator_site|network|review|blog", "url": "https://…", "note": "cosa contiene" }
  ],
  "terminals": [ { "code": "T1", "name": null } ],
  "lounges": [
    {
      "key": "fco-nome-breve",
      "name": "Nome ufficiale",
      "terminal_code": "T1",
      "operator": "Gestore o null",
      "area": "schengen|non_schengen|mixed|null",
      "side": "airside|landside|null",
      "location_note": "es. area imbarchi E, dopo i controlli; null",
      "opening_hours_note": "orari come scritti nella fonte; null",
      "status": "active|closed|temp_closed",
      "source_key": "s1"
    }
  ],
  "access_rules": [
    {
      "lounge_key": "fco-nome-breve",
      "program_id": "priority-pass|loungekey|dragonpass|direct-FCO|<id nuovo>",
      "cost_eur": 0,
      "cost_note": "testo breve o null",
      "guests_allowed": null,
      "guest_cost_eur": null,
      "conditions": ["es. max 3 ore"],
      "valid_from": null,
      "valid_to": "2026-10-31 se la fonte indica una scadenza (\"fino al…\"), altrimenti null",
      "source_key": "s2"
    }
  ],
  "new_programs": [
    { "id": "direct-FCO", "type": "direct", "name": "Acquisto diretto FCO", "issuer": "ADR", "network": "none" }
  ],
  "links": [
    { "lounge_key": "fco-nome-breve", "type": "official|photos|review|maps|booking", "url": "https://…", "publisher": "chi pubblica" }
  ],
  "notes": {
    "reliable_sources": ["…"],
    "unreliable_sources": ["…"],
    "blocked": ["…"],
    "open_questions": ["…"]
  },
  "effort": { "pages_fetched": 0 }
}
```

`cost_eur`: `0` = incluso/gratis per chi ha il programma, numero = prezzo per ingresso, `null` = non indicato.
Per i network (Priority Pass ecc.) usa `0` solo se la pagina del network indica che la lounge è nel network; il costo reale dipende dalla carta dell'utente e va in `cost_note` se noto.
