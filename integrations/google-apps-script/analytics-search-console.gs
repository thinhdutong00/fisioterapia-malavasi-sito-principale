/**
 * Dati di Google Analytics e di Search Console nel foglio delle richieste.
 *
 * Scrive nel foglio «Fisioterapia Malavasi Thinh leads» cinque schede, riscritte
 * ogni mattina verso le 6:
 *   - «Dati Analytics»: una riga per giorno con visite, utenti, pagine viste,
 *     clic sul telefono, clic su WhatsApp e richieste inviate (evento generate_lead).
 *   - «Pagine più viste»: le pagine del sito più viste negli ultimi 28 giorni (Analytics).
 *   - «Search Console - Giorni»: una riga per giorno con clic e impressioni su Google.
 *   - «Search Console - Ricerche»: le ricerche su Google che hanno mostrato il sito
 *     negli ultimi 28 giorni disponibili.
 *   - «Search Console - Pagine»: le pagine del sito su Google negli stessi giorni.
 * La scheda «Riepilogo» somma per mese visite, clic e impressioni accanto alle richieste.
 *
 * È un progetto Apps Script autonomo, separato da quello che riceve le richieste
 * del sito (lead-crm.gs): non tocca la scheda «Richieste dal sito».
 *
 * Installazione (una volta):
 *   1. Il manifest (analytics-search-console.appsscript.json) attiva il servizio
 *      «Google Analytics Data API» (AnalyticsData) e gli ambiti necessari.
 *   2. Premere «Esegui» (funzione aggiornaDatiSito) e autorizzare con l'account che
 *      vede la proprietà Analytics, la proprietà Search Console e può modificare il foglio.
 * La prima esecuzione crea anche l'aggiornamento automatico di ogni mattina.
 */
const MAL_SPREADSHEET_ID_ = '1L5_NAVA5ShHIrDCTnA0yaUK5kpghscIAS6mJsiY4SQk';
const MAL_GA_PROPERTY_ = 'properties/570366702';
const MAL_SC_SITE_ = 'sc-domain:fisioterapiamalavasi.it';
const MAL_TIME_ZONE_ = 'Europe/Rome';
// Analytics è attivo sul sito dal 16 dicembre 2026: prima non ci sono dati.
const MAL_GA_START_ = { year: 2026, month: 12, day: 16 };
// Search Console conserva 16 mesi: si parte dal primo mese utile per i confronti.
const MAL_SC_START_ = { year: 2026, month: 9, day: 1 };
// Search Console pubblica i dati con 2-3 giorni di ritardo.
const MAL_SC_DELAY_DAYS_ = 3;
const MAL_TOP_DAYS_ = 28;
const MAL_TOP_QUERIES_ = 250;
const MAL_TOP_PAGES_ = 100;

const MAL_SHEETS_ = Object.freeze({
  analytics: {
    name: 'Dati Analytics',
    headers: ['Data', 'Visite al sito', 'Utenti', 'Pagine viste', 'Clic sul telefono', 'Clic su WhatsApp', 'Richieste inviate'],
    formats: ['dd/mm/yyyy', '0', '0', '0', '0', '0', '0'],
  },
  topPages: {
    name: 'Pagine più viste',
    headers: ['Pagina', 'Titolo', 'Pagine viste', 'Utenti', 'Visite al sito'],
    formats: ['@', '@', '0', '0', '0'],
  },
  scDays: {
    name: 'Search Console - Giorni',
    headers: ['Data', 'Clic da Google', 'Impressioni su Google', 'CTR', 'Posizione media'],
    formats: ['dd/mm/yyyy', '0', '0', '0.0%', '0.0'],
  },
  scQueries: {
    name: 'Search Console - Ricerche',
    headers: ['Ricerca su Google', 'Clic', 'Impressioni', 'CTR', 'Posizione media'],
    formats: ['@', '0', '0', '0.0%', '0.0'],
  },
  scPages: {
    name: 'Search Console - Pagine',
    headers: ['Pagina', 'Clic', 'Impressioni', 'CTR', 'Posizione media'],
    formats: ['@', '0', '0', '0.0%', '0.0'],
  },
});

// Posizione di ogni evento nella riga di «Dati Analytics».
const MAL_EVENT_COLUMNS_ = Object.freeze({ click_telefono: 4, click_whatsapp: 5, generate_lead: 6 });

/** Aggiorna tutte le schede e attiva l'aggiornamento di ogni mattina. */
function aggiornaDatiSito() {
  assicuraAggiornamentoGiornaliero_();
  const spreadsheet = SpreadsheetApp.openById(MAL_SPREADSHEET_ID_);
  const errors = [];
  [aggiornaAnalytics_, aggiornaSearchConsole_].forEach((update) => {
    try {
      update(spreadsheet);
    } catch (error) {
      console.error(update.name, error && error.message);
      errors.push(error && error.message ? error.message : String(error));
    }
  });
  // Se una delle due fonti non risponde, l'altra viene comunque aggiornata.
  if (errors.length) throw new Error('Aggiornamento incompleto: ' + errors.join(' | '));
}

