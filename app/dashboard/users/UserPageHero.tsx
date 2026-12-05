import Link from "next/link";

import {
  ArrowLeft,
  Plus,
} from "lucide-react";

interface UserPageHeroProps {
  title: string;
  description: string;
  action?: "new" | "back";
}

export default function UserPageHero({
  title,
  description,
  action,
}: UserPageHeroProps) {
  return (
    <section className="ppu-hero">

      <div className="ppu-hero-content">

        <p className="ppu-eyebrow">
          Users
        </p>

        <div className="ppu-hero-row">

          <div>
            <h1>{title}</h1>

            <p className="ppu-hero-description">
              {description}
            </p>

            <span
              className="ppu-hero-underline"
              aria-hidden="true"
            />
          </div>

          {action === "new" && (
            <Link
              href="/dashboard/users/new"
              id="btn-new-user"
              className="ppu-primary-button"
            >
              <Plus size={20} />
              New User
            </Link>
          )}

          {action === "back" && (
            <Link
              href="/dashboard/users"
              className="ppu-outline-button"
            >
              <ArrowLeft size={19} />
              Back to Users
            </Link>
          )}

        </div>

      </div>

    </section>
  );
}