import { Queue } from 'bullmq';
import { connection } from '@/queues/connection.js';

const queues = new Map();

export function getQueue(name) {
  if (!queues.has(name)) {
    queues.set(
      name,
      new Queue(name, {
        connection,
        defaultJobOptions: {
          attempts: 8,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: { age: 3600, count: 5000 },
          removeOnFail: false,
        },
      }),
    );
  }
  return queues.get(name);
}
