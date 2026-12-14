// DEV/TEST ONLY: mint a portal session cookie for an existing owner_users row,
// so the portal can be exercised without a real Google sign-in.
//   node --env-file=.env scripts/dev-session.mjs owner@favorfromhim.org
import { encode } from "next-auth/jwt";
import { PrismaClient } from "@prisma/client";

if (process.env.NODE_ENV === "production" && !process.env.ALLOW_DEV_STORAGE) throw new Error("refusing to run in production");
const email = (process.argv[2] ?? "").toLowerCase();
const db = new PrismaClient();
const owner = await db.ownerUser.findUnique({ where: { email } });
if (!owner) throw new Error(`no owner_users row for ${email}`);
const name = process.env.COOKIE_NAME ?? "__Secure-ffh.session";
const value = await encode({
  token: { email, name: owner.name, sub: "dev", ownerId: owner.id, role: owner.role, loginAt: Date.now() },
  secret: process.env.AUTH_SECRET,
  salt: name,
  maxAge: 30 * 60,
});
console.log(JSON.stringify({ name, value }));
await db.$disconnect();
