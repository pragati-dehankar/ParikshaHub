import { getQueue } from '@/queues/jobs/index.js';
import { SUBSCRIPTIONS } from '@/domain/events.js';

export class EventPublishJob {
  static async enqueue(evt) {
    const consumers = SUBSCRIPTIONS[evt.type] || [];
    await Promise.all(
      consumers.map((c) => getQueue(`events.${c}`).add(evt.type, evt, { jobId: evt.id })),
    );
  }
}
