import { Router } from 'express';
import { PaymentController } from '@/controllers/Payment.controller.js';
import { validate } from '@/middlewares/validate.middleware.js';
import { PaymentSchema } from '@/schema/payment.schema.js';

const router = Router();
router.post('/payments', validate(PaymentSchema.initiate), PaymentController.initiate);
router.get('/payments/application/:applicationId', PaymentController.listByApplication);
router.get('/payments/:id', PaymentController.getById);
router.post('/webhooks/gateway', validate(PaymentSchema.callback), PaymentController.callback);
export default router;
