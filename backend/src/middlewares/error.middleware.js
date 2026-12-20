import { ZodError } from 'zod';
import { CustomError } from '@/services/core/CustomResponse.js';

export function errorMiddleware(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ success: false, message: 'Validation failed', errors: err.issues });
  }
  if (err?.name === 'MulterError') {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err instanceof CustomError) {
    return res.status(err.statusCode).json({ success: false, message: err.message, details: err.details });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Internal server error' });
}
