"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { api, fmtDate, fmtUsd } from "./api";
import { PriorityBadge, StatusBadge } from "./Badges";
import { STATUS_LABELS } from "@/lib/config";
import { optionsFor, schema, stepFields, visibleSteps, isVisible, computed } from "@/lib/form/logic";
import type { Answers, Field, Option, UploadedFileRef } from "@/lib/form/types";
import { NOTIFY_DEFAULT_ON } from "@/lib/email/defaults";

interface Detail {
  id: string; trackingNumber: string; status: string; priority: string; submittedAt: string; email: string;
  legalFirstName: string; legalLastName: string; county: string; householdSize: number; totalRequested: number;
  safetyMode: boolean; answers: Answers; hasSsn: boolean; hasSecrets: boolean;
  files: { id: string; docType: string; originalName: string; mime: string; sizeBytes: number; uploadedAt: string; uploadedVia: string }[];
  statusHistory: { id: string; fromStatus: string | null; toStatus: string; changedAt: string; note: string | null; notifyApplicant: boolean; changedBy: { email: string } | null }[];
  emails: { id: string; recipient: string; status: string; subject: string | null; templateKey: string; scheduledFor: string; sentAt: string | null; error: string | null }[];
  missingDocs: { id: string; label: string }[];
  review: Review | null;
  assignedTo: { id: string; email: string; name: string | null } | null;
}
interface Review {
  checklist: string[]; eligibility: string | null; locationOutcome: string | null; financialOutcome: string | null;
  fundingSource: string | null; approvedPayee: string | null; approvedAmount: number | null; paymentRef: string | null;
  paymentDate: string | null; resourcesProvided: string | null; denialReason: string | null; decisionDate: string | null;
  staffSignedBy: string | null; staffSignedAt: string | null; ceoApprovedBy: string | null; ceoApprovedAt: string | null;
}
interface Rule { id: string; enabled: boolean; trigger: string; statusFilter: string[]; recipient: string; template: { id: string; name: string; key: string } }
interface Template { id: string; key: string; subject: string; body: string }

const officeFields = schema.officeUseOnly.fields;
const office = (id: string) => officeFields.find((f) => f.id === id)!;
const TABS = ["Responses", "Documents", "Review & status", "Activity"] as const;

