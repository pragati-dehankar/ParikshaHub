import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { ObjectionService } from '@/services/Objection.service.js';

export const startObjectionWorker = () =>
  createEventWorker('objection', {
    [EVENTS.PaymentConfirmed]: { transactional: true, handle: ObjectionService.onPaymentConfirmed },
  });
