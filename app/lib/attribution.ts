// Provenienza della visita (Google Ads, ricerca organica, Maps, diretto).
// Conserva solo parametri di campagna, pagina di ingresso e referrer senza query:
// nessun recapito, nessuna risposta del modulo e nessun valore di click ID.

const STORAGE_KEY = "fm-lead-attribution-v1";
const MAX_VALUE_LENGTH = 300;

export type LeadAttribution = {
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

export const ATTRIBUTION_KEYS: (keyof LeadAttribution)[] = [
  "attributionSource",
  "attributionMedium",
  "attributionCampaign",
  "attributionCampaignId",
  "attributionAdGroupId",
  "attributionAdId",
  "attributionKeyword",
  "attributionReferrer",
  "attributionLandingPage",
  "clickIdType",
];

function clean(value: string | null | undefined, maxLength = MAX_VALUE_LENGTH) {
  return (value || "").trim().slice(0, maxLength);
}

function safePagePath(value: string, siteOrigin: string) {
  try {
    const url = new URL(value, siteOrigin);
    return url.origin === siteOrigin ? url.pathname : "";
  } catch {
    return "";
  }
}

function safeReferrer(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return `${url.origin}${url.pathname}`.slice(0, 500);
  } catch {
    return "";
  }
}

export function deriveAttribution(input: { href: string; origin: string; search: string; referrer: string }): LeadAttribution {
  const params = new URLSearchParams(input.search);
  const clickIdType =
    ["gclid", "gbraid", "wbraid"].find((key) => params.get(key)?.trim()) ||
    ["gad_source", "gad_campaignid"].find((key) => /^[1-9]\d*$/.test(params.get(key) || "")) ||
    "";

  return {
    attributionSource: clean(params.get("utm_source")),
    attributionMedium: clean(params.get("utm_medium")),
    attributionCampaign: clean(params.get("utm_campaign")),
    attributionCampaignId: clean(params.get("campaignid") || params.get("gad_campaignid") || params.get("utm_id"), 64),
    attributionAdGroupId: clean(params.get("adgroupid"), 64),
    attributionAdId: clean(params.get("creative") || params.get("adid") || params.get("utm_content"), 64),
    attributionKeyword: clean(params.get("keyword") || params.get("utm_term")),
    attributionReferrer: safeReferrer(input.referrer),
    attributionLandingPage: safePagePath(input.href, input.origin) || "/",
    clickIdType,
  };
}

function isStoredAttribution(value: unknown): value is LeadAttribution {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return ATTRIBUTION_KEYS.every((key) => typeof record[key] === "string");
}

function readStoredAttribution(): LeadAttribution | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isStoredAttribution(parsed)) return null;
    return { ...parsed, attributionReferrer: safeReferrer(parsed.attributionReferrer) };
  } catch {
    return null;
  }
}

function hasExplicitCampaignSignal(value: LeadAttribution) {
  return Boolean(
    value.clickIdType ||
      value.attributionSource ||
      value.attributionMedium ||
      value.attributionCampaign ||
      value.attributionCampaignId ||
      value.attributionAdGroupId ||
      value.attributionAdId ||
      value.attributionKeyword,
  );
}

function bareHost(value: string) {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Da chiamare al primo caricamento di ogni pagina: la navigazione interna
// conserva l'ingresso iniziale, un nuovo ingresso esterno riconoscibile lo aggiorna.
export function captureAttribution(): LeadAttribution {
  const current = deriveAttribution({
    href: window.location.href,
    origin: window.location.origin,
    search: window.location.search,
    referrer: document.referrer,
  });
  const stored = readStoredAttribution();
  const referrerHost = bareHost(current.attributionReferrer);
  const externalEntry = Boolean(referrerHost) && referrerHost !== bareHost(window.location.href);
  const selected = !stored || hasExplicitCampaignSignal(current) || externalEntry ? current : stored;

  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
  } catch {
    // Senza sessionStorage resta valida la rilevazione della pagina corrente.
  }
  return selected;
}
