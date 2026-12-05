"use server";

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { redirect } from "next/navigation";

import JobsTable, {
  type JobTableRow,
  type JobsFilters,
  type JobsSortKey,
} from "./JobsTable";

type Role = "user" | "admin" | "master";

interface SessionUser {
  id: string;
  username: string;
  role: Role;
  companyId: string | null;
  activeCompanyId: string | null;
}

interface PageProps {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}

const SORT_KEYS: JobsSortKey[] = [
  "createdAt",
  "jobNumber",
  "crmNumber",
  "status",
  "customerName",
  "customerPhone",
  "customerAddress",
  "customerCity",
];

function value(input: string | string[] | undefined) {
  return typeof input === "string" ? input.trim() : "";
}

// ============================================================
// DASHBOARD PAGE
// ============================================================

export default async function DashboardPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;

  // ==========================================================
  // AUTHENTICATION
  // ==========================================================

  const session = await getServerSession(authOptions);
  const user = session?.user as SessionUser | undefined;

  if (!user) {
    redirect("/login");
  }

  // Preserve the existing company selection logic.

  const companyId =
    user.role === "master"
      ? user.activeCompanyId
      : user.companyId;

  if (!companyId) {
    return (
      <div className="pp-jobs-card p-8">
        No active company selected.
      </div>
    );
  }

  // ==========================================================
  // FILTERS
  // ==========================================================

  const q = value(params.q);
  const status = value(params.status);
  const customer = value(params.customer);

  const rangeInput = value(params.range);
  const range = ["7", "30", "90"].includes(rangeInput)
    ? rangeInput
    : "";

  const sortInput = value(params.sort) as JobsSortKey;

  const sort: JobsSortKey = SORT_KEYS.includes(sortInput)
    ? sortInput
    : "createdAt";

  const dir: "asc" | "desc" =
    value(params.dir) === "asc" ? "asc" : "desc";

  // Rows per page

  const rows = 20;

  // ==========================================================
  // BUILD PRISMA FILTER
  // ==========================================================

  const where: Prisma.JobWhereInput = {
    companyId,
  };

  if (status) {
    where.status = status;
  }

  if (customer) {
    where.customerName = customer;
  }

  // Optional date range filter

  if (range) {
    const since = new Date();

    since.setDate(
      since.getDate() - Number(range)
    );

    where.createdAt = {
      gte: since,
    };
  }

  // Search customer, address, phone, CRM, or local job number.

  if (q) {
    const jobNumber = /^\d+$/.test(q)
      ? Number(q)
      : NaN;

    where.OR = [
      {
        customerName: {
          contains: q,
          mode: "insensitive",
        },
      },
      {
        customerAddress: {
          contains: q,
          mode: "insensitive",
        },
      },
      {
        customerCity: {
          contains: q,
          mode: "insensitive",
        },
      },
      {
        customerPhone: {
          contains: q,
          mode: "insensitive",
        },
      },
      {
        crmNumber: {
          contains: q,
          mode: "insensitive",
        },
      },

      ...(Number.isSafeInteger(jobNumber)
        ? [{ jobNumber }]
        : []),
    ];
  }

  // ==========================================================
  // AVAILABLE CUSTOMER AND STATUS FILTER OPTIONS
  // ==========================================================

  const [
    total,
    customerRecords,
    statusRecords,
  ] = await Promise.all([
    prisma.job.count({
      where,
    }),

    prisma.job.findMany({
      where: {
        companyId,
        customerName: {
          not: null,
        },
      },
      select: {
        customerName: true,
      },
      distinct: ["customerName"],
      orderBy: {
        customerName: "asc",
      },
    }),

    prisma.job.findMany({
      where: {
        companyId,
        status: {
          not: null,
        },
      },
      select: {
        status: true,
      },
      distinct: ["status"],
      orderBy: {
        status: "asc",
      },
    }),
  ]);

  // ==========================================================
  // PAGINATION
  // ==========================================================

  const totalPages = Math.max(
    1,
    Math.ceil(total / rows)
  );

  const requestedPage =
    Number.parseInt(value(params.page), 10) || 1;

  const page = Math.max(
    1,
    Math.min(requestedPage, totalPages)
  );

  // ==========================================================
  // GET JOBS
  // ==========================================================

  const jobs = await prisma.job.findMany({
    where,

    orderBy: [
      {
        [sort]: dir,
      } as Prisma.JobOrderByWithRelationInput,
      {
        id: "desc",
      },
    ],

    skip: (page - 1) * rows,
    take: rows,
  });

  // ==========================================================
  // PREPARE TABLE DATA
  // ==========================================================

  const tableRows: JobTableRow[] = jobs.map((job) => ({
    id: job.id,
    jobNumber: job.jobNumber,
    crmNumber: job.crmNumber,
    status: job.status,
    customerName: job.customerName,
    customerPhone: job.customerPhone,

    address: [
      job.customerAddress,
      job.customerCity,
      job.customerState,
      job.customerZip,
    ]
      .filter(Boolean)
      .join(", "),

    created: job.createdAt.toLocaleDateString(
      "en-US",
      {
        timeZone: "UTC",
      }
    ),
  }));

  const filters: JobsFilters = {
    q,
    status,
    customer,
    range,
    sort,
    dir,
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div
      id="welcome-1"
      className="pp-jobs-page"
    >

      {/* HERO */}

      <section
        className="pp-jobs-hero"
        aria-label="Jobs dashboard"
      >

        <div
          className="pp-jobs-hero-photo"
          aria-hidden="true"
        />

        <div
          className="pp-jobs-hero-wave"
          aria-hidden="true"
        />

        <div className="relative z-10">

          <p className="pp-eyebrow">
            Dashboard
          </p>

          <h1>
            Jobs
          </h1>

          <p>
            Manage jobs, track status, and keep your
            permit projects organized.
          </p>

          <span
            className="pp-title-underline"
            aria-hidden="true"
          />

        </div>

      </section>

      {/* JOBS TABLE */}

      <JobsTable
        jobs={tableRows}
        filters={filters}

        customers={customerRecords
          .map((entry) => entry.customerName)
          .filter(
            (name): name is string => !!name
          )}

        statuses={statusRecords
          .map((entry) => entry.status)
          .filter(
            (entry): entry is string => !!entry
          )}

        page={page}
        pageSize={rows}
        total={total}
        totalPages={totalPages}

        preferenceKey={`${user.id}:${companyId}`}
      />

    </div>
  );
}