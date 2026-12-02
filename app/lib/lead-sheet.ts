// Registrazione delle richieste nel foglio Google "Richieste dal sito"
// tramite la web app Apps Script (integrations/google-apps-script/lead-crm.gs).

export type AttributionInput = {
  attributionSource: string;
  attributionMedium: string;
  attributionCampaign: string;
  attributionCampaignId: string;
  attributionAdGroupId: string;
  attributionAdId: string;
  attributionKeyword: string;
  attributionReferrer: string;
  attributionLandingPage: string;
  clickIdType: string;
};

export type Provenienza = "Google Ads" | "Google organico" | "Google Maps" | "Diretto" | "Altro" | "Non rilevata";

export type LeadForSheet = {
  requestId: string;
  nome: string;
  telefono: string;
  email: string;
  sede: string;
  servizio: string;
  giorniPreferiti: string;
  orariPreferiti: string;
  messaggio: string;
  pagina: string;
  attribution: AttributionInput;
};

const SITE_HOSTS = new Set(["fisioterapiamalavasi.it", "www.fisioterapiamalavasi.it"]);
const CLICK_ID_TYPES = new Set(["gclid", "gbraid", "wbraid", "gad_source", "gad_campaignid"]);
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const SHEET_TIMEOUT_MS = 25_000;

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.replace(CONTROL_CHARACTERS, "").trim().slice(0, maxLength) : "";
}

export function isRequestId(value: unknown): value is string {
  return typeof value === "string" && UUID_V4.test(value);
}

// Solo percorsi interni senza query né frammento, come richiesto dallo script.
export function safePath(value: unknown) {
  const path = text(value, 500);
  return path.startsWith("/") && !path.startsWith("//") && !/[?#]/.test(path) ? path : "";
}

function safeReferrer(value: unknown) {
  try {
    const url = new URL(text(value, 500));
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return `${url.origin}${url.pathname}`.slice(0, 500);
  } catch {
    return "";
  }
}

export function readAttribution(value: unknown): AttributionInput {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const clickIdType = text(record.clickIdType, 20);

  return {
    attributionSource: text(record.attributionSource, 300),
    attributionMedium: text(record.attributionMedium, 300),
    attributionCampaign: text(record.attributionCampaign, 300),
    attributionCampaignId: text(record.attributionCampaignId, 64),
    attributionAdGroupId: text(record.attributionAdGroupId, 64),
    attributionAdId: text(record.attributionAdId, 64),
    attributionKeyword: text(record.attributionKeyword, 300),
    attributionReferrer: safeReferrer(record.attributionReferrer),
    attributionLandingPage: safePath(record.attributionLandingPage),
    clickIdType: CLICK_ID_TYPES.has(clickIdType) ? clickIdType : "",
  };
}

function normalizedSignal(value: string) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function parsedReferrer(value: string) {
  try {
    return value ? new URL(value) : null;
  } catch {
    return null;
  }
}

// Regole conservative: in caso di segnali mancanti o ambigui la provenienza
// resta "Non rilevata" invece di essere attribuita a un canale.
export function classifyAttribution(data: AttributionInput): Provenienza {
  const source = normalizedSignal(data.attributionSource);
  const medium = normalizedSignal(data.attributionMedium);
  const campaign = normalizedSignal(data.attributionCampaign);
  const referrer = parsedReferrer(data.attributionReferrer);
  const host = referrer?.hostname.toLowerCase() || "";
  const path = referrer?.pathname.toLowerCase() || "";
  const googleSearchHost = /^(?:www\.)?google\.(?:com|cat|[a-z]{2}|(?:co|com)\.[a-z]{2})$/;
  const searchHost = googleSearchHost.test(host);
  const mapsHost = host === "maps.app.goo.gl" || (host.startsWith("maps.") && googleSearchHost.test(host.slice(5)));
  const mapsToken = new Set(["google_maps", "google_business_profile", "gbp", "maps"]);
  const paidMedium = new Set(["cpc", "ppc", "paid", "paid_search", "paidsearch", "display"]);
  const organicMedium = new Set(["organic", "seo", "search"]);

  if (data.clickIdType || (source === "google" && paidMedium.has(medium))) return "Google Ads";
  if (mapsToken.has(source) || mapsToken.has(medium)) return "Google Maps";
  if (source && source !== "google") return "Altro";
  if (source === "google" && organicMedium.has(medium)) return "Google organico";
  if (mapsHost || (searchHost && /^\/maps(?:\/|$)/.test(path))) return "Google Maps";

  const incompleteTags =
    medium || campaign || data.attributionCampaignId || data.attributionAdGroupId || data.attributionAdId || data.attributionKeyword;
  if (incompleteTags) return "Non rilevata";
  if (searchHost && (path === "/" || /^\/search(?:\/|$)/.test(path))) return "Google organico";
  if (source || searchHost) return "Non rilevata";
  if (referrer && !SITE_HOSTS.has(host)) return "Altro";
  if (!referrer) return "Diretto";
  return "Non rilevata";
}

function validWebhookUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "script.google.com" && /^\/macros\/s\/[^/]+\/exec$/.test(url.pathname);
  } catch {
    return false;
  }
}

export type SheetDelivery = "saved" | "duplicate" | "not-configured" | "failed";

// Non lancia mai eccezioni: l'email resta il canale principale e un errore
// del foglio non deve far perdere la richiesta del paziente.
export async function deliverLeadToSheet(lead: LeadForSheet): Promise<SheetDelivery> {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() ?? "";
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim() ?? "";
  if (!webhookUrl || !secret) return "not-configured";
  if (!validWebhookUrl(webhookUrl) || secret.length < 32) {
    console.error("Foglio richieste: configurazione del webhook non valida");
    return "failed";
  }

  const strip = (value: string) => value.replace(CONTROL_CHARACTERS, "");
  const payload = {
    secret,
    requestId: lead.requestId,
    recordType: process.env.GOOGLE_SHEETS_RECORD_TYPE?.trim() === "TEST" ? "TEST" : "REALE",
    provenienza: classifyAttribution(lead.attribution),
    nomeCognome: strip(lead.nome),
    telefono: strip(lead.telefono),
    email: strip(lead.email),
    sede: strip(lead.sede),
    servizio: strip(lead.servizio),
    giorniPreferiti: strip(lead.giorniPreferiti),
    orariPreferiti: strip(lead.orariPreferiti),
    messaggio: strip(lead.messaggio).slice(0, 3000),
    pagina: lead.pagina,
    paginaIngresso: lead.attribution.attributionLandingPage,
    campagna: lead.attribution.attributionCampaign,
    idCampagna: lead.attribution.attributionCampaignId,
    idGruppoAnnunci: lead.attribution.attributionAdGroupId,
    idAnnuncio: lead.attribution.attributionAdId,
    parolaChiave: lead.attribution.attributionKeyword,
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: AbortSignal.timeout(SHEET_TIMEOUT_MS),
    });
    const result: unknown = await response.json().catch(() => null);
    const body = result && typeof result === "object" ? (result as Record<string, unknown>) : {};

    if (!response.ok || body.ok !== true || body.requestId !== payload.requestId) {
      // Solo stato e messaggio tecnico dello script: nessun recapito nei log.
      console.error("Foglio richieste: registrazione rifiutata", response.status, typeof body.error === "string" ? body.error : "");
      return "failed";
    }
    return body.duplicate === true ? "duplicate" : "saved";
  } catch (error) {
    console.error("Foglio richieste: richiesta non riuscita", error instanceof Error ? error.name : "UnknownError");
    return "failed";
  }
}
