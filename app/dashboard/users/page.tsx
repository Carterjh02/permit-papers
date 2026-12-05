import { prisma } from "@/lib/prisma";

import type { Prisma } from "@prisma/client";

import Link from "next/link";

import { redirect } from "next/navigation";

import { getServerSession } from "next-auth";

import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";

import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Pencil,
  Search,
} from "lucide-react";

import UserPageHero from "./UserPageHero";
import UserRowActions from "./UserRowActions";

// ============================================================
// TYPES
// ============================================================

interface PageProps {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}

type SortKey = "username" | "createdAt";
type SortDirection = "asc" | "desc";

const PAGE_SIZE = 20;

// ============================================================
// HELPERS
// ============================================================

function paramValue(
  value: string | string[] | undefined
) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function initials(username: string) {
  return username
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

// ============================================================
// PAGE
// ============================================================

export default async function AdminUsersPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;

  // ==========================================================
  // AUTHENTICATION
  // ==========================================================

  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  const admin = session.user;

  if (admin.role !== "admin") {
    redirect("/dashboard");
  }

  if (!admin.companyId) {
    return (
      <div className="p-8">
        No company assigned.
      </div>
    );
  }

  // ==========================================================
  // FILTER VALUES
  // ==========================================================

  const q = paramValue(params.q);

  const sortInput = paramValue(params.sort);

  const sort: SortKey =
    sortInput === "createdAt"
      ? "createdAt"
      : "username";

  const dir: SortDirection =
    paramValue(params.dir) === "desc"
      ? "desc"
      : "asc";

  // ==========================================================
  // DATABASE FILTER
  // ==========================================================

  const where: Prisma.UserWhereInput = {
    companyId: admin.companyId,
  };

  if (q) {
    where.OR = [
      {
        username: {
          contains: q,
          mode: "insensitive",
        },
      },
      {
        email: {
          contains: q,
          mode: "insensitive",
        },
      },
    ];
  }

  // ==========================================================
  // COUNT USERS
  // ==========================================================

  const total = await prisma.user.count({
    where,
  });

  const totalPages = Math.max(
    1,
    Math.ceil(total / PAGE_SIZE)
  );

  const requestedPage = Number.parseInt(
    paramValue(params.page),
    10
  );

  const page = Math.max(
    1,
    Math.min(
      Number.isSafeInteger(requestedPage)
        ? requestedPage
        : 1,
      totalPages
    )
  );

  // ==========================================================
  // FETCH USERS
  // ==========================================================

  const users = await prisma.user.findMany({
    where,

    select: {
      id: true,
      username: true,
      email: true,
      createdAt: true,
    },

    orderBy: [
      {
        [sort]: dir,
      },
      {
        id: "asc",
      },
    ],

    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  // ==========================================================
  // PAGINATION HELPERS
  // ==========================================================

  function pageUrl(target: number) {
    const search = new URLSearchParams();

    if (q) {
      search.set("q", q);
    }

    search.set("sort", sort);
    search.set("dir", dir);
    search.set("page", String(target));

    return `/dashboard/users?${search.toString()}`;
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div
      className="ppu-page"
      id="users-overview"
    >

      {/* ======================================================
          HERO
         ====================================================== */}

      <UserPageHero
        title="Users"
        description="Manage user accounts, permissions, and access to your company."
        action="new"
      />

      {/* ======================================================
          FILTERS
         ====================================================== */}

      <form
        method="get"
        action="/dashboard/users"
        className="ppu-filter-card"
      >

        {/* SEARCH */}

        <div className="ppu-search-field">

          <Search
            size={21}
            aria-hidden="true"
          />

          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search username or email..."
            aria-label="Search users"
          />

        </div>

        {/* SORT */}

        <label className="ppu-filter-select">

          <span>Sort by</span>

          <select
            name="sort"
            defaultValue={sort}
          >
            <option value="username">
              Username
            </option>

            <option value="createdAt">
              Date Created
            </option>
          </select>

        </label>

        {/* DIRECTION */}

        <label className="ppu-filter-select">

          <span>Direction</span>

          <select
            name="dir"
            defaultValue={dir}
          >
            <option value="asc">
              Asc
            </option>

            <option value="desc">
              Desc
            </option>
          </select>

        </label>

        <input
          type="hidden"
          name="page"
          value="1"
        />

        {/* APPLY */}

        <button
          type="submit"
          className="ppu-outline-button ppu-filter-button"
        >
          <Filter size={18} />
          Apply
        </button>

      </form>

      {/* ======================================================
          USERS TABLE
         ====================================================== */}

      <section className="ppu-table-card">

        <div className="ppu-table-scroll">

          <table className="ppu-table">

            <thead>
              <tr>
                <th scope="col">
                  Username
                </th>

                <th scope="col">
                  Email
                </th>

                <th scope="col">
                  Created
                </th>

                <th scope="col">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody>

              {users.map((user) => (
                <tr key={user.id}>

                  {/* USERNAME */}

                  <td>
                    <div className="ppu-username-cell">

                      <span className="ppu-user-avatar">
                        {initials(user.username)}
                      </span>

                      <span className="ppu-username">
                        {user.username}
                      </span>

                    </div>
                  </td>

                  {/* EMAIL */}

                  <td>
                    {user.email ?? "—"}
                  </td>

                  {/* DATE */}

                  <td>
                    {user.createdAt.toLocaleDateString(
                      "en-US"
                    )}
                  </td>

                  {/* ACTIONS */}

                  <td>
                    <div className="ppu-row-actions">

                      <Link
                        href={`/dashboard/users/${user.id}/edit`}
                        className="ppu-edit-button"
                      >
                        <Pencil size={17} />
                        Edit
                      </Link>

                      <UserRowActions
                        userId={user.id}
                        email={user.email}
                      />

                    </div>
                  </td>

                </tr>
              ))}

              {users.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="ppu-empty-state"
                  >
                    No users found.
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

      </section>

      {/* ======================================================
          PAGINATION
         ====================================================== */}

      <div className="ppu-pagination">

        <p>
          Page {page} of {totalPages}
          {" "}
          ({total} total)
        </p>

        <nav
          aria-label="User pages"
          className="ppu-page-controls"
        >

          <Link
            href={pageUrl(
              Math.max(1, page - 1)
            )}
            aria-label="Previous page"
            aria-disabled={page === 1}
            className="ppu-page-button"
          >
            <ChevronLeft size={20} />
          </Link>

          <span
            className="ppu-page-button ppu-page-active"
            aria-current="page"
          >
            {page}
          </span>

          <Link
            href={pageUrl(
              Math.min(totalPages, page + 1)
            )}
            aria-label="Next page"
            aria-disabled={page === totalPages}
            className="ppu-page-button"
          >
            <ChevronRight size={20} />
          </Link>

        </nav>

      </div>

    </div>
  );
}