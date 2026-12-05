"use client";

import "./dashboard.css";

import { SessionProvider, useSession, signOut } from "next-auth/react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  UserRound,
  UsersRound,
} from "lucide-react";

import { TutorialProvider } from "../components/tutorial/TutorialProvider";
import { TutorialStep } from "../components/tutorial/TutorialStep";

type AutosaveTimers = Record<string, ReturnType<typeof setTimeout>>;

declare global {
  interface Window {
    autosaveTimers?: AutosaveTimers;
  }
}

function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const role = session?.user?.role;

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [font, setFont] = useState<
    "inter" | "roboto" | "system-ui" | "georgia" | "source-sans"
  >("inter");
  const [density, setDensity] = useState<"comfortable" | "compact">(
    "comfortable"
  );
  const [tutorialState, setTutorialState] = useState(null);

  // =========================================================
  // EXISTING TUTORIAL FUNCTIONALITY
  // =========================================================

  const reloadTutorial = useCallback(async () => {
    if (!session?.user) return;

    const res = await fetch("/api/tutorial/load");
    const data = await res.json();

    setTutorialState(data.tutorial);
  }, [session]);

  useEffect(() => {
    async function loadTutorial() {
      if (!session?.user) return;

      const res = await fetch("/api/tutorial/load");
      const data = await res.json();

      setTutorialState(data.tutorial);
    }

    loadTutorial();
  }, [session]);

  useEffect(() => {
    let lastPath = window.location.pathname;

    const interval = setInterval(() => {
      const currentPath = window.location.pathname;

      if (currentPath !== lastPath) {
        lastPath = currentPath;
        window.dispatchEvent(new Event("tutorialReload"));
      }
    }, 150);

    return () => clearInterval(interval);
  }, []);

  // =========================================================
  // EXISTING USER PREFERENCES
  // =========================================================

  useEffect(() => {
    async function fetchPrefs() {
      if (!session?.user) return;

      const prefs = await fetch("/api/preferences/load").then((r) =>
        r.json()
      );

      const effective = prefs.effectivePrefs;

      setTheme(effective.theme);
      setFont(effective.uiFont);
      setDensity(effective.density);
    }

    fetchPrefs();
  }, [session]);

  useEffect(() => {
    function handleTutorialReload() {
      reloadTutorial();
    }

    window.addEventListener("tutorialReload", handleTutorialReload);

    return () =>
      window.removeEventListener("tutorialReload", handleTutorialReload);
  }, [reloadTutorial]);

  // =========================================================
  // EXISTING AUTOSAVE FUNCTIONALITY
  // =========================================================

  useEffect(() => {
    function handleInput(event: Event) {
      const target = event.target as
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement;
    
      if (!target.name) return;
    
      // Forms marked with this attribute manage saving
      // themselves rather than using the global autosave.
      if (
        target.closest(
          '[data-no-global-autosave="true"]'
        )
      ) {
        return;
      }

      const value = target.value;
      const page = window.location.pathname;

      if (!window.autosaveTimers) {
        window.autosaveTimers = {};
      }

      const key = `autosave-${page}-${target.name}`;
      const existingTimer = window.autosaveTimers[key];

      if (existingTimer) {
        clearTimeout(existingTimer);
      }

      window.autosaveTimers[key] = setTimeout(() => {
        fetch("/api/autosave", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page,
            field: target.name,
            value,
          }),
        }).catch(() => {});
      }, 500);
    }

    document.addEventListener("input", handleInput);

    return () => document.removeEventListener("input", handleInput);
  }, []);

  // =========================================================
  // NEW NAVIGATION CONFIGURATION
  // =========================================================

  const links = [
    {
      href: "/dashboard",
      label: "Jobs",
      icon: BriefcaseBusiness,
      id: "nav-dashboard",
    },
    {
      href: "/dashboard/company",
      label: "Company",
      icon: Building2,
      id: "nav-company",
    },
    ...(role === "admin"
      ? [
          {
            href: "/dashboard/users",
            label: "Users",
            icon: UsersRound,
            id: "nav-users",
          },
        ]
      : []),
    {
      href: "/dashboard/settings",
      label: "Settings",
      icon: Settings,
      id: "nav-settings",
    },
  ];

  const isActive = (href: string) =>
    href === "/dashboard"
      ? pathname === "/dashboard" || pathname.startsWith("/dashboard/jobs")
      : pathname === href || pathname.startsWith(`${href}/`);

  const username = session?.user?.username ?? "Account";

  function logout() {
    setTimeout(() => {
      signOut({ callbackUrl: "/login" });
    }, 50);
  }

  // =========================================================
  // PAGE LAYOUT
  // =========================================================

  return (
    <div
      className="dashboard-root"
      data-theme={theme}
      data-font={font}
      data-density={density}
    >
      <TutorialProvider
        tutorial={tutorialState}
        role={role === "admin" || role === "master" ? "admin" : "user"}
      >
        {/* ===================================================
            TOP NAVIGATION
           =================================================== */}

        <header className="dashboard-nav pp-topbar sticky top-0 z-[100]">
          <div className="pp-topbar-inner">

            {/* LOGO */}

            <Link
              href="/dashboard"
              className="pp-brand"
              aria-label="PermitPapers Jobs"
            >
              <Image
                src="/logos/logo-permitpapers-plain.png"
                alt="PermitPapers.com"
                width={320}
                height={85}
                className="h-auto w-full"
                priority
              />
            </Link>

            {/* DESKTOP NAVIGATION */}

            <nav
              aria-label="Dashboard navigation"
              className="pp-desktop-links"
            >
              {links.map(({ href, icon: Icon, label, id }) => (
                <Link
                  key={href}
                  href={href}
                  id={id}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={`pp-nav-item ${
                    isActive(href) ? "pp-nav-item-active" : ""
                  }`}
                >
                  <Icon
                    size={20}
                    strokeWidth={2}
                    aria-hidden="true"
                  />

                  {label}
                </Link>
              ))}
            </nav>

            {/* ACCOUNT CONTROLS */}

            <div className="pp-nav-tools">

              {/* THEME */}

              <button
                type="button"
                className="pp-icon-button"
                onClick={() =>
                  setTheme((current) =>
                    current === "light" ? "dark" : "light"
                  )
                }
                aria-label={`Switch to ${
                  theme === "light" ? "dark" : "light"
                } theme`}
                title="Preview theme. Save preferences in Settings."
              >
                {theme === "light" ? (
                  <Sun size={20} />
                ) : (
                  <Moon size={20} />
                )}
              </button>

              {/* NOTIFICATIONS PLACEHOLDER */}

              <button
                type="button"
                className="pp-icon-button"
                disabled
                title="Notifications coming soon"
                aria-label="Notifications coming soon"
              >
                <Bell size={20} />
              </button>

              {/* ACCOUNT DROPDOWN */}

              <details className="pp-account-menu">
                <summary className="pp-account-summary">
                  <UserRound size={20} />

                  <span className="pp-account-name">
                    {username}
                  </span>

                  <ChevronDown size={16} />
                </summary>

                <div className="pp-dropdown-panel">

                  <span className="pp-dropdown-heading">
                    Signed in as {username}
                  </span>

                  <Link
                    href="/dashboard/settings"
                    className="pp-dropdown-link"
                  >
                    <Settings size={17} />
                    Account Settings
                  </Link>

                  <button
                    type="button"
                    className="pp-dropdown-link"
                    onClick={logout}
                  >
                    <LogOut size={17} />
                    Logout
                  </button>

                </div>
              </details>

              {/* MOBILE NAVIGATION */}

              <details className="pp-mobile-menu">

                <summary
                  className="pp-icon-button"
                  aria-label="Open dashboard navigation"
                >
                  <Menu size={23} />
                </summary>

                <nav
                  aria-label="Mobile dashboard navigation"
                  className="pp-mobile-panel"
                >
                  {links.map(({ href, icon: Icon, label }) => (
                    <Link
                      key={href}
                      href={href}
                      className={`pp-mobile-link ${
                        isActive(href) ? "pp-mobile-link-active" : ""
                      }`}
                    >
                      <Icon size={19} />
                      {label}
                    </Link>
                  ))}

                  <button
                    type="button"
                    onClick={logout}
                    className="pp-mobile-link"
                  >
                    <LogOut size={19} />
                    Logout
                  </button>

                </nav>
              </details>

            </div>
          </div>
        </header>

        {/* EXISTING TUTORIAL COMPONENT */}

        <TutorialStep />

        {/* PAGE CONTENT */}

        <main className="flex-1 dashboard-container">
          {children}
        </main>

      </TutorialProvider>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SessionProvider>
      <DashboardLayoutInner>
        {children}
      </DashboardLayoutInner>
    </SessionProvider>
  );
}