"use client";

import type { ReactNode } from "react";
import { usePortalTheme } from "../components/usePortalTheme";
import { portalThemeKey, type PortalTheme } from "@/lib/preferences/portalTheme";
import MasterNav from "./MasterNav";

export default function MasterShell({ children, userId, displayName, requestCount, savedTheme }: {
  children: ReactNode;
  userId: string;
  displayName: string;
  requestCount: number;
  savedTheme: PortalTheme;
}) {
  const [theme, setTheme] = usePortalTheme("master", userId, savedTheme);
  return (
    <div className="master-root" data-theme={theme} data-theme-storage-key={portalThemeKey("master", userId) ?? undefined}
      data-font="inter" data-density="comfortable">
      <MasterNav displayName={displayName} requestCount={requestCount} toggleTheme={() => setTheme(theme === "light" ? "dark" : "light")} />
      <main id="main-content" tabIndex={-1} className="master-main">{children}</main>
    </div>
  );
}
