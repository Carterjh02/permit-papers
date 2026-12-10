"use client";

import { readPortalTheme, writePortalTheme } from "@/lib/preferences/portalTheme";
import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  Crown,
  FileText,
  Layers,
  Mail,
  Monitor,
  Plus,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  ToggleRight,
  Type,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import "./master-settings.css";

type SettingsTabId =
  | "subscription"
  | "templates"
  | "features"
  | "demo"
  | "companies"
  | "logs"
  | "userprefs"
  | "support";

type MasterTheme = "light" | "dark";
type MasterFont = "inter" | "roboto" | "system-ui" | "georgia" | "source-sans";
type MasterDensity = "comfortable" | "compact";
type Notice = { kind: "success" | "error" | "info"; text: string };

type SettingsTab = {
  id: SettingsTabId;
  label: string;
  icon: LucideIcon;
  description: string;
};

const TABS: SettingsTab[] = [
  { id: "subscription", label: "Subscription Manager", icon: CreditCard, description: "Create and manage subscription tiers, job limits, and pricing." },
  { id: "templates", label: "Template Manager", icon: Layers, description: "Control county availability, categories, and template metadata." },
  { id: "features", label: "Feature Toggles", icon: ToggleRight, description: "Manage system-wide feature availability." },
  { id: "demo", label: "Demo Accounts", icon: UsersRound, description: "View, manage, and expire temporary demo accounts." },
  { id: "companies", label: "Company Overview", icon: Building2, description: "Search and manage all companies in the system." },
  { id: "logs", label: "System Logs", icon: FileText, description: "Review platform activity, uploads, and system errors." },
  { id: "userprefs", label: "User Preferences", icon: SlidersHorizontal, description: "Customize your master dashboard theme, font, and UI density." },
  { id: "support", label: "Support Inbox", icon: Mail, description: "View messages submitted by users and admins." },
];

const DEFAULTS: {
  theme: MasterTheme;
  font: MasterFont;
  density: MasterDensity;
} = {
  // Keep the original Master Settings reset defaults.
  theme: "dark",
  font: "inter",
  density: "comfortable",
};

function isTheme(value: unknown): value is MasterTheme {
  return value === "light" || value === "dark";
}
function isFont(value: unknown): value is MasterFont {
  return ["inter", "roboto", "system-ui", "georgia", "source-sans"].includes(String(value));
}
function isDensity(value: unknown): value is MasterDensity {
  return value === "comfortable" || value === "compact";
}

