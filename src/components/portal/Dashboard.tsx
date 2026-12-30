"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { api, fmtDate, fmtUsd } from "./api";
import { DailyChart, Legend, MonthlyChart, SERIES } from "./Charts";
import { PriorityBadge, StatusBadge } from "./Badges";
import { ApplicationDrawer } from "./ApplicationDrawer";
import { NeedsAttention, ProgramInsights, type InsightsData } from "./Insights";
import { STATUS_LABELS } from "@/lib/config";

interface Stats {
  range: { from: string; to: string };
  totals: { all_time: number; today: number; this_month: number; open: number; inRange: number };
  daily: { day: string; count: number }[];
  monthly: { month: string; count: number; approved: number }[];
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  failedEmails: number;
}
interface Row {
  id: string; trackingNumber: string; status: string; priority: string; submittedAt: string; legalFirstName: string;
  legalLastName: string; email: string; county: string; householdSize: number; totalRequested: number; files: number;
  missingDocs: number; phone: string;
}

const todayET = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const PRESETS = [
  { key: "7", label: "7 days", from: () => shift(todayET(), -6) },
  { key: "30", label: "30 days", from: () => shift(todayET(), -29) },
  { key: "90", label: "90 days", from: () => shift(todayET(), -89) },
  { key: "ytd", label: "Program year", from: () => "2026-07-01" },
  { key: "365", label: "12 months", from: () => shift(todayET(), -364) },
];

