"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import {
  GA_MEASUREMENT_ID,
  disableAnalytics,
  enableAnalytics,
  ensureGtag,
  isProductionHost,
  trackAnalyticsEvent,
} from "../lib/analytics";

type CookieConsent = {
  analytics?: boolean;
  ads?: boolean;
};

function getConsentChoices() {
  try {
    const consent = localStorage.getItem("cookieConsent");
    if (consent === "accepted") return { analytics: true, ads: true };
    if (!consent) return { analytics: false, ads: false };

    const parsed = JSON.parse(consent) as CookieConsent;
    return {
      analytics: parsed.analytics === true,
      ads: parsed.ads === true,
    };
  } catch {
    return { analytics: false, ads: false };
  }
}

function hasMarketingConsent() {
  const choices = getConsentChoices();
  return choices.analytics || choices.ads;
}

let consentInitialized = false;

function initializeConsentMode() {
  if (consentInitialized) return;
  consentInitialized = true;
  const choices = getConsentChoices();

  ensureGtag()("consent", "default", {
    ad_storage: choices.ads ? "granted" : "denied",
    ad_user_data: choices.ads ? "granted" : "denied",
    ad_personalization: choices.ads ? "granted" : "denied",
    analytics_storage: choices.analytics ? "granted" : "denied",
    wait_for_update: 500,
  });
}

// Tocchi sui link del telefono e di WhatsApp: si registra solo il tipo di link.
function trackContactClick(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
  const href = target?.getAttribute("href") || "";
  if (href.startsWith("tel:")) {
    trackAnalyticsEvent("click_telefono", { link_url: href });
  } else if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) {
    trackAnalyticsEvent("click_whatsapp", { link_url: "https://wa.me/" });
  }
}

export default function MarketingScripts() {
  const [enabled, setEnabled] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const analyticsConfigured = useRef(false);

  useEffect(() => {
    const syncConsent = () => {
      const consentEnabled = hasMarketingConsent();
      if (consentEnabled) initializeConsentMode();
      setEnabled(consentEnabled);

      const analyticsConsent = getConsentChoices().analytics && isProductionHost();
      if (analyticsConsent) {
        enableAnalytics();
        if (!analyticsConfigured.current) {
          analyticsConfigured.current = true;
          const gtag = ensureGtag();
          gtag("js", new Date());
          gtag("config", GA_MEASUREMENT_ID);
        }
      } else if (!getConsentChoices().analytics) {
        disableAnalytics();
      }
      setAnalyticsEnabled(analyticsConsent);
    };

    syncConsent();
    window.addEventListener("cookie-consent-updated", syncConsent);
    document.addEventListener("click", trackContactClick, true);

    return () => {
      window.removeEventListener("cookie-consent-updated", syncConsent);
      document.removeEventListener("click", trackContactClick, true);
    };
  }, []);

  if (!enabled) return null;

  return (
    <>
      {analyticsEnabled && (
        <Script
          id="ga4-script"
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          strategy="afterInteractive"
        />
      )}

      <Script id="gtm-script" strategy="lazyOnload">
        {`
          (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
          new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
          j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
          'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
          })(window,document,'script','dataLayer','GTM-W9SJWP7K');
        `}
      </Script>

      <Script id="microsoft-clarity" strategy="lazyOnload">
        {`
          (function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "vm4wfzivpa");
        `}
      </Script>
    </>
  );
}