function RadioRow<T extends string>({
  title,
  icon: Icon,
  name,
  value,
  onChange,
  options,
  preview,
  previewStyle,
}: {
  title: string;
  icon: LucideIcon;
  name: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  preview: string;
  previewStyle?: CSSProperties;
}) {
  return (
    <div className="mset-preference-row">
      <div className="mset-preference-name">
        <span className="mset-small-icon"><Icon size={23} aria-hidden="true" /></span>
        <h3>{title}</h3>
      </div>
      <div className="mset-options" role="group" aria-label={title}>
        {options.map((option) => (
          <label key={option.value} className={`mset-choice${value === option.value ? " mset-choice-active" : ""}`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="mset-choice-dot" aria-hidden="true" />
            {option.label}
          </label>
        ))}
      </div>
      <div className="mset-preference-preview">
        <span>Preview</span>
        <strong style={previewStyle}>{preview}</strong>
      </div>
    </div>
  );
}

function Placeholder({
  icon: Icon,
  title,
  text,
  href,
  linkLabel,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mset-placeholder">
      <div className="mset-placeholder-icon"><Icon size={51} strokeWidth={1.5} aria-hidden="true" /></div>
      <h3>{title}</h3>
      <p>{text}</p>
      {href && linkLabel ? (
        <Link href={href} className="mset-primary-button">
          {linkLabel} <ArrowRight size={18} aria-hidden="true" />
        </Link>
      ) : (
        <span className="mset-soon-pill">Coming Soon</span>
      )}
    </div>
  );
}

export default function MasterSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTabId>("subscription");
  const [masterTheme, setMasterTheme] = useState<MasterTheme>(DEFAULTS.theme);
  const [masterFont, setMasterFont] = useState<MasterFont>(DEFAULTS.font);
  const [masterDensity, setMasterDensity] = useState<MasterDensity>(DEFAULTS.density);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const selectedTab = TABS.find((tab) => tab.id === activeTab) ?? TABS[0];
  const SelectedIcon = selectedTab.icon;

  // Preserve the existing load endpoint and preference keys.
  useEffect(() => {
    const controller = new AbortController();

    async function loadMasterPrefs() {
      try {
        const response = await fetch("/api/preferences/load", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Unable to load preferences.");
        const result = (await response.json()) as {
          userPrefs?: { theme?: unknown; font?: unknown; density?: unknown } | null;
        };
        if (controller.signal.aborted) return;

        const prefs = result.userPrefs;
        const root = document.querySelector(".master-root");
        // If no preference is stored, honor the active layout/nav theme.
        const layoutTheme = root?.getAttribute("data-theme");
        const theme = readPortalTheme(root?.getAttribute("data-theme-storage-key") ?? null)
          ?? (isTheme(prefs?.theme) ? prefs.theme : isTheme(layoutTheme) ? layoutTheme : "light");
        const font = isFont(prefs?.font) ? prefs.font : DEFAULTS.font;
        const density = isDensity(prefs?.density) ? prefs.density : DEFAULTS.density;

        setMasterTheme(theme);
        setMasterFont(font);
        setMasterDensity(density);

        // Match the original settings behavior: load stored preferences
        // into the shared master root, used by all master pages.
        if (prefs) {
          root?.setAttribute("data-font", font);
          root?.setAttribute("data-density", density);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Master preferences load failed:", error);
        setNotice({ kind: "error", text: "Your saved preferences could not be loaded. Please try again." });
      } finally {
        if (!controller.signal.aborted) setLoadingPrefs(false);
      }
    }

    void loadMasterPrefs();
    return () => controller.abort();
  }, []);

  async function savePreferences() {
    if (savingPrefs || loadingPrefs) return;
    setSavingPrefs(true);
    setNotice(null);
    try {
      const response = await fetch("/api/preferences/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme: masterTheme,
          font: masterFont,
          density: masterDensity,
        }),
      });
      if (!response.ok) {
        throw new Error(`Preferences could not be saved (${response.status}).`);
      }
      const root = document.querySelector(".master-root");
      root?.setAttribute("data-font", masterFont);
      root?.setAttribute("data-density", masterDensity);
      writePortalTheme(root?.getAttribute("data-theme-storage-key") ?? null, masterTheme);
      setNotice({ kind: "success", text: "Master UI preferences saved successfully." });
    } catch (error) {
      console.error("Master preferences save failed:", error);
      setNotice({ kind: "error", text: "Unable to save your preferences. Please try again." });
    } finally {
      setSavingPrefs(false);
    }
  }

  function resetPreferences() {
    setMasterTheme(DEFAULTS.theme);
    setMasterFont(DEFAULTS.font);
    setMasterDensity(DEFAULTS.density);
    // Reset was local-only in the original settings page.
    // Keep Save as the explicit database update.
    setNotice({ kind: "info", text: "Original defaults selected. Click Save UI Preferences to apply them." });
  }

  return (
    <div className="mset-page">
      <header className="master-hero mset-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Settings</p>
          <h1>Master Settings</h1>
          <p>Manage system-wide configuration, subscriptions, templates, and support tools.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
      </header>

      <div className="mset-content">
        <nav className="mset-tabs" aria-label="Master settings sections">
          {TABS.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              className={`mset-tab${activeTab === id ? " mset-tab-active" : ""}`}
              aria-current={activeTab === id ? "page" : undefined}
              onClick={() => { setActiveTab(id); setNotice(null); }}
            >
              <Icon size={24} strokeWidth={1.85} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <section className="mset-panel" aria-labelledby="mset-panel-title">
          <div className="mset-panel-heading">
            <span className="mset-heading-icon"><SelectedIcon size={30} strokeWidth={1.75} aria-hidden="true" /></span>
            <div>
              <h2 id="mset-panel-title">{selectedTab.label}</h2>
              <p>{selectedTab.description}</p>
            </div>
          </div>

          {activeTab === "subscription" && (
            <div className="mset-placeholder mset-subscription">
              <div className="mset-subscription-art" aria-hidden="true">
                <div className="mset-art-card mset-art-left"><span /><span /><span /></div>
                <div className="mset-art-card mset-art-right"><span /><span /><span /></div>
                <div className="mset-art-card mset-art-main">
                  <Crown size={41} strokeWidth={1.7} />
                  <span /><span /><span />
                </div>
              </div>
              <h3>Manage Subscription Plans</h3>
              <p>Create, edit, and manage subscription tiers with custom job limits, features, and pricing for your platform.</p>
              <button
                type="button"
                className="mset-primary-button"
                disabled
                title="Subscription tier management has not been implemented yet"
              >
                <Plus size={20} aria-hidden="true" /> Create Subscription Tier
              </button>
              <span className="mset-under-button">Subscription management is coming soon.</span>
            </div>
          )}

          {activeTab === "templates" && (
            <Placeholder
              icon={Layers}
              title="Manage Templates"
              text="Browse the global template library, organize company documents, and access existing template mapping tools."
              href="/master/templates"
              linkLabel="Open Template Manager"
            />
          )}

          {activeTab === "features" && (
            <Placeholder
              icon={ToggleRight}
              title="Platform Feature Controls"
              text="System-wide configuration for demo accounts, onboarding, OCR, and property appraiser integration will appear here once feature toggles are implemented."
            />
          )}

          {activeTab === "demo" && (
            <Placeholder
              icon={UsersRound}
              title="Temporary Demo Accounts"
              text="Create time-limited trial access, configure job allowances, and expire demo accounts. This workflow is not available yet."
            />
          )}

          {activeTab === "companies" && (
            <Placeholder
              icon={Building2}
              title="Company Overview"
              text="Search company records, update company information, and manage your platform's companies."
              href="/master/companies"
              linkLabel="Manage Companies"
            />
          )}

          {activeTab === "logs" && (
            <Placeholder
              icon={FileText}
              title="System Logs"
              text="A centralized view of job creation, template uploads, and application errors will be available when the logging dashboard is connected."
            />
          )}

          {activeTab === "userprefs" && (
            <div className="mset-user-prefs">
              {loadingPrefs ? (
                <p className="mset-loading" role="status">Loading your preferences...</p>
              ) : (
                <>
                  <RadioRow<MasterTheme>
                    title="Theme"
                    icon={Monitor}
                    name="masterTheme"
                    value={masterTheme}
                    onChange={setMasterTheme}
                    options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]}
                    preview={masterTheme === "dark" ? "Dark interface" : "Light interface"}
                  />
                  <RadioRow<MasterFont>
                    title="UI Font"
                    icon={Type}
                    name="masterFont"
                    value={masterFont}
                    onChange={setMasterFont}
                    options={[
                      { value: "inter", label: "Inter" },
                      { value: "roboto", label: "Roboto" },
                      { value: "system-ui", label: "System UI" },
                      { value: "georgia", label: "Georgia" },
                      { value: "source-sans", label: "Source Sans" },
                    ]}
                    preview="The quick brown fox."
                    previewStyle={{ fontFamily: masterFont === "source-sans" ? '"Source Sans Pro", sans-serif' : masterFont }}
                  />
                  <RadioRow<MasterDensity>
                    title="UI Density"
                    icon={Settings2}
                    name="masterDensity"
                    value={masterDensity}
                    onChange={setMasterDensity}
                    options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]}
                    preview={masterDensity === "comfortable" ? "Comfortable spacing" : "Compact spacing"}
                  />
                </>
              )}
            </div>
          )}

          {activeTab === "support" && (
            <Placeholder
              icon={Mail}
              title="Support Inbox"
              text="Review and respond to support requests submitted by users and administrators. An inbox has not been connected yet."
            />
          )}
        </section>

        {activeTab === "userprefs" && (
          <div className="mset-actions-area">
            {notice && (
              <div className={`mset-notice mset-notice-${notice.kind}`} role="status">
                {notice.kind === "success" && <Check size={17} aria-hidden="true" />}
                {notice.text}
              </div>
            )}
            <div className="mset-actions">
              <button type="button" className="mset-secondary-button" onClick={resetPreferences} disabled={savingPrefs || loadingPrefs}>
                <RotateCcw size={17} aria-hidden="true" /> Reset to Defaults
              </button>
              <button type="button" className="mset-primary-button" onClick={() => void savePreferences()} disabled={savingPrefs || loadingPrefs}>
                <Check size={18} aria-hidden="true" /> {savingPrefs ? "Saving..." : "Save UI Preferences"}
              </button>
            </div>
          </div>
        )}
        {activeTab !== "userprefs" && notice?.kind === "error" && (
          <p className="mset-notice mset-notice-error" role="status">{notice.text}</p>
        )}
      </div>
    </div>
  );
}
