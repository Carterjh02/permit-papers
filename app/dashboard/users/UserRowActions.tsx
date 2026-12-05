"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";
import Link from "next/link";

import {
  Mail,
  MoreHorizontal,
  Pencil,
} from "lucide-react";

interface Props {
  userId: string;
  email: string | null;
}

export default function UserRowActions({
  userId,
  email,
}: Props) {
  const [open, setOpen] = useState(false);

  const [position, setPosition] = useState({
    top: 0,
    left: 0,
  });

  const buttonRef =
    useRef<HTMLButtonElement>(null);

  const menuRef =
    useRef<HTMLDivElement>(null);

  function toggleMenu() {
    if (!open && buttonRef.current) {
      const rect =
        buttonRef.current.getBoundingClientRect();

      const width = 180;

      setPosition({
        top:
          window.innerHeight - rect.bottom < 120
            ? rect.top - 110
            : rect.bottom + 6,

        left: Math.max(
          8,
          Math.min(
            rect.right - width,
            window.innerWidth - width - 8
          )
        ),
      });
    }

    setOpen((current) => !current);
  }

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: MouseEvent) {
      const target = event.target as Node;

      if (
        !buttonRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    }

    function closeMenu() {
      setOpen(false);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeMenu();
      }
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
      closeMenu,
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
        closeMenu,
        true
      );
    };
  }, [open]);

  return (
    <>

      <button
        ref={buttonRef}
        type="button"
        aria-label="More user actions"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={toggleMenu}
        className="ppu-more-button"
      >
        <MoreHorizontal size={20} />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="ppu-actions-menu"
            style={position}
          >

            <Link
              role="menuitem"
              href={`/dashboard/users/${userId}/edit`}
              onClick={() => setOpen(false)}
            >
              <Pencil size={16} />
              Edit User
            </Link>

            {email && (
              <a
                role="menuitem"
                href={`mailto:${email}`}
                onClick={() => setOpen(false)}
              >
                <Mail size={16} />
                Send Email
              </a>
            )}

          </div>,
          document.body
        )}

    </>
  );
}