import { z } from 'zod';
import config from '@/config/app.config.js';

const Q = config.EXAM.QUESTIONS;
const Answer = z.enum(['A', 'B', 'C', 'D']).nullable();

export const ExamSchema = {
  upload: z.object({ hubId: z.string().min(1), barcode: z.string().min(1) }),
  omr: z.object({
    barcode: z.string().min(1),
    shift: z.string().min(1),
    unreadable: z.boolean().optional(),
    answers: z.array(Answer).length(Q),
  }),
  resolve: z.object({ shift: z.string().min(1), answers: z.array(Answer).length(Q) }),
  publishKey: z.object({
    shift: z.string().min(1),
    reason: z.string().optional(),
    answers: z.array(z.enum(['A', 'B', 'C', 'D', '*'])).length(Q),
  }),
  createObjection: z.object({
    applicationId: z.string().min(1),
    barcode: z.string().min(1),
    shift: z.string().min(1),
    questionNo: z.number().int().min(1).max(Q),
    proposedAns: z.enum(['A', 'B', 'C', 'D', '*']),
    reason: z.string().min(3),
  }),
  resolveObjection: z.object({
    decision: z.enum(['ACCEPTED', 'REJECTED']),
  }),
  recordAttendance: z.object({
    applicationId: z.string().min(1),
    barcode: z.string().min(1),
    shift: z.string().min(1),
    centreId: z.string().min(1),
    present: z.boolean(),
  }),
  publishResult: z.object({
    note: z.string().optional(),
  }),
};
