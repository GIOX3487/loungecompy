# Wallet: quote d'ingresso, circuito, valute

Regole del motore d'accesso con le quote (`src/domain/access.ts`, `quota.ts`, `walletPrograms.ts`, `money.ts`, `yearVisits.ts`).
Principio di progetto: niente dato inventato. Quota o tariffa non indicata dalla fonte = `null` + stato «da riconfermare» o «dati non verificati».

## Quote

- `data/programs.json`: ogni programma può avere `quota: { entries, period: 'year' | 'quarter' }`, `network` (circuito che dà accesso:
  priority_pass, loungekey, dragonpass), `afterQuota` (tariffa per ingresso a quota finita, importo + valuta), `afterNote`, `source`, `verifiedAt`, `dataStatus`.
- `quota: null` o assente = nessun limite **nei dati** (non si inventa un tetto). `entries: 0` = ogni ingresso è a pagamento.
- Periodo: anno solare (1 gen – 31 dic) o trimestre (gen–mar, apr–giu, lug–set, ott–dic). Il contatore ha chiave «<programma>@<2026|2026Q4>»:
  al cambio di periodo riparte da zero da solo, senza cancellare lo storico.
- Effetto sull'accesso: una regola gratuita (`cost_eur = 0`) raggiunta tramite un programma con quota resta 🟢 finché restano ingressi
  (l'interfaccia dice «N su M ingressi rimasti»). A quota finita (o a 0) diventa 🟡 col prezzo `afterQuota` e dice perché. Se `afterQuota` è `null`
  è comunque 🟡 ma con «tariffa non verificata»: mai un prezzo inventato. Se la lounge ha anche una vendita diretta con prezzo noto, vince il prezzo noto.
- Più programmi aprono la stessa lounge: gratis illimitato > gratis con ingressi rimasti > a pagamento (più basso, stessa valuta) > da verificare.

## Conteggio degli ingressi usati

- **Ospite**: contatore manuale (+/−) salvato solo sul dispositivo (`lc.quotaUsed.v1`). Non viene mai inviato.
- **Utente collegato**: parte dai check-in verificati letti con `supabase.rpc('my_year_visits')` (sola lettura, nessun parametro).
  Risposta: righe `{ net: 'pp' | 'lk' | 'dp' | 'amex' | 'diners', n }` = check-in verificati dell'anno solare per circuito. Si usano pp/lk/dp,
  mappati sui network; il resto e le righe malformate sono ignorati. Errori → codici fissi `network | notAvailable | generic`, mai il testo del server;
  in errore resta il solo contatore manuale (con avviso).
- Ingressi usati = massimo tra manuale e verificati (come il vecchio sito, per non contare due volte). I trimestri usano solo il manuale (la RPC conta l'anno).
- Limite noto: la RPC conta per circuito, non per programma; con più programmi sullo stesso circuito lo stesso conteggio vale per ciascuno.

## Il mio circuito

Con più programmi equivalenti (es. Amex Oro e Nexi Excellence sullo stesso circuito) l'utente ne sceglie UNO da contare per primo
(`lc.primaryProgram.v1`). Regola del vecchio sito: vale la scelta se il programma è ancora nel wallet, altrimenti il primo con una quota, altrimenti il primo.
Nel motore: a parità di esito (stesso rango, es. due «gratis con ingressi rimasti») vince il programma scelto; altrimenti chi ha più ingressi.
Un programma illimitato e un 🟢 restano comunque prima di un 🟡.

## Altra carta

L'utente aggiunge una carta scegliendo circuito (Priority Pass, LoungeKey, DragonPass), ingressi gratis (0–50) e periodo (anno o trimestre).
Salvata solo in locale (`lc.customCards.v1`, max 10). Non si sincronizza con l'account (vedi «Sincronizzazione del wallet» in `docs/community-setup.md` §11: solo gli id dei programmi).

## Prezzi in valuta

- `AccessRule.price?: { amount, currency, approx? }` accanto a `costEur` (compatibile: assente = come prima). Mai convertito: non esistono tassi.
- Formattazione: `formatMoney` (Intl.NumberFormat, lingua dell'utente). Importi non EUR dalle note di fonte (`cost_note`) solo se la nota
  comincia con «<VALUTA> <importo>» (≈ facoltativo) e non contiene un secondo importo diverso nella stessa valuta (`moneyFromNote`).
- Valute diverse non si confrontano: se tra i candidati c'è un prezzo in EUR vince il più basso in EUR, altrimenti la valuta del prezzo più recente.

## Fonti dei dati dei programmi

Vecchio sito (`loungecompy-web`, commit 71ed41d, `index.html` PROGRAMS): Amex Oro, N26 Metal/Go, Revolut Ultra/Metal, HYPE Premium, Finom Prime,
Nexi Excellence/Prestige, Mediolanum Prestige, Intesa Exclusive; letti il 18/11/2026. «Da riconfermare»: HYPE, Mediolanum (fonte secondaria),
Intesa (quota ingressi non pubblicata → `quota: null`).
