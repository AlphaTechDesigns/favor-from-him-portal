import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { ABSOLUTE_TIMEOUT_MS } from "@/auth.config";
import { db } from "@/lib/db";
import type { OwnerUser } from "@prisma/client";
import { envOwnerEmails, ownerStillListed } from "@/lib/owner-auth";

type S = { ownerId?: string; loginAt?: number } | null;

/** Re-reads owner_users on every call so removing someone takes effect immediately. */
export async function currentOwner(): Promise<OwnerUser | null> {
  const session = (await auth()) as S;
  if (!session?.ownerId || !session.loginAt) return null;
  if (Date.now() - session.loginAt > ABSOLUTE_TIMEOUT_MS) return null;
  const owner = await db.ownerUser.findUnique({ where: { id: session.ownerId } });
  if (!owner?.active || !ownerStillListed(owner, envOwnerEmails())) return null;
  return owner;
}

/** For server components / pages. */
export async function requireOwner(): Promise<OwnerUser> {
  const owner = await currentOwner();
  if (!owner) redirect("/portal/login");
  return owner;
}

/** For route handlers: returns the owner or a 401/403 response. */
export async function apiOwner(opts: { role?: "owner" } = {}): Promise<OwnerUser | NextResponse> {
  const owner = await currentOwner();
  if (!owner) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (opts.role === "owner" && owner.role !== "owner") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return owner;
}

export function isResponse(x: unknown): x is NextResponse {
  return x instanceof NextResponse;
}

/** Double-submit CSRF check for portal mutations (header must equal cookie). */
export function checkCsrf(req: Request): boolean {
  const header = req.headers.get("x-csrf-token");
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)ffh\.csrf=([^;]+)/)?.[1];
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return false;
  return !!header && !!cookie && header === decodeURIComponent(cookie);
}
