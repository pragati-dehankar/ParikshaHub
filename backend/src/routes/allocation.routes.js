import { Router } from 'express';
import { AllocationController } from '@/controllers/Allocation.controller.js';
import { adminAuth } from '@/middlewares/adminAuth.middleware.js';
import { validate } from '@/middlewares/validate.middleware.js';
import { AllocationSchema } from '@/schema/allocation.schema.js';

const router = Router();
router.post('/centres', adminAuth, validate(AllocationSchema.createCentre), AllocationController.createCentre);
router.get('/centres', AllocationController.listCentres);
router.post('/centres/:id/cancel', adminAuth, AllocationController.cancelCentre);
router.get('/allocations/:applicationId', AllocationController.getAllocation);
router.get('/admit-cards/:applicationId', AllocationController.downloadAdmitCard);
export default router;
