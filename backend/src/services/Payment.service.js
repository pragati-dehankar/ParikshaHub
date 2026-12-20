import { randomUUID } from 'crypto';
import config from '@/config/app.config.js';
import { prisma, isUniqueViolation } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';

export class PaymentService {
  static async notifyGateway(p) {
    try {
      await fetch(`${config.PAYMENT.GATEWAY_URL}/orders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          gatewayTxnId: p.gatewayTxnId,
          amountPaise: p.amountPaise,
          callbackUrl: config.PAYMENT.CALLBACK_URL,
          duplicates: 3,
        }),
      });
    } catch (e) {
      console.error('gateway unreachable:', e.message);
    }
  }

  static async initiate(applicationId, kind = 'FEE', ref = '', amountPaise = config.PAYMENT.FEE_PAISE) {
    let payment;
    try {
      payment = await prisma.payment.create({
        data: { applicationId, kind, ref, amountPaise, gatewayTxnId: randomUUID() },
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      payment = await prisma.payment.findFirstOrThrow({ where: { applicationId, kind, ref } });
      if (payment.status === 'SUCCESS') throw new CustomError('Fee already paid', 409);
      if (payment.status === 'FAILED') {
        await prisma.payment.updateMany({
          where: { id: payment.id, status: 'FAILED' },
          data: { status: 'PENDING', gatewayTxnId: randomUUID() },
        });
        payment = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
      }
    }
    if (payment.status === 'PENDING') PaymentService.notifyGateway(payment);
    return payment;
  }

  static async handleCallback({ gatewayTxnId, status }) {
    return prisma.$transaction(async (tx) => {
      const r = await tx.payment.updateMany({
        where: { gatewayTxnId, status: 'PENDING' },
        data: { status, confirmedAt: new Date() },
      });
      if (r.count === 0) return 'duplicate_or_unknown';
      if (status === 'SUCCESS') {
        const p = await tx.payment.findUniqueOrThrow({ where: { gatewayTxnId } });
        await OutboxService.emit(tx, EVENTS.PaymentConfirmed, p.applicationId, {
          paymentId: p.id,
          applicationId: p.applicationId,
          kind: p.kind,
          ref: p.ref,
          amountPaise: p.amountPaise,
        });
      }
      return 'processed';
    });
  }

  static async onObjectionResolved(evt, tx) {
    if (evt.payload.decision !== 'ACCEPTED') return;
    const { objectionId, applicationId } = evt.payload;
    try {
      const refund = await tx.payment.create({
        data: {
          applicationId,
          kind: 'OBJECTION_REFUND',
          ref: objectionId,
          amountPaise: config.PAYMENT.OBJECTION_FEE_PAISE,
          status: 'REFUNDED',
          gatewayTxnId: `refund-${objectionId}`,
          confirmedAt: new Date(),
        },
      });
      await OutboxService.emit(tx, EVENTS.RefundIssued, applicationId, {
        refundId: refund.id,
        applicationId,
        objectionId,
        amountPaise: refund.amountPaise,
      });
    } catch (e) {
      if (isUniqueViolation(e)) return;
      throw e;
    }
  }

  static async getById(id) {
    const p = await prisma.payment.findUnique({ where: { id } });
    if (!p) throw new CustomError('Payment not found', 404);
    return p;
  }

  static listByApplication(applicationId) {
    return prisma.payment.findMany({ where: { applicationId }, orderBy: { createdAt: 'desc' } });
  }
}
