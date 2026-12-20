import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { AdmitCardService } from '@/services/AdmitCard.service.js';

export const startAdmitCardWorker = () =>
  createEventWorker(
    'admitcard',
    {
      [EVENTS.CentreAllocated]: { transactional: false, handle: AdmitCardService.onCentreAllocated },
      [EVENTS.PhotoUpdated]: { transactional: false, handle: AdmitCardService.onPhotoUpdated },
    },
    { concurrency: 4 },
  );
