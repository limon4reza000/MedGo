"use client";

import React, { useEffect } from "react";

export const PwaRegister: React.FC = () => {
  useEffect(() => {
    // Register Service Worker — production only. In dev, Next.js regenerates
    // JS chunk hashes on every edit, so a cached SW bundle goes stale within
    // seconds and can serve mismatched chunks (blank/stuck UI on refresh).
    if (
      process.env.NODE_ENV === "production" &&
      typeof window !== "undefined" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => {
          console.log("[PWA] Service Worker registered with scope:", registration.scope);
        })
        .catch((error) => {
          console.error("[PWA] Service Worker registration failed:", error);
        });
    } else if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && "serviceWorker" in navigator) {
      // Clean up any previously-registered dev-mode service worker so it
      // stops intercepting requests with stale cached assets.
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.unregister());
      });
    }
  }, []);

  return null;
};
