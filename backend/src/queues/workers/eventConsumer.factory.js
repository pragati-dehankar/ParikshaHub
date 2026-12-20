import { Worker } from 'bullmq';
import { connection } from '@/queues/connection.js';
import { prisma } from '@/domain/prisma.js';

export function createEventWorker(consumer, handlers, { concurrency = 5 } = {}) {
  const worker = new Worker(
    `events.${consumer}`,
    async (job) => {
      const evt = job.data;
      const h = handlers[evt.type];
      if (!h) return;
      if (!h.transactional) return h.handle(evt);

      await prisma.$transaction(
        async (tx) => {
          const r = await tx.processedEvent.createMany({
            data: [{ consumer, eventId: evt.id }],
            skipDuplicates: true,
          });
          if (r.count === 0) return;
          await h.handle(evt, tx);
        },
        { timeout: 30000 },
      );
    },
    { connection, concurrency, lockDuration: 30000 },
  );

  worker.on('failed', (job, err) =>
    console.error(`[events.${consumer}] ${job?.name} ${job?.id} attempt ${job?.attemptsMade} failed:`, err.message),
  );
  worker.on('completed', (job) => console.log(`[events.${consumer}] ${job.name} ${job.id} done`));
  console.log(`[events.${consumer}] worker started`);
  return worker;
}
