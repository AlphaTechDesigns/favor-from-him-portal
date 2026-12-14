"use client";

import { useId, useRef, useState } from "react";
import clsx from "clsx";
import type { Answers, Field, Option, UploadedFileRef } from "@/lib/form/types";
import { asArray, computed, isRequired, isVisible, optionsFor, validateField, num } from "@/lib/form/logic";

export interface FieldProps {
  field: Field;
  value: unknown;
  answers: Answers;
  scope?: Answers;
  error?: string | null;
  name: string; // DOM id, unique per repeater row
  onChange: (v: unknown) => void;
  onBlur: () => void;
  uploadSession: string;
  uploadToken?: string;
}

const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

function formatPhone(v: string) {
  const d = v.replace(/\D/g, "").replace(/^1(?=\d{10})/, "").slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

function ErrorText({ id, error }: { id: string; error?: string | null }) {
  if (!error) return null;
  return (
    <p id={`${id}-err`} className="error-text animate-fade-in" role="alert">
      <svg aria-hidden viewBox="0 0 20 20" className="mt-[3px] h-4 w-4 flex-none fill-current">
        <path d="M10 1.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm-.9 4.2h1.8v5.6H9.1V5.7Zm0 7h1.8v1.8H9.1v-1.8Z" />
      </svg>
      {error}
    </p>
  );
}

function Label({ field, htmlFor, required, as: As = "label" }: { field: Field; htmlFor?: string; required: boolean; as?: "label" | "legend" }) {
  return (
    <As {...(As === "label" ? { htmlFor } : {})} className="field-label">
      {field.label}
      {required ? (
        <span className="ml-1 text-brand-strong" aria-hidden>
          *
        </span>
      ) : (
        <span className="ml-2 text-[13px] text-grey-text">Optional</span>
      )}
    </As>
  );
}

export function FieldView(p: FieldProps) {
  const { field, answers, scope } = p;
  if (!isVisible(field, answers, scope)) return null;
  const required = isRequired(field, answers, scope);
  const describedBy = [p.error ? `${p.name}-err` : null, field.helpText ? `${p.name}-help` : null].filter(Boolean).join(" ") || undefined;
  const help = field.helpText ? (
    <p id={`${p.name}-help`} className="help">
      {field.helpText}
    </p>
  ) : null;

  switch (field.type) {
    case "content_block":
      return <ContentBlock field={field} />;

    case "computed": {
      const v = computed(field.id, answers);
      return (
        <div className="rounded-xl bg-cream px-4 py-3">
          <p className="text-[14px] text-grey-text">{field.label}</p>
          <p className="font-display font-bold text-[22px]">{field.format === "currency" ? money(Number(v)) : String(v)}</p>
        </div>
      );
    }

    case "checkbox":
      return (
        <div>
          <label
            htmlFor={p.name}
            className={clsx(
              "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors",
              p.value === true ? "border-brand-strong bg-brand-tint" : "border-grey-soft hover:border-grey",
              p.error && "border-[#A3361F]",
            )}
          >
            <input
              id={p.name}
              type="checkbox"
              className="mt-1 h-5 w-5 flex-none accent-[#00788A]"
              checked={p.value === true}
              onChange={(e) => p.onChange(e.target.checked)}
              onBlur={p.onBlur}
              aria-invalid={!!p.error}
              aria-describedby={describedBy}
              aria-required={required}
            />
            <span className="text-[15px] leading-snug">{field.label}</span>
          </label>
          <ErrorText id={p.name} error={p.error} />
        </div>
      );

    case "checkbox_group":
      return <CheckboxGroup {...p} required={required} describedBy={describedBy} help={help} />;

    case "radio":
      return <RadioGroup {...p} required={required} describedBy={describedBy} help={help} />;

    case "select": {
      const opts = optionsFor(field, answers);
      return (
        <div>
          <Label field={field} htmlFor={p.name} required={required} />
          <select
            id={p.name}
            className={clsx("input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22><path d=%22M5 7l5 5 5-5%22 stroke=%22%2300788A%22 stroke-width=%222%22 fill=%22none%22/></svg>')] bg-[length:20px] bg-[right_14px_center] bg-no-repeat pr-10", p.error && "input-error")}
            value={String(p.value ?? "")}
            onChange={(e) => p.onChange(e.target.value)}
            onBlur={p.onBlur}
            aria-invalid={!!p.error}
            aria-describedby={describedBy}
            aria-required={required}
          >
            <option value="">Choose…</option>
            {opts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {help}
          <ErrorText id={p.name} error={p.error} />
        </div>
      );
    }

    case "textarea": {
      const s = String(p.value ?? "");
      return (
        <div>
          <Label field={field} htmlFor={p.name} required={required} />
          <textarea
            id={p.name}
            rows={4}
            className={clsx("input resize-y", p.error && "input-error")}
            value={s}
            maxLength={field.maxLength}
            onChange={(e) => p.onChange(e.target.value)}
            onBlur={p.onBlur}
            aria-invalid={!!p.error}
            aria-describedby={describedBy}
            aria-required={required}
          />
          <div className="flex justify-between">
            <div>{help}</div>
            {field.maxLength && (
              <span className="help tabular-nums">
                {s.length}/{field.maxLength}
              </span>
            )}
          </div>
          <ErrorText id={p.name} error={p.error} />
        </div>
      );
    }

    case "repeater":
      return <Repeater {...p} required={required} />;

    case "file":
      return <FileField {...p} required={required} />;

    case "signature":
      return <SignatureField {...p} required={required} describedBy={describedBy} />;

    default:
      return <TextLike {...p} required={required} describedBy={describedBy} help={help} />;
  }
}

function TextLike(p: FieldProps & { required: boolean; describedBy?: string; help: React.ReactNode }) {
  const { field } = p;
  const s = String(p.value ?? "");
  const type = field.type === "email" ? "email" : field.type === "tel" ? "tel" : field.type === "date" ? "date" : "text";
  const inputMode =
    field.type === "currency" ? "decimal" : field.type === "number" ? "numeric" : field.type === "tel" ? "tel" : (field.inputMode as React.HTMLAttributes<HTMLInputElement>["inputMode"]);
  const autoComplete: Record<string, string> = {
    legal_first_name: "given-name", legal_middle_name: "additional-name", legal_last_name: "family-name",
    email: "email", phone: "tel", phone_alt: "tel", street_address: "street-address", city: "address-level2",
    zip: "postal-code", date_of_birth: "bday",
  };
  const isMoney = field.type === "currency";
  return (
    <div>
      <Label field={field} htmlFor={p.name} required={p.required} />
      <div className="relative">
        {isMoney && <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-grey-text">$</span>}
        <input
          id={p.name}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete[field.id] ?? (field.sensitive ? "off" : undefined)}
          className={clsx("input", isMoney && "pl-8", p.error && "input-error", field.readOnly && "bg-cream")}
          placeholder={field.placeholder ?? (field.type === "tel" ? "(336) 555-0142" : isMoney ? "0.00" : undefined)}
          value={s}
          readOnly={field.readOnly}
          maxLength={field.id === "ssn_last4" ? 4 : field.maxLength}
          onChange={(e) => p.onChange(field.type === "tel" ? formatPhone(e.target.value) : e.target.value)}
          onBlur={() => {
            if (isMoney && s.trim() && Number.isFinite(num(s))) p.onChange(num(s).toFixed(2));
            p.onBlur();
          }}
          aria-invalid={!!p.error}
          aria-describedby={p.describedBy}
          aria-required={p.required}
        />
      </div>
      {p.help}
      <ErrorText id={p.name} error={p.error} />
    </div>
  );
}

function OptionCard({
  type, name, checked, label, onChange, onBlur, describedBy, invalid,
}: {
  type: "radio" | "checkbox"; name: string; checked: boolean; label: string; onChange: () => void; onBlur: () => void;
  describedBy?: string; invalid: boolean;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={clsx(
        "flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-[15px] leading-snug transition-colors",
        checked ? "border-brand-strong bg-brand-tint" : "border-grey-soft bg-white hover:border-grey",
      )}
    >
      <input
        id={id}
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        onBlur={onBlur}
        className="h-5 w-5 flex-none accent-[#00788A]"
        aria-describedby={describedBy}
        aria-invalid={invalid}
      />
      <span>{label}</span>
    </label>
  );
}

function CheckboxGroup(p: FieldProps & { required: boolean; describedBy?: string; help: React.ReactNode }) {
  const opts = optionsFor(p.field, p.answers);
  const selected = asArray(p.value);
  const exclusive = p.field.exclusiveOption;
  const toggle = (v: string) => {
    let next = selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v];
    if (exclusive && v === exclusive && next.includes(v)) next = [v];
    else if (exclusive && v !== exclusive) next = next.filter((x) => x !== exclusive);
    p.onChange(next);
  };
  return (
    <fieldset aria-describedby={p.describedBy} aria-required={p.required}>
      <Label field={p.field} required={p.required} as="legend" />
      {p.field.minSelected && p.field.minSelected === opts.length && (
        <p className="help mb-2 mt-0">Please check each box.</p>
      )}
      <div className={clsx("grid gap-2", opts.length > 4 && opts.every((o) => o.label.length < 48) && "sm:grid-cols-2")}>
        {opts.map((o) => (
          <OptionCard key={o.value} type="checkbox" name={p.name} checked={selected.includes(o.value)} label={o.label}
            onChange={() => toggle(o.value)} onBlur={p.onBlur} describedBy={p.describedBy} invalid={!!p.error} />
        ))}
      </div>
      {p.help}
      <ErrorText id={p.name} error={p.error} />
    </fieldset>
  );
}

function RadioGroup(p: FieldProps & { required: boolean; describedBy?: string; help: React.ReactNode }) {
  const opts = optionsFor(p.field, p.answers);
  const short = opts.every((o: Option) => o.label.length <= 14);
  return (
    <fieldset aria-describedby={p.describedBy} aria-required={p.required}>
      <Label field={p.field} required={p.required} as="legend" />
      <div className={clsx("grid gap-2", short ? "grid-cols-2 sm:flex sm:flex-wrap" : opts.length > 3 && "sm:grid-cols-2")}>
        {opts.map((o) => (
          <OptionCard key={o.value} type="radio" name={p.name} checked={p.value === o.value} label={o.label}
            onChange={() => p.onChange(o.value)} onBlur={p.onBlur} describedBy={p.describedBy} invalid={!!p.error} />
        ))}
      </div>
      {p.help}
      <ErrorText id={p.name} error={p.error} />
    </fieldset>
  );
}

function ContentBlock({ field }: { field: Field }) {
  return (
    <div className="rounded-2xl border-l-4 border-brand-teal bg-cream px-5 py-4 text-[15px] leading-relaxed">
      {field.label && <p className="mb-2 font-display font-bold text-[19px]">{field.label}</p>}
      {field.items ? (
        <ol className="list-decimal space-y-1.5 pl-5">
          {field.items.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      ) : (
        <p>{field.text}</p>
      )}
    </div>
  );
}

function SignatureField(p: FieldProps & { required: boolean; describedBy?: string }) {
  const s = String(p.value ?? "");
  return (
    <div>
      <Label field={p.field} htmlFor={p.name} required={p.required} />
      <input
        id={p.name}
        className={clsx("input font-display font-bold text-[22px] italic", p.error && "input-error")}
        placeholder="Type your full legal name"
        autoComplete="name"
        value={s}
        onChange={(e) => p.onChange(e.target.value)}
        onBlur={p.onBlur}
        aria-invalid={!!p.error}
        aria-describedby={p.describedBy}
        aria-required={p.required}
      />
      <p className="help">{p.field.esignConsentText ?? "By typing your name you agree this is your electronic signature."}</p>
      <ErrorText id={p.name} error={p.error} />
    </div>
  );
}

// ── Repeater (household members, line items, utilities) ──

function Repeater(p: FieldProps & { required: boolean }) {
  const rows = Array.isArray(p.value) ? (p.value as Answers[]) : [];
  const sub = p.field.itemFields ?? [];
  const [touchedRows, setTouchedRows] = useState<Record<string, boolean>>({});
  const max = p.field.maxItems ?? 20;
  const noun =
    p.field.id === "household_members" ? "person" : p.field.id === "utilities" ? "utility" : "item";
  const update = (i: number, key: string, v: unknown) => {
    const next = rows.map((r, j) => (j === i ? { ...r, [key]: v } : r));
    p.onChange(next);
  };
  return (
    <fieldset>
      <Label field={p.field} required={p.required} as="legend" />
      {p.field.helpText && <p className="help mb-3 mt-0">{p.field.helpText}</p>}
      <div className="space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="animate-step-in rounded-2xl border border-grey-soft bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display font-bold text-[18px]">
                {noun[0].toUpperCase() + noun.slice(1)} {i + 1}
              </p>
              {rows.length > (p.field.minItems ?? 0) && (
                <button type="button" className="text-[14px] text-brand-strong underline underline-offset-2" onClick={() => p.onChange(rows.filter((_, j) => j !== i))}>
                  Remove
                </button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {sub.map((f) => {
                const k = `${p.name}.${i}.${f.id}`;
                const err = touchedRows[k] || p.error ? validateField(f, row[f.id], p.answers, row) : null;
                const typed = row[f.id] !== undefined && row[f.id] !== "";
                return (
                  <div key={f.id} className={clsx(["radio", "textarea"].includes(f.type) && "sm:col-span-2")}>
                    <FieldView
                      {...p}
                      field={f}
                      name={k}
                      value={row[f.id]}
                      scope={row}
                      error={err}
                      onChange={(v) => update(i, f.id, v)}
                      onBlur={() => typed && setTouchedRows((t) => ({ ...t, [k]: true }))}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {rows.length < max && (
        <button type="button" className="btn-ghost btn-sm mt-3" onClick={() => p.onChange([...rows, {}])}>
          <span aria-hidden>＋</span> Add {rows.length ? "another" : "a"} {noun}
        </button>
      )}
      <ErrorText id={p.name} error={p.error} />
    </fieldset>
  );
}

// ── File upload ───────────────────────────────────────────

const ACCEPT_MIME: Record<string, string> = {
  ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".heic": "image/heic",
};

function FileField(p: FieldProps & { required: boolean }) {
  const files = (Array.isArray(p.value) ? p.value : []) as UploadedFileRef[];
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ name: string; pct: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const maxFiles = p.field.maxFiles ?? 5;
  const accept = (p.field.accept ?? Object.keys(ACCEPT_MIME)).join(",");

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setErr(null);
    let current = [...files];
    for (const file of Array.from(list)) {
      if (current.length >= maxFiles) {
        setErr(`Up to ${maxFiles} files for this document.`);
        break;
      }
      const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
      const mime = file.type || ACCEPT_MIME[ext] || "";
      if (!Object.values(ACCEPT_MIME).includes(mime)) {
        setErr("Please upload a PDF, JPG, PNG or HEIC file.");
        continue;
      }
      if (file.size > (p.field.maxFileMB ?? 10) * 1024 * 1024) {
        setErr(`"${file.name}" is larger than ${p.field.maxFileMB ?? 10} MB.`);
        continue;
      }
      try {
        setBusy({ name: file.name, pct: 0 });
        const res = await fetch("/api/uploads/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ docType: p.field.id, name: file.name, mime, size: file.size, uploadSession: p.uploadSession, token: p.uploadToken }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Upload failed.");
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("PUT", data.url);
          xhr.setRequestHeader("Content-Type", mime);
          xhr.upload.onprogress = (e) => e.lengthComputable && setBusy({ name: file.name, pct: Math.round((e.loaded / e.total) * 100) });
          xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error("Upload failed. Please try again.")));
          xhr.onerror = () => reject(new Error("Upload failed. Please check your connection."));
          xhr.send(file);
        });
        current = [...current, { id: data.fileId, name: file.name, size: file.size, mime }];
        p.onChange(current);
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        setBusy(null);
      }
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="field-label mb-0">
          {p.field.label}
          {p.required ? <span className="ml-1 text-brand-strong">*</span> : <span className="ml-2 text-[13px] text-grey-text">If you have it</span>}
        </p>
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(e.dataTransfer.files);
        }}
        className={clsx(
          "rounded-2xl border-2 border-dashed px-4 py-4 transition-colors",
          drag ? "border-brand-strong bg-brand-tint" : "border-grey-soft bg-white",
        )}
      >
        {files.length > 0 && (
          <ul className="mb-3 space-y-2">
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-3 rounded-xl bg-cream px-3 py-2 text-[14px]">
                <span aria-hidden className="text-brand-strong">✓</span>
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="text-grey-text tabular-nums">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                <button type="button" className="text-brand-strong underline" onClick={() => p.onChange(files.filter((x) => x.id !== f.id))} aria-label={`Remove ${f.name}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {busy ? (
          <div className="text-[14px]" aria-live="polite">
            <p className="truncate">Uploading {busy.name}… {busy.pct}%</p>
            <div className="mt-2 h-1.5 rounded-full bg-grey-soft">
              <div className="h-1.5 rounded-full bg-brand-teal transition-all" style={{ width: `${busy.pct}%` }} />
            </div>
          </div>
        ) : files.length < maxFiles ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-ghost btn-sm" onClick={() => inputRef.current?.click()}>
              Choose file{maxFiles > 1 ? "s" : ""}
            </button>
            <span className="text-[14px] text-grey-text">or drag here · PDF, JPG, PNG · up to 10 MB · take a photo on your phone</span>
          </div>
        ) : null}
        <input ref={inputRef} id={p.name} type="file" className="sr-only" accept={accept} multiple={maxFiles > 1} onChange={(e) => upload(e.target.files)} />
      </div>
      <ErrorText id={p.name} error={err ?? p.error} />
    </div>
  );
}
