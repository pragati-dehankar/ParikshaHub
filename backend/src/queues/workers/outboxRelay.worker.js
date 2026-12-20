import { prisma } from '@/domain/prisma.js';
import { EventPublishJob } from '@/queues/jobs/eventPublish.job.js';
import { sleep } from '@/helpers/app.helpers.js';

async function drain() {
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw`
        SELECT id, type, version, payload, "createdAt" FROM "OutboxEvent"
        WHERE "publishedAt" IS NULL ORDER BY "createdAt" LIMIT 100 FOR UPDATE SKIP LOCKED`;
      for (const r of rows) {
        await EventPublishJob.enqueue({
          id: r.id,
          type: r.type,
          version: r.version,
          occurredAt: r.createdAt,
          payload: r.payload,
        });
      }
      if (rows.length) {
        await tx.outboxEvent.updateMany({
          where: { id: { in: rows.map((r) => r.id) } },
          data: { publishedAt: new Date() },
        });
      }
      return rows.length;
    },
    { timeout: 30000 },
  );
}

async function main() {
  console.log('[outbox-relay] started');
  for (;;) {
    try {
      if ((await drain()) === 0) await sleep(300);
    } catch (e) {
      console.error('[outbox-relay] error', e.message);
      await sleep(1000);
    }
  }
}
main();
