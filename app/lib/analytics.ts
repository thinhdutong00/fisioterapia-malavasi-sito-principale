// Google Analytics 4 del sito (proprietà «Fisioterapia Malavasi», ID 570366702).
// Il tag parte solo sul dominio di produzione e solo con il consenso alle
// statistiche del banner dei cookie: vedi docs/google-analytics.md.

export const GA_MEASUREMENT_ID = "G-DS1P0CLV0Q";

const PRODUCTION_HOSTS = new Set(["fisioterapiamalavasi.it", "www.fisioterapiamalavasi.it"]);

type AnalyticsWindow = {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: string]: unknown;
};

function analyticsWindow() {
  return window as unknown as AnalyticsWindow;
}

export function isProductionHost() {
  return typeof window !== "undefined" && PRODUCTION_HOSTS.has(window.location.hostname);
}

export function hasAnalyticsConsent() {
  try {
    const consent = localStorage.getItem("cookieConsent");
    if (consent === "accepted") return true;
    if (!consent) return false;
    return (JSON.parse(consent) as { analytics?: boolean }).analytics === true;
  } catch {
    return false;
  }
}

// gtag deve accodare l'oggetto `arguments`, non un array: gtag.js ignora i
// comandi accodati come array (consenso compreso).
export function ensureGtag() {
  const target = analyticsWindow();
  target.dataLayer = target.dataLayer || [];
  if (!target.gtag) {
    target.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      target.dataLayer?.push(arguments);
    };
  }
  return target.gtag;
}

// Alla revoca: blocca il tag nella pagina e cancella i cookie di Analytics.
export function disableAnalytics() {
  analyticsWindow()[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
  const suffix = GA_MEASUREMENT_ID.replace(/^G-/, "");
  const domains = ["", window.location.hostname, `.${window.location.hostname.replace(/^www\./, "")}`];
  for (const name of ["_ga", `_ga_${suffix}`]) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ""}`;
    }
  }
}

export function enableAnalytics() {
  analyticsWindow()[`ga-disable-${GA_MEASUREMENT_ID}`] = false;
}

// Eventi propri: solo nomi e parametri tecnici, mai dati del modulo o recapiti.
export function trackAnalyticsEvent(name: string, params: Record<string, string> = {}) {
  if (!isProductionHost() || !hasAnalyticsConsent()) return;
  const gtag = analyticsWindow().gtag;
  if (!gtag) return;
  gtag("event", name, { ...params, send_to: GA_MEASUREMENT_ID });
}
