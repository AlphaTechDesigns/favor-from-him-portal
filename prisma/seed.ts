// npm run db:seed — creates owner accounts from OWNER_EMAILS and the default
// email templates/rules. Safe to re-run: existing rows are left untouched.
import { PrismaClient } from "@prisma/client";
import { DEFAULT_RULES, DEFAULT_TEMPLATES } from "../src/lib/email/defaults";

const db = new PrismaClient();

async function main() {
  const owners = (process.env.OWNER_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  for (const email of owners) {
    await db.ownerUser.upsert({ where: { email }, update: {}, create: { email, role: "owner" } });
  }
  console.log(`owners: ${owners.join(", ") || "(none — set OWNER_EMAILS)"}`);

  for (const t of DEFAULT_TEMPLATES) {
    await db.emailTemplate.upsert({ where: { key: t.key }, update: {}, create: { ...t, system: true } });
  }
  if ((await db.emailRule.count()) === 0) {
    for (const [i, r] of DEFAULT_RULES.entries()) {
      const tpl = await db.emailTemplate.findUniqueOrThrow({ where: { key: r.templateKey } });
      await db.emailRule.create({
        data: {
          name: r.name,
          trigger: r.trigger,
          recipient: r.recipient,
          templateId: tpl.id,
          statusFilter: r.statusFilter ?? [],
          priorityFilter: r.priorityFilter ?? [],
          delayMinutes: r.delayMinutes ?? 0,
          requireSameStatus: r.requireSameStatus ?? false,
          respectNotifyToggle: r.respectNotifyToggle ?? true,
          sortOrder: i,
        },
      });
    }
  }
  console.log(`templates: ${await db.emailTemplate.count()}, rules: ${await db.emailRule.count()}`);
}

main().finally(() => db.$disconnect());
