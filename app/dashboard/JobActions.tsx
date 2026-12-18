"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  ChevronDown,
  Pencil,
  Trash2,
} from "lucide-react";

import { deleteJobAction } from "@/app/dashboard/jobs/serverActions";

interface JobActionsProps {
  jobId: string;
  jobNumber: number;
  canDelete: boolean;
}

export default function JobActions({
  jobId,
  jobNumber,
  canDelete,
}: JobActionsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const [position, setPosition] = useState({
    top: 0,
    left: 0,
  });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const router = useRouter();

  // ==========================================================
  // MENU POSITIONING
  // ==========================================================

  function toggleMenu() {
    if (!menuOpen && buttonRef.current) {
      const rect =
        buttonRef.current.getBoundingClientRect();

      setPosition({
        top:
          window.innerHeight - rect.bottom < 135
            ? rect.top - 108
            : rect.bottom + 6,

        left: Math.max(
          8,
          rect.right - 180
        ),
      });
    }

    setMenuOpen((open) => !open);
  }

  // ==========================================================
  // CLOSE MENU WHEN CLICKING OUTSIDE
  // ==========================================================

  useEffect(() => {
    if (!menuOpen) return;

    function handleOutside(event: MouseEvent) {
      const target = event.target as Node;

      if (
        !buttonRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    function closeOnScroll() {
      setMenuOpen(false);
    }

    document.addEventListener(
      "mousedown",
      handleOutside
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    window.addEventListener(
      "scroll",
      closeOnScroll,
      true
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutside
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );

      window.removeEventListener(
        "scroll",
        closeOnScroll,
        true
      );
    };
  }, [menuOpen]);

  // ==========================================================
  // DELETE JOB
  // ==========================================================

  async function handleDelete() {
    if (deleting) return;

    setDeleting(true);
    setError("");

    try {
      await deleteJobAction(jobId);

      setModalOpen(false);
      router.refresh();
    } catch {
      setError(
        "Could not delete this job. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <>

      {/* ACTIONS BUTTON */}

      <button
        ref={buttonRef}
        type="button"
        className="pp-row-action-button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={toggleMenu}
      >
        Actions

        <ChevronDown
          size={16}
          aria-hidden="true"
        />
      </button>

      {/* ACTIONS MENU */}

      {menuOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="pp-row-action-menu"
            style={{
              top: position.top,
              left: position.left,
            }}
          >

            <Link
              role="menuitem"
              href={`/dashboard/jobs/${jobId}`}
              className="pp-row-action-item"
              onClick={() => setMenuOpen(false)}
            >
              <Pencil size={16} />
              Edit Job
            </Link>

            {canDelete && <button
              type="button"
              role="menuitem"
              className="pp-row-action-item pp-row-action-danger"
              onClick={() => {
                setMenuOpen(false);
                setModalOpen(true);
              }}
            >
              <Trash2 size={16} />
              Delete Job
            </button>}

          </div>,
          document.body
        )}

      {/* DELETE CONFIRMATION */}

      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="pp-delete-overlay">

            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pp-delete-title"
              className="pp-delete-dialog"
            >

              <h2 id="pp-delete-title">
                Delete Job #{jobNumber}?
              </h2>

              <p>
                This action cannot be undone.
                All files and documents associated
                with this job will be permanently
                deleted.
              </p>

              {error && (
                <p
                  role="alert"
                  className="pp-delete-error"
                >
                  {error}
                </p>
              )}

              <div className="pp-delete-actions">

                <button
                  type="button"
                  className="pp-button-outline"
                  disabled={deleting}
                  onClick={() =>
                    setModalOpen(false)
                  }
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="pp-delete-confirm"
                  disabled={deleting}
                  onClick={handleDelete}
                >
                  {deleting
                    ? "Deleting..."
                    : "Yes, Delete"}
                </button>

              </div>

            </div>

          </div>,
          document.body
        )}

    </>
  );
}