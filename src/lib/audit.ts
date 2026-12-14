import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

export async function audit(e: {
  action: string;
  actorId?: string | null;
  actorEmail?: string | null;
  entity?: string;
  entityId?: string;
  ip?: string | null;
  details?: Prisma.InputJsonValue;
}) {
  try {
    await db.auditLog.create({
      data: {
        action: e.action,
        actorId: e.actorId ?? null,
        actorEmail: e.actorEmail ?? null,
        entity: e.entity,
        entityId: e.entityId,
        ip: e.ip ?? null,
        details: e.details ?? {},
      },
    });
  } catch (err) {
    console.error("audit failed", err);
  }
}

export function clientIp(req: Request): string | null {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip");
}
