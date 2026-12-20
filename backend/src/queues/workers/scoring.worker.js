import { createEventWorker } from './eventConsumer.factory.js';
import { EVENTS } from '@/domain/events.js';
import { ScoringService } from '@/services/Scoring.service.js';
import { ResultService } from '@/services/Result.service.js';

export const startScoringWorker = () =>
  createEventWorker(
    'scoring',
    {
      [EVENTS.SheetReady]: { transactional: true, handle: ScoringService.onSheetReady },
    },
    { concurrency: 10 },
  );

export const startRescoringWorker = () =>
  createEventWorker(
    'rescoring',
    {
      [EVENTS.AnswerKeyPublished]: {
        transactional: false,
        handle: (evt) => ScoringService.rescoreShift(evt.payload.shift),
      },
      [EVENTS.AttendanceRecorded]: {
        transactional: false,
        handle: ResultService.onAttendanceRecorded,
      },
    },
    { concurrency: 2 },
  );
