import { randomUUID } from 'crypto';
import { prisma } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';

export class AllocationService {
  static async takeSeat(tx, district, needsAccessibility = false) {
    if (needsAccessibility) {
      const accessible = await tx.$queryRaw`
        UPDATE "Centre" SET filled = filled + 1
        WHERE id = (
          SELECT id FROM "Centre"
          WHERE district = ${district} AND status = 'ACTIVE' AND "isAccessible" = true AND filled < capacity
          ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
        AND filled < capacity
        RETURNING id, filled`;
      if (accessible[0]) return accessible[0];
    }

    const rows = await tx.$queryRaw`
      UPDATE "Centre" SET filled = filled + 1
      WHERE id = (
        SELECT id FROM "Centre"
        WHERE district = ${district} AND status = 'ACTIVE' AND filled < capacity
        ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
      AND filled < capacity
      RETURNING id, filled`;
    return rows[0] || null;
  }

  static normalizeEligiblePayload(evt) {
    const p = evt.payload;
    return {
      applicationId: p.applicationId,
      name: p.name,
      districtPrefs: p.districtPrefs || p.districts || [],
      needsAccessibility: Boolean(p.needsAccessibility || p.priorityTier === 'ACCESSIBLE'),
      photoUrl: p.photoUrl,
      photoVersion: Number(p.photoVersion || 1),
    };
  }

  static async allocateCandidate(tx, candidate) {
    for (const district of candidate.districtPrefs) {
      const seat = await AllocationService.takeSeat(tx, district, candidate.needsAccessibility);
      if (!seat) continue;
      const shift = seat.filled % 2 === 0 ? 'S2' : 'S1';
      await tx.allocation.upsert({
        where: { applicationId: candidate.applicationId },
        create: { applicationId: candidate.applicationId, centreId: seat.id, shift },
        update: { centreId: seat.id, shift },
      });
      await tx.waitlist.deleteMany({ where: { applicationId: candidate.applicationId } });
      await OutboxService.emit(tx, EVENTS.CentreAllocated, candidate.applicationId, {
        applicationId: candidate.applicationId,
        centreId: seat.id,
        shift,
        name: candidate.name,
        photoUrl: candidate.photoUrl,
        photoVersion: candidate.photoVersion,
      });
      return true;
    }

    await tx.allocation.deleteMany({ where: { applicationId: candidate.applicationId } });
    await tx.waitlist.upsert({
      where: { applicationId: candidate.applicationId },
      create: { applicationId: candidate.applicationId, reason: 'all preferred districts full' },
      update: { reason: 'all preferred districts full' },
    });
    await OutboxService.emit(tx, EVENTS.AllocationWaitlisted, candidate.applicationId, {
      applicationId: candidate.applicationId,
    });
    return false;
  }

  static async onApplicationEligible(evt, tx) {
    const candidate = AllocationService.normalizeEligiblePayload(evt);
    if (await tx.allocation.findUnique({ where: { applicationId: candidate.applicationId } })) return;
    await AllocationService.allocateCandidate(tx, candidate);
  }

  static async cancelCentre(centreId) {
    return prisma.$transaction(async (tx) => {
      const centre = await tx.centre.findUnique({ where: { id: centreId } });
      if (!centre) throw new CustomError('Centre not found', 404);
      const r = await tx.centre.updateMany({
        where: { id: centreId, status: 'ACTIVE' },
        data: { status: 'CANCELLED' },
      });
      if (r.count > 0) {
        await OutboxService.emit(tx, EVENTS.CentreCancelled, centreId, { centreId });
      }
      return tx.centre.findUniqueOrThrow({ where: { id: centreId } });
    });
  }

  static async onCentreCancelled(evt, tx) {
    const { centreId } = evt.payload;
    const affected = await tx.allocation.findMany({ where: { centreId } });
    for (const alloc of affected) {
      const app = await tx.application.findUnique({ where: { id: alloc.applicationId } });
      if (!app) continue;
      await AllocationService.allocateCandidate(tx, {
        applicationId: app.id,
        name: app.name,
        districtPrefs: app.districtPrefs,
        needsAccessibility: app.needsAccessibility,
        photoUrl: app.photoUrl,
        photoVersion: app.photoVersion,
      });
    }
    await tx.centre.updateMany({ where: { id: centreId }, data: { filled: 0 } });
  }

  static createCentre({ district, capacity, isAccessible = true }) {
    const id = `${district.slice(0, 3).toUpperCase()}-${randomUUID().slice(0, 6)}`;
    return prisma.centre.create({ data: { id, district, capacity, isAccessible } });
  }

  static listCentres(district) {
    return prisma.centre.findMany({ where: district ? { district } : {}, orderBy: { id: 'asc' } });
  }

  static async getAllocation(applicationId) {
    const a = await prisma.allocation.findUnique({ where: { applicationId } });
    if (a) return { status: 'ALLOCATED', ...a };
    const w = await prisma.waitlist.findUnique({ where: { applicationId } });
    return w ? { status: 'WAITLISTED', ...w } : null;
  }
}
