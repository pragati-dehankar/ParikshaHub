import config from '@/config/app.config.js';
import { prisma, isUniqueViolation } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';

const BATCH = 500;
const { QUESTIONS, MARK_CORRECT, NEGATIVE_MARK } = config.EXAM;

export class ScoringService {
  static compute(answers, key) {
    let correct = 0;
    let wrong = 0;
    for (let i = 0; i < QUESTIONS; i++) {
      if (key[i] === '*') {
        correct++;
        continue;
      }
      if (answers[i] == null) continue;
      if (answers[i] === key[i]) correct++;
      else wrong++;
    }
    return { correct, wrong, rawMarks: correct * MARK_CORRECT - wrong * NEGATIVE_MARK };
  }

  static saveScore(client, row) {
    return client.$executeRaw`
      INSERT INTO "Score" ("sheetId","barcode","shift","keyVersion","correct","wrong","rawMarks","scoredAt")
      VALUES (${row.sheetId}, ${row.barcode}, ${row.shift}, ${row.keyVersion}, ${row.correct}, ${row.wrong}, ${row.rawMarks}, now())
      ON CONFLICT ("sheetId") DO UPDATE SET
        "keyVersion" = EXCLUDED."keyVersion", "correct" = EXCLUDED."correct", "wrong" = EXCLUDED."wrong",
        "rawMarks" = EXCLUDED."rawMarks", "normalized" = NULL, "scoredAt" = now()
      WHERE "Score"."keyVersion" < EXCLUDED."keyVersion"`;
  }

  static async publishKey({ shift, answers, reason }) {
    try {
      return await prisma.$transaction(async (tx) => {
        const latest = await tx.answerKey.findFirst({ where: { shift }, orderBy: { version: 'desc' } });
        const version = (latest?.version || 0) + 1;
        await tx.answerKey.updateMany({ where: { shift, active: true }, data: { active: false } });
        const key = await tx.answerKey.create({ data: { shift, version, answers, reason, active: true } });
        await OutboxService.emit(tx, EVENTS.AnswerKeyPublished, shift, { shift, version });
        return key;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new CustomError('Concurrent key publish, retry', 409);
      throw e;
    }
  }

  static async getActiveKey(shift) {
    const k = await prisma.answerKey.findFirst({ where: { shift, active: true } });
    if (!k) throw new CustomError('No answer key for this shift', 404);
    return k;
  }

  static async onSheetReady(evt, tx) {
    const sheet = await tx.sheet.findUnique({ where: { id: evt.payload.sheetId } });
    if (!sheet?.shift || !sheet.answers) return;
    const key = await tx.answerKey.findFirst({ where: { shift: sheet.shift, active: true } });
    if (!key) return;
    await ScoringService.saveScore(tx, {
      sheetId: sheet.id,
      barcode: sheet.barcode,
      shift: sheet.shift,
      keyVersion: key.version,
      ...ScoringService.compute(sheet.answers, key.answers),
    });
  }

  static async rescoreShift(shift) {
    let total = 0;
    for (;;) {
      const key = await prisma.answerKey.findFirst({ where: { shift, active: true } });
      if (!key) return total;
      const rows = await prisma.$queryRaw`
        SELECT s.id, s.barcode, s.answers FROM "Sheet" s
        LEFT JOIN "Score" sc ON sc."sheetId" = s.id
        WHERE s.status = 'READY' AND s.shift = ${shift}
          AND (sc."sheetId" IS NULL OR sc."keyVersion" < ${key.version})
        ORDER BY s.id LIMIT ${BATCH}`;
      if (rows.length === 0) break;
      await prisma.$transaction(
        rows.map((r) =>
          ScoringService.saveScore(prisma, {
            sheetId: r.id,
            barcode: r.barcode,
            shift,
            keyVersion: key.version,
            ...ScoringService.compute(r.answers, key.answers),
          }),
        ),
      );
      total += rows.length;
    }
    await ScoringService.normalizeAll();
    await OutboxService.emit(prisma, EVENTS.ScoringCompleted, shift, { shift });
    return total;
  }

  static normalizeAll() {
    return prisma.$executeRaw`
      WITH g AS (SELECT AVG("rawMarks") m, COALESCE(STDDEV_POP("rawMarks"),0) sd FROM "Score"),
           ss AS (SELECT shift, AVG("rawMarks") m, COALESCE(STDDEV_POP("rawMarks"),0) sd FROM "Score" GROUP BY shift)
      UPDATE "Score" sc SET normalized = CASE WHEN ss.sd = 0 THEN g.m
                                              ELSE g.m + (sc."rawMarks" - ss.m) / ss.sd * g.sd END
      FROM ss, g WHERE sc.shift = ss.shift`;
  }

  static async getScore(barcode) {
    const s = await prisma.score.findFirst({ where: { barcode } });
    if (!s) throw new CustomError('Score not available', 404);
    return s;
  }
}