function aggiornaAnalytics_(spreadsheet) {
  const today = startOfToday_();
  const yesterday = addDays_(today, -1);
  const start = dateFrom_(MAL_GA_START_);

  const byDay = {};
  if (yesterday >= start) {
    const dateRanges = [{ startDate: isoDate_(start), endDate: isoDate_(yesterday) }];
    const day_ = (key) => byDay[key] || (byDay[key] = [0, 0, 0, 0, 0, 0]);

    const totals = AnalyticsData.Properties.runReport({
      dateRanges,
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'screenPageViews' }],
      limit: 10000,
    }, MAL_GA_PROPERTY_);
    (totals.rows || []).forEach((row) => {
      const values = day_(row.dimensionValues[0].value);
      row.metricValues.forEach((metric, index) => { values[index] = Number(metric.value) || 0; });
    });

    const events = AnalyticsData.Properties.runReport({
      dateRanges,
      dimensions: [{ name: 'date' }, { name: 'eventName' }],
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: {
        filter: { fieldName: 'eventName', inListFilter: { values: Object.keys(MAL_EVENT_COLUMNS_) } },
      },
      limit: 10000,
    }, MAL_GA_PROPERTY_);
    (events.rows || []).forEach((row) => {
      const column = MAL_EVENT_COLUMNS_[row.dimensionValues[1].value];
      if (column) day_(row.dimensionValues[0].value)[column - 1] = Number(row.metricValues[0].value) || 0;
    });
  }

  // Una riga per ogni giorno, anche quelli senza visite, così i mesi si sommano senza buchi.
  const dailyRows = [];
  for (let date = new Date(start.getTime()); date <= yesterday; date = addDays_(date, 1)) {
    dailyRows.push([new Date(date.getTime())].concat(byDay[compactDate_(date)] || [0, 0, 0, 0, 0, 0]));
  }
  writeTable_(spreadsheet, MAL_SHEETS_.analytics, dailyRows,
    'Fonte: Google Analytics 4, proprietà 570366702 (Fisioterapia Malavasi), dati dal 16 dicembre 2026. ' +
    'Analytics conta solo i visitatori che accettano le statistiche nel banner dei cookie: i numeri sono inferiori alle visite reali.');

  const topRows = [];
  if (yesterday >= start) {
    const topStart = laterOf_(start, addDays_(today, -MAL_TOP_DAYS_));
    const pages = AnalyticsData.Properties.runReport({
      dateRanges: [{ startDate: isoDate_(topStart), endDate: isoDate_(yesterday) }],
      dimensions: [{ name: 'pagePath' }, { name: 'pageTitle' }],
      metrics: [{ name: 'screenPageViews' }, { name: 'totalUsers' }, { name: 'sessions' }],
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: MAL_TOP_PAGES_,
    }, MAL_GA_PROPERTY_);
    (pages.rows || []).forEach((row) => {
      topRows.push([row.dimensionValues[0].value, row.dimensionValues[1].value]
        .concat(row.metricValues.map((metric) => Number(metric.value) || 0)));
    });
  }
  writeTable_(spreadsheet, MAL_SHEETS_.topPages, topRows,
    'Fonte: Google Analytics 4. Pagine più viste negli ultimi ' + MAL_TOP_DAYS_ + ' giorni (fino a ieri).');
}

