import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { NotificationService } from '@/services/Notification.service.js';

export const startNotificationWorker = () =>
  createEventWorker(
    'notification',
    {
      [EVENTS.PaymentConfirmed]: { transactional: false, handle: NotificationService.onDomainEvent },
      [EVENTS.CentreAllocated]: { transactional: false, handle: NotificationService.onDomainEvent },
      [EVENTS.AllocationWaitlisted]: { transactional: false, handle: NotificationService.onDomainEvent },
      [EVENTS.AdmitCardGenerated]: { transactional: false, handle: NotificationService.onDomainEvent },
      [EVENTS.RefundIssued]: { transactional: false, handle: NotificationService.onDomainEvent },
      [EVENTS.ResultPublished]: { transactional: false, handle: NotificationService.onDomainEvent },
      [EVENTS.ResultRevisionPublished]: { transactional: false, handle: NotificationService.onDomainEvent },
    },
    { concurrency: 6 },
  );
