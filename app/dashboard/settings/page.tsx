"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import Link from "next/link";
import { useSession } from "next-auth/react";

import {
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  CircleHelp,
  CreditCard,
  FileText,
  Headphones,
  MapPin,
  Monitor,
  Palette,
  Phone,
  RotateCcw,
  Save,
  Settings2,
  SlidersHorizontal,
  Type,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";

// ============================================================
// TYPES
// ============================================================

type TabId =
  | "company"
  | "formatting"
  | "billing"
  | "users"
  | "account"
  | "userprefs"
  | "support";

type ResetTarget = "company" | "user";

interface SettingsTab {
  id: TabId;
  label: string;
  icon: LucideIcon;
}

interface PreferenceOption {
  value: string;
  label: string;
}

interface PreferenceRowProps {
  title: string;
  icon: LucideIcon;
  name: string;
  value: string;
  options: PreferenceOption[];
  onChange: (value: string) => void;
  preview?: string;
  previewStyle?: React.CSSProperties;
}

interface SettingsCardProps {
  title: string;
  icon: LucideIcon;
  description?: string;
  children: ReactNode;
  id?: string;
}

// ============================================================
// TAB CONFIGURATION
// ============================================================

const adminTabs: SettingsTab[] = [
  {
    id: "company",
    label: "Company Profile",
    icon: Building2,
  },
  {
    id: "formatting",
    label: "Formatting Preferences",
    icon: Type,
  },
  {
    id: "billing",
    label: "Subscription & Billing",
    icon: CreditCard,
  },
  {
    id: "users",
    label: "User Management",
    icon: UsersRound,
  },
  {
    id: "account",
    label: "My Account",
    icon: UserRound,
  },
  {
    id: "userprefs",
    label: "User Preferences",
    icon: SlidersHorizontal,
  },
  {
    id: "support",
    label: "Support",
    icon: CircleHelp,
  },
];

const userTabs: SettingsTab[] = [
  {
    id: "account",
    label: "My Account",
    icon: UserRound,
  },
  {
    id: "userprefs",
    label: "User Preferences",
    icon: SlidersHorizontal,
  },
  {
    id: "support",
    label: "Support",
    icon: CircleHelp,
  },
];

// ============================================================
// DEFAULT PREFERENCES
// ============================================================

const COMPANY_DEFAULTS = {
  defaultAddressFormat: "usps",
  defaultAddressCase: "title",
  defaultNameFormat: "first-last",
  defaultNameCase: "title",
  defaultPhoneFormat: "parentheses",
  defaultDocumentFont: "inter",
};

const USER_DEFAULTS = {
  theme: "light",
  font: "inter",
  density: "comfortable",
};

// ============================================================
// SHARED SETTINGS CARD
// ============================================================

function SettingsCard({
  title,
  icon: Icon,
  description,
  children,
  id,
}: SettingsCardProps) {
  return (
    <section
      id={id}
      className="pps-card"
    >
      <div className="pps-card-header">
        <div className="pps-card-icon">
          <Icon size={28} strokeWidth={1.9} />
        </div>

        <div className="pps-card-header-text">
          <h2>{title}</h2>

          {description && (
            <p>{description}</p>
          )}
        </div>
      </div>

      <div className="pps-card-body">
        {children}
      </div>
    </section>
  );
}

// ============================================================
// SHARED PREFERENCE ROW
// ============================================================

function PreferenceRow({
  title,
  icon: Icon,
  name,
  value,
  options,
  onChange,
  preview,
  previewStyle,
}: PreferenceRowProps) {
  return (
    <div
      className="pps-preference-row"
      role="group"
      aria-label={title}
    >
      {/* LABEL */}

      <div className="pps-preference-heading">
        <div className="pps-preference-icon">
          <Icon size={25} strokeWidth={1.9} />
        </div>

        <h3>{title}</h3>
      </div>

      {/* OPTIONS */}

      <div className="pps-preference-options">
        {options.map((option) => {
          const selected = value === option.value;

          return (
            <label
              key={option.value}
              className={
                selected
                  ? "pps-option pps-option-selected"
                  : "pps-option"
              }
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() =>
                  onChange(option.value)
                }
              />

              <span className="pps-option-radio" />

              <span className="pps-option-label">
                {option.label}
              </span>
            </label>
          );
        })}
      </div>

      {/* PREVIEW */}

      {preview !== undefined && (
        <div className="pps-preview">
          <span>Preview</span>

          <strong style={previewStyle}>
            {preview}
          </strong>
        </div>
      )}
    </div>
  );
}

