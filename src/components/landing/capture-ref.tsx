"use client";

/**
 * Indique e ganhe: guarda o código do link (?ref=CÓDIGO) num cookie de 30 dias.
 * O cadastro passa por confirmação de e-mail (perde a querystring), então o
 * onboarding lê este cookie e o envia ao create_business.
 */

import { useEffect } from "react";

export function CaptureRef() {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{4,12}$/.test(ref)) {
      const thirtyDays = 60 * 60 * 24 * 30;
      document.cookie = `ae_ref=${encodeURIComponent(
        ref.toUpperCase()
      )}; max-age=${thirtyDays}; path=/; samesite=lax`;
    }
  }, []);
  return null;
}
