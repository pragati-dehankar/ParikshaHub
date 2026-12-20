import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { NotificationService } from '@/services/Notification.service.js';

export const startDepartmentWorker = () =>
  createEventWorker('department', {
    [EVENTS.ResultPublished]: { transactional: true, handle: NotificationService.notifyDepartment },
    [EVENTS.ResultRevisionPublished]: { transactional: true, handle: NotificationService.notifyDepartment },
  });
