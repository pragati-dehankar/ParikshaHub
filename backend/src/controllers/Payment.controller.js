import { asyncHandler } from '@/helpers/app.helpers.js';
import { CustomResponse } from '@/services/core/CustomResponse.js';
import { PaymentService } from '@/services/Payment.service.js';

export class PaymentController {
  static initiate = asyncHandler(async (req, res) =>
    CustomResponse.send(
      res,
      await PaymentService.initiate(req.body.applicationId),
      'Payment initiated',
      201,
    ),
  );

  static callback = asyncHandler(async (req, res) =>
    CustomResponse.send(res, { result: await PaymentService.handleCallback(req.body) }),
  );

  static getById = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await PaymentService.getById(req.params.id)),
  );

  static listByApplication = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await PaymentService.listByApplication(req.params.applicationId)),
  );
}
