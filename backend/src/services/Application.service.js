import { prisma, isUniqueViolation } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';
import { APPLICATION_STATUS } from '@/utils/constants/app.constant.js';

export class ApplicationService {
  static eligiblePayload(a) {
    return {
      applicationId: a.id,
      name: a.name,
      districtPrefs: a.districtPrefs,
      needsAccessibility: a.needsAccessibility,
      photoUrl: a.photoUrl,
      photoVersion: a.photoVersion,
      priorityTier: a.needsAccessibility ? 'ACCESSIBLE' : 'STANDARD',
      schemaVersion: 2,
    };
  }

  static async register(data, photoUrl) {
    try {
      const application = await prisma.$transaction(async (tx) => {
        const a = await tx.application.create({
          data: {
            ...data,
            photoUrl,
            status: data.feeWaiver ? APPLICATION_STATUS.ELIGIBLE : APPLICATION_STATUS.FEE_PENDING,
          },
        });
        await OutboxService.emit(tx, EVENTS.ApplicationSubmitted, a.id, {
          applicationId: a.id,
          feeWaiver: a.feeWaiver,
        });
        if (a.feeWaiver) {
          await OutboxService.emit(
            tx,
            EVENTS.ApplicationEligible,
            a.id,
            ApplicationService.eligiblePayload(a),
            2,
          );
        }
        return a;
      });
      return { application, created: true };
    } catch (e) {
      if (isUniqueViolation(e)) {
        return {
          application: await prisma.application.findUnique({ where: { email: data.email } }),
          created: false,
        };
      }
      throw e;
    }
  }

  static async getById(id) {
    const a = await prisma.application.findUnique({ where: { id } });
    if (!a) throw new CustomError('Application not found', 404);
    return a;
  }

  static async updatePhoto(id, photoUrl) {
    return prisma.$transaction(async (tx) => {
      const a = await tx.application
        .update({
          where: { id },
          data: { photoUrl, photoVersion: { increment: 1 } },
        })
        .catch(() => {
          throw new CustomError('Application not found', 404);
        });
      await OutboxService.emit(tx, EVENTS.PhotoUpdated, id, {
        applicationId: id,
        photoUrl: a.photoUrl,
        photoVersion: a.photoVersion,
      });
      return a;
    });
  }

  static async onPaymentConfirmed(evt, tx) {
    if (evt.payload.kind && evt.payload.kind !== 'FEE') return;
    const { applicationId } = evt.payload;
    const r = await tx.application.updateMany({
      where: { id: applicationId, status: APPLICATION_STATUS.FEE_PENDING },
      data: { status: APPLICATION_STATUS.ELIGIBLE },
    });
    if (r.count === 0) return;
    const a = await tx.application.findUniqueOrThrow({ where: { id: applicationId } });
    await OutboxService.emit(
      tx,
      EVENTS.ApplicationEligible,
      a.id,
      ApplicationService.eligiblePayload(a),
      2,
    );
  }
}
