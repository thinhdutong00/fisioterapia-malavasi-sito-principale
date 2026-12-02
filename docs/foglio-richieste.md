# Foglio Google delle richieste

Ogni richiesta inviata dal modulo di valutazione viene spedita via email (Resend) e registrata nel foglio privato **Fisioterapia Malavasi Thinh leads**, scheda `Richieste dal sito`:
https://docs.google.com/spreadsheets/d/1L5_NAVA5ShHIrDCTnA0yaUK5kpghscIAS6mJsiY4SQk/edit

## Percorso

1. `app/components/AttributionCapture.tsx` registra la provenienza al primo caricamento di pagina (`app/lib/attribution.ts`, solo `sessionStorage`).
2. Il modulo (`NewAssessmentForm`) invia a `POST /api/send` le risposte, un `requestId` stabile nei tentativi ripetuti e la provenienza.
3. `app/api/send/route.ts` invia l'email e, in parallelo, chiama la web app Apps Script (`app/lib/lead-sheet.ts`).
4. Lo script `integrations/google-apps-script/lead-crm.gs`, associato al foglio, aggiunge la riga e scrive l'esito nella scheda nascosta `_Log integrazione`.

L'email resta il canale principale: se il foglio non risponde, il paziente riceve comunque la conferma e l'errore finisce nei log della funzione Vercel. Senza variabili configurate il sito continua a inviare solo l'email.

## Colonne

`Data`, `Nome e cognome`, `Telefono`, `Email`, `Sede`, `Provenienza`, `Annuncio`, `Contattato`, `Data e ora di contatto`, `Comunicazioni`, `Appuntamento fissato`, `Presentato`, più la colonna tecnica nascosta `ID richiesta`.

Le prime sette e `Comunicazioni` sono compilate dal sito. `Contattato`, `Data e ora di contatto`, `Appuntamento fissato` e `Presentato` sono della segreteria. Le intestazioni non vanno rinominate o spostate: lo script rifiuta le richieste se non corrispondono. La scheda `Riepilogo` conta le richieste per mese e provenienza ed esclude le righe di prova.

`Provenienza` vale Google Ads, Google organico, Google Maps, Diretto, Altro o Non rilevata. `Annuncio` mostra l'ID dell'annuncio per Google Ads e la pagina di ingresso per gli altri canali. Il valore dei click ID non viene salvato.

## Variabili su Vercel

| Variabile | Valore |
| --- | --- |
| `GOOGLE_SHEETS_WEBHOOK_URL` | URL `/exec` della distribuzione web di Apps Script |
| `GOOGLE_SHEETS_WEBHOOK_SECRET` | Segreto creato dalla funzione `configura` dello script |
| `GOOGLE_SHEETS_RECORD_TYPE` | `REALE` in Production, `TEST` in Preview |

In Preview le righe iniziano con `TEST – non contattare`, sono evidenziate in giallo e non entrano nel riepilogo.

## Google Ads

Per avere campagna, gruppo, annuncio e parola chiave, impostare nell'account Google Ads il suffisso URL finale:

```text
utm_source=google&utm_medium=cpc&campaignid={campaignid}&adgroupid={adgroupid}&creative={creative}&keyword={keyword}
```

Senza suffisso un clic Google Ads viene comunque riconosciuto dal `gclid`, ma la colonna `Annuncio` riporta solo "Google Ads".

## Dati personali

Il foglio contiene recapiti e informazioni sanitarie riferite dai pazienti: deve restare privato e condiviso solo con chi gestisce le richieste. L'informativa privacy del sito va aggiornata per citare Google come fornitore.