export function Dashboard({ initialAppId }: { initialAppId?: string }) {
  const [from, setFrom] = useState(shift(todayET(), -29));
  const [to, setTo] = useState(todayET());
  const [preset, setPreset] = useState("30");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [day, setDay] = useState<string | undefined>();
  const [stats, setStats] = useState<Stats | null>(null);
  const [insights, setInsights] = useState<InsightsData | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" }>({ key: "submittedAt", dir: "desc" });
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | undefined>(initialAppId);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ from: day ?? from, to: day ?? to });
    if (status) p.set("status", status);
    if (priority) p.set("priority", priority);
    if (qDebounced) p.set("q", qDebounced);
    return p;
  }, [from, to, day, status, priority, qDebounced]);

  useEffect(() => setPage(1), [params]);

  // Charts ignore the single-day drill-down so the context stays visible.
  useEffect(() => {
    const p = new URLSearchParams(params);
    p.set("from", from);
    p.set("to", to);
    p.delete("q");
    api<Stats>(`/api/portal/stats?${p}`).then(setStats).catch((e) => setError(e.message));
    api<InsightsData>(`/api/portal/insights?${p}`).then(setInsights).catch((e) => setError(e.message));
  }, [from, to, status, priority, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setLoading(true);
    const p = new URLSearchParams(params);
    p.set("page", String(page));
    p.set("sort", sort.key);
    p.set("dir", sort.dir);
    api<{ rows: Row[]; total: number }>(`/api/portal/applications?${p}`)
      .then((d) => {
        setRows(d.rows);
        setTotal(d.total);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params, page, sort, reload]);

  const choosePreset = (k: string) => {
    const pr = PRESETS.find((p) => p.key === k)!;
    setPreset(k);
    setFrom(pr.from());
    setTo(todayET());
    setDay(undefined);
  };

  const onChanged = useCallback(() => setReload((r) => r + 1), []);
  const pages = Math.max(1, Math.ceil(total / 25));
  const sortBy = (key: string) => setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }));

  return (
    <div className="space-y-6">
      {/* Filters — one row above the charts */}
      <section aria-label="Filters" className="flex flex-wrap items-end gap-3 rounded-2xl border border-grey-soft bg-white p-4">
        <div>
          <p className="mb-1 text-[12.5px] text-grey-text">Date range</p>
          <div className="flex overflow-hidden rounded-full border border-grey" role="group" aria-label="Date presets">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => choosePreset(p.key)}
                aria-pressed={preset === p.key}
                className={clsx("px-3 py-1.5 text-[13.5px] transition-colors", preset === p.key ? "bg-brand-strong text-white" : "hover:bg-grey-soft")}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <label className="text-[12.5px] text-grey-text">
          From
          <input type="date" className="input mt-1 py-1.5 text-[14px]" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPreset(""); setDay(undefined); }} />
        </label>
        <label className="text-[12.5px] text-grey-text">
          To
          <input type="date" className="input mt-1 py-1.5 text-[14px]" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPreset(""); setDay(undefined); }} />
        </label>
        <label className="text-[12.5px] text-grey-text">
          Status
          <select className="input mt-1 py-1.5 text-[14px]" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label className="text-[12.5px] text-grey-text">
          Priority
          <select className="input mt-1 py-1.5 text-[14px]" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">All</option>
            <option value="safety">Safety</option>
            <option value="urgent">Urgent</option>
            <option value="standard">Standard</option>
          </select>
        </label>
      </section>

      {stats && stats.failedEmails > 0 && (
        <p role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-[#F3C1BB] bg-[#FBECE8] px-4 py-3 text-[14px] text-[#9A2A1E]">
          ▲ {stats.failedEmails} email{stats.failedEmails === 1 ? "" : "s"} could not be delivered.
          <a href="/portal/emails?tab=log" className="underline">Open the delivery log</a> to see why and retry.
        </p>
      )}
      {error && <p role="alert" className="rounded-xl bg-[#FBECE8] p-3 text-[14px] text-[#9A2A1E]">{error}</p>}

      {/* Stat tiles */}
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Total submissions", stats?.totals.all_time, "All time"],
          ["In selected range", stats?.totals.inRange, stats ? `${fmtDate(stats.range.from)} – ${fmtDate(stats.range.to)}` : ""],
          ["Today", stats?.totals.today, "Eastern time"],
          ["This month", stats?.totals.this_month, new Date().toLocaleDateString("en-US", { month: "long", timeZone: "America/New_York" })],
          ["Open applications", stats?.totals.open, "Not closed, denied or paid"],
        ].map(([label, value, sub], i) => (
          <div key={String(label)} className={clsx("rounded-2xl border border-grey-soft bg-white p-4", i === 0 && "md:border-brand-teal")}>
            <p className="text-[13px] text-grey-text">{label}</p>
            <p className="mt-1 font-display font-bold text-[34px] leading-none tabular-nums">{value ?? "–"}</p>
            <p className="mt-2 truncate text-[12.5px] text-grey-text">{sub}</p>
          </div>
        ))}
      </section>

      <NeedsAttention data={insights} onOpen={setOpenId} />

      {/* Charts */}
      <section className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-grey-soft bg-white p-5">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-[20px]">Submissions per day</h2>
              <p className="text-[13px] text-grey-text">Click a bar to list that day&rsquo;s applications.</p>
            </div>
            {day && (
              <button className="btn-ghost btn-sm" onClick={() => setDay(undefined)}>
                Showing {fmtDate(day)} · clear
              </button>
            )}
          </div>
          {stats ? <DailyChart data={stats.daily} activeDay={day} onPickDay={(d) => setDay((cur) => (cur === d ? undefined : d))} /> : <div className="h-[260px] animate-pulse rounded-xl bg-grey-soft/50" />}
        </div>
        <div className="rounded-2xl border border-grey-soft bg-white p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-[20px]">Submissions per month</h2>
              <p className="text-[13px] text-grey-text">Approved or paid shown for comparison.</p>
            </div>
            <Legend items={[{ label: "Submissions", color: SERIES.submissions }, { label: "Approved or paid", color: SERIES.approved }]} />
          </div>
          {stats ? <MonthlyChart data={stats.monthly} /> : <div className="h-[260px] animate-pulse rounded-xl bg-grey-soft/50" />}
        </div>
      </section>

      <ProgramInsights data={insights} />

      {stats && Object.keys(stats.byStatus).length > 0 && (
        <section aria-label="By status" className="flex flex-wrap gap-2">
          {Object.entries(stats.byStatus).map(([s, n]) => (
            <button key={s} onClick={() => setStatus(status === s ? "" : s)} className={clsx("flex items-center gap-2 rounded-full border px-3 py-1 text-[13px]", status === s ? "border-brand-strong bg-brand-tint" : "border-grey-soft bg-white hover:border-grey")}>
              <StatusBadge status={s} /> <span className="tabular-nums">{n}</span>
            </button>
          ))}
        </section>
      )}

      {/* Table */}
      <section className="rounded-2xl border border-grey-soft bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-grey-soft p-4">
          <h2 className="font-display font-bold text-[20px]">Applications</h2>
          <span className="text-[13px] text-grey-text tabular-nums">{total} matching</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <input
              type="search"
              placeholder="Search name, email, phone, tracking #, county"
              className="input w-[min(340px,80vw)] py-2 text-[14px]"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search applications"
            />
            <a className="btn-ghost btn-sm" href={`/api/portal/applications/export?${params}`}>
              Export CSV
            </a>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-[14px]">
            <thead className="bg-[#F2F6F7] text-[12.5px] uppercase tracking-wide text-grey-text">
              <tr>
                {[
                  ["trackingNumber", "Tracking", false], ["name", "Applicant", true], ["submittedAt", "Submitted", true],
                  ["priority", "Priority", true], ["status", "Status", true], ["county", "County", false],
                  ["household", "People", false], ["totalRequested", "Requested", true], ["docs", "Documents", false],
                ].map(([k, label, sortable]) => (
                  <th key={String(k)} className={clsx("px-4 py-3 font-normal", k === "totalRequested" && "text-right")}>
                    {sortable ? (
                      <button className="inline-flex items-center gap-1 uppercase hover:text-ink" onClick={() => sortBy(String(k))}>
                        {label}
                        <span aria-hidden>{sort.key === k ? (sort.dir === "desc" ? "↓" : "↑") : ""}</span>
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  onClick={() => setOpenId(r.id)}
                  onKeyDown={(e) => e.key === "Enter" && setOpenId(r.id)}
                  className={clsx("cursor-pointer border-t border-grey-soft transition-colors hover:bg-brand-tint/50 focus:bg-brand-tint/60", openId === r.id && "bg-brand-tint/60")}
                >
                  <td className="px-4 py-3 font-normal tabular-nums">{r.trackingNumber}</td>
                  <td className="px-4 py-3">
                    <p className="font-normal">{r.legalFirstName} {r.legalLastName}</p>
                    <p className="text-[12.5px] text-grey-text">{r.email}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{fmtDate(r.submittedAt, true)}</td>
                  <td className="px-4 py-3"><PriorityBadge priority={r.priority} /></td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-3">{r.county}</td>
                  <td className="px-4 py-3 tabular-nums">{r.householdSize}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtUsd(r.totalRequested)}</td>
                  <td className="px-4 py-3 text-[13px]">
                    {r.files} file{r.files === 1 ? "" : "s"}
                    {r.missingDocs > 0 && <span className="ml-2 text-[#8A4B00]">▲ {r.missingDocs} missing</span>}
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-grey-text">No applications match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-grey-soft p-4 text-[14px]">
          <span className="text-grey-text">Page {page} of {pages}</span>
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      </section>

      {openId && <ApplicationDrawer id={openId} onClose={() => setOpenId(undefined)} onChanged={onChanged} />}
    </div>
  );
}
