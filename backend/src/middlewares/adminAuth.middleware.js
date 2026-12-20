import config from '@/config/app.config.js';
import { CustomError } from '@/services/core/CustomResponse.js';

export function adminAuth(req, _res, next) {
  if (req.header('x-api-key') !== config.ADMIN_API_KEY) {
    return next(new CustomError('Unauthorized', 401));
  }
  next();
}
