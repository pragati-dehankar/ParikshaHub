import { Router } from 'express';
import { ApplicationController } from '@/controllers/Application.controller.js';
import { CommonController } from '@/controllers/Common.controller.js';
import { memoryUpload } from '@/middlewares/upload.middleware.js';
import { validate } from '@/middlewares/validate.middleware.js';
import { ApplicationSchema } from '@/schema/application.schema.js';

const router = Router();
router.post(
  '/applications',
  memoryUpload.single('photo'),
  validate(ApplicationSchema.register),
  CommonController.handleUploadFile({ fieldName: 'photo' }),
  ApplicationController.register,
);
router.get('/applications/:id', ApplicationController.getById);
router.put(
  '/applications/:id/photo',
  memoryUpload.single('photo'),
  CommonController.handleUploadFile({ fieldName: 'photo' }),
  ApplicationController.updatePhoto,
);
export default router;
