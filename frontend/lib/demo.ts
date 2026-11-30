"use client";
import { useEffect, useState } from "react";

// Demo (reviewer) mode is signalled by a plain cookie set by /api/demo-login.
// It only switches the app to an in-browser mock backend with fake sample data.
export const DEMO_COOKIE = "markit_demo";

export function isDemoMode(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim() === `${DEMO_COOKIE}=1`);
}

export function clearDemoCookie() {
  document.cookie = `${DEMO_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

// Client-only hook (starts false so server and first client render match)
export function useIsDemo(): boolean {
  const [demo, setDemo] = useState(false);
  useEffect(() => setDemo(isDemoMode()), []);
  return demo;
}
