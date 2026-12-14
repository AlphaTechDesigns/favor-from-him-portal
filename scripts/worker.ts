// Background worker: `npm run worker` (run as a second Railway service).
// Every 30 s: sends due outbox emails. Every minute: queues the daily digest /
// monthly summary when due (idempotent, so restarts and multiple workers are safe).
import { processOutbox, runScheduled } from "@/lib/email/engine";
import { db } from "@/lib/db";

let stopping = false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function loop() {
  console.log("[worker] started");
  let tick = 0;
  while (!stopping) {
    try {
      if (tick % 2 === 0) {
        const n = await runScheduled();
        if (n) console.log(`[worker] scheduled ${n} digest email(s)`);
      }
      const r = await processOutbox(50);
      if (r.sent || r.failed || r.cancelled) console.log(`[worker] sent=${r.sent} failed=${r.failed} cancelled=${r.cancelled}`);
    } catch (e) {
      console.error("[worker] error", e);
    }
    tick++;
    await sleep(30_000);
  }
  await db.$disconnect();
}

for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => {
    stopping = true;
    console.log(`[worker] ${sig} — finishing current batch`);
  });

loop();
