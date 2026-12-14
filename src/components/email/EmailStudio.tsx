"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { api, fmtDate } from "@/components/portal/api";
import { VARIABLES } from "@/lib/email/variables";
import { STATUS_LABELS, PRIORITY_LABELS } from "@/lib/config";

interface Template { id: string; key: string; name: string; subject: string; body: string; system: boolean; _count?: { rules: number } }
interface Rule {
  id: string; name: string; enabled: boolean; trigger: string; statusFilter: string[]; priorityFilter: string[];
  recipient: string; customEmail: string | null; delayMinutes: number; requireSameStatus: boolean; respectNotifyToggle: boolean;
  templateId: string; template?: { id: string; name: string; key: string };
}
interface EventRow {
  id: string; workflow: string; recipient: string; templateKey: string; status: string; subject: string | null;
  scheduledFor: string; sentAt: string | null; error: string | null; attempts: number;
  application: { trackingNumber: string } | null; rule: { name: string } | null;
}

const TRIGGERS: Record<string, { label: string; help: string }> = {
  submitted: { label: "A new application is submitted", help: "Fires once, right after an application is saved." },
  status_changed: { label: "The status changes", help: "Fires when you change status in the portal. Narrow it to certain statuses." },
  files_uploaded: { label: "Applicant uploads documents", help: "Fires when an applicant uses a secure upload link." },
  duplicate_blocked: { label: "A duplicate application is blocked", help: "One application per household; fires when a second is refused." },
  daily_digest: { label: "Every morning at 7:00 AM", help: "Daily digest for owners (Eastern time)." },
  monthly_summary: { label: "1st of each month at 7:00 AM", help: "Monthly summary for owners (Eastern time)." },
};
const RECIPIENTS: Record<string, string> = {
  applicant: "the applicant", owners: "all portal owners", referral_worker: "the referral worker", custom: "a specific address",
};

function delayText(m: number) {
  if (!m) return "immediately";
  if (m % 1440 === 0) return `after ${m / 1440} day${m === 1440 ? "" : "s"}`;
  if (m % 60 === 0) return `after ${m / 60} hour${m === 60 ? "" : "s"}`;
  return `after ${m} minutes`;
}

export function EmailStudio({ canEdit, ownerEmail }: { canEdit: boolean; ownerEmail: string }) {
  const [tab, setTab] = useState<"rules" | "templates" | "log">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "log" ? "log" : "rules");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api<Template[]>("/api/portal/emails/templates").then(setTemplates).catch((e) => setError(e.message));
    api<Rule[]>("/api/portal/emails/rules").then(setRules).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-[34px] leading-tight">
            Email <span className="text-brand-strong">automation</span>
          </h1>
          <p className="text-[15px] text-grey-text">Rules decide when an email goes out and to whom; templates decide what it says.</p>
        </div>
        <div className="flex rounded-full border border-grey bg-white p-0.5" role="tablist">
          {(["rules", "templates", "log"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={clsx("rounded-full px-4 py-1.5 text-[14px]", tab === t ? "bg-brand-strong text-white" : "hover:bg-grey-soft")}>
              {t === "rules" ? "Automation rules" : t === "templates" ? "Templates" : "Delivery log"}
            </button>
          ))}
        </div>
      </div>
      {!canEdit && <p className="rounded-xl bg-cream px-4 py-2 text-[14px]">View only — only owners can change rules and templates.</p>}
      {error && <p className="error-text">{error}</p>}
      {tab === "rules" && <Rules rules={rules} templates={templates} canEdit={canEdit} reload={load} />}
      {tab === "templates" && <Templates templates={templates} canEdit={canEdit} reload={load} ownerEmail={ownerEmail} />}
      {tab === "log" && <Log canEdit={canEdit} />}
    </div>
  );
}

// ── Rules ────────────────────────────────────────────────

