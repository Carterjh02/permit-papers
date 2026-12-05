import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import "./master-companies.css";

interface PageProps {
  searchParams: Promise<{
    q?: string;
    sort?: string;
    dir?: string;
    page?: string;
  }>;
}

const PAGE_SIZE = 20;
type CompanySort = "name" | "createdAt";

export default async function MasterCompaniesPage({ searchParams }: PageProps) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const params = await searchParams;
  const q = typeof params?.q === "string" ? params.q.trim() : "";
  const sort: CompanySort = params?.sort === "createdAt" ? "createdAt" : "name";
  const dir: Prisma.SortOrder = params?.dir === "desc" ? "desc" : "asc";
  const requestedPage = Number(params?.page ?? "1");
  const safePage = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;

  const where: Prisma.CompanyWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { companyCode: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};
  const orderBy: Prisma.CompanyOrderByWithRelationInput =
    sort === "createdAt" ? { createdAt: dir } : { name: dir };

  const total = await prisma.company.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(safePage, totalPages);
  const companies = await prisma.company.findMany({
    where,
    orderBy,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  function pageUrl(destination: number) {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    next.set("sort", sort);
    next.set("dir", dir);
    next.set("page", String(destination));
    return `/master/companies?${next.toString()}`;
  }

  const pageNumbers = Array.from(
    new Set([
      1,
      ...Array.from({ length: 5 }, (_, index) => page + index - 2)
        .filter((number) => number > 0 && number <= totalPages),
      totalPages,
    ])
  ).sort((a, b) => a - b);

  return (
    <div className="mc-page">
      <section className="master-hero mc-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Companies</p>
          <h1>Companies</h1>
          <p>Manage all companies on the platform.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
        <Link href="/master/companies/new" className="mc-primary mc-hero-action">
          <Plus size={20} /> New Company
        </Link>
      </section>

      <div className="mc-list-content">
        <form action="/master/companies" method="get" className="mc-filter-panel">
          <label className="mc-search-field" aria-label="Search companies">
            <Search size={21} aria-hidden="true" />
            <input name="q" type="search" defaultValue={q} placeholder="Search by name, code, or email..." />
          </label>
          <div className="mc-filter-divider" aria-hidden="true" />
          <label className="mc-filter-field">
            <span>Sort by</span>
            <select name="sort" defaultValue={sort}>
              <option value="name">Name</option>
              <option value="createdAt">Date Created</option>
            </select>
          </label>
          <label className="mc-filter-field">
            <span>Direction</span>
            <select name="dir" defaultValue={dir}>
              <option value="asc">Asc</option>
              <option value="desc">Desc</option>
            </select>
          </label>
          <button type="submit" className="mc-outline mc-apply">
            <SlidersHorizontal size={19} /> Apply
          </button>
        </form>

        <section className="mc-list-panel" aria-label="Companies table">
          <div className="mc-table-scroll">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Code</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((company) => (
                  <tr key={company.id}>
                    <td>
                      <Link href={`/master/companies/${company.id}/edit`} className="mc-company-name">
                        <span className="mc-company-icon"><Building2 size={18} /></span>
                        <strong>{company.name}</strong>
                      </Link>
                    </td>
                    <td>{company.companyCode}</td>
                    <td>{company.email || "—"}</td>
                    <td>{company.phone || "—"}</td>
                    <td>{company.createdAt.toLocaleDateString("en-US")}</td>
                    <td>
                      <div className="mc-row-actions">
                        <Link href={`/master/companies/${company.id}/edit`} className="mc-edit-link">
                          <Pencil size={16} /> Edit
                        </Link>
                        <Link
                          href={`/master/companies/${company.id}`}
                          className="mc-more-link"
                          aria-label={`View ${company.name} details`}
                          title="View company details"
                        >
                          <MoreHorizontal size={21} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
                {companies.length === 0 && (
                  <tr>
                    <td colSpan={6} className="mc-empty-table">No companies found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <footer className="mc-pagination">
            <span>
              Showing {total ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, total)} of <strong>{total}</strong> companies
            </span>
            <nav aria-label="Companies pagination" className="mc-pagination-controls">
              {page > 1 ? (
                <Link href={pageUrl(page - 1)} className="mc-page-button" aria-label="Previous page"><ChevronLeft size={20} /></Link>
              ) : (
                <span className="mc-page-button mc-page-button-disabled"><ChevronLeft size={20} /></span>
              )}
              {pageNumbers.map((number, index) => (
                <span key={number} className="mc-page-item">
                  {index > 0 && number - pageNumbers[index - 1] > 1 && <span className="mc-ellipsis">…</span>}
                  <Link
                    href={pageUrl(number)}
                    aria-current={number === page ? "page" : undefined}
                    className={`mc-page-button${number === page ? " mc-page-button-active" : ""}`}
                  >
                    {number}
                  </Link>
                </span>
              ))}
              {page < totalPages ? (
                <Link href={pageUrl(page + 1)} className="mc-page-button" aria-label="Next page"><ChevronRight size={20} /></Link>
              ) : (
                <span className="mc-page-button mc-page-button-disabled"><ChevronRight size={20} /></span>
              )}
            </nav>
          </footer>
        </section>
      </div>
    </div>
  );
}
