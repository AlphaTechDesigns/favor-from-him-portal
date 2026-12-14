// Edge-safe Auth.js config (used by middleware). No database access here —
// the authoritative allow-list check lives in src/auth.ts (signIn callback)
// and is repeated on every request by requireOwner() in src/lib/session.ts.
import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

export const IDLE_TIMEOUT_SECONDS = 30 * 60; // 30 min idle
export const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 h absolute

export const authConfig = {
  trustHost: true,
  providers: [
    Google({
      // openid email profile only — no Drive/Gmail/offline scopes.
      authorization: { params: { scope: "openid email profile", prompt: "select_account" } },
      checks: ["pkce", "state", "nonce"],
    }),
  ],
  pages: { signIn: "/portal/login", error: "/portal/denied" },
  session: { strategy: "jwt", maxAge: IDLE_TIMEOUT_SECONDS, updateAge: 5 * 60 },
  cookies: {
    sessionToken: {
      name: process.env.NODE_ENV === "production" ? "__Secure-ffh.session" : "ffh.session",
      options: { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" },
    },
  },
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isPublicPortal = pathname === "/portal/login" || pathname === "/portal/denied";
      if (pathname.startsWith("/portal") && !isPublicPortal) {
        const loginAt = (auth as { loginAt?: number } | null)?.loginAt;
        if (!auth?.user || !loginAt || Date.now() - loginAt > ABSOLUTE_TIMEOUT_MS) return false;
      }
      return true;
    },
    session({ session, token }) {
      // Expose only what the UI needs.
      return Object.assign(session, {
        ownerId: token.ownerId as string | undefined,
        role: token.role as string | undefined,
        loginAt: token.loginAt as number | undefined,
      });
    },
  },
} satisfies NextAuthConfig;
