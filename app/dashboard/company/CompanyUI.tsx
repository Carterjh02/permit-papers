import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Pencil } from "lucide-react";

export function CompanyHero({
  editing = false,
  canEdit = false,
}: {
  editing?: boolean;
  canEdit?: boolean;
}) {
  return (
    <section className="ppc-hero">
      <div className="ppc-hero-content">

        <p className="ppc-eyebrow">
          Company
        </p>

        <div className="ppc-hero-heading">
          <div>
            <h1>
              {editing
                ? "Edit Company Information"
                : "Company Information"}
            </h1>

            <p>
              {editing
                ? "Update your company details, contractor information, and required documents."
                : "View your company details, contractor information, and account records."}
            </p>

            <span
              className="ppc-title-underline"
              aria-hidden="true"
            />
          </div>

          {editing ? (
            <Link
              href="/dashboard/company"
              className="ppc-button-outline"
            >
              <ArrowLeft size={17} />
              Back to Company
            </Link>
          ) : canEdit ? (
            <Link
              href="/dashboard/company/edit"
              id="btn-edit-company"
              className="ppc-button-primary"
            >
              <Pencil size={17} />
              Edit Company
            </Link>
          ) : null}
        </div>

      </div>
    </section>
  );
}

export function CompanyCard({
  title,
  icon: Icon,
  children,
  action,
  id,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="ppc-card">

      <div className="ppc-card-heading">
        <div className="ppc-card-heading-title">
          <Icon size={23} strokeWidth={2} />
          <h2>{title}</h2>
        </div>

        {action}
      </div>

      <div className="ppc-card-content">
        {children}
      </div>

    </section>
  );
}

export function CompanyValue({
  label,
  value,
  className = "",
}: {
  label: string;
  value?: string | null;
  className?: string;
}) {
  return (
    <div className={`ppc-value-field ${className}`}>
      <span>{label}</span>

      <p>
        {value?.trim() || "—"}
      </p>
    </div>
  );
}