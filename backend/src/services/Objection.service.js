import config from '@/config/app.config.js';
import { prisma, isUniqueViolation } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';
import { PaymentService } from '@/services/Payment.service.js';
import { OBJECTION_STATUS } from '@/utils/constants/app.constant.js';

export class ObjectionService {
  static async submit(data) {
    let objection;
    let created = false;
    try {
      objection = await prisma.objection.create({
        data: { ...data, status: OBJECTION_STATUS.FEE_PENDING },
      });
      created = true;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      objection = await prisma.objection.findFirstOrThrow({
        where: { applicationId: data.applicationId, shift: data.shift, questionNo: data.questionNo },
      });
    }

    const payment = await PaymentService.initiate(
      data.applicationId,
      'OBJECTION',
      objection.id,
      config.PAYMENT.OBJECTION_FEE_PAISE,
    );
    return { objection, payment, created };
  }

  static async onPaymentConfirmed(evt, tx) {
    if (evt.payload.kind !== 'OBJECTION' || !evt.payload.ref) return;
    const objectionId = evt.payload.ref;
    const r = await tx.objection.updateMany({
      where: { id: objectionId, status: OBJECTION_STATUS.FEE_PENDING },
      data: { status: OBJECTION_STATUS.SUBMITTED },
    });
    if (r.count === 0) return;
    const o = await tx.objection.findUniqueOrThrow({ where: { id: objectionId } });
    await OutboxService.emit(tx, EVENTS.ObjectionSubmitted, o.id, {
      objectionId: o.id,
      applicationId: o.applicationId,
      shift: o.shift,
      questionNo: o.questionNo,
    });
  }

  static async resolve(id, decision) {
    return prisma.$transaction(async (tx) => {
      const r = await tx.objection.updateMany({
        where: { id, status: OBJECTION_STATUS.SUBMITTED },
        data: { status: decision, resolvedAt: new Date() },
      });
      if (r.count === 0) throw new CustomError('Objection not awaiting review', 409);
      const o = await tx.objection.findUniqueOrThrow({ where: { id } });
      await OutboxService.emit(tx, EVENTS.ObjectionResolved, o.id, {
        objectionId: o.id,
        applicationId: o.applicationId,
        decision,
        shift: o.shift,
        questionNo: o.questionNo,
      });
      return o;
    });
  }

  static list(status) {
    return prisma.objection.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
    });
  }

  static async getById(id) {
    const o = await prisma.objection.findUnique({ where: { id } });
    if (!o) throw new CustomError('Objection not found', 404);
    return o;
  }
}