function aggiornaSearchConsole_(spreadsheet) {
  const lastDay = addDays_(startOfToday_(), -MAL_SC_DELAY_DAYS_);
  const start = dateFrom_(MAL_SC_START_);

  const days = searchConsoleQuery_({
    startDate: isoDate_(start),
    endDate: isoDate_(lastDay),
    dimensions: ['date'],
    rowLimit: 25000,
  });
  const byDay = {};
  days.forEach((row) => { byDay[row.keys[0]] = row; });
  const dailyRows = [];
  for (let date = new Date(start.getTime()); date <= lastDay; date = addDays_(date, 1)) {
    const row = byDay[isoDate_(date)];
    dailyRows.push(row
      ? [new Date(date.getTime()), row.clicks, row.impressions, row.ctr, row.position]
      : [new Date(date.getTime()), 0, 0, '', '']);
  }
  writeTable_(spreadsheet, MAL_SHEETS_.scDays, dailyRows.reverse(),
    'Fonte: Google Search Console, proprietà di dominio fisioterapiamalavasi.it. Google pubblica i dati con 2-3 giorni di ritardo: ' +
    'la prima riga, la più recente, è di ' + MAL_SC_DELAY_DAYS_ + ' giorni fa. La posizione media è vuota nei giorni senza impressioni.');

  const topStart = addDays_(lastDay, -(MAL_TOP_DAYS_ - 1));
  const range = { startDate: isoDate_(topStart), endDate: isoDate_(lastDay) };
  const period = Utilities.formatDate(topStart, MAL_TIME_ZONE_, 'dd/MM/yyyy') + ' - ' +
    Utilities.formatDate(lastDay, MAL_TIME_ZONE_, 'dd/MM/yyyy');

  const queries = topRows_(searchConsoleQuery_(Object.assign({ dimensions: ['query'], rowLimit: 25000 }, range)), MAL_TOP_QUERIES_);
  writeTable_(spreadsheet, MAL_SHEETS_.scQueries,
    queries.map((row) => [row.keys[0], row.clicks, row.impressions, row.ctr, row.position]),
    'Fonte: Google Search Console. Ricerche su Google che hanno mostrato il sito dal ' + period +
    ', ordinate per clic e poi per impressioni. Google non mostra le ricerche fatte da pochissime persone.');

  const pages = topRows_(searchConsoleQuery_(Object.assign({ dimensions: ['page'], rowLimit: 25000 }, range)), MAL_TOP_PAGES_);
  // Le pagine del sito principale (www) restano come percorso; gli altri indirizzi
  // (senza www o di altri sottodomini) restano interi per distinguerli.
  writeTable_(spreadsheet, MAL_SHEETS_.scPages,
    pages.map((row) => [row.keys[0].replace(/^https:\/\/www\.fisioterapiamalavasi\.it(?=\/)/, ''),
      row.clicks, row.impressions, row.ctr, row.position]),
    'Fonte: Google Search Console. Pagine del sito mostrate su Google dal ' + period +
    ', ordinate per clic e poi per impressioni. Gli indirizzi completi sono quelli senza www o di altri sottodomini.');
}

/** Le righe con più clic e, a parità, con più impressioni. */
function topRows_(rows, limit) {
  return rows.slice()
    .sort((left, right) => (right.clicks - left.clicks) || (right.impressions - left.impressions))
    .slice(0, limit);
}

function searchConsoleQuery_(body) {
  const url = 'https://searchconsole.googleapis.com/webmasters/v3/sites/' +
    encodeURIComponent(MAL_SC_SITE_) + '/searchAnalytics/query';
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify(Object.assign({ type: 'web', dataState: 'final' }, body)),
    muteHttpExceptions: true,
  });
  const status = response.getResponseCode();
  if (status !== 200) {
    throw new Error('Search Console ha risposto ' + status + ': ' + response.getContentText().slice(0, 300));
  }
  return JSON.parse(response.getContentText()).rows || [];
}

/** Riscrive la scheda: intestazioni, righe, formati e nota con l'ora dell'aggiornamento. */
function writeTable_(spreadsheet, config, rows, note) {
  let sheet = spreadsheet.getSheetByName(config.name);
  if (!sheet) sheet = spreadsheet.insertSheet(config.name);
  const width = config.headers.length;
  sheet.getRange(1, 1, 1, width).setValues([config.headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, width).clearContent();
  if (rows.length) {
    const range = sheet.getRange(2, 1, rows.length, width);
    range.setNumberFormats(rows.map(() => config.formats));
    range.setValues(rows);
  }
  sheet.getRange('A1').setNote(
    note + '\nLe righe vengono riscritte ogni mattina da uno script.' +
    '\nUltimo aggiornamento: ' + Utilities.formatDate(new Date(), MAL_TIME_ZONE_, 'dd/MM/yyyy HH:mm') + '.'
  );
}

/** Crea l'aggiornamento automatico delle 6 se non c'è già (uno solo, anche dopo più esecuzioni). */
function assicuraAggiornamentoGiornaliero_() {
  const exists = ScriptApp.getProjectTriggers()
    .some((trigger) => trigger.getHandlerFunction() === 'aggiornaDatiSito');
  if (!exists) {
    ScriptApp.newTrigger('aggiornaDatiSito').timeBased().everyDays(1).atHour(6).inTimezone(MAL_TIME_ZONE_).create();
  }
}

function startOfToday_() {
  const parts = Utilities.formatDate(new Date(), MAL_TIME_ZONE_, 'yyyy-MM-dd').split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function dateFrom_(value) {
  return new Date(value.year, value.month - 1, value.day);
}

function addDays_(date, days) {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

function laterOf_(left, right) {
  return left > right ? left : right;
}

function isoDate_(date) {
  return Utilities.formatDate(date, MAL_TIME_ZONE_, 'yyyy-MM-dd');
}

function compactDate_(date) {
  return Utilities.formatDate(date, MAL_TIME_ZONE_, 'yyyyMMdd');
}