function Rules({ rules, templates, canEdit, reload }: { rules: Rule[]; templates: Template[]; canEdit: boolean; reload: () => void }) {
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const grouped = useMemo(() => {
    const g: Record<string, Rule[]> = {};
    for (const r of rules) (g[r.trigger] ??= []).push(r);
    return g;
  }, [rules]);

  async function toggle(r: Rule) {
    const { id, template, ...rest } = r;
    void template;
    await api(`/api/portal/emails/rules/${id}`, { method: "PUT", body: { ...rest, enabled: !r.enabled } });
    reload();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_420px]">
      <div className="space-y-5">
        {Object.keys(TRIGGERS).map((t) =>
          grouped[t]?.length ? (
            <section key={t} className="rounded-2xl border border-grey-soft bg-white">
              <header className="flex items-center gap-3 border-b border-grey-soft px-5 py-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-tint text-brand-deep" aria-hidden>⚡</span>
                <div>
                  <p className="font-normal">When {TRIGGERS[t].label.toLowerCase()}</p>
                  <p className="text-[12.5px] text-grey-text">{TRIGGERS[t].help}</p>
                </div>
              </header>
              <ul className="divide-y divide-grey-soft">
                {grouped[t].map((r) => (
                  <li key={r.id} className={clsx("flex flex-wrap items-center gap-3 px-5 py-3", !r.enabled && "opacity-60")}>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px]">{r.name}</p>
                      <p className="text-[13px] text-grey-text">
                        {r.statusFilter.length > 0 && <>to <strong className="font-normal text-ink">{r.statusFilter.map((s) => STATUS_LABELS[s]).join(" / ")}</strong> · </>}
                        {r.priorityFilter.length > 0 && <>{r.priorityFilter.map((p) => PRIORITY_LABELS[p]).join("/")} only · </>}
                        send <strong className="font-normal text-ink">{r.template?.name}</strong> to {r.recipient === "custom" ? r.customEmail : RECIPIENTS[r.recipient]}{" "}
                        <strong className="font-normal text-ink">{delayText(r.delayMinutes)}</strong>
                        {r.requireSameStatus && " · cancelled if status changes first"}
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-[13px]">
                      <span className="sr-only">Enabled</span>
                      <button role="switch" aria-checked={r.enabled} disabled={!canEdit} onClick={() => toggle(r)}
                        className={clsx("relative h-6 w-11 rounded-full transition-colors", r.enabled ? "bg-brand-strong" : "bg-grey")}>
                        <span className={clsx("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all", r.enabled ? "left-[22px]" : "left-0.5")} />
                      </button>
                    </label>
                    {canEdit && <button className="btn-ghost btn-sm" onClick={() => setEditing(r)}>Edit</button>}
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )}
        {canEdit && <button className="btn-primary" onClick={() => setEditing("new")}>＋ New rule</button>}
      </div>
      <div className="lg:sticky lg:top-4 lg:self-start">
        {editing ? (
          <RuleEditor key={editing === "new" ? "new" : editing.id} rule={editing === "new" ? null : editing} templates={templates}
            onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
        ) : (
          <div className="rounded-2xl border border-dashed border-grey p-6 text-[14px] text-grey-text">
            <p className="font-display font-bold text-[19px] text-ink">How rules work</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5">
              <li>An event happens (submission, status change, upload, or a schedule).</li>
              <li>Every enabled rule for that event that matches its status and priority filters queues one email.</li>
              <li>Delayed rules build follow-up sequences, such as a reminder after 7 days that is cancelled if the status moves on.</li>
              <li>Safety cases always receive the neutral template instead of applicant emails.</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

function RuleEditor({ rule, templates, onClose, onSaved }: { rule: Rule | null; templates: Template[]; onClose: () => void; onSaved: () => void }) {
  const [r, setR] = useState<Omit<Rule, "id" | "template">>(
    rule ?? {
      name: "", enabled: true, trigger: "status_changed", statusFilter: [], priorityFilter: [], recipient: "applicant", customEmail: null,
      delayMinutes: 0, requireSameStatus: false, respectNotifyToggle: true, templateId: templates[0]?.id ?? "",
    },
  );
  const unitInit = r.delayMinutes && r.delayMinutes % 1440 === 0 ? "days" : r.delayMinutes && r.delayMinutes % 60 === 0 ? "hours" : "minutes";
  const [unit, setUnit] = useState<"minutes" | "hours" | "days">(unitInit);
  const mult = unit === "days" ? 1440 : unit === "hours" ? 60 : 1;
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof typeof r>(k: K, v: (typeof r)[K]) => setR((x) => ({ ...x, [k]: v }));
  const toggleIn = (k: "statusFilter" | "priorityFilter", v: string) => set(k, r[k].includes(v) ? r[k].filter((x) => x !== v) : [...r[k], v]);

  async function save() {
    setErr(null);
    try {
      const body = { ...r, customEmail: r.recipient === "custom" ? r.customEmail : null };
      if (rule) await api(`/api/portal/emails/rules/${rule.id}`, { method: "PUT", body });
      else await api("/api/portal/emails/rules", { method: "POST", body });
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function remove() {
    if (!rule || !confirm(`Delete the rule "${rule.name}"? Queued follow-ups from it will be cancelled.`)) return;
    await api(`/api/portal/emails/rules/${rule.id}`, { method: "DELETE" });
    onSaved();
  }

  const scheduled = ["daily_digest", "monthly_summary"].includes(r.trigger);
  return (
    <div className="animate-step-in space-y-4 rounded-2xl border border-brand-strong/40 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-[21px]">{rule ? "Edit rule" : "New rule"}</h2>
        <button onClick={onClose} className="rounded-full p-1.5 hover:bg-grey-soft" aria-label="Close">✕</button>
      </div>
      <label className="block text-[13px] text-grey-text">Rule name
        <input className="input mt-1 py-2 text-[14px]" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Reminder 3 days after info request" />
      </label>
      <label className="block text-[13px] text-grey-text">When
        <select className="input mt-1 py-2 text-[14px]" value={r.trigger} onChange={(e) => set("trigger", e.target.value)}>
          {Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </label>
      {r.trigger === "status_changed" && (
        <fieldset>
          <legend className="mb-1 text-[13px] text-grey-text">…to any of these statuses (none = any status)</legend>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(STATUS_LABELS).filter(([k]) => k !== "submitted").map(([k, v]) => (
              <button key={k} type="button" aria-pressed={r.statusFilter.includes(k)} onClick={() => toggleIn("statusFilter", k)}
                className={clsx("rounded-full border px-2.5 py-0.5 text-[13px]", r.statusFilter.includes(k) ? "border-brand-strong bg-brand-tint" : "border-grey-soft")}>{v}</button>
            ))}
          </div>
        </fieldset>
      )}
      {!scheduled && (
        <fieldset>
          <legend className="mb-1 text-[13px] text-grey-text">Only for priority (none = all)</legend>
          <div className="flex gap-1.5">
            {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
              <button key={k} type="button" aria-pressed={r.priorityFilter.includes(k)} onClick={() => toggleIn("priorityFilter", k)}
                className={clsx("rounded-full border px-2.5 py-0.5 text-[13px]", r.priorityFilter.includes(k) ? "border-brand-strong bg-brand-tint" : "border-grey-soft")}>{v}</button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-[13px] text-grey-text">Send to
          <select className="input mt-1 py-2 text-[14px]" value={r.recipient} onChange={(e) => set("recipient", e.target.value)}>
            {Object.entries(RECIPIENTS).filter(([k]) => !scheduled || ["owners", "custom"].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="block text-[13px] text-grey-text">Template
          <select className="input mt-1 py-2 text-[14px]" value={r.templateId} onChange={(e) => set("templateId", e.target.value)}>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>
      {r.recipient === "custom" && (
        <label className="block text-[13px] text-grey-text">Email address
          <input type="email" className="input mt-1 py-2 text-[14px]" value={r.customEmail ?? ""} onChange={(e) => set("customEmail", e.target.value)} />
        </label>
      )}
      {!scheduled && (
        <div>
          <p className="mb-1 text-[13px] text-grey-text">Wait before sending</p>
          <div className="flex gap-2">
            <input type="number" min={0} className="input w-28 py-2 text-[14px]" value={r.delayMinutes / mult}
              onChange={(e) => set("delayMinutes", Math.max(0, Math.round(Number(e.target.value) * mult)))} />
            <select className="input w-32 py-2 text-[14px]" value={unit} onChange={(e) => {
              const u = e.target.value as typeof unit;
              const m = u === "days" ? 1440 : u === "hours" ? 60 : 1;
              set("delayMinutes", Math.round((r.delayMinutes / mult) * m));
              setUnit(u);
            }}>
              <option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option>
            </select>
          </div>
        </div>
      )}
      {r.delayMinutes > 0 && (
        <label className="flex items-start gap-2 text-[14px]">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-[#00788A]" checked={r.requireSameStatus} onChange={(e) => set("requireSameStatus", e.target.checked)} />
          Cancel this email if the status changes before it is sent
        </label>
      )}
      {r.trigger === "status_changed" && r.recipient === "applicant" && (
        <label className="flex items-start gap-2 text-[14px]">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-[#00788A]" checked={r.respectNotifyToggle} onChange={(e) => set("respectNotifyToggle", e.target.checked)} />
          Only send when “Notify applicant” is ticked on the status change
        </label>
      )}
      <label className="flex items-center gap-2 text-[14px]">
        <input type="checkbox" className="h-4 w-4 accent-[#00788A]" checked={r.enabled} onChange={(e) => set("enabled", e.target.checked)} /> Enabled
      </label>
      <p className="rounded-xl bg-cream px-3 py-2 text-[13.5px]">
        When {TRIGGERS[r.trigger].label.toLowerCase()}
        {r.statusFilter.length ? ` to ${r.statusFilter.map((s) => STATUS_LABELS[s]).join(" or ")}` : ""}, send “{templates.find((t) => t.id === r.templateId)?.name}” to{" "}
        {r.recipient === "custom" ? r.customEmail || "…" : RECIPIENTS[r.recipient]} {scheduled ? "" : delayText(r.delayMinutes)}.
      </p>
      {err && <p className="error-text">{err}</p>}
      <div className="flex items-center gap-2">
        <button className="btn-primary" onClick={save} disabled={!r.name || !r.templateId}>Save rule</button>
        {rule && <button className="ml-auto text-[14px] text-[#9A2A1E] underline" onClick={remove}>Delete</button>}
      </div>
    </div>
  );
}

// ── Templates ────────────────────────────────────────────

function Templates({ templates, canEdit, reload, ownerEmail }: { templates: Template[]; canEdit: boolean; reload: () => void; ownerEmail: string }) {
  const [selId, setSelId] = useState<string | null>(null);
  const sel = templates.find((t) => t.id === selId) ?? templates[0];
  const [draft, setDraft] = useState<{ name: string; subject: string; body: string } | null>(null);
  const [preview, setPreview] = useState<{ subject: string; html: string; warnings: string[] } | null>(null);
  const [neutral, setNeutral] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const lastFocus = useRef<"subject" | "body">("body");

  useEffect(() => {
    if (sel) setDraft({ name: sel.name, subject: sel.subject, body: sel.body });
    setMsg(null);
    setNeutral(sel?.key === "safe_neutral");
  }, [sel?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!draft) return;
    const h = setTimeout(() => {
      api<{ subject: string; html: string; warnings: string[] }>("/api/portal/emails/preview", { method: "POST", body: { subject: draft.subject, body: draft.body, neutral } })
        .then(setPreview)
        .catch(() => {});
    }, 300);
    return () => clearTimeout(h);
  }, [draft, neutral]);

  const dirty = sel && draft && (draft.name !== sel.name || draft.subject !== sel.subject || draft.body !== sel.body);

  function insert(text: string, wrap?: [string, string]) {
    if (!draft) return;
    const isSubject = lastFocus.current === "subject";
    const el = isSubject ? subjectRef.current : bodyRef.current;
    const key = isSubject ? "subject" : "body";
    const value = draft[key];
    const s = el?.selectionStart ?? value.length;
    const e = el?.selectionEnd ?? value.length;
    const chosen = value.slice(s, e);
    const piece = wrap ? `${wrap[0]}${chosen || text}${wrap[1]}` : text;
    const next = value.slice(0, s) + piece + value.slice(e);
    setDraft({ ...draft, [key]: next });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(s + piece.length, s + piece.length);
    });
  }

  async function save() {
    if (!sel || !draft) return;
    try {
      await api(`/api/portal/emails/templates/${sel.id}`, { method: "PUT", body: draft });
      setMsg("Saved.");
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  async function create() {
    const t = await api<Template>("/api/portal/emails/templates", {
      method: "POST",
      body: { name: "New template", subject: "A message about your application ({{trackingNumber}})", body: "Dear {{applicant.firstName}},\n\n…\n\nWith care,\nThe Favor From Him team" },
    });
    reload();
    setSelId(t.id);
  }
  async function remove() {
    if (!sel || !confirm(`Delete "${sel.name}"?`)) return;
    try {
      await api(`/api/portal/emails/templates/${sel.id}`, { method: "DELETE" });
      setSelId(null);
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  async function sendTest() {
    if (!draft) return;
    try {
      const r = await api<{ sentTo: string }>("/api/portal/emails/preview", { method: "POST", body: { ...draft, neutral, sendTest: true } });
      setMsg(`Test sent to ${r.sentTo} with sample data.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  const groups: [string, string][] = [["application", "Applicant & application"], ["status", "Status change"], ["digest", "Digests"], ["org", "Organization"]];

  return (
    <div className="grid gap-5 xl:grid-cols-[260px_1fr_1fr]">
      <aside className="space-y-1">
        {templates.map((t) => (
          <button key={t.id} onClick={() => setSelId(t.id)}
            className={clsx("block w-full rounded-xl px-3 py-2 text-left text-[14px]", sel?.id === t.id ? "bg-brand-tint" : "hover:bg-grey-soft/70")}>
            {t.name}
            <span className="block text-[12px] text-grey-text">{t.key === "safe_neutral" ? "Sent automatically for safety cases" : t._count?.rules ? `Used by ${t._count.rules} rule${t._count.rules === 1 ? "" : "s"}` : "Not used by a rule"}</span>
          </button>
        ))}
        {canEdit && <button className="btn-ghost btn-sm mt-2 w-full" onClick={create}>＋ New template</button>}
      </aside>

      {draft && sel && (
        <section className="space-y-3 rounded-2xl border border-grey-soft bg-white p-5">
          <label className="block text-[13px] text-grey-text">Template name
            <input className="input mt-1 py-2 text-[14px]" value={draft.name} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label className="block text-[13px] text-grey-text">Subject line
            <input ref={subjectRef} className="input mt-1 py-2 text-[14px]" value={draft.subject} disabled={!canEdit}
              onFocus={() => (lastFocus.current = "subject")} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
          </label>
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-1">
              <span className="mr-2 text-[13px] text-grey-text">Message</span>
              {[
                ["B", () => insert("bold text", ["**", "**"]), "Bold"],
                ["Link", () => insert("link text", ["[", "](https://)"]), "Link"],
                ["• List", () => insert("\n- First item\n- Second item\n"), "Bulleted list"],
                ["Button", () => insert("\n\n[[button:Upload your documents|{{uploadLink}}]]\n\n"), "Button"],
              ].map(([l, fn, title]) => (
                <button key={String(l)} type="button" title={String(title)} disabled={!canEdit} onClick={fn as () => void}
                  className="rounded-lg border border-grey-soft px-2 py-0.5 text-[13px] hover:border-grey">{String(l)}</button>
              ))}
            </div>
            <textarea ref={bodyRef} rows={18} disabled={!canEdit} className="input font-mono text-[13.5px] leading-relaxed"
              value={draft.body} onFocus={() => (lastFocus.current = "body")} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            <p className="help">Blank line = new paragraph · **bold** · [text](https://…) · lines starting with “- ” become a list · [[button:Label|URL]]</p>
          </div>
          <details className="rounded-xl border border-grey-soft p-3" open>
            <summary className="cursor-pointer text-[14px]">Personalization variables — click to insert</summary>
            {groups.map(([scope, label]) => (
              <div key={scope} className="mt-2">
                <p className="text-[12px] uppercase tracking-wide text-grey-text">{label}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {VARIABLES.filter((v) => v.scope === scope).map((v) => (
                    <button key={v.key} type="button" title={`${v.label} — e.g. ${v.sample}`} disabled={!canEdit} onClick={() => insert(`{{${v.key}}}`)}
                      className="rounded-full bg-brand-tint px-2.5 py-0.5 font-mono text-[12px] text-brand-deep hover:bg-brand-teal/25">{`{{${v.key}}}`}</button>
                  ))}
                </div>
              </div>
            ))}
            <p className="mt-2 text-[12.5px] text-grey-text">Any form answer is also available as <code>{"{{answers.field_id}}"}</code> (for example <code>{"{{answers.preferred_city_county}}"}</code>). Date of birth, SSN and account numbers are never available.</p>
          </details>
          {preview?.warnings.length ? <p className="text-[13.5px] text-[#8A4B00]">▲ Unknown variable{preview.warnings.length > 1 ? "s" : ""}: {preview.warnings.map((w) => `{{${w}}}`).join(", ")} — will be left blank.</p> : null}
          {msg && <p className="text-[14px] text-grey-text" role="status">{msg}</p>}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-primary" disabled={!dirty} onClick={save}>Save template</button>
              <button className="btn-ghost" onClick={sendTest}>Send test to {ownerEmail || "me"}</button>
              {!sel.system && <button className="ml-auto text-[14px] text-[#9A2A1E] underline" onClick={remove}>Delete</button>}
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-grey-soft bg-white">
        <div className="flex items-center justify-between border-b border-grey-soft px-4 py-2.5">
          <p className="text-[14px]">Live preview <span className="text-grey-text">· sample data</span></p>
          <label className="flex items-center gap-2 text-[13px] text-grey-text">
            <input type="checkbox" className="h-4 w-4 accent-[#00788A]" checked={neutral} onChange={(e) => setNeutral(e.target.checked)} /> Neutral (safety) layout
          </label>
        </div>
        {preview && (
          <>
            <p className="border-b border-grey-soft px-4 py-2 text-[13.5px]"><span className="text-grey-text">Subject:</span> {preview.subject}</p>
            <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[720px] w-full rounded-b-2xl bg-cream" />
          </>
        )}
      </section>
    </div>
  );
}

// ── Delivery log ─────────────────────────────────────────

function Log({ canEdit }: { canEdit: boolean }) {
  const [data, setData] = useState<{ events: EventRow[]; counts: Record<string, number> } | null>(null);
  const [filter, setFilter] = useState("");
  const load = () => api<{ events: EventRow[]; counts: Record<string, number> }>(`/api/portal/emails/events${filter ? `?status=${filter}` : ""}`).then(setData);
  useEffect(() => {
    load();
  }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (id: string, action: string) => {
    await api("/api/portal/emails/events", { method: "POST", body: { id, action } });
    load();
  };
  return (
    <section className="rounded-2xl border border-grey-soft bg-white">
      <div className="flex flex-wrap gap-2 border-b border-grey-soft p-4">
        {["", "queued", "sent", "failed", "cancelled"].map((s) => (
          <button key={s} onClick={() => setFilter(s)} aria-pressed={filter === s}
            className={clsx("rounded-full border px-3 py-1 text-[13.5px]", filter === s ? "border-brand-strong bg-brand-tint" : "border-grey-soft")}>
            {s ? s[0].toUpperCase() + s.slice(1) : "All"} {s && data?.counts[s] !== undefined ? <span className="tabular-nums text-grey-text">· {data.counts[s]}</span> : null}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-[13.5px]">
          <thead className="bg-[#F2F6F7] text-[12px] uppercase tracking-wide text-grey-text">
            <tr>{["Status", "When", "Application", "To", "Subject / rule", ""].map((h) => <th key={h} className="px-4 py-2.5 font-normal">{h}</th>)}</tr>
          </thead>
          <tbody>
            {data?.events.map((e) => (
              <tr key={e.id} className="border-t border-grey-soft align-top">
                <td className="px-4 py-2.5">{e.status}{e.attempts > 1 ? <span className="text-grey-text"> · {e.attempts} tries</span> : null}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{e.sentAt ? fmtDate(e.sentAt, true) : `due ${fmtDate(e.scheduledFor, true)}`}</td>
                <td className="px-4 py-2.5 tabular-nums">{e.application?.trackingNumber ?? "—"}</td>
                <td className="px-4 py-2.5">{e.recipient}</td>
                <td className="px-4 py-2.5">
                  {e.subject ?? <span className="text-grey-text">{e.templateKey}</span>}
                  <span className="block text-[12px] text-grey-text">{e.rule?.name ?? e.workflow}</span>
                  {e.error && <span className="block text-[12px] text-[#9A2A1E]">{e.error}</span>}
                </td>
                <td className="px-4 py-2.5 text-right">
                  {canEdit && e.status === "failed" && <><button className="btn-ghost btn-sm" onClick={() => act(e.id, "retry")}>Retry</button> <button className="btn-ghost btn-sm" onClick={() => act(e.id, "cancel")}>Dismiss</button></>}
                  {canEdit && e.status === "queued" && <button className="btn-ghost btn-sm" onClick={() => act(e.id, "cancel")}>Cancel</button>}
                </td>
              </tr>
            ))}
            {data && !data.events.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-grey-text">No emails yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
