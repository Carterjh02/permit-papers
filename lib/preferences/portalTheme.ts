/** Browser-local theme overrides are scoped to a portal and authenticated user. */
export type PortalTheme = "light" | "dark";
export type Portal = "dashboard" | "master";
export const THEME_CHANGE_EVENT = "permitpapers:theme-changed";
const memoryFallback = new Map<string, PortalTheme>();

export function isPortalTheme(value: unknown): value is PortalTheme {
  return value === "light" || value === "dark";
}

export function portalThemeKey(portal: Portal, userId?: string | null): string | null {
  return userId ? `permitpapers:${portal}:theme:${userId}` : null;
}

export function readPortalTheme(key: string | null): PortalTheme | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(key);
    return isPortalTheme(value) ? value : null;
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

export function writePortalTheme(key: string | null, theme: PortalTheme) {
  if (!key || typeof window === "undefined") return;
  memoryFallback.set(key, theme);
  try { window.localStorage.setItem(key, theme); } catch { /* Keep the in-memory preference if storage is blocked. */ }
  // storage events fire in other tabs, not in the document which wrote the value.
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}
