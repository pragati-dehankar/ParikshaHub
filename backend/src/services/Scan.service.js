import config from '@/config/app.config.js';
import { prisma, isUniqueViolation } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { AwsS3Service } from '@/services/core/AwsS3.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';
import { sha256 } from '@/helpers/app.helpers.js';
import { ExamSchema } from '@/schema/exam.schema.js';
import { SHEET_STATUS } from '@/utils/constants/app.constant.js';

export class ScanService {
  static dedupe(existing, checksum) {
    if (existing.checksum !== checksum) {
      throw new CustomError('A different sheet was already uploaded for this barcode', 409);
    }
    return { sheet: existing, duplicate: true };
  }

  static async upload(hubId, barcode, buffer) {
    const checksum = sha256(buffer);
    const existing = await prisma.sheet.findUnique({ where: { barcode } });
    if (existing) return ScanService.dedupe(existing, checksum);

    const fileKey = `${config.AWS.S3.SCAN_FOLDER}/${hubId}/${barcode}-${checksum.slice(0, 12)}`;
    await AwsS3Service.putObject(fileKey, buffer);
    try {
      const sheet = await prisma.$transaction(async (tx) => {
        const s = await tx.sheet.create({ data: { barcode, hubId, fileKey, checksum } });
        await OutboxService.emit(tx, EVENTS.SheetUploaded, s.id, { sheetId: s.id, barcode });
        return s;
      });
      return { sheet, duplicate: false };
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      return ScanService.dedupe(await prisma.sheet.findUnique({ where: { barcode } }), checksum);
    }
  }

  static async getByBarcode(barcode) {
    const s = await prisma.sheet.findUnique({
      where: { barcode },
      select: {
        id: true,
        barcode: true,
        hubId: true,
        status: true,
        reviewReason: true,
        shift: true,
        uploadedAt: true,
      },
    });
    if (!s) throw new CustomError('Sheet not found', 404);
    return s;
  }

  static listForReview() {
    return prisma.sheet.findMany({
      where: { status: SHEET_STATUS.MANUAL_REVIEW },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  static async flag(sheetId, reason) {
    await prisma.$transaction(async (tx) => {
      const r = await tx.sheet.updateMany({
        where: { id: sheetId, status: SHEET_STATUS.UPLOADED },
        data: { status: SHEET_STATUS.MANUAL_REVIEW, reviewReason: reason },
      });
      if (r.count) await OutboxService.emit(tx, EVENTS.SheetFlagged, sheetId, { sheetId, reason });
    });
  }

  static async onSheetUploaded(evt) {
    const sheet = await prisma.sheet.findUnique({ where: { id: evt.payload.sheetId } });
    if (!sheet || sheet.status !== SHEET_STATUS.UPLOADED) return;

    const buf = await AwsS3Service.getObjectBuffer(sheet.fileKey);
    let omr;
    try {
      omr = ExamSchema.omr.parse(JSON.parse(buf.toString('utf8')));
    } catch {
      return ScanService.flag(sheet.id, 'corrupt or unparsable sheet');
    }
    if (omr.unreadable) return ScanService.flag(sheet.id, 'unreadable marks');
    if (omr.barcode !== sheet.barcode) return ScanService.flag(sheet.id, 'barcode mismatch');

    await prisma.$transaction(async (tx) => {
      const r = await tx.sheet.updateMany({
        where: { id: sheet.id, status: SHEET_STATUS.UPLOADED },
        data: { status: SHEET_STATUS.READY, shift: omr.shift, answers: omr.answers },
      });
      if (r.count) {
        await OutboxService.emit(tx, EVENTS.SheetReady, sheet.id, {
          sheetId: sheet.id,
          barcode: sheet.barcode,
          shift: omr.shift,
        });
      }
    });
  }

  static async resolve(id, { shift, answers }) {
    return prisma.$transaction(async (tx) => {
      const r = await tx.sheet.updateMany({
        where: { id, status: SHEET_STATUS.MANUAL_REVIEW },
        data: { status: SHEET_STATUS.READY, shift, answers, reviewReason: null },
      });
      if (r.count === 0) throw new CustomError('Sheet is not awaiting review', 409);
      const s = await tx.sheet.findUniqueOrThrow({ where: { id } });
      await OutboxService.emit(tx, EVENTS.SheetReady, id, {
        sheetId: id,
        barcode: s.barcode,
        shift,
      });
      return s;
    });
  }
}