// ============================================================
// SHARED LINK CARD
// ============================================================

function SettingsLinkContent({
  description,
  href,
  buttonLabel,
}: {
  description: string;
  href: string;
  buttonLabel: string;
}) {
  return (
    <div className="pps-link-content">
      <p>{description}</p>

      <Link
        href={href}
        className="pps-button-primary"
      >
        {buttonLabel}
        <ArrowRight size={18} />
      </Link>
    </div>
  );
}

// ============================================================
// SETTINGS PAGE
// ============================================================

export default function DashboardSettingsPage() {
  const {
    data: session,
    status,
  } = useSession();

  const isAdmin =
    session?.user?.role === "admin";

  const tabs = isAdmin
    ? adminTabs
    : userTabs;

  // Store the requested tab. While the session is
  // loading, the effective tab will be calculated
  // once the user's role is available.

  const [selectedTab, setSelectedTab] =
    useState<TabId>("company");

  const activeTab = tabs.some(
    (tab) => tab.id === selectedTab
  )
    ? selectedTab
    : isAdmin
      ? "company"
      : "account";

  // ==========================================================
  // COMPANY FORMATTING PREFERENCES
  // ==========================================================

  const [
    companyAddressFormat,
    setCompanyAddressFormat,
  ] = useState("usps");

  const [
    companyAddressCase,
    setCompanyAddressCase,
  ] = useState("title");

  const [
    companyNameFormat,
    setCompanyNameFormat,
  ] = useState("first-last");

  const [
    companyNameCase,
    setCompanyNameCase,
  ] = useState("title");

  const [
    companyPhoneFormat,
    setCompanyPhoneFormat,
  ] = useState("parentheses");

  const [
    companyDocumentFont,
    setCompanyDocumentFont,
  ] = useState("inter");

  // ==========================================================
  // USER PREFERENCES
  // ==========================================================

  const [userTheme, setUserTheme] =
    useState("light");

  const [userFont, setUserFont] =
    useState("inter");

  const [userDensity, setUserDensity] =
    useState("comfortable");

  const [
    tutorialEnabled,
    setTutorialEnabled,
  ] = useState(true);

  // ==========================================================
  // FEEDBACK
  // ==========================================================

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const toastTimer = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);

  const [saving, setSaving] = useState(false);

  const [
    showResetModal,
    setShowResetModal,
  ] = useState(false);

  const [
    resetTarget,
    setResetTarget,
  ] = useState<ResetTarget | null>(null);

  // ==========================================================
  // TOAST HELPERS
  // ==========================================================

  function showToast(
    message: string,
    type: "success" | "error" = "success"
  ) {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }

    setToast({
      message,
      type,
    });

    toastTimer.current = setTimeout(() => {
      setToast(null);
    }, 3000);
  }

  useEffect(() => {
    return () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    };
  }, []);

  // ==========================================================
  // LOAD EXISTING PREFERENCES
  // ==========================================================

  useEffect(() => {
    if (!session?.user?.id) return;

    let cancelled = false;

    async function loadPrefs() {
      try {
        const response = await fetch(
          "/api/preferences/load"
        );

        if (!response.ok) {
          throw new Error(
            "Unable to load preferences."
          );
        }

        const prefs = await response.json();

        if (cancelled) return;

        // Company preferences

        if (prefs.companyPrefs) {
          setCompanyAddressFormat(
            prefs.companyPrefs.defaultAddressFormat ??
              "usps"
          );

          setCompanyAddressCase(
            prefs.companyPrefs.defaultAddressCase ??
              "title"
          );

          setCompanyNameFormat(
            prefs.companyPrefs.defaultNameFormat ??
              "first-last"
          );

          setCompanyNameCase(
            prefs.companyPrefs.defaultNameCase ??
              "title"
          );

          setCompanyPhoneFormat(
            prefs.companyPrefs.defaultPhoneFormat ??
              "parentheses"
          );

          setCompanyDocumentFont(
            prefs.companyPrefs.defaultDocumentFont ??
              "inter"
          );
        }

        // User preferences

        if (prefs.userPrefs) {
          setUserTheme(
            prefs.userPrefs.theme ?? "light"
          );

          setUserFont(
            prefs.userPrefs.font ?? "inter"
          );

          setUserDensity(
            prefs.userPrefs.density ??
              "comfortable"
          );
        }
      } catch (error) {
        console.error(
          "Failed to load preferences:",
          error
        );
      }
    }

    void loadPrefs();

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  // ==========================================================
  // SAVE COMPANY PREFERENCES
  // ==========================================================

  async function saveCompanyPreferences() {
    if (saving) return;

    setSaving(true);

    try {
      const response = await fetch(
        "/api/preferences/company",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            defaultAddressFormat:
              companyAddressFormat,

            defaultAddressCase:
              companyAddressCase,

            defaultNameFormat:
              companyNameFormat,

            defaultNameCase:
              companyNameCase,

            defaultPhoneFormat:
              companyPhoneFormat,

            defaultDocumentFont:
              companyDocumentFont,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          "Unable to save company preferences."
        );
      }

      showToast(
        "Company formatting preferences saved!"
      );
    } catch (error) {
      console.error(error);

      showToast(
        "Failed to save company preferences.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // SAVE USER PREFERENCES
  // ==========================================================

  async function saveUserPreferences() {
    if (saving) return;

    setSaving(true);

    try {
      const response = await fetch(
        "/api/preferences/user",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            theme: userTheme,
            font: userFont,
            density: userDensity,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          "Unable to save user preferences."
        );
      }

      // Preserve existing immediate UI updates.

      const root = document.querySelector(
        ".dashboard-root"
      );

      if (root) {
        root.setAttribute(
          "data-theme",
          userTheme
        );

        root.setAttribute(
          "data-font",
          userFont
        );

        root.setAttribute(
          "data-density",
          userDensity
        );
      }

      showToast("User preferences saved!");
    } catch (error) {
      console.error(error);

      showToast(
        "Failed to save user preferences.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // RESET MODAL
  // ==========================================================

  function openResetModal(target: ResetTarget) {
    setResetTarget(target);
    setShowResetModal(true);
  }

  function closeResetModal() {
    setShowResetModal(false);
    setResetTarget(null);
  }

  // ==========================================================
  // RESET COMPANY PREFERENCES
  // ==========================================================

  async function resetCompanyPreferences() {
    if (saving) return;

    setSaving(true);

    try {
      const response = await fetch(
        "/api/preferences/company",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify(COMPANY_DEFAULTS),
        }
      );

      if (!response.ok) {
        throw new Error(
          "Unable to reset company preferences."
        );
      }

      setCompanyAddressFormat("usps");
      setCompanyAddressCase("title");

      setCompanyNameFormat("first-last");
      setCompanyNameCase("title");

      setCompanyPhoneFormat("parentheses");
      setCompanyDocumentFont("inter");

      showToast(
        "Company formatting reset to defaults!"
      );

      closeResetModal();
    } catch (error) {
      console.error(error);

      showToast(
        "Failed to reset company preferences.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // RESET USER PREFERENCES
  // ==========================================================

  async function resetUserPreferences() {
    if (saving) return;

    setSaving(true);

    try {
      const response = await fetch(
        "/api/preferences/user",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify(USER_DEFAULTS),
        }
      );

      if (!response.ok) {
        throw new Error(
          "Unable to reset user preferences."
        );
      }

      setUserTheme("light");
      setUserFont("inter");
      setUserDensity("comfortable");

      const root = document.querySelector(
        ".dashboard-root"
      );

      if (root) {
        root.setAttribute(
          "data-theme",
          "light"
        );

        root.setAttribute(
          "data-font",
          "inter"
        );

        root.setAttribute(
          "data-density",
          "comfortable"
        );
      }

      showToast(
        "User preferences reset to defaults!"
      );

      closeResetModal();
    } catch (error) {
      console.error(error);

      showToast(
        "Failed to reset user preferences.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // TUTORIAL SETTINGS
  // ==========================================================

  async function toggleTutorialEnabled() {
    try {
      const response = await fetch(
        "/api/tutorial/update",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            enabled: !tutorialEnabled,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          "Unable to update tutorial settings."
        );
      }

      setTutorialEnabled(
        (previous) => !previous
      );
    } catch (error) {
      console.error(error);

      showToast(
        "Failed to update tutorial settings.",
        "error"
      );
    }
  }

  async function restartSection(section: string) {
    try {
      const response = await fetch(
        "/api/tutorial/restart",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({ section }),
        }
      );

      if (!response.ok) {
        throw new Error(
          "Unable to restart tutorial."
        );
      }

      window.location.reload();
    } catch (error) {
      console.error(error);

      showToast(
        "Failed to restart tutorial.",
        "error"
      );
    }
  }

  // ==========================================================
  // LIVE PREVIEW VALUES
  // ==========================================================

  const shortAddress =
    companyAddressFormat === "usps"
      ? "123 SW 45 ST #101"
      : "123 Southwest 45th Street, Unit 101";

  const addressPreview =
    companyAddressCase === "upper"
      ? shortAddress.toUpperCase()
      : shortAddress;

  const addressCasePreview =
    companyAddressCase === "upper"
      ? "123 SW 45 ST"
      : "123 Sw 45 St";

  const firstName = "John";
  const lastName = "Smith";

  const namePreviewBase =
    companyNameFormat === "last-first"
      ? `${lastName}, ${firstName}`
      : `${firstName} ${lastName}`;

  const namePreview =
    companyNameCase === "upper"
      ? namePreviewBase.toUpperCase()
      : namePreviewBase;

  const phonePreview =
    companyPhoneFormat === "parentheses"
      ? "(954) 686-6711"
      : "954-686-6711";

  const documentFontFamily =
    companyDocumentFont === "times"
      ? "Times New Roman, serif"
      : companyDocumentFont === "georgia"
        ? "Georgia, serif"
        : companyDocumentFont === "roboto"
          ? "Roboto, Arial, sans-serif"
          : "Inter, Arial, sans-serif";

  // ==========================================================
  // LOADING
  // ==========================================================

  if (status === "loading") {
    return (
      <div className="pps-page">
        <div className="pps-loading">
          Loading settings...
        </div>
      </div>
    );
  }

  if (!session?.user) {
    return (
      <div className="pps-page">
        <div className="pps-loading">
          Please sign in to access settings.
        </div>
      </div>
    );
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div
      className="pps-page"
      data-no-global-autosave="true"
    >

      {/* ======================================================
          PAGE HEADER
         ====================================================== */}

      <section className="pps-hero">

        <div className="pps-hero-content">

          <p className="pps-eyebrow">
            Settings
          </p>

          <h1>Settings</h1>

          <p className="pps-hero-description">
            Manage your account, company information,
            and support preferences.
          </p>

          <span
            className="pps-hero-underline"
            aria-hidden="true"
          />

        </div>

      </section>

      {/* ======================================================
          SETTINGS TABS
         ====================================================== */}

      <nav
        aria-label="Settings sections"
        className="pps-tabs"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;

          const selected =
            activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"

              id={
                tab.id === "formatting"
                  ? "tab-formatting"
                  : undefined
              }

              aria-current={
                selected
                  ? "page"
                  : undefined
              }

              onClick={() =>
                setSelectedTab(tab.id)
              }

              className={
                selected
                  ? "pps-tab pps-tab-active"
                  : "pps-tab"
              }
            >
              <Icon
                size={21}
                strokeWidth={1.9}
              />

              <span>
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ======================================================
          COMPANY PROFILE
         ====================================================== */}

      {isAdmin && activeTab === "company" && (
        <SettingsCard
          title="Company Profile"
          icon={Building2}
          description="Manage your company's information and contractor details."
        >
          <SettingsLinkContent
            description="Update your company information, licenses, and contact details."
            href="/dashboard/company"
            buttonLabel="Edit Company Information"
          />
        </SettingsCard>
      )}

      {/* ======================================================
          FORMATTING PREFERENCES
         ====================================================== */}

      {isAdmin && activeTab === "formatting" && (
        <>
          <SettingsCard
            title="Formatting Preferences"
            icon={Type}
            id="formatting-overview"
          >
            <div className="pps-preferences">

              {/* ADDRESS FORMAT */}

              <PreferenceRow
                title="Address Format"
                icon={MapPin}
                name="addressFormat"

                value={companyAddressFormat}
                onChange={setCompanyAddressFormat}

                options={[
                  {
                    value: "usps",
                    label: "USPS Standard",
                  },
                  {
                    value: "full",
                    label: "Full Words",
                  },
                ]}

                preview={addressPreview}
              />

              {/* ADDRESS CASE */}

              <PreferenceRow
                title="Address Case"
                icon={Type}
                name="addressCase"

                value={companyAddressCase}
                onChange={setCompanyAddressCase}

                options={[
                  {
                    value: "upper",
                    label: "ALL CAPS",
                  },
                  {
                    value: "title",
                    label: "Upper / Lowercase",
                  },
                ]}

                preview={addressCasePreview}
              />

              {/* NAME FORMAT */}

              <PreferenceRow
                title="Name Format"
                icon={UserRound}
                name="nameFormat"

                value={companyNameFormat}
                onChange={setCompanyNameFormat}

                options={[
                  {
                    value: "first-last",
                    label: "First Last",
                  },
                  {
                    value: "last-first",
                    label: "Last, First",
                  },
                ]}

                preview={namePreview}
              />

              {/* NAME CASE */}

              <PreferenceRow
                title="Name Case"
                icon={Type}
                name="nameCase"

                value={companyNameCase}
                onChange={setCompanyNameCase}

                options={[
                  {
                    value: "upper",
                    label: "ALL CAPS",
                  },
                  {
                    value: "title",
                    label: "Upper / Lowercase",
                  },
                ]}

                preview={namePreview}
              />

              {/* PHONE FORMAT */}

              <PreferenceRow
                title="Phone Format"
                icon={Phone}
                name="phoneFormat"

                value={companyPhoneFormat}
                onChange={setCompanyPhoneFormat}

                options={[
                  {
                    value: "parentheses",
                    label: "(###) ###-####",
                  },
                  {
                    value: "dashes",
                    label: "###-###-####",
                  },
                ]}

                preview={phonePreview}
              />

              {/* DOCUMENT FONT */}

              <PreferenceRow
                title="Document Font"
                icon={FileText}
                name="documentFont"

                value={companyDocumentFont}
                onChange={setCompanyDocumentFont}

                options={[
                  {
                    value: "inter",
                    label: "Inter",
                  },
                  {
                    value: "roboto",
                    label: "Roboto",
                  },
                  {
                    value: "times",
                    label: "Times",
                  },
                  {
                    value: "georgia",
                    label: "Georgia",
                  },
                ]}

                preview="The quick brown fox."
                previewStyle={{
                  fontFamily: documentFontFamily,
                }}
              />

            </div>
          </SettingsCard>

          {/* SAVE BAR */}

          <div className="pps-save-bar">

            <button
              type="button"
              disabled={saving}
              onClick={() =>
                openResetModal("company")
              }
              className="pps-button-secondary"
            >
              <RotateCcw size={17} />
              Reset to Defaults
            </button>

            <button
              type="button"
              id="btn-formatting-save"
              disabled={saving}

              onClick={
                saveCompanyPreferences
              }

              className="pps-button-primary"
            >
              <Save size={18} />

              {saving
                ? "Saving..."
                : "Save Formatting Preferences"}
            </button>

          </div>
        </>
      )}

      {/* ======================================================
          SUBSCRIPTION & BILLING
         ====================================================== */}

      {isAdmin && activeTab === "billing" && (
        <SettingsCard
          title="Subscription & Billing"
          icon={CreditCard}
          description="View and manage your subscription information."
        >
          <div className="pps-billing-grid">

            <div className="pps-info-box">
              <span>
                Subscription Tier
              </span>

              <strong>
                Loading...
              </strong>
            </div>

            <div className="pps-info-box">
              <span>
                Jobs Used This Cycle
              </span>

              <strong>
                Loading...
              </strong>
            </div>

          </div>

          <p className="pps-section-description">
            View your subscription tier, job usage,
            and manage billing details.
          </p>

          <button
            type="button"
            disabled
            title="Billing management is not yet connected."
            className="pps-button-primary"
          >
            <CreditCard size={18} />
            Manage Billing
          </button>
        </SettingsCard>
      )}

      {/* ======================================================
          USER MANAGEMENT
         ====================================================== */}

      {isAdmin && activeTab === "users" && (
        <SettingsCard
          title="User Management"
          icon={UsersRound}
          description="Manage access to your company."
        >
          <SettingsLinkContent
            description="Add, remove, and update users for your company."
            href="/dashboard/users"
            buttonLabel="Manage Users"
          />
        </SettingsCard>
      )}

      {/* ======================================================
          MY ACCOUNT
         ====================================================== */}

      {activeTab === "account" && (
        <SettingsCard
          title="My Account"
          icon={UserRound}
          description="Manage your personal account and login details."
        >
          <div className="pps-account-summary">

            <div className="pps-account-icon">
              <UserRound size={28} />
            </div>

            <div>
              <span>Signed in as</span>

              <strong>
                {session.user.username ??
                  "Account"}
              </strong>
            </div>

          </div>

          <SettingsLinkContent
            description="Update your personal information and login details."
            href={`/dashboard/users/${session.user.id}/edit`}
            buttonLabel="Edit My Account"
          />
        </SettingsCard>
      )}

      {/* ======================================================
          USER PREFERENCES
         ====================================================== */}

      {activeTab === "userprefs" && (
        <>
          <SettingsCard
            title="User Preferences"
            icon={SlidersHorizontal}
            description="Customize your personal UI experience."
          >
            <div className="pps-preferences">

              {/* THEME */}

              <PreferenceRow
                title="Theme"
                icon={Palette}
                name="theme"

                value={userTheme}
                onChange={setUserTheme}

                options={[
                  {
                    value: "light",
                    label: "Light",
                  },
                  {
                    value: "dark",
                    label: "Dark",
                  },
                ]}

                preview={
                  userTheme === "light"
                    ? "Light Theme"
                    : "Dark Theme"
                }
              />

              {/* UI FONT */}

              <PreferenceRow
                title="UI Font"
                icon={Type}
                name="uiFont"

                value={userFont}
                onChange={setUserFont}

                options={[
                  {
                    value: "inter",
                    label: "Inter",
                  },
                  {
                    value: "roboto",
                    label: "Roboto",
                  },
                  {
                    value: "system-ui",
                    label: "System UI",
                  },
                  {
                    value: "georgia",
                    label: "Georgia",
                  },
                  {
                    value: "source-sans",
                    label: "Source Sans",
                  },
                ]}

                preview="The quick brown fox."
                previewStyle={{
                  fontFamily:
                    userFont === "georgia"
                      ? "Georgia, serif"
                      : userFont === "source-sans"
                        ? "Source Sans Pro, sans-serif"
                        : userFont,
                }}
              />

              {/* UI DENSITY */}

              <PreferenceRow
                title="UI Density"
                icon={Monitor}
                name="density"

                value={userDensity}
                onChange={setUserDensity}

                options={[
                  {
                    value: "comfortable",
                    label: "Comfortable",
                  },
                  {
                    value: "compact",
                    label: "Compact",
                  },
                ]}

                preview={
                  userDensity === "comfortable"
                    ? "Comfortable Spacing"
                    : "Compact Spacing"
                }
              />

            </div>

            {/* TUTORIAL SETTINGS */}

            <div className="pps-tutorial-section">

              <div className="pps-subsection-heading">
                <div className="pps-preference-icon">
                  <BookOpen size={24} />
                </div>

                <div>
                  <h3>
                    Tutorial Preferences
                  </h3>

                  <p>
                    Manage your onboarding tutorial settings.
                  </p>
                </div>
              </div>

              {/* ENABLED TOGGLE */}

              <div className="pps-tutorial-toggle">

                <div>
                  <strong>
                    Tutorial Enabled
                  </strong>

                  <p>
                    Enable or disable onboarding tutorials.
                  </p>
                </div>

                <button
                  type="button"

                  role="switch"
                  aria-checked={tutorialEnabled}

                  onClick={
                    toggleTutorialEnabled
                  }

                  className={
                    tutorialEnabled
                      ? "pps-toggle pps-toggle-on"
                      : "pps-toggle"
                  }
                >
                  <span
                    className="pps-toggle-thumb"
                  />

                  <span className="sr-only">
                    Toggle tutorials
                  </span>
                </button>

              </div>

              {/* RESTART OPTIONS */}

              <div className="pps-tutorial-actions">

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        restartSection(
                          "company-setup"
                        )
                      }
                      className="pps-button-secondary"
                    >
                      <RotateCcw size={17} />
                      Restart Company Setup Tutorial
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        restartSection(
                          "user-management"
                        )
                      }
                      className="pps-button-secondary"
                    >
                      <RotateCcw size={17} />
                      Restart User Management Tutorial
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() =>
                    restartSection("job-flow")
                  }
                  className="pps-button-secondary"
                >
                  <RotateCcw size={17} />
                  Restart Job Tutorial
                </button>

              </div>

            </div>

          </SettingsCard>

          {/* SAVE BAR */}

          <div className="pps-save-bar">

            <button
              type="button"
              disabled={saving}

              onClick={() =>
                openResetModal("user")
              }

              className="pps-button-secondary"
            >
              <RotateCcw size={17} />
              Reset to Defaults
            </button>

            <button
              type="button"
              disabled={saving}

              onClick={
                saveUserPreferences
              }

              className="pps-button-primary"
            >
              <Save size={18} />

              {saving
                ? "Saving..."
                : "Save User Preferences"}
            </button>

          </div>
        </>
      )}

      {/* ======================================================
          SUPPORT
         ====================================================== */}

      {activeTab === "support" && (
        <SettingsCard
          title="Support"
          icon={Headphones}
          description="We're here to help with your permitting workflow."
        >
          <SettingsLinkContent
            description="Contact support or submit a request for help."
            href="/contact"
            buttonLabel="Contact Support"
          />
        </SettingsCard>
      )}

      {/* ======================================================
          RESET CONFIRMATION MODAL
         ====================================================== */}

      {showResetModal && (
        <div className="pps-modal-overlay">

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pps-reset-title"
            className="pps-modal"
          >
            <div className="pps-modal-heading">

              <h2 id="pps-reset-title">
                Reset Preferences
              </h2>

              <button
                type="button"
                onClick={closeResetModal}
                aria-label="Close reset dialog"
              >
                <X size={20} />
              </button>

            </div>

            <p>
              Are you sure you want to reset all{" "}
              {resetTarget === "company"
                ? "company formatting"
                : "user"}{" "}
              preferences to defaults?
            </p>

            <div className="pps-modal-actions">

              <button
                type="button"
                onClick={closeResetModal}
                disabled={saving}
                className="pps-button-secondary"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={saving}

                onClick={() => {
                  if (resetTarget === "company") {
                    void resetCompanyPreferences();
                  } else if (resetTarget === "user") {
                    void resetUserPreferences();
                  }
                }}

                className="pps-button-primary"
              >
                <RotateCcw size={17} />

                {saving
                  ? "Resetting..."
                  : "Reset"}
              </button>

            </div>

          </div>

        </div>
      )}

      {/* ======================================================
          TOAST
         ====================================================== */}

      {toast && (
        <div
          role="status"
          className={
            toast.type === "success"
              ? "pps-toast pps-toast-success"
              : "pps-toast pps-toast-error"
          }
        >
          {toast.type === "success" ? (
            <Check size={19} />
          ) : (
            <CircleHelp size={19} />
          )}

          {toast.message}

        </div>
      )}

    </div>
  );
}