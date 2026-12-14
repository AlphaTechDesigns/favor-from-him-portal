import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, isResponse } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Active portal users, for the "Assigned staff member" picker. */
export async function GET() {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  const users = await db.ownerUser.findMany({
    where: { active: true },
    select: { id: true, email: true, name: true },
    orderBy: { email: "asc" },
  });
  return NextResponse.json(users);
}
