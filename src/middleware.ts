import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./auth.config";

// First line of defence for /portal pages (the `authorized` callback redirects
// to /portal/login). Every page and API handler still calls requireOwner()/apiOwner(),
// which re-check the allow-list in the database on each request.
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const res = NextResponse.next();
  // Double-submit CSRF token for portal mutations (read by src/components/portal/api.ts).
  if (!req.cookies.get("ffh.csrf")) {
    res.cookies.set("ffh.csrf", crypto.randomUUID(), {
      httpOnly: false,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }
  return res;
});

export const config = { matcher: ["/portal/:path*"] };
