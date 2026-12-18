"use client";

import {
  useState,
  type FormEvent,
} from "react";

import { useFormStatus } from "react-dom";

import {
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Trash2,
  UserRound,
} from "lucide-react";

// ============================================================
// TYPES
// ============================================================

interface UserData {
  id: string;
  username: string;
  email: string | null;
}

interface UserAccountFormProps {
  mode: "create" | "edit";

  user?: UserData;

  companyLabel: string;

  action: (formData: FormData) => Promise<void>;

  deleteAction?: (
    formData: FormData
  ) => Promise<void>;
}

// ============================================================
// SUBMIT BUTTON
// ============================================================

function SubmitButton({
  editing,
}: {
  editing: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      id={
        editing
          ? "btn-save-user"
          : "btn-create-user"
      }
      className="ppu-primary-button"
    >
      <Check size={19} />

      {pending
        ? editing
          ? "Saving..."
          : "Creating User..."
        : editing
        ? "Save Changes"
        : "Create User"}
    </button>
  );
}

// ============================================================
// PASSWORD INPUT
// ============================================================

function PasswordField({
  name,
  label,
  required,
  placeholder,
  description,
}: {
  name: string;
  label: string;
  required: boolean;
  placeholder: string;
  description?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="ppu-form-field">

      <label htmlFor={name}>
        {label}

        {required && (
          <span className="text-red-500">
            {" "}*
          </span>
        )}
      </label>

      {description && (
        <p className="ppu-field-description">
          {description}
        </p>
      )}

      <div className="ppu-password-wrapper">

        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          required={required}
          minLength={8}
          autoComplete="new-password"
          placeholder={placeholder}
          className="ppu-input"
        />

        <button
          type="button"
          onClick={() =>
            setVisible((previous) => !previous)
          }
          aria-label={
            visible
              ? `Hide ${label.toLowerCase()}`
              : `Show ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          className="ppu-password-toggle"
        >
          {visible ? (
            <EyeOff size={20} />
          ) : (
            <Eye size={20} />
          )}
        </button>

      </div>

    </div>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function UserAccountForm({
  mode,
  user,
  companyLabel,
  action,
  deleteAction,
}: UserAccountFormProps) {
  const editing = mode === "edit";

  const [error, setError] = useState("");

  // ==========================================================
  // FORM VALIDATION
  // ==========================================================

  function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    setError("");

    const form = event.currentTarget;

    const passwordInput =
      form.elements.namedItem(
        "password"
      ) as HTMLInputElement | null;

    const confirmInput =
      form.elements.namedItem(
        "confirmPassword"
      ) as HTMLInputElement | null;

    const password = passwordInput?.value ?? "";
    const confirm = confirmInput?.value ?? "";

    // New accounts require a password.
    // Edited accounts may leave both fields blank.

    if (!editing && password.length < 8) {
      event.preventDefault();

      setError(
        "Password must contain at least 8 characters."
      );

      return;
    }

    if (
      (password || confirm) &&
      password !== confirm
    ) {
      event.preventDefault();

      setError(
        "The passwords do not match."
      );

      return;
    }
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="ppu-user-form-layout">

      {/* ======================================================
          ACCOUNT FORM
         ====================================================== */}

      <form
        action={action}
        onSubmit={handleSubmit}
        data-no-global-autosave="true"
        onInputCapture={(event) =>
          event.stopPropagation()
        }
        className="ppu-user-form-card"
      >

        {editing && user && (
          <input
            type="hidden"
            name="user_id"
            value={user.id}
          />
        )}

        {!editing && <div className="ppu-form-field"><label htmlFor="role">Company role</label><select className="ppu-input" name="role" id="role" defaultValue="user" required><option value="user">User</option><option value="admin">Administrator</option></select><p className="ppu-field-description">Administrators can manage company users, company settings and permanently delete jobs.</p></div>}

        {/* FORM HEADER */}

        <div className="ppu-user-form-heading">

          <div className="ppu-form-heading-icon">
            <UserRound size={28} />
          </div>

          <div>
            <h2>
              User Information
            </h2>

            <p>
              {editing
                ? "Update the account details for this user."
                : "Enter the account details for your new user."}
            </p>
          </div>

        </div>

        {/* FORM FIELDS */}

        <div className="ppu-user-fields">

          {error && (
            <div
              role="alert"
              className="ppu-form-error"
            >
              {error}
            </div>
          )}

          {/* USERNAME */}

          <div className="ppu-form-field">

            <label htmlFor="username">
              Username
              <span className="text-red-500">
                {" "}*
              </span>
            </label>

            <input
              id="username"
              name="username"
              type="text"
              required
              maxLength={120}
              autoComplete="off"
              defaultValue={
                editing
                  ? user?.username ?? ""
                  : ""
              }
              placeholder="Enter username"
              className="ppu-input"
            />

          </div>

          {/* EMAIL */}

          <div className="ppu-form-field">

            <label htmlFor="email">
              Email
            </label>

            <input
              id="email"
              name="email"
              type="email"
              maxLength={254}
              defaultValue={
                editing
                  ? user?.email ?? ""
                  : ""
              }
              placeholder="Enter email (optional)"
              className="ppu-input"
            />

          </div>

          {/* PASSWORD */}

          <PasswordField
            name="password"
            label={
              editing
                ? "New Password"
                : "Password"
            }
            required={!editing}
            placeholder={
              editing
                ? "Leave blank to keep current password"
                : "Enter password"
            }
            description={
              editing
                ? "Enter a new password only if you want to change this user's credentials."
                : undefined
            }
          />

          {/* CONFIRM PASSWORD */}

          <PasswordField
            name="confirmPassword"
            label={
              editing
                ? "Confirm New Password"
                : "Confirm Password"
            }
            required={!editing}
            placeholder="Confirm password"
            description="Re-enter the password to confirm."
          />

          {/* COMPANY */}

          <div className="ppu-form-field">

            <label htmlFor="company">
              Company
            </label>

            <input
              id="company"
              type="text"
              value={companyLabel}
              readOnly
              className="ppu-input ppu-readonly-input"
            />

          </div>

          {!editing && (
            <div className="ppu-info-notice">

              <LockKeyhole size={18} />

              <p>
                New users receive standard access to
                your company. Passwords must contain
                at least 8 characters.
              </p>

            </div>
          )}

        </div>

        {/* FORM FOOTER */}

        <div className="ppu-user-form-footer">
          <SubmitButton editing={editing} />
        </div>

      </form>

      {/* ======================================================
          DELETE USER
         ====================================================== */}

      {editing && user && deleteAction && (
        <form
          action={deleteAction}
          onSubmit={(event) => {
            const confirmed = window.confirm(
              `Are you sure you want to delete ${user.username}? This action cannot be undone.`
            );

            if (!confirmed) {
              event.preventDefault();
            }
          }}
          className="ppu-delete-form"
        >
          <input
            type="hidden"
            name="user_id"
            value={user.id}
          />

          <button
            type="submit"
            className="ppu-delete-button"
          >
            <Trash2 size={19} />
            Delete User
          </button>

        </form>
      )}

    </div>
  );
}