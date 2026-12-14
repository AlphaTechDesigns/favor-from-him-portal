import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

// AES-256-GCM field encryption for DOB, SSN last 4 and account numbers.
// Format: v1.<iv b64>.<tag b64>.<ciphertext b64>

function key(): Buffer {
  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw) throw new Error("FIELD_ENCRYPTION_KEY is not set");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("FIELD_ENCRYPTION_KEY must be 32 bytes (base64)");
  return k;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), ct.toString("base64")].join(".");
}

export function decrypt(token: string | null | undefined): string | null {
  if (!token) return null;
  const [v, iv, tag, ct] = token.split(".");
  if (v !== "v1") throw new Error("Unknown ciphertext version");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8");
}

/** Keyed hash so duplicates can be matched without decrypting. */
export function hmac(value: string): string {
  const k = process.env.FIELD_HASH_KEY;
  if (!k) throw new Error("FIELD_HASH_KEY is not set");
  return createHmac("sha256", k).update(value.trim().toLowerCase()).digest("hex");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function mask(value: string | null, keep = 4): string {
  if (!value) return "—";
  return "•".repeat(Math.max(0, value.length - keep)) + value.slice(-keep);
}
