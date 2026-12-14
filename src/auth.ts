import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { decideSignIn, envOwnerEmails } from "@/lib/owner-auth";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,

    /** Deny by default — the full rule set lives in decideSignIn() (src/lib/owner-auth.ts). */
    async signIn({ account, profile }) {
      const email = String(profile?.email ?? "").trim().toLowerCase();
      const owner = email ? await db.ownerUser.findUnique({ where: { email } }) : null;
      const d = decideSignIn({
        provider: account?.provider,
        profile: profile ?? undefined,
        owner,
        envOwners: envOwnerEmails(),
        workspaceDomain: process.env.GOOGLE_WORKSPACE_DOMAIN || undefined,
      });
      if (!d.allow) {
        await audit({ action: "login.denied", actorEmail: email || null, details: { reason: d.reason } });
        return false;
      }
      const row = d.create
        ? await db.ownerUser.create({ data: { email, role: "owner", name: profile?.name ?? null, googleSub: d.pinSub, lastLoginAt: new Date() } })
        : await db.ownerUser.update({
            where: { id: d.ownerId! },
            data: { googleSub: d.pinSub, lastLoginAt: new Date(), name: owner?.name ?? profile?.name ?? null },
          });
      await audit({ action: "login.success", actorId: row.id, actorEmail: email });
      return true;
    },

    async jwt({ token, profile, trigger }) {
      if (trigger === "signIn" && profile?.email) {
        const owner = await db.ownerUser.findUnique({ where: { email: String(profile.email).toLowerCase() } });
        token.ownerId = owner?.id;
        token.role = owner?.role;
        token.loginAt = Date.now();
      }
      return token;
    },
  },
});
