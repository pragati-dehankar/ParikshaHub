import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { ScanService } from '@/services/Scan.service.js';

export const startScanningWorker = () =>
  createEventWorker(
    'scanning',
    {
      [EVENTS.SheetUploaded]: { transactional: false, handle: ScanService.onSheetUploaded },
    },
    { concurrency: 8 },
  );
