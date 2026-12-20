import { Router } from 'express';
import config from '@/config/app.config.js';
import applicationRoutes from './application.routes.js';
import paymentRoutes from './payment.routes.js';
import allocationRoutes from './allocation.routes.js';
import examRoutes from './exam.routes.js';

const groups = {
  application: [applicationRoutes],
  payment: [paymentRoutes],
  allocation: [allocationRoutes],
  exam: [examRoutes],
};

const router = Router();
const selected = config.SERVICE === 'all' ? Object.values(groups).flat() : groups[config.SERVICE] || [];
selected.forEach((r) => router.use(r));
export default router;
