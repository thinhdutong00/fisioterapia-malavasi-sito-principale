"use client";

import { useEffect } from "react";
import { captureAttribution } from "@/app/lib/attribution";

// Registra la provenienza al primo caricamento, prima che la navigazione
// interna faccia perdere i parametri della pagina di ingresso.
export default function AttributionCapture() {
  useEffect(() => {
    captureAttribution();
  }, []);

  return null;
}
