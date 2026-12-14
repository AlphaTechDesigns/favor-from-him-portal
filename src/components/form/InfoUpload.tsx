"use client";

import { useState } from "react";
import type { Field, UploadedFileRef } from "@/lib/form/types";
import { FieldView } from "./fields";

export function InfoUpload(p: { token: string; firstName: string; trackingNumber: string; fields: Field[]; expires: string }) {
  const [values, setValues] = useState<Record<string, UploadedFileRef[]>>({});
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const all = Object.values(values).flat();

  async function finish() {
    setState("sending");
    const res = await fetch("/api/uploads/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: p.token, fileIds: all.map((f) => f.id) }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setState("done");
    else {
      setState("error");
      setMsg(data.error ?? "Something went wrong. Please try again.");
    }
  }

  if (state === "done")
    return (
      <div className="animate-step-in text-center">
        <h1 className="h-display text-[40px]">
          Thank you, <span className="text-brand-strong">{p.firstName}</span>
        </h1>
        <p className="mt-3 text-[17px]">We received {all.length} file{all.length === 1 ? "" : "s"} for {p.trackingNumber}. Your application is back in review.</p>
      </div>
    );

  return (
    <div className="animate-step-in">
      <h1 className="h-display text-[38px] leading-tight">
        Send your <span className="text-brand-strong">documents</span>
      </h1>
      <p className="mt-3 text-[17px]">
        Hi {p.firstName}, please upload the documents below for application <strong className="font-normal">{p.trackingNumber}</strong>. Send copies, not originals.
      </p>
      <p className="mt-1 text-[14px] text-grey-text">
        This secure link works until {new Date(p.expires).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.
      </p>
      <div className="mt-8 space-y-6">
        {p.fields.map((f) => (
          <FieldView
            key={f.id}
            field={{ ...f, required: false, showIf: undefined, requiredIf: undefined }}
            name={f.id}
            value={values[f.id] ?? []}
            answers={{}}
            onChange={(v) => setValues((s) => ({ ...s, [f.id]: v as UploadedFileRef[] }))}
            onBlur={() => {}}
            uploadSession=""
            uploadToken={p.token}
          />
        ))}
      </div>
      {state === "error" && <p className="error-text mt-4">{msg}</p>}
      <button className="btn-primary mt-8" disabled={!all.length || state === "sending"} onClick={finish}>
        {state === "sending" ? "Sending…" : `Send ${all.length || ""} file${all.length === 1 ? "" : "s"}`}
      </button>
    </div>
  );
}
