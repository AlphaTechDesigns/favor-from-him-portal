import { NextResponse } from "next/server";
import { z } from "zod";
import { createApplication, DuplicateError, ValidationError } from "@/lib/applications";
import { clientIp } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";
import { sha256 } from "@/lib/crypto";
import { missingRequiredDocs } from "@/lib/form/logic";
import { processOutbox } from "@/lib/email/engine";

export const dynamic = "force-dynamic";

const Body = z.object({
  answers: z.record(z.unknown()),
  uploadSession: z.string().min(16).max(64),
  website: z.string().optional(), // honeypot — real people never fill it
});

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit(`submit:${sha256(ip ?? "unknown")}`, 5, 3600)))
    return NextResponse.json({ error: "Too many submissions from this connection. Please try again later." }, { status: 429 });

  const raw = await req.text();
  if (raw.length > 512_000) return NextResponse.json({ error: "Submission too large." }, { status: 413 });
  const parsed = Body.safeParse(JSON.parse(raw || "{}"));
  if (!parsed.success) return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  if (parsed.data.website) return NextResponse.json({ ok: true, trackingNumber: "FFH-0000-00000" }); // silently drop bots

  try {
    const app = await createApplication({
      answers: parsed.data.answers,
      uploadSession: parsed.data.uploadSession,
      ip,
      userAgent: req.headers.get("user-agent"),
    });
    void processOutbox().catch((e) => console.error("outbox", e)); // send E1/E2 right away; the worker is the backstop
    const a = app.answers as Record<string, unknown>;
    return NextResponse.json({
      ok: true,
      trackingNumber: app.trackingNumber,
      firstName: String(a.preferred_name || app.legalFirstName),
      email: app.email,
      missingDocuments: missingRequiredDocs(a).map((f) => f.label),
    });
  } catch (e) {
    if (e instanceof ValidationError) return NextResponse.json({ error: "Please fix the highlighted fields.", errors: e.errors }, { status: 422 });
    if (e instanceof DuplicateError) {
      void processOutbox().catch(() => {});
      return NextResponse.json(
        {
          error: "duplicate",
          message:
            "It looks like your household already has an application for the 2026–27 period. You don't need to apply again—we'll be in touch about your existing application.",
        },
        { status: 409 },
      );
    }
    console.error(e);
    return NextResponse.json({ error: "Something went wrong on our side. Please try again in a few minutes." }, { status: 500 });
  }
}
