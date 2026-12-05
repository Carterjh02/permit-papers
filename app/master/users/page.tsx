import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  UsersRound,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import "./master-users.css";

interface PageProps {
  searchParams: Promise<{
    q?: string;
    sort?: string;
    dir?: string;
    page?: string;
  }>;
}

const PAGE_SIZE = 20;
const allowedSorts = ["username", "company", "createdAt"] as const;
type UserSort = (typeof allowedSorts)[number];

function initials(username: string) {
  return username
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((piece) => piece[0]?.toUpperCase())
    .join("") || "U";
}

export default async function MasterUsersPage({ searchParams }: PageProps) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const params = await searchParams;
  const q = typeof params?.q === "string" ? params.q.trim() : "";
  const sort: UserSort = allowedSorts.includes(params?.sort as UserSort)
    ? (params.sort as UserSort)
    : "createdAt";
  const dir: Prisma.SortOrder = params?.dir === "asc" ? "asc" : "desc";
  const parsedPage = Number(params?.page || 1);
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const where: Prisma.UserWhereInput = q
    ? {
        OR: [
          { username: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { company: { name: { contains: q, mode: "insensitive" } } },
        ],
      }
    : {};

  const orderBy: Prisma.UserOrderByWithRelationInput =
    sort === "company"
      ? { company: { name: dir } }
      : sort === "username"
        ? { username: dir }
        : { createdAt: dir };

  const total = await prisma.user.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const users = await prisma.user.findMany({
    where,
    include: { company: true },
    orderBy,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  function pageLink(number: number) {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    next.set("sort", sort);
    next.set("dir", dir);
    next.set("page", String(number));
    return `/master/users?${next.toString()}`;
  }

  const visiblePages = Array.from(new Set([
    1,
    ...Array.from({ length: 5 }, (_, index) => page + index - 2)
      .filter((number) => number >= 1 && number <= totalPages),
    totalPages,
  ])).sort((a, b) => a - b);

  return (
    <div className="mu-page">
      <section className="master-hero mu-page-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Users</p>
          <h1>Users</h1>
          <p>Manage platform accounts, roles, and company access.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
        <Link href="/master/users/new" className="mu-primary mu-hero-action">
          <Plus size={21} aria-hidden="true" /> New User
        </Link>
      </section>

      <div className="mu-content">
        <form method="get" action="/master/users" className="mu-filters">
          <div className="mu-search-field">
            <label className="sr-only" htmlFor="master-users-search">Search users</label>
            <Search size={21} aria-hidden="true" />
            <input
              id="master-users-search"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Search username, email, or company..."
            />
          </div>
          <span className="mu-filter-divider" aria-hidden="true" />
          <div className="mu-filter-group">
            <label htmlFor="master-users-sort">Sort by</label>
            <select id="master-users-sort" name="sort" defaultValue={sort}>
              <option value="username">Username</option>
              <option value="company">Company</option>
              <option value="createdAt">Created</option>
            </select>
          </div>
          <div className="mu-filter-group mu-direction">
            <label htmlFor="master-users-dir">Direction</label>
            <select id="master-users-dir" name="dir" defaultValue={dir}>
              <option value="asc">Asc</option>
              <option value="desc">Desc</option>
            </select>
          </div>
          <button type="submit" className="mu-outline mu-apply">
            <SlidersHorizontal size={19} aria-hidden="true" /> Apply
          </button>
        </form>

        <section className="mu-list-panel" aria-label="Platform users">
          <div className="mu-table-scroll">
            <table className="mu-table">
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Role</th>
                  <th scope="col">Company</th>
                  <th scope="col">Email</th>
                  <th scope="col">Created</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <span className="mu-user-cell">
                        <span className="mu-avatar" aria-hidden="true">
                          {initials(user.username)}
                        </span>
                        <strong>{user.username}</strong>
                      </span>
                    </td>
                    <td>
                      <span className={`mu-role-pill mu-role-${user.role === "master" || user.role === "admin" ? user.role : "user"}`}>
                        {user.role}
                      </span>
                    </td>
                    <td>{user.company?.name ?? "No company"}</td>
                    <td>{user.email || "—"}</td>
                    <td>{user.createdAt.toLocaleDateString("en-US")}</td>
                    <td>
                      <Link href={`/master/users/${user.id}/edit`} className="mu-edit-link">
                        <Pencil size={17} aria-hidden="true" /> Edit
                      </Link>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="mu-no-results">
                      <UsersRound size={27} aria-hidden="true" />
                      No users match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="mu-pagination">
          <p>
            {total === 0
              ? "Showing 0 users"
              : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total} users`}
          </p>
          <nav aria-label="User list pages" className="mu-page-buttons">
            {page > 1 ? (
              <Link href={pageLink(page - 1)} aria-label="Previous page" className="mu-page-button">
                <ChevronLeft size={19} />
              </Link>
            ) : (
              <span aria-disabled="true" className="mu-page-button mu-page-button-disabled"><ChevronLeft size={19} /></span>
            )}
            {visiblePages.map((number, index) => (
              <span key={number} className="mu-page-chunk">
                {index > 0 && number - visiblePages[index - 1] > 1 && (
                  <span className="mu-page-ellipsis">…</span>
                )}
                <Link
                  href={pageLink(number)}
                  aria-current={number === page ? "page" : undefined}
                  className={`mu-page-button${number === page ? " mu-page-button-active" : ""}`}
                >
                  {number}
                </Link>
              </span>
            ))}
            {page < totalPages ? (
              <Link href={pageLink(page + 1)} aria-label="Next page" className="mu-page-button">
                <ChevronRight size={19} />
              </Link>
            ) : (
              <span aria-disabled="true" className="mu-page-button mu-page-button-disabled"><ChevronRight size={19} /></span>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
