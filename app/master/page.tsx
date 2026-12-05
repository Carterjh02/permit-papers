import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import {
  ArrowRight,
  ArrowUp,
  BriefcaseBusiness,
  Building2,
  Cloud,
  Database,
  Download,
  FileText,
  Layers,
  Link2,
  Settings,
  TrendingUp,
  UsersRound,
  Zap,
  Laptop,
} from "lucide-react";

type ActivityKind = "job" | "user" | "company" | "document";
type ActivityItem = {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  createdAt: Date;
};

function relativeTime(value: Date, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - value.getTime()) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return value.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function ActivityIcon({ kind }: { kind: ActivityKind }) {
  switch (kind) {
    case "job": return <BriefcaseBusiness size={21} />;
    case "user": return <UsersRound size={21} />;
    case "company": return <Building2 size={21} />;
    case "document": return <FileText size={21} />;
  }
}

function MasterMetric({
  label,
  value,
  recent,
  icon: Icon,
}: {
  label: string;
  value: number;
  recent: number;
  icon: typeof Building2;
}) {
  return (
    <article className="master-metric-card">
      <span className="master-metric-icon"><Icon size={30} /></span>
      <div className="master-metric-body">
        <h2>{label}</h2>
        <strong>{value.toLocaleString("en-US")}</strong>
      </div>
      <span className="master-metric-change" title="Created in the last 30 days">
        <ArrowUp size={15} /> +{recent.toLocaleString("en-US")}
      </span>
    </article>
  );
}

function DocumentActivityChart({ daily, start, days }: {
  daily: number[];
  start: Date;
  days: number;
}) {
  const left = 45;
  const right = 700;
  const top = 22;
  const bottom = 208;
  const maximum = Math.max(4, ...daily);
  const gridMax = Math.max(4, Math.ceil(maximum / 4) * 4);
  const toX = (index: number) => left + (index / Math.max(1, daily.length - 1)) * (right - left);
  const toY = (count: number) => bottom - (count / gridMax) * (bottom - top);
  const points = daily.map((count, index) => ({ x: toX(index), y: toY(count), count }));
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");
  const area = `${line} L ${right} ${bottom} L ${left} ${bottom} Z`;
  const numberOfLabels = days <= 7 ? days : 6;
  const dateLabels = Array.from({ length: numberOfLabels }, (_, i) => {
    const index = Math.round((i / Math.max(1, numberOfLabels - 1)) * (days - 1));
    const date = new Date(start.getTime() + index * 86_400_000);
    return { x: toX(index), label: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) };
  });
  const total = daily.reduce((sum, count) => sum + count, 0);

  return (
    <div className="master-chart-wrapper">
      <p className="master-chart-summary">
        <strong>{total.toLocaleString("en-US")}</strong> documents attached in this period
      </p>
      <svg
        className="master-activity-chart"
        viewBox="0 0 740 260"
        role="img"
        aria-label={`Daily document attachments over the last ${days} days, total ${total}`}
      >
        <defs>
          <linearGradient id="master-document-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#399cff" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#399cff" stopOpacity="0.025" />
          </linearGradient>
        </defs>
        {Array.from({ length: 5 }, (_, i) => {
          const value = (gridMax / 4) * i;
          const y = toY(value);
          return (
            <g key={i}>
              <line x1={left} x2={right} y1={y} y2={y} stroke="#dce7f6" strokeWidth="1" />
              <text x="35" y={y + 5} textAnchor="end" className="master-chart-tick">{value}</text>
            </g>
          );
        })}
        <path d={area} fill="url(#master-document-fill)" />
        <path d={line} fill="none" stroke="#0875f6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.filter((_, index) => index % Math.max(1, Math.ceil(days / 13)) === 0 || index === points.length - 1).map((point, index) => (
          <circle key={index} cx={point.x} cy={point.y} r="4" fill="#0875f6" stroke="white" strokeWidth="2" />
        ))}
        {dateLabels.map(({ x, label }, index) => (
          <text key={index} x={x} y="237" textAnchor="middle" className="master-chart-tick master-chart-date">{label}</text>
        ))}
      </svg>
      {total === 0 && (
        <p className="master-chart-empty">No documents have been added in this period.</p>
      )}
    </div>
  );
}

