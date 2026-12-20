import { z } from 'zod';

const csvOf3 = z.preprocess(
  (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v),
  z.array(z.string().min(1)).length(3, 'Exactly 3 district preferences required'),
);
const bool = z.preprocess((v) => v === true || v === 'true', z.boolean());

export const ApplicationSchema = {
  register: z.object({
    name: z.string().min(1),
    email: z.string().email(),
    districtPrefs: csvOf3,
    needsAccessibility: bool.default(false),
    feeWaiver: bool.default(false),
  }),
};
