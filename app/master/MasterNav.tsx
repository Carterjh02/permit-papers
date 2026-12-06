"use client";

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Bell,
  Building2,
  ChevronDown,
  FileText,
  House,
  Moon,
  Settings,
  Sun,
  UserRound,
  UsersRound,
} from "lucide-react";
import LogoutButton from "./LogoutButton";

const links = [
  { label: "Dashboard", href: "/master", icon: House },
  { label: "Companies", href: "/master/companies", icon: Building2 },
  { label: "Users", href: "/master/users", icon: UsersRound },
  { label: "Templates", href: "/master/templates", icon: FileText },
  { label: "Requests", href: "/master/document-requests", icon: Bell },
  { label: "Settings", href: "/master/settings", icon: Settings },
];

export default function MasterNav({ displayName, requestCount }: { displayName: string; requestCount: number }) {
  const pathname = usePathname();

  // Synchronize only with browser storage. No render-state update in an effect.
  useEffect(() => {
    const saved = window.localStorage.getItem("permitpapers-master-theme");
    if (saved === "light" || saved === "dark") {
      document.querySelector(".master-root")?.setAttribute("data-theme", saved);
    }
  }, []);

  function toggleTheme() {
    const root = document.querySelector(".master-root");
    if (!root) return;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    window.localStorage.setItem("permitpapers-master-theme", next);
  }

  return (
    <header className="master-topbar">
      <div className="master-topbar-inner">
        <Link href="/master" className="master-brand" aria-label="PermitPapers Master Dashboard">
          <Image
            src="/logos/logo-permitpapers-plain.png"
            alt="PermitPapers.com"
            width={310}
            height={86}
            priority
            className="master-brand-image"
          />
        </Link>

        <details className="master-portal-picker">
          <summary>
            <Building2 size={21} aria-hidden="true" />
            <span className="master-portal-label">
              <strong>Master Portal</strong>
              <small>Platform Administration</small>
            </span>
            <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <div className="master-popover master-portal-menu">
            <Link href="/master">Master Dashboard</Link>
            <Link href="/master/companies">Manage Companies</Link>
          </div>
        </details>

        <nav aria-label="Master portal navigation" className="master-main-nav">
          {links.map(({ label, href, icon: Icon }) => {
            const active = href === "/master"
              ? pathname === href
              : pathname === href || pathname.startsWith(`${href}/`);

            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`master-nav-link${active ? " master-nav-link-active" : ""}`}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="master-nav-controls">
          <button
            type="button"
            className="master-icon-button master-theme-button"
            onClick={toggleTheme}
            aria-label="Toggle light and dark theme"
            title="Toggle theme"
          >
            <Sun size={21} className="master-theme-sun" />
            <Moon size={21} className="master-theme-moon" />
          </button>

          <Link href="/master/document-requests" className="master-icon-button relative" aria-label={`Document Requests (${requestCount} new)`} title="Document Requests">
            <Bell size={21} />
            {requestCount > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1 text-xs text-white">{requestCount}</span>}
          </Link>

          <details className="master-user-picker">
            <summary>
              <UserRound size={21} aria-hidden="true" />
              <span className="master-display-name">{displayName}</span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <div className="master-popover master-user-menu">
              <p className="master-user-menu-label">Signed in as</p>
              <strong className="master-user-menu-name">{displayName}</strong>
              <div className="master-user-menu-divider" />
              <LogoutButton />
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
