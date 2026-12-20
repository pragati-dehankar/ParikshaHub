import { asyncHandler } from '@/helpers/app.helpers.js';
import { CustomResponse, CustomError } from '@/services/core/CustomResponse.js';
import { ScanService } from '@/services/Scan.service.js';
import { ScoringService } from '@/services/Scoring.service.js';
import { ObjectionService } from '@/services/Objection.service.js';
import { AttendanceService } from '@/services/Attendance.service.js';
import { ResultService } from '@/services/Result.service.js';
import { NotificationService } from '@/services/Notification.service.js';

export class ExamController {
  static uploadSheet = asyncHandler(async (req, res) => {
    if (!req.file) throw new CustomError('sheet file is required', 400);
    const { sheet, duplicate } = await ScanService.upload(
      req.body.hubId,
      req.body.barcode,
      req.file.buffer,
    );
    return CustomResponse.send(
      res,
      sheet,
      duplicate ? 'Duplicate upload ignored' : 'Sheet received',
      duplicate ? 200 : 201,
    );
  });

  static getSheet = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ScanService.getByBarcode(req.params.barcode)),
  );

  static listReview = asyncHandler(async (_req, res) =>
    CustomResponse.send(res, await ScanService.listForReview()),
  );

  static resolveSheet = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ScanService.resolve(req.params.id, req.body), 'Sheet resolved'),
  );

  static publishKey = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ScoringService.publishKey(req.body), 'Answer key published', 201),
  );

  static getKey = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ScoringService.getActiveKey(req.params.shift)),
  );

  static getScore = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ScoringService.getScore(req.params.barcode)),
  );

  static normalize = asyncHandler(async (_req, res) =>
    CustomResponse.send(res, { updated: await ScoringService.normalizeAll() }),
  );

  static submitObjection = asyncHandler(async (req, res) => {
    const out = await ObjectionService.submit(req.body);
    return CustomResponse.send(
      res,
      out,
      out.created ? 'Objection created; fee payment initiated' : 'Objection already exists',
      out.created ? 201 : 200,
    );
  });

  static listObjections = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ObjectionService.list(req.query.status)),
  );

  static getObjection = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ObjectionService.getById(req.params.id)),
  );

  static resolveObjection = asyncHandler(async (req, res) =>
    CustomResponse.send(
      res,
      await ObjectionService.resolve(req.params.id, req.body.decision),
      'Objection resolved',
    ),
  );

  static recordAttendance = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await AttendanceService.record(req.body), 'Attendance recorded', 201),
  );

  static listAttendance = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await AttendanceService.list(req.query.shift)),
  );

  static publishResults = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ResultService.publish(req.body?.note), 'Results published', 201),
  );

  static rebuildResults = asyncHandler(async (_req, res) =>
    CustomResponse.send(res, await ResultService.rebuildFromHistory(), 'Results rebuilt', 201),
  );

  static getMeritList = asyncHandler(async (req, res) => {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    return CustomResponse.send(res, await ResultService.getMeritList(page, limit));
  });

  static getCandidateResult = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ResultService.getCandidateResult(req.params.applicationId)),
  );

  static listNotifications = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await NotificationService.listLogs(req.query.applicationId)),
  );
}
