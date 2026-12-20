import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { PaymentService } from '@/services/Payment.service.js';

export const startPaymentWorker = () =>
  createEventWorker('payment', {
    [EVENTS.ObjectionResolved]: { transactional: true, handle: PaymentService.onObjectionResolved },
  });
