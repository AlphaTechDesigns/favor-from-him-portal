import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import os from "node:os";
import path from "node:path";

/** Local stand-in for the bucket when S3_* is not configured (development only). */
export const DEV_UPLOAD_DIR = path.join(os.tmpdir(), "ffh-uploads");

// Private S3-compatible bucket (Railway Buckets, Cloudflare R2, AWS S3).
// Uploads: presigned PUT, 10 min. Downloads: presigned GET, 5 min, portal-only.

let client: S3Client | null = null;
function s3() {
  if (!client) {
    client = new S3Client({
      region: process.env.S3_REGION ?? "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      // Railway Buckets and AWS use virtual-host style; set S3_FORCE_PATH_STYLE=true for MinIO-style hosts.
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  return client;
}
const bucket = () => process.env.S3_BUCKET ?? "ffh-applications";

export const storageConfigured = () => !!process.env.S3_ACCESS_KEY_ID && !!process.env.S3_SECRET_ACCESS_KEY;

export const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/heic": ".heic",
  "image/heif": ".heic",
};
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Server-side upload (the browser sends the file to our API, never straight to the bucket: no bucket CORS needed). */
export async function putObject(key: string, mime: string, body: Buffer) {
  await s3().send(new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: mime, ContentLength: body.length, Body: body }));
}

export async function presignUpload(key: string, mime: string, size: number) {
  const cmd = new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: mime, ContentLength: size });
  return getSignedUrl(s3(), cmd, { expiresIn: 600 });
}

export async function presignDownload(key: string, filename: string) {
  const cmd = new GetObjectCommand({
    Bucket: bucket(),
    Key: key,
    ResponseContentDisposition: `attachment; filename="${filename.replace(/[^\w.\- ]/g, "_")}"`,
  });
  return getSignedUrl(s3(), cmd, { expiresIn: 300 });
}

export async function objectExists(key: string): Promise<boolean> {
  if (!storageConfigured()) return true; // dev mode: trust metadata
  try {
    await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return true;
  } catch {
    return false;
  }
}