function display(f: Field, v: unknown, a: Answers): React.ReactNode {
  if (v === undefined || v === null || v === "") return <span className="text-grey-text">—</span>;
  const opts = (Array.isArray(f.options) || f.optionsFrom || f.options === "US_STATES" ? optionsFor(f, a) : []) as Option[];
  const label = (x: unknown) => opts.find((o) => o.value === x)?.label ?? String(x);
  if (f.type === "checkbox") return v ? "✓ Yes" : "No";
  if (f.type === "checkbox_group") return (v as string[]).map(label).join(" · ");
  if (f.type === "currency") return fmtUsd(Number(v));
  if (f.type === "date") return fmtDate(`${v}T12:00:00Z`);
  if (f.type === "file")
    return (
      <ul className="space-y-1">
        {(v as UploadedFileRef[]).map((x) => (
          <li key={x.id}>
            <a className="text-brand-strong underline" href={`/api/portal/files/${x.id}`} target="_blank" rel="noreferrer">{x.name}</a>
          </li>
        ))}
      </ul>
    );
  if (f.type === "repeater") {
    const rows = v as Answers[];
    const cols = (f.itemFields ?? []).filter((c) => rows.some((r) => r[c.id] !== undefined));
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="text-grey-text">
            <tr>{cols.map((c) => <th key={c.id} className="py-1 pr-3 text-left font-normal">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-grey-soft">
                {cols.map((c) => <td key={c.id} className="py-1.5 pr-3">{display(c, r[c.id], a)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (opts.length) return label(v);
  return <span className="whitespace-pre-wrap">{String(v)}</span>;
}

export function ApplicationDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Responses");
  const [revealed, setRevealed] = useState<{ dateOfBirth: string | null; ssnLast4: string | null; secrets: Record<string, Answers[]> } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = () => api<Detail>(`/api/portal/applications/${id}`).then(setD).catch((e) => setErr(e.message));
  useEffect(() => {
    setD(null);
    setRevealed(null);
    setTab("Responses");
    load();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => {
    load();
    onChanged();
  };

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Application details">
      <div className="absolute inset-0 animate-fade-in bg-black/30" onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[760px] animate-drawer-in flex-col bg-white shadow-2xl">
        <header className="border-b border-grey-soft px-6 pb-0 pt-5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] tabular-nums text-grey-text">{d?.trackingNumber ?? "Loading…"}</p>
              <h2 className="h-display truncate text-[28px] leading-tight">{d ? `${d.legalFirstName} ${d.legalLastName}` : " "}</h2>
              {d && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-grey-text">
                  <StatusBadge status={d.status} />
                  <PriorityBadge priority={d.priority} />
                  <span>Submitted {fmtDate(d.submittedAt, true)}</span>
                  <span>· {d.county} County · {d.householdSize} people · {fmtUsd(d.totalRequested)} requested</span>
                </div>
              )}
            </div>
            <button onClick={onClose} className="rounded-full p-2 text-[20px] leading-none hover:bg-grey-soft" aria-label="Close">✕</button>
          </div>
          {d?.safetyMode && (
            <p className="mt-3 rounded-xl bg-[#FBECE8] px-3 py-2 text-[13.5px] text-[#9A2A1E]">
              ◆ Safety case — applicant emails use a neutral sender and contain no housing details. Check before contacting.
            </p>
          )}
          <nav className="mt-4 flex gap-1" role="tablist">
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={clsx("border-b-2 px-3 py-2 text-[14px]", tab === t ? "border-brand-strong text-ink" : "border-transparent text-grey-text hover:text-ink")}>
                {t}
                {t === "Documents" && d && d.missingDocs.length > 0 && <span className="ml-1 text-[#8A4B00]">▲</span>}
              </button>
            ))}
          </nav>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {err && <p className="error-text">{err}</p>}
          {!d ? (
            <div className="space-y-3">{[1, 2, 3, 4].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-grey-soft/60" />)}</div>
          ) : tab === "Responses" ? (
            <Responses d={d} revealed={revealed} onReveal={async () => setRevealed(await api(`/api/portal/applications/${id}/reveal`, { method: "POST" }))} />
          ) : tab === "Documents" ? (
            <Documents d={d} />
          ) : tab === "Review & status" ? (
            <ReviewAndStatus d={d} onSaved={refresh} />
          ) : (
            <Activity d={d} />
          )}
        </div>
      </aside>
    </div>
  );
}

function Responses({ d, revealed, onReveal }: { d: Detail; revealed: { dateOfBirth: string | null; ssnLast4: string | null; secrets: Record<string, Answers[]> } | null; onReveal: () => void }) {
  const a = d.answers;
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-xl bg-cream px-4 py-3 text-[14px]">
        <span>
          Date of birth: <strong className="font-normal tabular-nums">{revealed?.dateOfBirth ? fmtDate(`${revealed.dateOfBirth}T12:00:00Z`) : "••/••/••••"}</strong>
          <span className="mx-3 text-grey">|</span>
          SSN last 4: <strong className="font-normal tabular-nums">{d.hasSsn ? revealed?.ssnLast4 ?? "••••" : "Not given"}</strong>
        </span>
        {!revealed && <button className="btn-ghost btn-sm" onClick={onReveal}>Reveal (logged)</button>}
      </div>
      {visibleSteps(a).map((s) => {
        const fields = stepFields(s).filter((f) => f.type !== "content_block" && !["date_of_birth", "ssn_last4"].includes(f.id) && isVisible(f, a));
        if (!fields.length) return null;
        return (
          <section key={s.id}>
            <h3 className="mb-2 border-b border-grey-soft pb-1 font-display font-bold text-[19px]">{s.number}. {s.title}</h3>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {fields.map((f) => {
                let v = f.type === "computed" ? computed(f.id, a) : a[f.id];
                if (revealed && f.type === "repeater" && revealed.secrets[f.id]) v = (v as Answers[]).map((r, i) => ({ ...r, ...revealed.secrets[f.id][i] }));
                const wide = ["repeater", "textarea", "checkbox_group", "file"].includes(f.type) || f.label.length > 60;
                return (
                  <div key={f.id} className={clsx(wide && "sm:col-span-2")}>
                    <dt className="text-[12.5px] text-grey-text">{f.label}</dt>
                    <dd className="text-[14.5px]">{f.type === "computed" && f.format === "currency" ? fmtUsd(Number(v)) : display(f, v, a)}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}
    </div>
  );
}

function Documents({ d }: { d: Detail }) {
  const label = (id: string) => stepFields(schema.steps.find((s) => s.id === "s9_documents")!).find((f) => f.id === id)?.label ?? id;
  return (
    <div className="space-y-5">
      {d.missingDocs.length > 0 && (
        <div className="rounded-xl border border-[#D3DCDF] bg-[#FFF8EB] p-4 text-[14px]">
          <p className="font-normal text-[#8A4B00]">▲ Required documents not yet received</p>
          <ul className="mt-1 list-disc pl-5">{d.missingDocs.map((m) => <li key={m.id}>{m.label}</li>)}</ul>
          <p className="mt-2 text-grey-text">Use “Info requested” under Review &amp; status to email a secure upload link.</p>
        </div>
      )}
      {d.files.length === 0 ? (
        <p className="text-grey-text">No documents uploaded.</p>
      ) : (
        <ul className="divide-y divide-grey-soft rounded-xl border border-grey-soft">
          {d.files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-4 py-3 text-[14px]">
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-brand-tint text-[11px] uppercase text-brand-deep">{f.mime.includes("pdf") ? "PDF" : "IMG"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate">{f.originalName}</p>
                <p className="text-[12.5px] text-grey-text">{label(f.docType)} · {(f.sizeBytes / 1024 / 1024).toFixed(1)} MB · {fmtDate(f.uploadedAt, true)}{f.uploadedVia === "info_request" ? " · via upload link" : ""}</p>
              </div>
              <a className="btn-ghost btn-sm" href={`/api/portal/files/${f.id}`} target="_blank" rel="noreferrer">Open</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReviewAndStatus({ d, onSaved }: { d: Detail; onSaved: () => void }) {
  const [r, setR] = useState<Review>(
    d.review ?? ({ checklist: [] } as unknown as Review),
  );
  const [saving, setSaving] = useState(false);
  const [assignee, setAssignee] = useState<string>(d.assignedTo?.id ?? "");
  const [staff, setStaff] = useState<{ id: string; email: string; name: string | null }[]>([]);
  useEffect(() => {
    api<{ id: string; email: string; name: string | null }[]>("/api/portal/owners").then(setStaff).catch(() => {});
  }, []);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof Review, v: unknown) => setR((x) => ({ ...x, [k]: v }));

  async function save(extra: Record<string, unknown> = {}) {
    setSaving(true);
    setMsg(null);
    try {
      const body = {
        checklist: r.checklist, eligibility: r.eligibility || null, locationOutcome: r.locationOutcome || null,
        financialOutcome: r.financialOutcome || null, fundingSource: r.fundingSource || null, approvedPayee: r.approvedPayee || null,
        approvedAmount: r.approvedAmount === null || r.approvedAmount === undefined || (r.approvedAmount as unknown) === "" ? null : Number(r.approvedAmount),
        paymentRef: r.paymentRef || null, paymentDate: r.paymentDate ? String(r.paymentDate).slice(0, 10) : null,
        resourcesProvided: r.resourcesProvided || null, denialReason: r.denialReason || null,
        decisionDate: r.decisionDate ? String(r.decisionDate).slice(0, 10) : null,
        assignedToId: assignee || null, ...extra,
      };
      const saved = await api<Review>(`/api/portal/applications/${d.id}/review`, { method: "PATCH", body });
      setR(saved);
      setMsg("Saved.");
      onSaved();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const checklist = office("verification_checklist").options as Option[];
  const radio = (id: string, key: keyof Review) => (
    <fieldset>
      <legend className="mb-1 text-[13px] text-grey-text">{office(id).label}</legend>
      <div className="flex flex-wrap gap-2">
        {(office(id).options as Option[]).map((o) => (
          <button key={o.value} type="button" onClick={() => set(key, r[key] === o.value ? null : o.value)} aria-pressed={r[key] === o.value}
            className={clsx("rounded-full border px-3 py-1 text-[13.5px]", r[key] === o.value ? "border-brand-strong bg-brand-tint" : "border-grey-soft hover:border-grey")}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const text = (key: keyof Review, label: string, type = "text") => (
    <label className="block text-[13px] text-grey-text">
      {label}
      <input type={type} className="input mt-1 py-2 text-[14px]" value={(r[key] as string | number | null) === null || r[key] === undefined ? "" : String(r[key]).slice(0, type === "date" ? 10 : undefined)}
        onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <div className="space-y-8">
      <StatusPanel d={d} review={r} onDone={onSaved} />

      <section className="space-y-5">
        <h3 className="border-b border-grey-soft pb-1 font-display font-bold text-[20px]">For Office Use Only</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <p className="text-[13px] text-grey-text">Date Received<span className="block text-[14px] text-ink">{fmtDate(d.submittedAt, true)}</span></p>
          <p className="text-[13px] text-grey-text">Tracking / Case Number<span className="block text-[14px] tabular-nums text-ink">{d.trackingNumber}</span></p>
          <label className="block text-[13px] text-grey-text">
            Assigned Staff Member
            <select className="input mt-1 py-2 text-[14px]" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Unassigned</option>
              {staff.map((u) => <option key={u.id} value={u.id}>{u.name ? `${u.name} (${u.email})` : u.email}</option>)}
            </select>
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 text-[13px] text-grey-text">Verification checklist</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {checklist.map((o) => (
              <label key={o.value} className="flex items-center gap-2 text-[14px]">
                <input type="checkbox" className="h-4 w-4 accent-[#00788A]" checked={r.checklist?.includes(o.value)}
                  onChange={(e) => set("checklist", e.target.checked ? [...(r.checklist ?? []), o.value] : r.checklist.filter((x) => x !== o.value))} />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          {radio("eligibility", "eligibility")}
          {radio("location_outcome", "locationOutcome")}
          {radio("financial_outcome", "financialOutcome")}
          {text("fundingSource", "Funding source")}
          {text("approvedPayee", "Approved payee")}
          {text("approvedAmount", "Approved amount ($)", "number")}
          {text("paymentRef", "Payment method / confirmation #")}
          {text("paymentDate", "Payment date", "date")}
          {text("decisionDate", "Decision date", "date")}
        </div>
        <label className="block text-[13px] text-grey-text">
          Resources / referrals provided
          <textarea className="input mt-1 text-[14px]" rows={3} value={r.resourcesProvided ?? ""} onChange={(e) => set("resourcesProvided", e.target.value)} />
        </label>
        <label className="block text-[13px] text-grey-text">
          Reason for denial, waitlist or closure <span className="text-grey-text">(sent to the applicant in E7)</span>
          <textarea className="input mt-1 text-[14px]" rows={3} value={r.denialReason ?? ""} onChange={(e) => set("denialReason", e.target.value)} />
        </label>

        <div className="grid gap-3 rounded-xl bg-cream p-4 text-[14px] sm:grid-cols-2">
          <div>
            <p className="text-[13px] text-grey-text">Staff signature</p>
            {r.staffSignedAt ? <p>✓ {r.staffSignedBy} · {fmtDate(r.staffSignedAt, true)}</p> : <button className="btn-ghost btn-sm mt-1" onClick={() => save({ staffSign: true })}>Sign as reviewer</button>}
          </div>
          <div>
            <p className="text-[13px] text-grey-text">Founder/CEO approval</p>
            {r.ceoApprovedAt ? (
              <p>✓ {r.ceoApprovedBy} · {fmtDate(r.ceoApprovedAt, true)} <button className="ml-2 text-[13px] underline" onClick={() => save({ ceoApprove: false })}>Clear</button></p>
            ) : (
              <button className="btn-ghost btn-sm mt-1" onClick={() => save({ ceoApprove: true })}>Record CEO approval</button>
            )}
          </div>
          <p className="text-[12.5px] text-grey-text sm:col-span-2">{schema.officeUseOnly.finalReviewReminder}</p>
        </div>

        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={saving} onClick={() => save()}>{saving ? "Saving…" : "Save review"}</button>
          {msg && <span className="text-[14px] text-grey-text" role="status">{msg}</span>}
        </div>
      </section>
    </div>
  );
}

function StatusPanel({ d, review, onDone }: { d: Detail; review: Review; onDone: () => void }) {
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(false);
  const [docs, setDocs] = useState<string[]>(d.missingDocs.map((m) => m.id));
  const [rules, setRules] = useState<Rule[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api<Rule[]>("/api/portal/emails/rules").then(setRules).catch(() => {});
    api<Template[]>("/api/portal/emails/templates").then(setTemplates).catch(() => {});
  }, []);
  useEffect(() => setNotify(NOTIFY_DEFAULT_ON.includes(to as never)), [to]);

  const matching = useMemo(
    () => rules.filter((r) => r.enabled && r.trigger === "status_changed" && r.recipient === "applicant" && (!r.statusFilter.length || r.statusFilter.includes(to)) ),
    [rules, to],
  );
  const immediate = matching[0];
  const docFields = stepFields(schema.steps.find((s) => s.id === "s9_documents")!);

  // Live email preview with this application's data + the note being typed.
  useEffect(() => {
    if (!to || !immediate || !notify) return setPreview(null);
    const t = templates.find((x) => x.id === immediate.template.id);
    if (!t) return;
    const h = setTimeout(() => {
      api<{ subject: string; html: string }>("/api/portal/emails/preview", {
        method: "POST",
        body: {
          subject: t.subject,
          body: t.body
            .replaceAll("{{statusNote}}", note)
            .replaceAll("{{status}}", STATUS_LABELS[to])
            .replaceAll("{{requestedDocuments}}", docs.map((x) => `- ${docFields.find((f) => f.id === x)?.label}`).join("\n")),
          applicationId: d.id,
          neutral: d.safetyMode,
        },
      }).then(setPreview).catch(() => {});
    }, 350);
    return () => clearTimeout(h);
  }, [to, note, notify, docs, immediate, templates]); // eslint-disable-line react-hooks/exhaustive-deps

  const blockers: string[] = [];
  if (to === "approved" && !review.ceoApprovedAt) blockers.push("Record the Founder/CEO approval below first.");
  if (to === "approved" && (!review.approvedAmount || !review.approvedPayee)) blockers.push("Enter and save the approved amount and payee below.");
  if (to === "paid" && (!review.paymentDate || !review.paymentRef)) blockers.push("Enter and save the payment date and confirmation below.");
  if (["denied", "waitlisted", "closed"].includes(to) && !review.denialReason) blockers.push("Enter and save the reason below — it is included in the email.");

  async function apply() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api<{ queued: number }>(`/api/portal/applications/${d.id}/status`, {
        method: "POST",
        body: { toStatus: to, note: note || undefined, notifyApplicant: notify, requestedDocs: to === "info_requested" ? docs : undefined },
      });
      setMsg(`Status updated. ${res.queued} email${res.queued === 1 ? "" : "s"} queued.`);
      setTo("");
      setNote("");
      onDone();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-brand-strong/40 p-5">
      <h3 className="font-display font-bold text-[20px]">Change status</h3>
      <p className="text-[13.5px] text-grey-text">Currently <StatusBadge status={d.status} /></p>
      <div className="mt-4 flex flex-wrap gap-2">
        {Object.entries(STATUS_LABELS).filter(([k]) => k !== d.status && k !== "submitted").map(([k, v]) => (
          <button key={k} onClick={() => setTo(to === k ? "" : k)} aria-pressed={to === k}
            className={clsx("rounded-full border px-3 py-1 text-[13.5px]", to === k ? "border-brand-strong bg-brand-tint" : "border-grey-soft hover:border-grey")}>
            {v}
          </button>
        ))}
      </div>

      {to && (
        <div className="mt-5 animate-step-in space-y-4">
          {to === "info_requested" && (
            <fieldset>
              <legend className="mb-2 text-[13px] text-grey-text">Documents to request (the applicant gets a 14-day upload link)</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {docFields.map((f) => (
                  <label key={f.id} className="flex items-start gap-2 text-[13.5px]">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[#00788A]" checked={docs.includes(f.id)} onChange={(e) => setDocs(e.target.checked ? [...docs, f.id] : docs.filter((x) => x !== f.id))} />
                    {f.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="block text-[13px] text-grey-text">
            Note {notify && immediate ? "(included in the email as {{statusNote}})" : "(internal)"}
            <textarea className="input mt-1 text-[14px]" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="flex items-center gap-3 text-[14px]">
            <input type="checkbox" className="h-5 w-5 accent-[#00788A]" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
            Notify applicant by email
            <span className="text-[13px] text-grey-text">{immediate ? `· ${immediate.template.name}` : "· no applicant email rule for this status"}</span>
          </label>
          {d.safetyMode && notify && <p className="rounded-xl bg-[#FBECE8] px-3 py-2 text-[13.5px] text-[#9A2A1E]">◆ Safety case: the applicant will receive the neutral message instead of this template.</p>}
          {matching.length > 1 && notify && (
            <p className="text-[13px] text-grey-text">Follow-ups also scheduled: {matching.slice(1).map((m) => m.template.name).join(", ")}.</p>
          )}
          {preview && (
            <div className="overflow-hidden rounded-xl border border-grey-soft">
              <p className="border-b border-grey-soft bg-[#F2F6F7] px-3 py-2 text-[13px]"><span className="text-grey-text">Subject:</span> {preview.subject}</p>
              <iframe title="Email preview" className="h-[360px] w-full bg-white" sandbox="" srcDoc={preview.html} />
            </div>
          )}
          {blockers.map((b) => <p key={b} className="text-[13.5px] text-[#8A4B00]">▲ {b}</p>)}
          <div className="flex items-center gap-3">
            <button className="btn-primary" disabled={busy || blockers.length > 0 || (to === "info_requested" && !docs.length)} onClick={apply}>
              {busy ? "Updating…" : `Set to ${STATUS_LABELS[to]}`}
            </button>
            {msg && <span className="text-[14px] text-grey-text" role="status">{msg}</span>}
          </div>
        </div>
      )}
      {!to && msg && <p className="mt-3 text-[14px] text-grey-text" role="status">{msg}</p>}
    </section>
  );
}

function Activity({ d }: { d: Detail }) {
  return (
    <div className="space-y-8">
      <section>
        <h3 className="mb-3 font-display font-bold text-[19px]">Status history</h3>
        <ol className="relative space-y-4 border-l-2 border-grey-soft pl-5">
          {d.statusHistory.map((h) => (
            <li key={h.id}>
              <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-brand-strong" aria-hidden />
              <p className="text-[14px]">
                {h.fromStatus ? <>{STATUS_LABELS[h.fromStatus]} → </> : null}<strong className="font-normal">{STATUS_LABELS[h.toStatus]}</strong>
              </p>
              <p className="text-[12.5px] text-grey-text">{fmtDate(h.changedAt, true)} · {h.changedBy?.email ?? "System"}{h.notifyApplicant ? "" : " · applicant not notified"}</p>
              {h.note && <p className="mt-1 whitespace-pre-wrap text-[13.5px]">{h.note}</p>}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="mb-3 font-display font-bold text-[19px]">Emails</h3>
        {d.emails.length === 0 ? <p className="text-grey-text">None yet.</p> : (
          <ul className="divide-y divide-grey-soft rounded-xl border border-grey-soft text-[13.5px]">
            {d.emails.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <span className={clsx("rounded-full px-2 py-0.5 text-[12px]", e.status === "sent" ? "bg-[#E8F6EC] text-[#1E6B37]" : e.status === "failed" ? "bg-[#FBECE8] text-[#9A2A1E]" : e.status === "queued" ? "bg-brand-tint text-brand-deep" : "bg-grey-soft text-grey-text")}>{e.status}</span>
                <span className="min-w-0 flex-1 truncate">{e.subject ?? e.templateKey}</span>
                <span className="text-grey-text">{e.recipient}</span>
                <span className="w-full text-[12px] text-grey-text">{e.sentAt ? `Sent ${fmtDate(e.sentAt, true)}` : `Scheduled ${fmtDate(e.scheduledFor, true)}`}{e.error ? ` · ${e.error}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
