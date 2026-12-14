// Shared by the browser (real-time validation, conditional display) and the
// server (authoritative validation on submit). Pure functions, no I/O.
import rawSchema from "./schema.json";
import type { Answers, Condition, Field, FormSchema, Option, Step } from "./types";
import { US_STATES } from "./us-states";

export const schema = rawSchema as unknown as FormSchema;

// ── Field lookup ────────────────────────────────────────

export function stepFields(step: Step): Field[] {
  return [...(step.fields ?? []), ...(step.groups ?? []).flatMap((g) => g.fields)];
}

export const allFields: Field[] = schema.steps.flatMap(stepFields);
export const fieldById = new Map(allFields.map((f) => [f.id, f]));

export function optionsFor(field: Field, answers: Answers): Option[] {
  if (field.options === "US_STATES") return US_STATES;
  if (field.options) return field.options;
  if (field.optionsFrom) {
    const src = fieldById.get(field.optionsFrom);
    const picked = asArray(answers[field.optionsFrom]);
    const opts = (src?.options as Option[] | undefined) ?? [];
    return opts.filter((o) => picked.includes(o.value));
  }
  return [];
}

// ── Values ──────────────────────────────────────────────

export function asArray(v: unknown): string[] {
  return Array.isArray(v) ? (v as string[]) : [];
}

export function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "boolean") return v === false;
  return false;
}

