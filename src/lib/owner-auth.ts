// The Google sign-in decision, kept pure so every rule is unit-testable.
// src/auth.ts calls this from the Auth.js signIn callback.

export interface GoogleProfileLike {
  email?: string | null;
  email_verified?: boolean | null;
  sub?: string | null;
  hd?: string | null;
  name?: string | null;
}

export interface OwnerRow {
  id: string;
  email: string;
  googleSub: string | null;
  active: boolean;
  role: "owner" | "staff";
}

/** OWNER_EMAILS is authoritative for owner-role accounts: removing an address revokes it. */
export function ownerStillListed(owner: { email: string; role: string }, envOwners: string[]): boolean {
  if (owner.role !== "owner" || envOwners.length === 0) return true;
  return envOwners.includes(owner.email.toLowerCase());
}

export type Decision =
  | { allow: true; ownerId: string | null; create: boolean; pinSub: string }
  | { allow: false; reason: string };

export function envOwnerEmails(raw = process.env.OWNER_EMAILS ?? ""): string[] {
  return raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

/**
 * Deny by default. Allow only when ALL hold:
 *  - provider is Google and the profile has an email and a stable `sub`
 *  - Google says the email is verified
 *  - (optional) the Workspace `hd` claim equals GOOGLE_WORKSPACE_DOMAIN
 *  - the email has an ACTIVE owner_users row, or is listed in OWNER_EMAILS (first sign-in bootstrap)
 *  - owner-role rows must still be listed in OWNER_EMAILS (staff rows are managed in the database)
 *  - if the row already pinned a Google `sub`, it must match (stops a recycled address)
 */
export function decideSignIn(input: {
  provider: string | undefined;
  profile: GoogleProfileLike | undefined;
  owner: OwnerRow | null;
  envOwners: string[];
  workspaceDomain?: string;
}): Decision {
  const { provider, profile, owner, envOwners, workspaceDomain } = input;
  if (provider !== "google" || !profile) return { allow: false, reason: "not a google sign-in" };
  const email = String(profile.email ?? "").trim().toLowerCase();
  const sub = String(profile.sub ?? "");
  if (!email || !sub) return { allow: false, reason: "missing email or sub" };
  if (profile.email_verified !== true) return { allow: false, reason: "email not verified" };
  if (workspaceDomain && profile.hd !== workspaceDomain) return { allow: false, reason: "hd mismatch" };
  if (owner && owner.email.toLowerCase() !== email) return { allow: false, reason: "owner row mismatch" };
  if (!owner) {
    if (envOwners.includes(email)) return { allow: true, ownerId: null, create: true, pinSub: sub };
    return { allow: false, reason: "not on allow-list" };
  }
  if (!owner.active) return { allow: false, reason: "owner deactivated" };
  if (!ownerStillListed(owner, envOwners)) return { allow: false, reason: "removed from OWNER_EMAILS" };
  if (owner.googleSub && owner.googleSub !== sub) return { allow: false, reason: "google sub mismatch" };
  return { allow: true, ownerId: owner.id, create: false, pinSub: sub };
}
