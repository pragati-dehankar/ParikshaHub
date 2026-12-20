import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import config from '@/config/app.config.js';
import { prisma } from '@/domain/prisma.js';
import { EVENTS } from '@/domain/events.js';
import { AwsS3Service } from '@/services/core/AwsS3.service.js';
import { OutboxService } from '@/services/core/Outbox.service.js';
import { CustomError } from '@/services/core/CustomResponse.js';

export class AdmitCardService {
  static async buildPdf(card) {
    const qr = await QRCode.toBuffer(
      JSON.stringify({ a: card.applicationId, c: card.centreId, s: card.shift }),
      { width: 160 },
    );
    let photo = null;
    try {
      photo = await AwsS3Service.getObjectBuffer(AwsS3Service.keyFromUrl(card.photoUrl));
    } catch {
      /* fallback without photo */
    }

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.fontSize(20).text('ParikshaHub - Admit Card', { align: 'center' }).moveDown(2);
      doc
        .fontSize(12)
        .text(`Name: ${card.name}`)
        .moveDown(0.5)
        .text(`Application ID: ${card.applicationId}`)
        .moveDown(0.5)
        .text(`Centre: ${card.centreId}`)
        .moveDown(0.5)
        .text(`Shift: ${card.shift}`);
      if (photo) doc.image(photo, 400, 110, { fit: [120, 150] });
      doc.image(qr, 50, 260, { width: 120 });
      doc.end();
    });
  }

  static async generate(applicationId) {
    const card = await prisma.admitCard.findUnique({ where: { applicationId } });
    if (!card) return;
    const fp = `${card.photoVersion}|${card.centreId}|${card.shift}`;
    if (card.pdfFingerprint === fp) return;

    const pdf = await AdmitCardService.buildPdf(card);
    const key = `${config.AWS.S3.ADMIT_CARD_FOLDER}/${applicationId}/${fp.replace(/\|/g, '_')}.pdf`;
    await AwsS3Service.putObject(key, pdf, 'application/pdf');

    const updated = await prisma.admitCard.updateMany({
      where: {
        applicationId,
        photoVersion: card.photoVersion,
        centreId: card.centreId,
        shift: card.shift,
      },
      data: { status: 'READY', pdfKey: key, pdfFingerprint: fp, generatedAt: new Date() },
    });

    if (updated.count > 0) {
      await OutboxService.emit(prisma, EVENTS.AdmitCardGenerated, applicationId, {
        applicationId,
        centreId: card.centreId,
        shift: card.shift,
        pdfKey: key,
      });
    }
  }

  static async onCentreAllocated(evt) {
    const p = evt.payload;
    const existing = await prisma.admitCard.findUnique({ where: { applicationId: p.applicationId } });
    await prisma.admitCard.upsert({
      where: { applicationId: p.applicationId },
      create: {
        applicationId: p.applicationId,
        name: p.name,
        photoUrl: p.photoUrl,
        photoVersion: p.photoVersion,
        centreId: p.centreId,
        shift: p.shift,
      },
      update: {
        centreId: p.centreId,
        shift: p.shift,
        status: existing?.pdfKey ? 'REGENERATING' : 'PENDING',
      },
    });
    await AdmitCardService.generate(p.applicationId);
  }

  static async onPhotoUpdated(evt) {
    const p = evt.payload;
    const r = await prisma.admitCard.updateMany({
      where: { applicationId: p.applicationId, photoVersion: { lt: p.photoVersion } },
      data: { photoUrl: p.photoUrl, photoVersion: p.photoVersion, status: 'REGENERATING' },
    });
    if (r.count === 0) return;
    await AdmitCardService.generate(p.applicationId);
  }

  static async download(applicationId) {
    const card = await prisma.admitCard.findUnique({ where: { applicationId } });
    if (!card) throw new CustomError('Admit card not available yet', 404);
    if (!card.pdfKey) return { status: card.status };
    return { status: card.status, pdf: await AwsS3Service.getObjectBuffer(card.pdfKey) };
  }
}
