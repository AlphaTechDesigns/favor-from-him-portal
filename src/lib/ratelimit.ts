import { db } from "@/lib/db";

/** Fixed-window limiter stored in Postgres so it holds across instances. */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + windowSeconds * 1000);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (key, count, window_end) VALUES (${key}, 1, ${windowEnd})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_end < ${now} THEN 1 ELSE rate_limits.count + 1 END,
      window_end = CASE WHEN rate_limits.window_end < ${now} THEN ${windowEnd} ELSE rate_limits.window_end END
    RETURNING count`;
  return (rows[0]?.count ?? 1) <= limit;
}
