import config from '@/config/app.config.js';
import { prisma, isUniqueViolation } from '@/domain/prisma.js';

export class NotificationService {
  static extractTargets(evt) {
    const p = evt.payload || {};
    if (Array.isArray(p.applicationIds)) return p.applicationIds;
    if (p.applicationId) return [p.applicationId];
    return [];
  }

  static async dispatchOne(eventId, applicationId, type, payload) {
    let channel = 'SMS';
    let status = 'SENT';

    try {
      const res = await fetch(`${config.VENDORS.SMS_URL}/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ eventId, applicationId, type, payload }),
      });
      if (!res.ok) throw new Error(`SMS ${res.status}`);
    } catch {
      channel = 'WHATSAPP';
      try {
        const wa = await fetch(`${config.VENDORS.WHATSAPP_URL}/send`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ eventId, applicationId, type, payload }),
        });
        status = wa.ok ? 'FALLBACK_SENT' : 'FAILED';
      } catch {
        status = 'FAILED';
      }
    }

    try {
      await prisma.notificationLog.create({
        data: { eventId, applicationId, channel, status, payload },
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }

  static async onDomainEvent(evt) {
    const targets = NotificationService.extractTargets(evt);
    for (const appId of targets) {
      const exists = await prisma.notificationLog.findUnique({
        where: { eventId_applicationId: { eventId: evt.id, applicationId: appId } },
      });
      if (exists) continue;
      await NotificationService.dispatchOne(evt.id, appId, evt.type, evt.payload);
    }
  }

  static async notifyDepartment(evt) {
    const res = await fetch(`${config.VENDORS.DEPARTMENT_URL}/notifications`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventId: evt.id,
        type: evt.type,
        revision: evt.payload.revision,
        totalScored: evt.payload.totalScored,
        note: evt.payload.note,
      }),
    });
    if (!res.ok) throw new Error(`Department endpoint returned ${res.status}`);
  }

  static listLogs(applicationId) {
    return prisma.notificationLog.findMany({
      where: applicationId ? { applicationId } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
