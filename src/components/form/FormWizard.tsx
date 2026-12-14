"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import type { Answers, Field, Step } from "@/lib/form/types";
import {
  asArray, derivedDefault, isEmpty, isVisible, schema, stepFields, validateField, validateStep, visibleSteps,
} from "@/lib/form/logic";
import { FieldView } from "./fields";
import { Confirmation, type SubmitResult } from "./Confirmation";

const DRAFT_KEY = "ffh-application-draft-2026-27";
const NEVER_SAVE = new Set(["ssn_last4", "date_of_birth"]);
const SHORT_TYPES = new Set(["text", "email", "tel", "date", "currency", "number", "select"]);

function newSession() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** "Current Housing Situation" → ["Current Housing", "Situation"] — the last word gets the brand accent, as on the site. */
function splitTitle(t: string): [string, string] {
  const i = t.lastIndexOf(" ");
  return i < 0 ? ["", t] : [t.slice(0, i + 1), t.slice(i + 1)];
}

export function FormWizard({ embedded = false }: { embedded?: boolean }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [stepIdx, setStepIdx] = useState(-1); // -1 = welcome screen
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState<Record<string, boolean>>({}); // step id → reveal all errors
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [draftFound, setDraftFound] = useState<{ answers: Answers; stepId?: string; savedAt: string } | null>(null);
  const [uploadSession, setUploadSession] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const topRef = useRef<HTMLDivElement>(null);

  const steps = useMemo(() => visibleSteps(answers), [answers]);
  const step: Step | undefined = stepIdx >= 0 ? steps[Math.min(stepIdx, steps.length - 1)] : undefined;
  const isLast = stepIdx === steps.length - 1;

  // ── Upload session + draft restore ──
  useEffect(() => {
    try {
      const s = sessionStorage.getItem("ffh-upload-session") ?? newSession();
      sessionStorage.setItem("ffh-upload-session", s);
      setUploadSession(s);
    } catch {
      setUploadSession(newSession());
    }
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) setDraftFound(JSON.parse(raw));
    } catch {
      /* storage blocked — continue without drafts */
    }
    // Deep links from the website's service cards: /apply?assist=security_deposit,first_month_rent
    const allowed = new Set(
      ((schema.steps[0].fields ?? []).find((f) => f.id === "assistance_requested")?.options as { value: string }[] | undefined ?? []).map((o) => o.value),
    );
    const assist = new URLSearchParams(window.location.search).get("assist");
    const picked = (assist ?? "").split(",").map((x) => x.trim()).filter((x) => allowed.has(x));
    if (picked.length) setAnswers((a) => (a.assistance_requested ? a : { ...a, assistance_requested: picked }));
  }, []);

  // ── Autosave (never SSN, DOB or files) ──
  useEffect(() => {
    if (stepIdx < 0 || result) return;
    const t = setTimeout(() => {
      try {
        const fileIds = new Set(stepFields(schema.steps.find((s) => s.id === "s9_documents")!).map((f) => f.id));
        const safe = Object.fromEntries(Object.entries(answers).filter(([k]) => !NEVER_SAVE.has(k) && !fileIds.has(k)));
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ answers: safe, stepId: step?.id, savedAt: new Date().toISOString() }));
      } catch {
        /* ignore */
      }
    }, 600);
    return () => clearTimeout(t);
  }, [answers, stepIdx, step?.id, result]);

  // ── Tell a parent Wix page how tall we are, so the iframe never scrolls ──
  useEffect(() => {
    if (!embedded || typeof window === "undefined" || window.parent === window) return;
    // Report the content height (body), not documentElement.scrollHeight: the latter can never be
    // smaller than the iframe itself, so the frame would grow but never shrink on shorter steps.
    const post = () =>
      window.parent.postMessage({ type: "ffh-form-height", height: Math.ceil(document.body.getBoundingClientRect().height) }, "*");
    const ro = new ResizeObserver(post);
    ro.observe(document.body);
    post();
    return () => ro.disconnect();
  }, [embedded]);

  const scrollTop = useCallback(() => {
    if (embedded && window.parent !== window) window.parent.postMessage({ type: "ffh-form-scroll-top" }, "*");
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [embedded]);

  // ── Defaults & seeding when a step opens ──
  useEffect(() => {
    if (!step) return;
    setAnswers((a) => {
      const next = { ...a };
      for (const f of stepFields(step)) {
        if (next[f.id] === undefined || next[f.id] === "") {
          const d = derivedDefault(f.id, next);
          if (d !== undefined && d !== "") next[f.id] = d;
        }
      }
      if (step.id === "s2_household" && !Array.isArray(next.household_members)) {
        next.household_members = [
          { full_name: [next.legal_first_name, next.legal_middle_name, next.legal_last_name].filter(Boolean).join(" "), relationship: "self" },
        ];
      }
      if (step.id === "s6_financial" && next.financial_types === undefined) {
        const map: Record<string, string> = { security_deposit: "security_deposit", first_month_rent: "first_month_rent", utility_deposit: "utility_deposit", utility_reconnection: "utility_reconnection" };
        next.financial_types = asArray(next.assistance_requested).map((v) => map[v]).filter(Boolean);
      }
      if (step.id === "s8_utilities" && !Array.isArray(next.utilities)) next.utilities = [{}];
      return next;
    });
  }, [step?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setValue = (id: string, v: unknown) =>
    setAnswers((a) => {
      const next = { ...a, [id]: v };
      // Keep one line item per selected financial assistance type.
      if (id === "financial_types") {
        const types = asArray(v);
        const rows = (Array.isArray(a.financial_line_items) ? (a.financial_line_items as Answers[]) : []).filter((r) =>
          types.includes(String(r.assistance_type)),
        );
        for (const t of types) if (!rows.some((r) => r.assistance_type === t)) rows.push({ assistance_type: t });
        next.financial_line_items = rows;
      }
      return next;
    });

  const errorsFor = (s: Step) => validateStep(s, answers);
  const visibleError = (f: Field) =>
    step && (showAll[step.id] || touched[f.id]) ? validateField(f, answers[f.id], answers) : null;

  function goNext() {
    if (!step) return setStepIdx(0);
    const errs = errorsFor(step);
    if (Object.keys(errs).length) {
      setShowAll((s) => ({ ...s, [step.id]: true }));
      requestAnimationFrame(() => {
        const first = stepFields(step).find((f) => errs[f.id]);
        const el = first && (document.getElementById(first.id) ?? document.querySelector(`[name="${first.id}"]`));
        (el as HTMLElement | null)?.focus();
        (el as HTMLElement | null)?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }
    if (isLast) return submit();
    setStepIdx((i) => i + 1);
    scrollTop();
  }

  function goBack() {
    setStepIdx((i) => Math.max(-1, i - 1));
    scrollTop();
  }

  function jumpTo(i: number) {
    // Only allow jumping back, or forward over steps that are already valid.
    if (i <= stepIdx || steps.slice(0, i).every((s) => !Object.keys(errorsFor(s)).length)) {
      setStepIdx(i);
      scrollTop();
    }
  }

  async function submit() {
    // Re-check every step; jump to the first that still has problems.
    const bad = steps.findIndex((s) => Object.keys(errorsFor(s)).length);
    if (bad >= 0) {
      setShowAll((s) => ({ ...s, [steps[bad].id]: true }));
      setStepIdx(bad);
      scrollTop();
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, uploadSession, website: honeypot }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setResult({ kind: "duplicate", message: data.message });
      } else if (res.status === 422 && data.errors) {
        const ids = Object.keys(data.errors);
        const idx = steps.findIndex((s) => stepFields(s).some((f) => ids.includes(f.id)));
        setShowAll(Object.fromEntries(steps.map((s) => [s.id, true])));
        if (idx >= 0) setStepIdx(idx);
        setSubmitError(data.error);
        return;
      } else if (!res.ok) {
        throw new Error(data.error ?? "Something went wrong.");
      } else {
        setResult({ kind: "ok", ...data });
      }
      try {
        localStorage.removeItem(DRAFT_KEY);
        sessionStorage.removeItem("ffh-upload-session");
      } catch {
        /* ignore */
      }
      scrollTop();
    } catch (e) {
      setSubmitError((e as Error).message || "We couldn't send your application. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) return <Confirmation result={result} />;

  // ── Welcome screen ──
  if (stepIdx < 0) {
    return (
      <div ref={topRef} className="mx-auto max-w-3xl px-4 py-10 sm:px-8 sm:py-14">
        <div className="animate-step-in">
          <p className="eyebrow mb-3">2026–27 Program Year</p>
          <h1 className="h-display text-[40px] leading-[1.1] sm:text-[54px]">
            Housing Assistance <span className="text-brand-strong">Application</span>
          </h1>
          <p className="mt-4 max-w-2xl text-[18px]">
            We&rsquo;re here to offer a hand up to families seeking stability, dignity, and a fresh start through safe housing and God&rsquo;s love.
          </p>
          <p className="mt-2 text-[15px] text-grey-text">{schema.subtitle}</p>

          <div className="mt-8 space-y-3">
            {schema.notices.map((n) => (
              <div key={n.id} role="note" className="flex gap-3 rounded-2xl border border-[#D3DCDF] bg-cream p-4 text-[15px]">
                <span aria-hidden className="mt-0.5 text-[18px]">!</span>
                <p>{n.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              ["About 20–30 minutes", "Your progress saves on this device as you go."],
              ["Have these ready", "Photo ID, proof of income, and your lease or notice."],
              ["One per household", "Only one application is needed for this program year."],
            ].map(([h, t]) => (
              <div key={h} className="card p-5">
                <p className="font-display font-bold text-[19px]">{h}</p>
                <p className="mt-1 text-[15px] text-grey-text">{t}</p>
              </div>
            ))}
          </div>

          {draftFound && (
            <div className="mt-8 rounded-2xl border border-brand-strong bg-brand-tint p-5">
              <p className="font-display font-bold text-[20px]">Welcome back</p>
              <p className="mt-1 text-[15px]">
                You started an application on this device on{" "}
                {new Date(draftFound.savedAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}. For your privacy, your date
                of birth, SSN digits and documents weren&rsquo;t saved.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  className="btn-primary"
                  onClick={() => {
                    setAnswers(draftFound.answers);
                    const vs = visibleSteps(draftFound.answers);
                    setStepIdx(Math.max(0, vs.findIndex((s) => s.id === draftFound.stepId)));
                    setDraftFound(null);
                  }}
                >
                  Continue where I left off
                </button>
                <button
                  className="btn-ghost"
                  onClick={() => {
                    try {
                      localStorage.removeItem(DRAFT_KEY);
                    } catch {}
                    setDraftFound(null);
                  }}
                >
                  Start over
                </button>
              </div>
            </div>
          )}

          {!draftFound && (
            <button className="btn-primary mt-10 px-10" onClick={goNext}>
              Begin application
            </button>
          )}

          <div className="mt-12 grid gap-6 sm:grid-cols-2">
            <blockquote className="border-l-4 border-brand-teal pl-5">
              <p className="mb-1 text-[13px] uppercase tracking-[0.12em] text-grey-text">Our Mission</p>
              <p className="font-display font-bold text-[18px] italic leading-snug">{schema.introContent.mission}</p>
            </blockquote>
            <blockquote className="border-l-4 border-brand-teal pl-5">
              <p className="mb-1 text-[13px] uppercase tracking-[0.12em] text-grey-text">Our Vision</p>
              <p className="font-display font-bold text-[18px] italic leading-snug">{schema.introContent.vision}</p>
            </blockquote>
          </div>
        </div>
      </div>
    );
  }

  if (!step) return null;
  const [lead, accent] = splitTitle(step.title);
  const stepErrors = showAll[step.id] ? errorsFor(step) : {};
  const errCount = Object.keys(stepErrors).length;
  const pct = Math.round(((stepIdx + 1) / steps.length) * 100);

  const renderField = (f: Field) => (
    <div key={f.id} className={clsx(!SHORT_TYPES.has(f.type) && "sm:col-span-2")}>
      <FieldView
        field={f}
        name={f.id}
        value={answers[f.id]}
        answers={answers}
        error={visibleError(f)}
        onChange={(v) => setValue(f.id, v)}
        // Live-validate only fields the person has typed in. Empty required fields are
        // flagged on Continue, so a "required" message never shifts the layout mid-click.
        onBlur={() => !isEmpty(answers[f.id]) && setTouched((t) => ({ ...t, [f.id]: true }))}
        uploadSession={uploadSession}
      />
    </div>
  );

  return (
    <div ref={topRef} className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-8 sm:py-10 lg:grid-cols-[250px_1fr]">
      {/* Step list (desktop) */}
      <nav aria-label="Application steps" className="hidden lg:block">
        <ol className="sticky top-6 space-y-0.5">
          {steps.map((s, i) => {
            const done = i < stepIdx;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => jumpTo(i)}
                  aria-current={i === stepIdx ? "step" : undefined}
                  className={clsx(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[14px] transition-colors",
                    i === stepIdx ? "bg-brand-tint font-normal text-ink" : "text-grey-text hover:bg-grey-soft/60",
                  )}
                >
                  <span
                    className={clsx(
                      "flex h-6 w-6 flex-none items-center justify-center rounded-full border text-[12px]",
                      done ? "border-brand-strong bg-brand-strong text-white" : i === stepIdx ? "border-brand-strong text-brand-strong" : "border-grey",
                    )}
                  >
                    {done ? "✓" : i + 1}
                  </span>
                  <span className="leading-tight">{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="min-w-0">
        {/* Progress */}
        <div className="mb-6">
          <div className="flex items-baseline justify-between text-[14px] text-grey-text">
            <span>
              Step {stepIdx + 1} of {steps.length}
            </span>
            <span className="tabular-nums">{pct}%</span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-grey-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Application progress">
            <div className="h-2 rounded-full bg-brand-teal transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <section key={step.id} className="animate-step-in" aria-labelledby={`${step.id}-title`}>
          <h2 id={`${step.id}-title`} className="h-display text-[34px] leading-tight sm:text-[44px]">
            {lead}
            <span className="text-brand-strong">{accent}</span>
          </h2>
          {step.intro && <p className="mt-3 text-[16px]">{step.intro}</p>}
          {step.helpText && <p className="mt-3 text-[16px] text-grey-text">{step.helpText}</p>}
          {step.notice && (
            <div role="note" className="mt-4 rounded-2xl border border-[#D3DCDF] bg-cream p-4 text-[15px]">
              {step.notice}
            </div>
          )}
          {step.id === "s3_current_housing" && (answers.current_situation as string[] | undefined)?.includes("dv_unsafe") && (
            <div role="note" className="mt-4 rounded-2xl border border-brand-strong bg-brand-tint p-4 text-[15px]">
              Your safety matters to us. Emails about this application will come from a plain sender with no housing details. If you are in danger now, call 911.
              For confidential support any time, call the National Domestic Violence Hotline at 1-800-799-7233.
            </div>
          )}

          {errCount > 0 && (
            <div role="alert" className="mt-6 rounded-2xl border border-[#A3361F] bg-[#FBECE8] p-4 text-[15px] text-[#7A271A]">
              Please check {errCount === 1 ? "the highlighted field" : `${errCount} highlighted fields`} before continuing.
            </div>
          )}
          {submitError && isLast && (
            <div role="alert" className="mt-6 rounded-2xl border border-[#A3361F] bg-[#FBECE8] p-4 text-[15px] text-[#7A271A]">
              {submitError}
            </div>
          )}

          <div className="mt-8 space-y-10">
            {step.fields && <div className="grid gap-5 sm:grid-cols-2">{step.fields.map(renderField)}</div>}
            {step.groups?.map((g) =>
              g.fields.some((f) => isVisible(f, answers)) ? (
                <div key={g.id}>
                  {g.title && <h3 className="h-display mb-4 border-b border-grey-soft pb-2 text-[24px]">{g.title}</h3>}
                  <div className="grid gap-5 sm:grid-cols-2">{g.fields.map(renderField)}</div>
                </div>
              ) : null,
            )}
          </div>

          {/* Honeypot: hidden from people and assistive tech */}
          <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Website
              <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
            </label>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-grey-soft pt-6">
            <button type="button" className="btn-ghost" onClick={goBack}>
              Back
            </button>
            <button type="button" className="btn-primary min-w-[180px]" onClick={goNext} disabled={submitting}>
              {submitting ? "Sending…" : isLast ? "Submit application" : "Continue"}
            </button>
          </div>
          <p className="mt-4 text-center text-[13px] text-grey-text lg:text-right">Saved on this device as you go.</p>
        </section>
      </div>
    </div>
  );
}
