"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  Filter,
  Phone,
  Plus,
  Search,
  Settings2,
} from "lucide-react";

import JobActions from "./JobActions";

// ============================================================
// TYPES
// ============================================================

export type JobsSortKey =
  | "createdAt"
  | "jobNumber"
  | "crmNumber"
  | "status"
  | "customerName"
  | "customerPhone"
  | "customerAddress"
  | "customerCity";

export type JobsFilters = {
  q: string;
  status: string;
  customer: string;
  range: string;
  sort: JobsSortKey;
  dir: "asc" | "desc";
};

export type JobTableRow = {
  id: string;
  jobNumber: number;
  crmNumber: string | null;
  status: string | null;
  customerName: string | null;
  customerPhone: string | null;
  address: string;
  created: string;
};

type Column =
  | "local"
  | "crm"
  | "status"
  | "customer"
  | "phone"
  | "address"
  | "created";

type View =
  | "standard"
  | "prospect"
  | "custom";

type Props = {
  jobs: JobTableRow[];
  filters: JobsFilters;
  customers: string[];
  statuses: string[];

  page: number;
  pageSize: number;
  total: number;
  totalPages: number;

  preferenceKey: string;
  canDelete: boolean;
};

// ============================================================
// COLUMN CONFIGURATION
// ============================================================

const ALL_COLUMNS: {
  key: Column;
  title: string;
  sort: JobsSortKey;
}[] = [
  {
    key: "local",
    title: "Local #",
    sort: "jobNumber",
  },
  {
    key: "crm",
    title: "CRM #",
    sort: "crmNumber",
  },
  {
    key: "status",
    title: "Status",
    sort: "status",
  },
  {
    key: "customer",
    title: "Customer",
    sort: "customerName",
  },
  {
    key: "phone",
    title: "Phone",
    sort: "customerPhone",
  },
  {
    key: "address",
    title: "Address",
    sort: "customerAddress",
  },
  {
    key: "created",
    title: "Created",
    sort: "createdAt",
  },
];

const STANDARD: Column[] =
  ALL_COLUMNS.map((column) => column.key);

const PROSPECT: Column[] = [
  "crm",
  "status",
  "customer",
  "phone",
  "address",
  "created",
];

// ============================================================
// STATUS DISPLAY
// ============================================================

