import { z } from 'zod';

export const PaymentSchema = {
  initiate: z.object({ applicationId: z.string().min(1) }),
  callback: z.object({ gatewayTxnId: z.string().min(1), status: z.enum(['SUCCESS', 'FAILED']) }),
};