export default async function MasterHome({
  searchParams,
}: {
  searchParams?: Promise<{ range?: string | string[] }>;
}) {
  // Preserve the original master-only authorization check.
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const params = await searchParams;
  const rawRange = Array.isArray(params?.range) ? params.range[0] : params?.range;
  const days = rawRange === "7" ? 7 : rawRange === "90" ? 90 : 30;
  const now = new Date();
  const last30Days = new Date(now.getTime() - 30 * 86_400_000);
  const periodStart = new Date(now);
  periodStart.setUTCHours(0, 0, 0, 0);
  periodStart.setUTCDate(periodStart.getUTCDate() - (days - 1));

  const [
    companiesCount,
    usersCount,
    jobsCount,
    documentsCount,
    newCompanies,
    newUsers,
    newJobs,
    newDocuments,
    documentsForChart,
    recentCompanies,
    recentUsers,
    recentJobs,
    recentDocuments,
  ] = await Promise.all([
    prisma.company.count(),
    prisma.user.count(),
    prisma.job.count(),
    prisma.jobDocument.count(),
    prisma.company.count({ where: { createdAt: { gte: last30Days } } }),
    prisma.user.count({ where: { createdAt: { gte: last30Days } } }),
    prisma.job.count({ where: { createdAt: { gte: last30Days } } }),
    prisma.jobDocument.count({ where: { createdAt: { gte: last30Days } } }),
    prisma.jobDocument.findMany({
      where: { createdAt: { gte: periodStart } },
      select: { createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.company.findMany({
      select: { id: true, name: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.user.findMany({
      select: { id: true, username: true, email: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.job.findMany({
      select: { id: true, jobNumber: true, companyId: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.jobDocument.findMany({
      select: { id: true, templateName: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ]);

  const jobCompanyIds = Array.from(new Set(recentJobs.map((job) => job.companyId).filter((id): id is string => !!id)));
  const jobCompanies = jobCompanyIds.length
    ? await prisma.company.findMany({
        where: { id: { in: jobCompanyIds } },
        select: { id: true, name: true },
      })
    : [];
  const companyNames = new Map(jobCompanies.map((company) => [company.id, company.name]));

  const activities: ActivityItem[] = [
    ...recentJobs.map((job) => ({
      id: `job-${job.id}`,
      kind: "job" as const,
      title: `Job ${job.jobNumber} created`,
      detail: job.companyId ? companyNames.get(job.companyId) ?? "Company job" : "Company job",
      createdAt: job.createdAt,
    })),
    ...recentUsers.map((user) => ({
      id: `user-${user.id}`,
      kind: "user" as const,
      title: "User added",
      detail: user.username,
      createdAt: user.createdAt,
    })),
    ...recentCompanies.map((company) => ({
      id: `company-${company.id}`,
      kind: "company" as const,
      title: "Company created",
      detail: company.name,
      createdAt: company.createdAt,
    })),
    ...recentDocuments.map((document) => ({
      id: `document-${document.id}`,
      kind: "document" as const,
      title: "Document attached",
      detail: document.templateName,
      createdAt: document.createdAt,
    })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 4);

  const daily = Array.from({ length: days }, () => 0);
  for (const document of documentsForChart) {
    const day = new Date(document.createdAt);
    day.setUTCHours(0, 0, 0, 0);
    const index = Math.round((day.getTime() - periodStart.getTime()) / 86_400_000);
    if (index >= 0 && index < daily.length) daily[index] += 1;
  }

  return (
    <div className="master-dashboard">
      <section className="master-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Master Portal</p>
          <h1>Master Dashboard</h1>
          <p>Platform overview, activity, and quick access to administrative tools.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
      </section>

      <div className="master-dashboard-content">
        <section className="master-metrics" aria-label="Platform totals">
          <MasterMetric label="Companies" value={companiesCount} recent={newCompanies} icon={Building2} />
          <MasterMetric label="Users" value={usersCount} recent={newUsers} icon={UsersRound} />
          <MasterMetric label="Jobs" value={jobsCount} recent={newJobs} icon={BriefcaseBusiness} />
          <MasterMetric label="Documents" value={documentsCount} recent={newDocuments} icon={FileText} />
        </section>

        <section className="master-dashboard-grid">
          <article className="master-panel">
            <header className="master-panel-header">
              <span className="master-panel-icon"><TrendingUp size={25} /></span>
              <div className="master-panel-heading">
                <h2>Document Activity</h2>
                <p>Documents attached across all companies.</p>
              </div>
              <form className="master-range-control" action="/master" method="get">
                <label className="sr-only" htmlFor="master-range">Activity range</label>
                <select id="master-range" name="range" defaultValue={String(days)}>
                  <option value="7">Last 7 Days</option>
                  <option value="30">Last 30 Days</option>
                  <option value="90">Last 90 Days</option>
                </select>
                <button type="submit">View</button>
              </form>
            </header>
            <DocumentActivityChart daily={daily} start={periodStart} days={days} />
          </article>

          <article className="master-panel">
            <header className="master-panel-header">
              <span className="master-panel-icon"><Zap size={25} /></span>
              <div className="master-panel-heading">
                <h2>Recent Activity</h2>
                <p>Latest records created across the platform.</p>
              </div>
              <span className="master-panel-note">Latest 4</span>
            </header>
            <div className="master-activity-list">
              {activities.length ? activities.map((event) => (
                <div className="master-activity-row" key={event.id}>
                  <span className="master-activity-icon"><ActivityIcon kind={event.kind} /></span>
                  <div className="master-activity-text">
                    <strong>{event.title}</strong>
                    <span>{event.detail}</span>
                  </div>
                  <time dateTime={event.createdAt.toISOString()}>{relativeTime(event.createdAt, now)}</time>
                </div>
              )) : <p className="master-empty-activity">No recent activity to display.</p>}
            </div>
          </article>

          <article className="master-panel master-bottom-panel">
            <header className="master-panel-header">
              <span className="master-panel-icon"><Layers size={25} /></span>
              <div className="master-panel-heading">
                <h2>Quick Actions</h2>
                <p>Common administrative tasks.</p>
              </div>
            </header>
            <div className="master-quick-actions">
              <Link href="/master/companies"><Building2 size={25} /><span>Manage Companies</span><ArrowRight size={20} /></Link>
              <Link href="/master/users"><UsersRound size={25} /><span>Manage Users</span><ArrowRight size={20} /></Link>
              <Link href="/master/templates"><FileText size={25} /><span>Manage Templates</span><ArrowRight size={20} /></Link>
              <Link href="/master/settings"><Settings size={25} /><span>Platform Settings</span><ArrowRight size={20} /></Link>
            </div>
          </article>

          <article className="master-panel master-bottom-panel">
            <header className="master-panel-header">
              <span className="master-panel-icon"><Link2 size={25} /></span>
              <div className="master-panel-heading">
                <h2>External Tools</h2>
                <p>Access related tools and services.</p>
              </div>
            </header>
            <div className="master-external-tools">
              <div className="master-external-tool master-external-feature">
                <Laptop size={26} />
                <div><strong>PDF Field Mapper</strong><span>Desktop application download not yet linked</span></div>
                <button disabled aria-label="PDF Field Mapper download not yet available" title="Download link not configured"><Download size={20} /></button>
              </div>
              <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" className="master-external-tool">
                <Database size={26} />
                <div><strong>Supabase</strong><span>Database and authentication</span></div>
                <ArrowRight size={20} />
              </a>
              <a href="https://railway.app/dashboard" target="_blank" rel="noopener noreferrer" className="master-external-tool">
                <Cloud size={26} />
                <div><strong>Railway</strong><span>Application hosting and deployment</span></div>
                <ArrowRight size={20} />
              </a>
            </div>
          </article>
        </section>
      </div>
    </div>
  );
}
