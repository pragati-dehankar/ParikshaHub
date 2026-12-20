import { asyncHandler } from '@/helpers/app.helpers.js';
import { CustomResponse, CustomError } from '@/services/core/CustomResponse.js';
import { AllocationService } from '@/services/Allocation.service.js';
import { AdmitCardService } from '@/services/AdmitCard.service.js';

export class AllocationController {
  static createCentre = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await AllocationService.createCentre(req.body), 'Centre created', 201),
  );

  static listCentres = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await AllocationService.listCentres(req.query.district)),
  );

  static cancelCentre = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await AllocationService.cancelCentre(req.params.id), 'Centre cancelled'),
  );

  static getAllocation = asyncHandler(async (req, res) => {
    const a = await AllocationService.getAllocation(req.params.applicationId);
    if (!a) throw new CustomError('Not allocated yet', 404);
    return CustomResponse.send(res, a);
  });

  static downloadAdmitCard = asyncHandler(async (req, res) => {
    const r = await AdmitCardService.download(req.params.applicationId);
    if (!r.pdf) return CustomResponse.send(res, { status: r.status }, 'Admit card is being generated', 202);
    res.set('Content-Type', 'application/pdf');
    res.set('X-Admit-Card-Status', r.status);
    return res.send(r.pdf);
  });
}
