import { Resend } from "resend";
import { config } from "@/lib/config";

let resend: Resend | null = null;

export interface Outgoing {
  to: string;
  subject: string;
  html: string;
  text: string;
  neutral?: boolean;
  idempotencyKey: string;
}

/** A send failure. `retryable=false` means retrying can't help (bad address, rejected payload, bad key). */
export class EmailSendError extends Error {
  constructor(message: string, public retryable: boolean, public code?: string) {
    super(message);
  }
}

// Resend error names that will fail identically on every retry.
const PERMANENT = new Set([
  "validation_error", "missing_required_field", "invalid_parameter", "invalid_from_address", "invalid_to_address",
  "invalid_api_key", "restricted_api_key", "missing_api_key", "invalid_access", "not_found",
]);

/**
 * Transport selection:
 *  - RESEND_API_KEY set           → send through Resend (with a 24-hour idempotency key, so a
 *                                   retry after a crash can never deliver the same email twice)
 *  - EMAIL_TRANSPORT=log          → print to the server log (local development / QA only)
 *  - neither, NODE_ENV=production → throw: a misconfigured server must not pretend emails went out
 */
export async function deliver(m: Outgoing): Promise<{ id: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.EMAIL_TRANSPORT === "log" || process.env.NODE_ENV !== "production") {
      console.log(`[email:log] to=${m.to} subject="${m.subject}"\n${m.text}\n`);
      return { id: `log-${m.idempotencyKey}` };
    }
    throw new EmailSendError("RESEND_API_KEY is not configured", false, "missing_api_key");
  }
  resend ??= new Resend(key);
  let res: Awaited<ReturnType<Resend["emails"]["send"]>>;
  try {
    res = await resend.emails.send(
      {
        from: m.neutral ? config.emailSafeFrom : config.emailFrom,
        to: [m.to],
        replyTo: config.emailReplyTo,
        subject: m.subject,
        html: m.html,
        text: m.text,
      },
      { idempotencyKey: m.idempotencyKey.slice(0, 256) },
    );
  } catch (e) {
    // Network failures, timeouts, DNS: worth retrying.
    throw new EmailSendError(`network: ${(e as Error).message}`, true, "network_error");
  }
  if (res.error || !res.data) {
    const name = (res.error as { name?: string } | null)?.name ?? "unknown_error";
    throw new EmailSendError(res.error?.message ?? "Resend returned no id", !PERMANENT.has(name), name);
  }
  return { id: res.data.id };
}
