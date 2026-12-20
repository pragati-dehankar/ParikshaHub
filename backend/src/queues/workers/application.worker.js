import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { ApplicationService } from '@/services/Application.service.js';

export const startApplicationWorker = () =>
  createEventWorker('application', {
    [EVENTS.PaymentConfirmed]: { transactional: true, handle: ApplicationService.onPaymentConfirmed },
  });