function statusInfo(value: string | null) {
  const normalized = (value ?? "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const labels: Record<
    string,
    {
      label: string;
      tone: string;
    }
  > = {
    new: {
      label: "New Job",
      tone: "blue",
    },
    open: {
      label: "Open",
      tone: "green",
    },
    active: {
      label: "Active",
      tone: "green",
    },
    in_progress: {
      label: "In Progress",
      tone: "blue",
    },
    pending: {
      label: "Pending",
      tone: "amber",
    },
    on_hold: {
      label: "On Hold",
      tone: "slate",
    },
    prospect: {
      label: "Prospect",
      tone: "purple",
    },
    completed: {
      label: "Completed",
      tone: "green",
    },
    closed: {
      label: "Closed",
      tone: "slate",
    },
    cancelled: {
      label: "Cancelled",
      tone: "red",
    },
  };

  return labels[normalized] ?? {
    label: value || "Not Set",
    tone: "slate",
  };
}

// ============================================================
// JOBS TABLE COMPONENT
// ============================================================

export default function JobsTable({
  jobs,
  filters,
  customers,
  statuses,
  page,
  pageSize,
  total,
  totalPages,
  preferenceKey,
  canDelete,
}: Props) {
  const router = useRouter();

  // ==========================================================
  // COLUMN VIEW STATE
  // ==========================================================

  const [view, setView] =
    useState<View>("standard");

  const [customColumns, setCustomColumns] =
    useState<Column[]>(STANDARD);

  const [showCustomize, setShowCustomize] =
    useState(false);

  const storageKey =
    `permitpapers:job-columns:${preferenceKey}`;

  // Restore browser-local display preferences.
  // This does not change the database.

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(storageKey);

        if (!raw) return;

        const saved = JSON.parse(raw) as {
          view?: View;
          columns?: string[];
        };

        const clean = STANDARD.filter(
          (key) => saved.columns?.includes(key)
        );

        if (clean.length) {
          setCustomColumns(clean);
        }

        if (
          ["standard", "prospect", "custom"].includes(
            saved.view ?? ""
          )
        ) {
          setView(saved.view as View);
        }
      } catch {
        // Storage is optional.
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [storageKey]);

  // Save view selection.

  function saveView(
    nextView: View,
    nextColumns = customColumns
  ) {
    setView(nextView);
    setCustomColumns(nextColumns);

    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          view: nextView,
          columns: nextColumns,
        })
      );
    } catch {
      // Continue without storage.
    }
  }

  const shown =
    view === "standard"
      ? STANDARD
      : view === "prospect"
      ? PROSPECT
      : customColumns;

  const visibleColumns = ALL_COLUMNS.filter(
    (column) => shown.includes(column.key)
  );

  // ==========================================================
  // URL / PAGINATION HELPERS
  // ==========================================================

  function url(
    changes: Record<string, string | number> = {}
  ) {
    const params = new URLSearchParams({
        q: filters.q,
        status: filters.status,
        customer: filters.customer,
        range: filters.range,
        sort: filters.sort,
        dir: filters.dir,
        page: String(page),
      });

    for (const [key, item] of Object.entries(changes)) {
      params.set(key, String(item));
    }

    for (const [key, item] of Array.from(
      params.entries()
    )) {
      if (!item) {
        params.delete(key);
      }
    }

    return `/dashboard?${params.toString()}`;
  }

  function sortableHref(sort: JobsSortKey) {
    const nextDir =
      filters.sort === sort && filters.dir === "asc"
        ? "desc"
        : "asc";

    return url({
      sort,
      dir: nextDir,
      page: 1,
    });
  }

  function handleJump(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const input =
      event.currentTarget.elements.namedItem(
        "jump"
      ) as HTMLInputElement | null;

    const requested = Number(input?.value);

    if (!Number.isFinite(requested)) {
      return;
    }

    router.push(
      url({
        page: Math.max(
          1,
          Math.min(
            totalPages,
            Math.floor(requested)
          )
        ),
      })
    );
  }

  const start =
    total === 0
      ? 0
      : (page - 1) * pageSize + 1;

  const end = Math.min(
    total,
    page * pageSize
  );

  const firstPageInWindow = Math.max(
    1,
    Math.min(
      page - 2,
      totalPages - 4
    )
  );

  const pageNumbers = Array.from(
    {
      length: Math.min(5, totalPages),
    },
    (_, index) => firstPageInWindow + index
  );

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="pp-jobs-content">

      {/* ======================================================
          SEARCH AND FILTERS
         ====================================================== */}

      <form
        key={`${filters.q}|${filters.status}|${filters.customer}|${filters.range}`}
        method="get"
        action="/dashboard"
        className="pp-filters-card"
      >

        {/* SEARCH */}

        <div className="pp-filter-search">

          <Search
            size={20}
            aria-hidden="true"
          />

          <input
            name="q"
            defaultValue={filters.q}
            aria-label="Search jobs"
            placeholder="Search jobs, customers, address, or CRM #..."
          />

        </div>

        {/* STATUS */}

        <label className="pp-filter-field">

          <span>Status</span>

          <select
            name="status"
            defaultValue={filters.status}
          >

            <option value="">
              All Statuses
            </option>

            {Array.from(
              new Set(["new", ...statuses])
            ).map((s) => (
              <option
                key={s}
                value={s}
              >
                {statusInfo(s).label}
              </option>
            ))}

          </select>

        </label>

        {/* CUSTOMER */}

        <label className="pp-filter-field">

          <span>Customer</span>

          <select
            name="customer"
            defaultValue={filters.customer}
          >

            <option value="">
              All Customers
            </option>

            {customers.map((customer) => (
              <option
                key={customer}
                value={customer}
              >
                {customer}
              </option>
            ))}

          </select>

        </label>

        {/* DATE RANGE */}

        <label className="pp-filter-field">

          <span>Date Range</span>

          <select
            name="range"
            defaultValue={filters.range}
          >
            <option value="">
              All Dates
            </option>

            <option value="7">
              Last 7 Days
            </option>

            <option value="30">
              Last 30 Days
            </option>

            <option value="90">
              Last 90 Days
            </option>
          </select>

        </label>

        {/* PRESERVE SORT SETTINGS */}

        <input
          type="hidden"
          name="sort"
          value={filters.sort}
        />

        <input
          type="hidden"
          name="dir"
          value={filters.dir}
        />

        <input
          type="hidden"
          name="page"
          value="1"
        />

        {/* FILTER ACTIONS */}

        <button
          type="submit"
          className="pp-button-primary pp-filter-submit"
        >
          <Filter size={17} />
          Apply Filters
        </button>

        <Link
          href="/dashboard"
          className="pp-button-outline pp-filter-clear"
        >
          Clear
        </Link>

      </form>

      {/* ======================================================
          TABLE TOOLBAR
         ====================================================== */}

      <div className="pp-jobs-actions-bar">

        {/* ADD JOB */}

        <Link
          href="/dashboard/jobs/new"
          className="pp-button-primary pp-add-job"
        >
          <Plus size={21} />
          Add Job
        </Link>

        {/* COLUMN CONTROLS */}

        <div className="pp-view-tools">

          <span className="pp-view-caption">
            View Columns:
          </span>

          <div className="pp-customize-wrap">

            <button
              type="button"
              aria-expanded={showCustomize}
              onClick={() =>
                setShowCustomize(!showCustomize)
              }
              className="pp-button-outline pp-customize-button"
            >
              <Settings2 size={18} />
              Customize
            </button>

            {showCustomize && (
              <div
                role="group"
                aria-label="Visible columns"
                className="pp-column-popover"
              >

                <strong>
                  Visible Columns
                </strong>

                <p>
                  Choose which information appears
                  in the table.
                </p>

                {ALL_COLUMNS.map((column) => (
                  <label key={column.key}>

                    <input
                      type="checkbox"
                      checked={shown.includes(
                        column.key
                      )}
                      onChange={() => {
                        const current =
                          view === "standard"
                            ? STANDARD
                            : view === "prospect"
                            ? PROSPECT
                            : customColumns;

                        const next =
                          current.includes(column.key)
                            ? current.filter(
                                (c) => c !== column.key
                              )
                            : STANDARD.filter(
                                (c) =>
                                  c === column.key ||
                                  current.includes(c)
                              );

                        if (next.length) {
                          saveView("custom", next);
                        }
                      }}
                    />

                    {column.title}

                  </label>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    saveView(
                      "standard",
                      STANDARD
                    )
                  }
                >
                  Reset to Standard
                </button>

              </div>
            )}

          </div>

          {/* VIEW PRESETS */}

          <div
            role="radiogroup"
            aria-label="Table view"
            className="pp-view-selector"
          >

            {(
              [
                ["standard", "Standard View"],
                ["prospect", "Prospect View"],
                ["custom", "Custom View"],
              ] as const
            ).map(([id, label]) => (

              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={view === id}
                onClick={() => saveView(id)}
                className={
                  view === id
                    ? "pp-view-choice pp-view-choice-active"
                    : "pp-view-choice"
                }
              >

                <span
                  aria-hidden="true"
                  className="pp-radio-dot"
                />

                {label}

              </button>
            ))}

          </div>

        </div>

      </div>

      {/* ======================================================
          JOBS TABLE
         ====================================================== */}

      <section
        className="pp-jobs-table-card"
        aria-label="Jobs table"
      >

        <div className="pp-jobs-table-scroll">

          <table className="pp-jobs-table">

            {/* TABLE HEADER */}

            <thead>
              <tr>

                {visibleColumns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                  >

                    <Link
                      href={sortableHref(column.sort)}
                      className="pp-table-sort"
                    >

                      {column.title}

                      <ChevronsUpDown
                        size={15}
                        aria-hidden="true"
                      />

                    </Link>

                  </th>
                ))}

                <th scope="col">
                  Actions
                </th>

              </tr>
            </thead>

            {/* TABLE BODY */}

            <tbody>

              {jobs.map((job) => (

                <tr key={job.id}>

                  {visibleColumns.map((column) => {

                    let cell: React.ReactNode;

                    switch (column.key) {

                      case "local":

                        cell = (
                          <Link
                            href={`/dashboard/jobs/${job.id}`}
                            className="pp-local-job-link"
                          >
                            {job.jobNumber}
                          </Link>
                        );

                        break;

                      case "crm":

                        cell = job.crmNumber || "—";
                        break;

                      case "status": {

                        const info = statusInfo(
                          job.status
                        );

                        cell = (
                          <span
                            className={`pp-status pp-status-${info.tone}`}
                          >

                            <span className="pp-status-dot" />

                            {info.label}

                          </span>
                        );

                        break;
                      }

                      case "customer":

                        cell = (
                          <span className="pp-customer-cell">
                            {job.customerName || "—"}
                          </span>
                        );

                        break;

                      case "phone":

                        cell = job.customerPhone ? (

                          <a
                            className="pp-phone-link"
                            href={`tel:${job.customerPhone.replace(
                              /[^\d+]/g,
                              ""
                            )}`}
                          >

                            <Phone size={15} />

                            {job.customerPhone}

                          </a>

                        ) : "—";

                        break;

                      case "address":

                        cell = (
                          <span className="pp-address-cell">
                            {job.address || "—"}
                          </span>
                        );

                        break;

                      case "created":

                        cell = job.created;
                        break;
                    }

                    return (
                      <td key={column.key}>
                        {cell}
                      </td>
                    );

                  })}

                  {/* ACTIONS */}

                  <td className="pp-actions-cell">

                    <JobActions
                      jobId={job.id}
                      jobNumber={job.jobNumber}
                      canDelete={canDelete}
                    />

                  </td>

                </tr>
              ))}

              {/* EMPTY STATE */}

              {jobs.length === 0 && (
                <tr>

                  <td
                    colSpan={
                      visibleColumns.length + 1
                    }
                    className="pp-empty-jobs"
                  >
                    No jobs match these filters.
                  </td>

                </tr>
              )}

            </tbody>

          </table>

        </div>

        {/* ====================================================
            PAGINATION
           ==================================================== */}

        <div className="pp-jobs-pagination">

          {/* RECORD COUNT */}

          <span>
            Showing <strong>{start}–{end}</strong>
            {" "}of <strong>{total}</strong> jobs
          </span>

          {/* PAGE NAVIGATION */}

          <nav
            aria-label="Job pages"
            className="pp-page-buttons"
          >

            <Link
              className="pp-page-button"
              aria-label="First page"
              aria-disabled={page === 1}
              href={url({ page: 1 })}
            >
              <ChevronsLeft size={16} />
            </Link>

            <Link
              className="pp-page-button"
              aria-label="Previous page"
              aria-disabled={page === 1}
              href={url({
                page: Math.max(1, page - 1),
              })}
            >
              <ChevronLeft size={16} />
            </Link>

            {/* FIRST PAGE WHEN OUTSIDE WINDOW */}

            {firstPageInWindow > 1 && (
              <>

                <Link
                  className="pp-page-button"
                  href={url({ page: 1 })}
                >
                  1
                </Link>

                <span className="pp-page-ellipsis">
                  …
                </span>

              </>
            )}

            {/* VISIBLE PAGE NUMBERS */}

            {pageNumbers.map((n) => (

              <Link
                key={n}
                className={`pp-page-button ${
                  n === page ? "pp-page-active" : ""
                }`}
                href={url({ page: n })}
                aria-current={
                  n === page ? "page" : undefined
                }
              >
                {n}
              </Link>

            ))}

            {/* LAST PAGE WHEN OUTSIDE WINDOW */}

            {pageNumbers[
              pageNumbers.length - 1
            ] < totalPages && (
              <>

                <span className="pp-page-ellipsis">
                  …
                </span>

                <Link
                  className="pp-page-button"
                  href={url({
                    page: totalPages,
                  })}
                >
                  {totalPages}
                </Link>

              </>
            )}

            {/* NEXT PAGE */}

            <Link
              className="pp-page-button"
              aria-label="Next page"
              aria-disabled={
                page === totalPages
              }
              href={url({
                page: Math.min(
                  totalPages,
                  page + 1
                ),
              })}
            >
              <ChevronRight size={16} />
            </Link>

            {/* LAST PAGE */}

            <Link
              className="pp-page-button"
              aria-label="Last page"
              aria-disabled={
                page === totalPages
              }
              href={url({
                page: totalPages,
              })}
            >
              <ChevronsRight size={16} />
            </Link>

          </nav>

          {/* JUMP TO PAGE */}

          <form
            className="pp-jump-form"
            onSubmit={handleJump}
          >

            <label htmlFor="pp-jump-input">
              Jump to page:
            </label>

            <input
              id="pp-jump-input"
              key={page}
              name="jump"
              type="number"
              min={1}
              max={totalPages}
              defaultValue={page}
            />

            <button
              type="submit"
              className="pp-button-outline"
            >
              Go
            </button>

          </form>

        </div>

      </section>

    </div>
  );
}