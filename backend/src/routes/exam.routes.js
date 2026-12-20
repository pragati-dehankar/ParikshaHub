import { Router } from 'express';
import { ExamController } from '@/controllers/Exam.controller.js';
import { adminAuth } from '@/middlewares/adminAuth.middleware.js';
import { memoryUpload } from '@/middlewares/upload.middleware.js';
import { validate } from '@/middlewares/validate.middleware.js';
import { ExamSchema } from '@/schema/exam.schema.js';

const router = Router();
router.post('/scans', memoryUpload.single('sheet'), validate(ExamSchema.upload), ExamController.uploadSheet);
router.get('/scans/review', adminAuth, ExamController.listReview);
router.post('/scans/:id/resolve', adminAuth, validate(ExamSchema.resolve), ExamController.resolveSheet);
router.get('/scans/:barcode', ExamController.getSheet);

router.post('/answer-keys', adminAuth, validate(ExamSchema.publishKey), ExamController.publishKey);
router.get('/answer-keys/:shift', ExamController.getKey);
router.post('/scores/normalize', adminAuth, ExamController.normalize);
router.get('/scores/:barcode', ExamController.getScore);

router.post('/objections', validate(ExamSchema.createObjection), ExamController.submitObjection);
router.get('/objections', adminAuth, ExamController.listObjections);
router.get('/objections/:id', ExamController.getObjection);
router.post('/objections/:id/resolve', adminAuth, validate(ExamSchema.resolveObjection), ExamController.resolveObjection);

router.post('/attendance', adminAuth, validate(ExamSchema.recordAttendance), ExamController.recordAttendance);
router.get('/attendance', adminAuth, ExamController.listAttendance);

router.post('/results/publish', adminAuth, validate(ExamSchema.publishResult), ExamController.publishResults);
router.post('/results/rebuild', adminAuth, ExamController.rebuildResults);
router.get('/results', ExamController.getMeritList);
router.get('/results/:applicationId', ExamController.getCandidateResult);

router.get('/notifications', adminAuth, ExamController.listNotifications);
export default router;
