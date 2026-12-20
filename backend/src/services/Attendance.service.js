import { prisma } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';

export class AttendanceService {
  static async record(data) {
    return prisma.$transaction(async (tx) => {
      const row = await tx.attendance.upsert({
        where: { applicationId: data.applicationId },
        create: data,
        update: {
          barcode: data.barcode,
          shift: data.shift,
          centreId: data.centreId,
          present: data.present,
          recordedAt: new Date(),
        },
      });
      await OutboxService.emit(tx, EVENTS.AttendanceRecorded, row.applicationId, row);
      return row;
    });
  }

  static list(shift) {
    return prisma.attendance.findMany({
      where: shift ? { shift } : {},
      orderBy: { recordedAt: 'desc' },
    });
  }
}