export function num(v: unknown): number {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

// ── Conditions ──────────────────────────────────────────

/** `scope` is a repeater item; its keys shadow top-level answers. */
export function evaluate(cond: Condition | undefined, answers: Answers, scope?: Answers): boolean {
  if (!cond) return true;
  if ("not" in cond) return !evaluate(cond.not, answers, scope);
  if ("all" in cond) return cond.all.every((c) => evaluate(c, answers, scope));
  if ("any" in cond) return cond.any.some((c) => evaluate(c, answers, scope));
  const v = scope && cond.field in scope ? scope[cond.field] : answers[cond.field];
  switch (cond.op) {
    case "eq":
      return v === cond.value;
    case "neq":
      return v !== cond.value;
    case "in":
      return Array.isArray(cond.value) && (cond.value as unknown[]).includes(v);
    case "includes":
      return asArray(v).includes(cond.value as string);
    case "includesAny":
      return asArray(v).some((x) => (cond.value as string[]).includes(x));
    case "notEmpty":
      return !isEmpty(v);
  }
}

export function isStepVisible(step: Step, a: Answers) {
  return evaluate(step.showIf, a);
}
export function isVisible(f: Field, a: Answers, scope?: Answers) {
  return evaluate(f.showIf, a, scope);
}
export function isRequired(f: Field, a: Answers, scope?: Answers) {
  if (!isVisible(f, a, scope)) return false;
  if (f.required) return true;
  return f.requiredIf ? evaluate(f.requiredIf, a, scope) : false;
}

export function visibleSteps(a: Answers): Step[] {
  return schema.steps.filter((s) => isStepVisible(s, a));
}

// ── Computed values & prefills ──────────────────────────

const EXPENSES = [
  "exp_rent_mortgage", "exp_electric", "exp_water_sewer", "exp_gas_heating", "exp_food", "exp_transportation",
  "exp_childcare", "exp_medical", "exp_phone_internet", "exp_debt", "exp_other",
];

export function computed(id: string, a: Answers): number | string {
  switch (id) {
    case "household_size":
      return Array.isArray(a.household_members) ? a.household_members.length : 0;
    case "exp_total":
      return EXPENSES.reduce((s, k) => s + num(a[k]), 0);
    case "total_requested":
      return (Array.isArray(a.financial_line_items) ? (a.financial_line_items as Answers[]) : []).reduce(
        (s, r) => s + num(r.amount_requested), 0);
    default:
      return "";
  }
}

/** Defaults derived from earlier answers; applied only while the target is empty. */
export function derivedDefault(id: string, a: Answers): unknown {
  const name = [a.legal_first_name, a.legal_last_name].filter(Boolean).join(" ");
  switch (id) {
    case "printed_name":
      return name || undefined;
    case "preferred_contact_number":
      return a.phone;
    case "total_household_monthly_income": {
      const t = num(a.gross_monthly_income) + num(a.other_household_income);
      return t ? t.toFixed(2) : undefined;
    }
    case "ref_agency":
      return a.referring_agency_worker;
    case "applicant_signature_date":
    case "co_applicant_signature_date":
      return todayISO();
    case "state":
      return "NC";
    case "primary_language":
      return "English";
    default:
      return undefined;
  }
}

export function todayISO(d = new Date()): string {
  const tz = "America/New_York";
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// ── Validation ──────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizePhone(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
}

function resolveDate(s: string | undefined): string | undefined {
  return s === "today" ? todayISO() : s;
}

function ageOn(dob: string, today: string): number {
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** Returns an error message or null. */
export function validateField(f: Field, value: unknown, a: Answers, scope?: Answers): string | null {
  if (!isVisible(f, a, scope)) return null;
  if (f.type === "content_block" || f.type === "computed") return null;
  const required = isRequired(f, a, scope);

  if (f.type === "checkbox") return required && value !== true ? "Please check this box to continue." : null;

  if (f.type === "checkbox_group") {
    const arr = asArray(value);
    if (required && arr.length === 0) return "Please choose at least one option.";
    if (f.minSelected && (required || arr.length > 0) && arr.length < f.minSelected)
      return f.minSelected === optionsFor(f, a).length
        ? "Please check every box to continue."
        : `Please choose at least ${f.minSelected}.`;
    return null;
  }

  if (f.type === "repeater") {
    const rows = Array.isArray(value) ? (value as Answers[]) : [];
    if (required && rows.length < (f.minItems ?? 1))
      return `Please add at least ${f.minItems ?? 1} ${f.minItems === 1 || !f.minItems ? "entry" : "entries"}.`;
    if (f.maxItems && rows.length > f.maxItems) return `Please add no more than ${f.maxItems}.`;
    for (const row of rows)
      for (const sub of f.itemFields ?? [])
        if (validateField(sub, row[sub.id], a, row)) return "Please complete the highlighted rows.";
    return null;
  }

  if (f.type === "file") {
    const files = Array.isArray(value) ? value : [];
    // Missing uploads never block submission (status becomes "info requested"),
    // but we still show the requirement in the UI.
    if (f.maxFiles && files.length > f.maxFiles) return `Up to ${f.maxFiles} files.`;
    return null;
  }

  if (isEmpty(value)) return required ? "This field is required." : null;
  const s = String(value).trim();

  if (f.maxLength && s.length > f.maxLength) return `Please keep this under ${f.maxLength} characters.`;

  switch (f.type) {
    case "email":
      if (!EMAIL_RE.test(s)) return "Please enter a valid email address, like name@example.com.";
      break;
    case "tel":
      if (normalizePhone(s).length !== 10) return "Please enter a 10-digit phone number.";
      break;
    case "currency":
    case "number": {
      const n = num(s);
      if (!/^\$?\s*[\d,]*(\.\d{0,2})?$/.test(s) && f.type === "currency") return "Please enter a dollar amount, like 1250.00.";
      if (f.type === "number" && !/^-?\d+(\.\d+)?$/.test(s)) return "Please enter a number.";
      const min = f.validation?.min ?? f.min;
      const max = f.validation?.max;
      if (min !== undefined && n < min) return `Must be ${min} or more.`;
      if (max !== undefined && n > max) return `Must be ${max} or less.`;
      break;
    }
    case "date": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) return "Please enter a valid date.";
      const min = resolveDate(f.validation?.minDate);
      const max = resolveDate(f.validation?.maxDate);
      if (min && s < min) return "Please choose today or a later date.";
      if (max && s > max) return "This date can't be in the future.";
      if (f.validation?.minAgeYears && ageOn(s, todayISO()) < f.validation.minAgeYears)
        return `Applicants must be at least ${f.validation.minAgeYears}.`;
      break;
    }
    case "select":
    case "radio": {
      const opts = optionsFor(f, a);
      if (opts.length && !opts.some((o) => o.value === s)) return "Please choose one of the options.";
      break;
    }
    case "signature": {
      // Typed e-signature must start with the legal first name and end with the
      // legal last name (a middle name or initial in between is fine).
      if (f.mustMatch && f.id === "applicant_signature") {
        const norm = (x: unknown) => String(x ?? "").trim().toLowerCase().replace(/\s+/g, " ");
        const first = norm(a.legal_first_name);
        const last = norm(a.legal_last_name);
        const got = norm(s);
        if (first && last && !(got.startsWith(first) && got.endsWith(last)))
          return "Please type your full legal name as entered in step 1.";
      }
      break;
    }
  }
  if (f.validation?.pattern && !new RegExp(f.validation.pattern).test(s)) {
    if (f.id === "ssn_last4") return "Enter exactly 4 digits.";
    if (f.id === "zip") return "Enter a 5-digit ZIP code.";
    return "Please check the format.";
  }
  return null;
}

