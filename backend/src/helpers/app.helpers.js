import crypto from 'crypto';

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
