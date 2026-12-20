import { z } from 'zod';

export const AllocationSchema = {
  createCentre: z.object({
    district: z.string().min(1),
    capacity: z.number().int().positive(),
    isAccessible: z.boolean().optional().default(true),
  }),
};
