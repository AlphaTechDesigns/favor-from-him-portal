import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { renderEmail, unknownVariables } from "@/lib/email/render";
import { sampleContext, VARIABLES } from "@/lib/email/variables";
import { applicationContext } from "@/lib/email/context";
import { deliver } from "@/lib/email/send";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const Body = z.object({
  subject: z.string().max(200),
  body: z.string().max(20_000),
  applicationId: z.string().uuid().optional(),
  neutral: z.boolean().optional(),
  sendTest: z.boolean().optional(),
});

/** Live preview for the template editor (sample data, or a real application). `sendTest` emails it to the signed-in owner. */
export async function POST(req: Request) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  let ctx = sampleContext();
  if (p.data.applicationId) {
    const app = await db.application.findUnique({ where: { id: p.data.applicationId }, include: { review: true } });
    if (app) ctx = { ...ctx, ...applicationContext(app) };
  }
  const rendered = renderEmail({ subject: p.data.subject, body: p.data.body }, ctx, { neutral: p.data.neutral, appUrl: config.appUrl });
  const warnings = unknownVariables(`${p.data.subject}\n${p.data.body}`, VARIABLES.map((v) => v.key));

  if (p.data.sendTest) {
    await deliver({ to: owner.email, subject: `[Test] ${rendered.subject}`, html: rendered.html, text: rendered.text, idempotencyKey: `test:${Date.now()}` });
    await audit({ action: "email.test_send", actorId: owner.id, actorEmail: owner.email });
    return NextResponse.json({ ...rendered, warnings, sentTo: owner.email });
  }
  return NextResponse.json({ ...rendered, warnings });
}
