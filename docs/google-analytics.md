# Google Analytics 4 e Search Console

## Analytics sul sito

Proprietà: Fisioterapia Malavasi (account Analytics MAGO DIGITAL, creata il 16 dicembre 2026), ID proprietà `570366702`. Stream web: Sito web Fisioterapia Malavasi, ID stream 16561434117, ID misurazione `G-DS1P0CLV0Q`. Categoria di settore: Salute. Misurazione avanzata attiva con le impostazioni predefinite (comprese le visualizzazioni di pagina sui cambi di indirizzo, che coprono la navigazione interna di Next.js).

Il tag (`gtag.js`) parte solo sul dominio di produzione (`fisioterapiamalavasi.it`, `www.`) e solo con il consenso alla categoria «Statistici (Google Analytics)» del banner, già presente prima di Analytics. È separato da Google Ads e Clarity, che restano in Tag Manager (`GTM-W9SJWP7K`). Come gli altri script, viene caricato dopo la prima interazione con la pagina (`DeferredWidgets`).

Eventi propri, con `send_to` verso la sola proprietà Analytics:

- `click_telefono` e `click_whatsapp`: tocco su un link `tel:` o `wa.me`, con il solo indirizzo del link (numero pubblico dello studio). Contano il tocco, non la telefonata.
- `generate_lead`: una volta per ogni richiesta di valutazione confermata dal server, con `form_kind` e `page_origin` (pagina di invio, senza parametri). Nessun dato del modulo.

Alla revoca del consenso: `analytics_storage` negato (dal banner), tag disattivato nella pagina (`ga-disable-G-DS1P0CLV0Q`) e cookie `_ga` cancellati.

`gtag` accoda l'oggetto `arguments` (`app/lib/analytics.ts`): prima accodava un array, che gtag.js non riconosce come comando, compreso il consenso.

File: `app/lib/analytics.ts`, `app/components/MarketingScripts.tsx`, `app/components/new-pages/NewAssessmentForm.tsx`.

## Dati nel foglio

Lo script `integrations/google-apps-script/analytics-search-console.gs` (progetto Apps Script autonomo, manifest `analytics-search-console.appsscript.json`) scrive ogni mattina verso le 6 nel foglio **Fisioterapia Malavasi Thinh leads**:

| Scheda | Contenuto | Fonte |
| --- | --- | --- |
| Dati Analytics | una riga per giorno: visite, utenti, pagine viste, clic telefono, clic WhatsApp, richieste inviate | Analytics, dal 16/12/2026 |
| Pagine più viste | le 100 pagine più viste negli ultimi 28 giorni | Analytics |
| Search Console - Giorni | una riga per giorno, la più recente in alto: clic, impressioni, CTR, posizione media | Search Console, dal 01/09/2026 |
| Search Console - Ricerche | le 250 ricerche su Google con più clic negli ultimi 28 giorni disponibili | Search Console |
| Search Console - Pagine | le 100 pagine con più clic negli stessi giorni | Search Console |

Search Console: proprietà di dominio `sc-domain:fisioterapiamalavasi.it`. Google pubblica i dati con 2-3 giorni di ritardo, quindi le schede si fermano a tre giorni prima. Ricerche e pagine sono ordinate per clic e poi per impressioni; nella scheda delle pagine quelle del sito con www sono scritte come percorso, gli altri indirizzi (senza www o di altri sottodomini) restano interi.

Installazione (16/12/2026): progetto Apps Script autonomo «Fisioterapia Malavasi - Analytics e Search Console nel foglio richiesteProgetto» nel Drive di thinh.dutong00@gmail.com, aggiornamento automatico ogni giorno alle 6. La Search Console API non si può attivare nel progetto Cloud predefinito di Apps Script, quindi lo script usa il progetto Google Cloud **Fisioterapia Malavasi Dati** (`fisioterapia-malavasi-dati`, numero 260792442310) con Search Console API e Google Analytics Data API attive e la schermata di consenso OAuth esterna pubblicata «In produzione» (in prova l'autorizzazione scadrebbe dopo 7 giorni). Per aggiornare il codice: incollare il file nell'editor, salvare ed eseguire `aggiornaDatiSito`.

Analytics conta solo chi accetta le statistiche: le visite sono inferiori a quelle reali. Il conteggio di riferimento delle richieste resta la scheda «Richieste dal sito».
