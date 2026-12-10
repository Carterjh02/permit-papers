"use client";

import { useCallback, useSyncExternalStore } from "react";
import { portalThemeKey, readPortalTheme, writePortalTheme, THEME_CHANGE_EVENT, type Portal, type PortalTheme } from "@/lib/preferences/portalTheme";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener("focus", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}
const getServerSnapshot = () => null;

export function usePortalTheme(portal: Portal, userId: string | null | undefined, fallback: PortalTheme) {
  const key = portalThemeKey(portal, userId);
  const getSnapshot = useCallback(() => readPortalTheme(key), [key]);
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setTheme = useCallback((theme: PortalTheme) => writePortalTheme(key, theme), [key]);
  return [stored ?? fallback, setTheme] as const;
}
