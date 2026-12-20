import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { AllocationService } from '@/services/Allocation.service.js';

export const startAllocationWorker = () =>
  createEventWorker('allocation', {
    [EVENTS.ApplicationEligible]: { transactional: true, handle: AllocationService.onApplicationEligible },
    [EVENTS.CentreCancelled]: { transactional: true, handle: AllocationService.onCentreCancelled },
  });