export function validateStep(step: Step, a: Answers): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!isStepVisible(step, a)) return errors;
  for (const f of stepFields(step)) {
    const e = validateField(f, a[f.id], a);
    if (e) errors[f.id] = e;
  }
  return errors;
}

export function validateAll(a: Answers): Record<string, string> {
  return Object.assign({}, ...schema.steps.map((s) => validateStep(s, a)));
}

/** Remove answers for hidden steps/fields and unknown keys so stored data matches what the applicant saw. */
export function pruneHidden(a: Answers): Answers {
  const out: Answers = {};
  for (const step of visibleSteps(a)) {
    for (const f of stepFields(step)) {
      if (f.type === "content_block" || !isVisible(f, a)) continue;
      if (f.type === "computed") {
        out[f.id] = computed(f.id, a);
        continue;
      }
      let v = a[f.id];
      if (f.type === "repeater" && Array.isArray(v)) {
        v = (v as Answers[]).map((row) => {
          const r: Answers = {};
          for (const sub of f.itemFields ?? []) if (isVisible(sub, a, row) && row[sub.id] !== undefined) r[sub.id] = row[sub.id];
          return r;
        });
      }
      if (v !== undefined) out[f.id] = v;
    }
  }
  return out;
}

// ── Priority (spec: Safety > Urgent > Standard) ─────────

export function computePriority(a: Answers): "safety" | "urgent" | "standard" {
  const situation = asArray(a.current_situation);
  if (situation.includes("dv_unsafe")) return "safety";
  if (situation.some((s) => ["unhoused", "not_meant_for_habitation", "facing_eviction"].includes(s))) return "urgent";
  const soon = (d: unknown) => {
    if (typeof d !== "string" || !d) return false;
    const days = (Date.parse(d) - Date.parse(todayISO())) / 864e5;
    return days >= 0 && days <= 7;
  };
  if (soon(a.prop_payment_deadline)) return "urgent";
  if (Array.isArray(a.utilities) && (a.utilities as Answers[]).some((u) => soon(u.shutoff_deadline))) return "urgent";
  return "standard";
}

/** Documents the applicant should have provided but didn't. */
export function missingRequiredDocs(a: Answers): Field[] {
  const docs = schema.steps.find((s) => s.id === "s9_documents");
  if (!docs) return [];
  return stepFields(docs).filter((f) => f.type === "file" && isRequired(f, a) && !(Array.isArray(a[f.id]) && (a[f.id] as unknown[]).length));
}
