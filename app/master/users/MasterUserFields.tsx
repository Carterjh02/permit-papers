"use client";

import { useState } from "react";
import {
  Building2,
  Crown,
  Eye,
  EyeOff,
  Info,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";

type Role = "master" | "admin" | "user";
interface CompanyOption {
  id: string;
  name: string;
}

const roles: {
  value: Role;
  title: string;
  description: string;
  icon: typeof Crown;
}[] = [
  {
    value: "master",
    title: "Master",
    description: "Full platform access. Can manage all companies, users, templates, and settings.",
    icon: Crown,
  },
  {
    value: "admin",
    title: "Admin",
    description: "Company-level administration. Can manage company users, documents, and jobs.",
    icon: ShieldCheck,
  },
  {
    value: "user",
    title: "User",
    description: "Standard access to their company's jobs, documents, and permitted workflows.",
    icon: UserRound,
  },
];

function PasswordInput({
  id,
  name,
  label,
  placeholder,
  value,
  onChange,
  required,
}: {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="mu-field">
      <label htmlFor={id}>{label}{required && <span className="mu-required"> *</span>}</label>
      <div className="mu-password-wrap">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          minLength={6}
          required={required}
          autoComplete="new-password"
          className="mu-input"
        />
        <button
          type="button"
          onClick={() => setVisible((previous) => !previous)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="mu-password-eye"
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </div>
  );
}

export function MasterNewUserFields({ companies }: { companies: CompanyOption[] }) {
  const [role, setRole] = useState<Role>("admin");
  const [companyId, setCompanyId] = useState("");
  const [companySearch, setCompanySearch] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const visibleCompanies = companies.filter(
    (company) =>
      company.id === companyId ||
      company.name.toLowerCase().includes(companySearch.trim().toLowerCase())
  );
  const passwordsDiffer = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="mu-form-grid">
      <div className="mu-form-column">
        <section className="mu-card">
          <div className="mu-card-heading">
            <span className="mu-card-icon"><UserRound size={28} /></span>
            <div><h2>User Information</h2><p>Basic account details for platform access.</p></div>
          </div>
          <div className="mu-card-body mu-field-stack">
            <div className="mu-field">
              <label htmlFor="mu-new-username">Username <span className="mu-required">*</span></label>
              <input id="mu-new-username" name="username" className="mu-input" required maxLength={100} autoComplete="off" placeholder="Enter username" />
            </div>
            <div className="mu-field">
              <label htmlFor="mu-new-email">Email</label>
              <input id="mu-new-email" name="email" type="email" className="mu-input" placeholder="Enter email (optional)" />
            </div>
            <div className="mu-field">
              <label htmlFor="mu-new-fullname">Full Name</label>
              <input id="mu-new-fullname" className="mu-input" disabled placeholder="Available after adding a full-name field" />
              <p className="mu-field-hint">The current User schema does not store a full name.</p>
            </div>
          </div>
        </section>

        <section className="mu-card">
          <div className="mu-card-heading">
            <span className="mu-card-icon"><ShieldCheck size={28} /></span>
            <div><h2>Account Security</h2><p>Set a secure password for the user.</p></div>
          </div>
          <div className="mu-card-body mu-field-stack">
            <PasswordInput id="mu-new-password" name="password" label="Password" placeholder="Enter password" value={password} onChange={setPassword} required />
            <PasswordInput id="mu-new-password-confirm" name="confirmPassword" label="Confirm Password" placeholder="Confirm password" value={confirmPassword} onChange={setConfirmPassword} required />
            {passwordsDiffer && <p className="mu-error" role="alert">Passwords must match.</p>}
            <div className="mu-info-note"><Info size={19} /><span>Passwords must be at least 6 characters long.</span></div>
          </div>
        </section>
      </div>

      <section className="mu-card mu-access-card">
        <div className="mu-card-heading">
          <span className="mu-card-icon"><Building2 size={28} /></span>
          <div><h2>Access &amp; Assignment</h2><p>Define the user&apos;s role and company access.</p></div>
        </div>
        <div className="mu-card-body">
          <fieldset className="mu-role-fieldset">
            <legend>Role <span className="mu-required">*</span></legend>
            <div className="mu-role-options">
              {roles.map(({ value, title, description, icon: Icon }) => (
                <label key={value} className={`mu-role-option${role === value ? " mu-role-option-selected" : ""}`}>
                  <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                  <span className="mu-role-icon"><Icon size={24} /></span>
                  <span className="mu-role-text"><strong>{title}</strong><small>{description}</small></span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mu-assignment">
            <h3>Company Assignment</h3>
            <label className="mu-assignment-label" htmlFor="mu-company-select">
              <Building2 size={20} aria-hidden="true" />
              {role === "master" ? "Assign a company (optional)" : "Assign to a company *"}
            </label>
            <div className="mu-company-picker">
              {companies.length > 8 && (
                <div className="mu-company-search">
                  <Search size={17} />
                  <input type="search" value={companySearch} onChange={(event) => setCompanySearch(event.target.value)} placeholder="Find a company..." aria-label="Filter companies" />
                </div>
              )}
              <select
                id="mu-company-select"
                name="companyId"
                className="mu-input"
                value={companyId}
                onChange={(event) => setCompanyId(event.target.value)}
                required={role !== "master"}
              >
                <option value="">{role === "master" ? "No company (Master only)" : "Select a company..."}</option>
                {visibleCompanies.map((company) => (
                  <option key={company.id} value={company.id}>{company.name}</option>
                ))}
              </select>
            </div>
            <p className="mu-field-hint">
              {role === "master" ? "Master users may have no company assignment." : "Admin and User accounts must belong to a company."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export function MasterEditUserPasswords() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  return (
    <div className="mu-field-stack">
      <PasswordInput id="mu-edit-password" name="password" label="New Password" placeholder="Leave blank to keep current password" value={password} onChange={setPassword} />
      <PasswordInput id="mu-edit-password-confirm" name="confirmPassword" label="Confirm New Password" placeholder="Re-enter new password" value={confirmPassword} onChange={setConfirmPassword} required={password.length > 0} />
      {confirmPassword.length > 0 && password !== confirmPassword && (
        <p className="mu-error" role="alert">Passwords must match.</p>
      )}
      <div className="mu-info-note"><Info size={19} /><span>Leave both password fields blank to keep the existing password.</span></div>
    </div>
  );
}

export function MasterConfirmDeleteButton({ username }: { username: string }) {
  return (
    <button
      type="submit"
      className="mu-danger"
      onClick={(event) => {
        if (!window.confirm(`Permanently delete ${username}? This cannot be undone.`)) event.preventDefault();
      }}
    >
      Delete User
    </button>
  );
}
