import { prisma } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';
import { connection as redis } from '@/queues/connection.js';
import { ScoringService } from '@/services/Scoring.service.js';

const ACTIVE_REV_KEY = 'results:active_revision';
const revListKey = (rev) => `results:rev:${rev}:entries`;
const revEntryKey = (rev, appId) => `results:rev:${rev}:app:${appId}`;

export class ResultService {
  static async computeMeritRows() {
    await ScoringService.normalizeAll();
    const [scores, attendances] = await Promise.all([
      prisma.score.findMany(),
      prisma.attendance.findMany(),
    ]);

    const attByBarcode = new Map(attendances.map((a) => [a.barcode, a]));

    const eligible = scores
      .filter((s) => {
        const att = attByBarcode.get(s.barcode);
        return !att || att.present;
      })
      .map((s) => {
        const att = attByBarcode.get(s.barcode);
        return {
          applicationId: att?.applicationId || s.barcode,
          barcode: s.barcode,
          shift: s.shift,
          rawMarks: s.rawMarks,
          normalized: Number((s.normalized ?? s.rawMarks).toFixed(4)),
          status: 'QUALIFIED',
        };
      })
      .sort((a, b) => {
        if (b.normalized !== a.normalized) return b.normalized - a.normalized;
        if (b.rawMarks !== a.rawMarks) return b.rawMarks - a.rawMarks;
        return a.barcode.localeCompare(b.barcode);
      });

    return eligible.map((row, i) => ({ rank: i + 1, ...row }));
  }

  static async cacheRevision(revision, entries) {
    try {
      const pipeline = redis.pipeline();
      pipeline.set(ACTIVE_REV_KEY, String(revision));
      pipeline.set(revListKey(revision), JSON.stringify(entries));
      for (const e of entries) {
        pipeline.set(revEntryKey(revision, e.applicationId), JSON.stringify({ revision, ...e }));
      }
      await pipeline.exec();
    } catch {
      /* fallback to PostgreSQL */
    }
  }

  static async publish(note) {
    const ranked = await ResultService.computeMeritRows();

    const publication = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(91827364)`;
      const latest = await tx.resultPublication.findFirst({ orderBy: { revision: 'desc' } });
      const revision = (latest?.revision || 0) + 1;
      await tx.resultPublication.updateMany({ where: { isActive: true }, data: { isActive: false } });
      const pub = await tx.resultPublication.create({
        data: { revision, isActive: true, note, totalScored: ranked.length },
      });

      if (ranked.length) {
        await tx.meritEntry.createMany({
          data: ranked.map((r) => ({ revision, ...r })),
        });
      }

      const evtType = revision === 1 ? EVENTS.ResultPublished : EVENTS.ResultRevisionPublished;
      await OutboxService.emit(tx, evtType, `rev-${revision}`, {
        revision,
        totalScored: ranked.length,
        note: note || null,
        applicationIds: ranked.map((r) => r.applicationId),
      });

      return pub;
    });

    await ResultService.cacheRevision(publication.revision, ranked);
    return { publication, entries: ranked };
  }

  static async rebuildFromHistory(note = 'Reconstructed from system history') {
    const ranked = await ResultService.computeMeritRows();
    const pastPubs = await prisma.outboxEvent.findMany({
      where: { type: { in: [EVENTS.ResultPublished, EVENTS.ResultRevisionPublished] } },
      orderBy: { createdAt: 'desc' },
      take: 1,
    });
    const lastRev = Number(pastPubs[0]?.payload?.revision) || 0;

    const publication = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(91827364)`;
      const dbLatest = await tx.resultPublication.findFirst({ orderBy: { revision: 'desc' } });
      const revision = Math.max(dbLatest?.revision || 0, lastRev) + 1;
      await tx.resultPublication.updateMany({ where: { isActive: true }, data: { isActive: false } });
      const pub = await tx.resultPublication.create({
        data: { revision, isActive: true, note, totalScored: ranked.length },
      });
      if (ranked.length) {
        await tx.meritEntry.createMany({
          data: ranked.map((r) => ({ revision, ...r })),
        });
      }
      return pub;
    });

    await ResultService.cacheRevision(publication.revision, ranked);
    return { publication, entries: ranked };
  }

  static async onAttendanceRecorded() {
    const active = await prisma.resultPublication.findFirst({ where: { isActive: true } });
    if (!active) return;
    await ResultService.publish('Updated after late attendance record');
  }

  static async getActiveRevision() {
    try {
      const cached = await redis.get(ACTIVE_REV_KEY);
      if (cached) return Number(cached);
    } catch {
      /* fallback */
    }
    const pub = await prisma.resultPublication.findFirst({
      where: { isActive: true },
      orderBy: { revision: 'desc' },
    });
    return pub ? pub.revision : null;
  }

  static async getMeritList(page = 1, limit = 50) {
    const revision = await ResultService.getActiveRevision();
    if (!revision) throw new CustomError('Results not published yet', 404);

    let all = null;
    try {
      const raw = await redis.get(revListKey(revision));
      if (raw) all = JSON.parse(raw);
    } catch {
      all = null;
    }

    if (!all) {
      all = await prisma.meritEntry.findMany({
        where: { revision },
        orderBy: { rank: 'asc' },
      });
      if (all.length) await ResultService.cacheRevision(revision, all);
    }

    const offset = (Math.max(1, page) - 1) * limit;
    return {
      revision,
      total: all.length,
      page,
      limit,
      entries: all.slice(offset, offset + limit),
    };
  }

  static async getCandidateResult(applicationId) {
    const revision = await ResultService.getActiveRevision();
    if (!revision) throw new CustomError('Results not published yet', 404);

    try {
      const raw = await redis.get(revEntryKey(revision, applicationId));
      if (raw) return JSON.parse(raw);
    } catch {
      /* fallback */
    }

    const entry = await prisma.meritEntry.findUnique({
      where: { revision_applicationId: { revision, applicationId } },
    });
    if (!entry) throw new CustomError('Result not found for application', 404);
    try {
      await redis.set(revEntryKey(revision, applicationId), JSON.stringify(entry));
    } catch {
      /* ignore */
    }
    return entry;
  }
}
