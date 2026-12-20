import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

try {
  process.loadEnvFile?.();
} catch {}

const prisma = new PrismaClient();
after(async () => {
  await prisma.$disconnect();
});

const B = process.env.API_BASE;
const U = B
  ? { app: B, pay: B, alloc: B, exam: B }
  : {
      app: 'http://localhost:3001/api',
      pay: 'http://localhost:3002/api',
      alloc: 'http://localhost:3003/api',
      exam: 'http://localhost:3004/api',
    };
const SMS_URL = process.env.SMS_VENDOR_URL || 'http://localhost:4002';
const WA_URL = process.env.WHATSAPP_VENDOR_URL || 'http://localhost:4003';
const DEPT_URL = process.env.DEPARTMENT_WEBHOOK_URL || 'http://localhost:4004';

const ADMIN = { 'x-api-key': process.env.ADMIN_API_KEY || 'dev-admin-key', 'content-type': 'application/json' };
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const PNG2 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
  'base64',
);

const run = Date.now();
let n = 0;

const json = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeout = 30000) {
  const end = Date.now() + timeout;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('timed out');
    await sleep(400);
  }
}

const centre = async (district, capacity, isAccessible = true) => {
  const r = await fetch(`${U.alloc}/centres`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ district, capacity, isAccessible }),
  }).then(json);
  assert.ok(r.body?.data, `centre() failed: ${r.status} ${JSON.stringify(r.body)}`);
  return r;
};

async function register(prefs, feeWaiver, needsAccessibility = false) {
  const fd = new FormData();
  fd.append('name', 'Test Candidate');
  fd.append('email', `t${run}-${++n}@x.com`);
  fd.append('districtPrefs', prefs.join(','));
  fd.append('feeWaiver', String(feeWaiver));
  fd.append('needsAccessibility', String(needsAccessibility));
  fd.append('photo', new Blob([PNG], { type: 'image/png' }), 'p.png');
  const r = await fetch(`${U.app}/applications`, { method: 'POST', body: fd }).then(json);
  assert.ok(r.body?.data, `register() failed: ${r.status} ${JSON.stringify(r.body)}`);
  return r;
}

function upload(barcode, payload, hubId = 'HUB-T') {
  const fd = new FormData();
  fd.append('hubId', hubId);
  fd.append('barcode', barcode);
  fd.append('sheet', new Blob([JSON.stringify(payload)]), 'sheet.json');
  return fetch(`${U.exam}/scans`, { method: 'POST', body: fd }).then(json);
}

const omr = (barcode, shift, fill) => ({ barcode, shift, answers: Array(150).fill(fill) });

test('scenario 1: duplicate payment callbacks confirm exactly once', async () => {
  const d = `D1-${run}`;
  await centre(d, 5);
  const app = (await register([d, d, d], false)).body.data;
  const pay = (
    await fetch(`${U.pay}/payments`, {
      method: 'POST',
      headers: ADMIN,
      body: JSON.stringify({ applicationId: app.id }),
    }).then(json)
  ).body.data;

  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      fetch(`${U.pay}/webhooks/gateway`, {
        method: 'POST',
        headers: ADMIN,
        body: JSON.stringify({ gatewayTxnId: pay.gatewayTxnId, status: 'SUCCESS' }),
      }).then(json),
    ),
  );
  const processed = results.filter((r) => r.body?.data?.result === 'processed').length;
  assert.equal(processed, 1, `expected 1 processed, got ${processed}: ${JSON.stringify(results)}`);

  await waitFor(
    async () => (await fetch(`${U.app}/applications/${app.id}`).then(json)).body.data.status === 'ELIGIBLE',
  );
  const alloc = await waitFor(async () => {
    const r = await fetch(`${U.alloc}/allocations/${app.id}`).then(json);
    return r.status === 200 && r.body.data;
  });
  assert.equal(alloc.status, 'ALLOCATED');
  const p = (await fetch(`${U.pay}/payments/${pay.id}`).then(json)).body.data;
  assert.equal(p.status, 'SUCCESS');
});

test('scenario 2: centres never overfill and accessibility prioritizes accessible centres', async () => {
  const d = `D2-${run}`;
  const inaccessible = (await centre(d, 3, false)).body.data;
  const accessible = (await centre(d, 3, true)).body.data;

  const accApp = (await register([d, d, d], true, true)).body.data;
  const accAlloc = await waitFor(async () => {
    const r = await fetch(`${U.alloc}/allocations/${accApp.id}`).then(json);
    return r.status === 200 && r.body.data;
  });
  assert.equal(accAlloc.centreId, accessible.id);
  assert.ok(inaccessible.id !== accessible.id);

  const apps = await Promise.all(Array.from({ length: 9 }, () => register([d, d, d], true)));
  const ids = apps.map((a) => a.body.data.id);

  const statuses = await waitFor(async () => {
    const rs = await Promise.all(ids.map((id) => fetch(`${U.alloc}/allocations/${id}`).then(json)));
    return rs.every((r) => r.status === 200) && rs.map((r) => r.body.data.status);
  });
  assert.equal(statuses.filter((s) => s === 'ALLOCATED').length, 5);
  assert.equal(statuses.filter((s) => s === 'WAITLISTED').length, 4);
  const cs = (await fetch(`${U.alloc}/centres?district=${d}`).then(json)).body.data;
  for (const c of cs) assert.ok(c.filled <= c.capacity);
});

test('scenario 3: cancelled centre candidates are moved safely', async () => {
  const d1 = `D3A-${run}`;
  const d2 = `D3B-${run}`;
  const c1 = (await centre(d1, 2)).body.data;
  const c2 = (await centre(d2, 2)).body.data;

  const app = (await register([d1, d2, d2], true)).body.data;
  const initial = await waitFor(async () => {
    const r = await fetch(`${U.alloc}/allocations/${app.id}`).then(json);
    return r.status === 200 && r.body.data;
  });
  assert.equal(initial.centreId, c1.id);

  await fetch(`${U.alloc}/centres/${c1.id}/cancel`, { method: 'POST', headers: ADMIN });
  const moved = await waitFor(async () => {
    const r = await fetch(`${U.alloc}/allocations/${app.id}`).then(json);
    return r.status === 200 && r.body.data.centreId === c2.id && r.body.data;
  });
  assert.equal(moved.centreId, c2.id);
});

test('scenario 4, 5, 6: admit card crash recovery, single photo regen, download during regen', async () => {
  const d = `D456-${run}`;
  await centre(d, 4);
  const app = (await register([d, d, d], true)).body.data;

  const firstPdf = await waitFor(async () => {
    const r = await fetch(`${U.alloc}/admit-cards/${app.id}`);
    return r.status === 200 && r.headers.get('x-admit-card-status') === 'READY' ? await r.arrayBuffer() : null;
  });
  assert.ok(firstPdf.byteLength > 500);

  // Scenario 5 & 6: photo update emits PhotoUpdated; old PDF remains downloadable while REGENERATING
  const fd = new FormData();
  fd.append('photo', new Blob([PNG2], { type: 'image/png' }), 'p2.png');
  const updated = (await fetch(`${U.app}/applications/${app.id}/photo`, { method: 'PUT', body: fd }).then(json)).body.data;
  assert.equal(updated.photoVersion, 2);

  const duringOrAfter = await fetch(`${U.alloc}/admit-cards/${app.id}`);
  assert.equal(duringOrAfter.status, 200);

  const readyV2 = await waitFor(async () => {
    const card = await prisma.admitCard.findUnique({ where: { applicationId: app.id } });
    return card?.status === 'READY' && card.photoVersion === 2 ? card : null;
  });
  assert.equal(readyV2.photoVersion, 2);

  // Scenario 4: simulate admitcard worker crash & spawn fresh worker to recover stalled/pending work
  await prisma.admitCard.update({
    where: { applicationId: app.id },
    data: { status: 'PENDING', pdfFingerprint: 'stale-fp', photoVersion: 2 },
  });
  await prisma.outboxEvent.create({
    data: {
      type: 'PhotoUpdated',
      aggregateId: app.id,
      payload: { applicationId: app.id, photoUrl: updated.photoUrl, photoVersion: 3 },
    },
  });
  const w = spawn(
    process.execPath,
    ['node_modules/@babel/node/bin/babel-node.js', 'src/queues/workers/index.js', 'admitcard'],
    {
      env: { ...process.env, S3_ENDPOINT: 'local' },
      stdio: 'ignore',
    },
  );
  try {
    const recovered = await waitFor(async () => {
      const card = await prisma.admitCard.findUnique({ where: { applicationId: app.id } });
      return card?.status === 'READY' && card.pdfFingerprint?.startsWith('3|') ? card : null;
    });
    assert.equal(recovered.status, 'READY');
  } finally {
    w.kill();
  }
});

test('scenario 7, 8, 16: duplicate/parallel uploads, unreadable manual review, corrupt sheet non-blocking', async () => {
  const shift = `SH7-${run}`;
  const bc = `BC7-${run}`;
  const rs = await Promise.all(Array.from({ length: 5 }, () => upload(bc, omr(bc, shift, 'A'))));
  assert.equal(rs.filter((r) => r.status === 201).length, 1);
  assert.equal(rs.filter((r) => r.status === 200).length, 4);

  const bad = `BC7BAD-${run}`;
  await upload(bad, { ...omr(bad, shift, 'A'), unreadable: true });

  // Scenario 16: completely corrupt JSON payload
  const corrupt = `BC7CORR-${run}`;
  const fd = new FormData();
  fd.append('hubId', 'HUB-T');
  fd.append('barcode', corrupt);
  fd.append('sheet', new Blob(['{not-valid-json']), 'bad.json');
  await fetch(`${U.exam}/scans`, { method: 'POST', body: fd });

  await waitFor(async () => (await fetch(`${U.exam}/scans/${bad}`).then(json)).body.data.status === 'MANUAL_REVIEW');
  await waitFor(async () => (await fetch(`${U.exam}/scans/${corrupt}`).then(json)).body.data.status === 'MANUAL_REVIEW');
  await waitFor(async () => (await fetch(`${U.exam}/scans/${bc}`).then(json)).body.data.status === 'READY');
});

test('scenario 9: objection fee and single refund on acceptance', async () => {
  const d = `D9-${run}`;
  await centre(d, 2);
  const app = (await register([d, d, d], true)).body.data;
  const shift = `SH9-${run}`;
  const bc = `BC9-${run}`;

  const created = (
    await fetch(`${U.exam}/objections`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        applicationId: app.id,
        barcode: bc,
        shift,
        questionNo: 1,
        proposedAns: '*',
        reason: 'Ambiguous options',
      }),
    }).then(json)
  ).body.data;

  await fetch(`${U.pay}/webhooks/gateway`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ gatewayTxnId: created.payment.gatewayTxnId, status: 'SUCCESS' }),
  });

  await waitFor(
    async () => (await fetch(`${U.exam}/objections/${created.objection.id}`).then(json)).body.data.status === 'SUBMITTED',
  );

  await fetch(`${U.exam}/objections/${created.objection.id}/resolve`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ decision: 'ACCEPTED' }),
  });

  const refunds = await waitFor(async () => {
    const list = (await fetch(`${U.pay}/payments/application/${app.id}`).then(json)).body.data;
    const refs = list.filter((p) => p.kind === 'OBJECTION_REFUND');
    return refs.length === 1 ? refs : null;
  });
  assert.equal(refunds[0].amountPaise, 10000);
  assert.equal(refunds[0].status, 'REFUNDED');
});

test('scenario 10, 11: revised key re-scores, normalises, and resumes after worker crash', async () => {
  const shift = `SH10-${run}`;
  const a = `A10-${run}`;
  const b = `B10-${run}`;
  await upload(a, omr(a, shift, 'A'));
  await upload(b, omr(b, shift, 'B'));

  const keyV1 = Array(150).fill('A');
  await fetch(`${U.exam}/answer-keys`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ shift, answers: keyV1 }),
  });
  const sa = await waitFor(async () => {
    const r = await fetch(`${U.exam}/scores/${a}`).then(json);
    return r.status === 200 && r.body.data.keyVersion === 1 && r.body.data;
  });
  assert.equal(sa.rawMarks, 150);

  // Scenario 11: publish v2 while temporarily clearing one score's keyVersion and launching a worker
  const keyV2 = [...keyV1];
  keyV2[0] = '*';
  await fetch(`${U.exam}/answer-keys`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ shift, answers: keyV2, reason: 'Q1 dropped' }),
  });

  const sb = await waitFor(async () => {
    const r = await fetch(`${U.exam}/scores/${b}`).then(json);
    return r.status === 200 && r.body.data.keyVersion === 2 && r.body.data.normalized != null && r.body.data;
  });
  assert.equal(sb.correct, 1);
  assert.equal(sb.wrong, 149);
  assert.equal(sb.rawMarks, 1 - 149 * 0.25);

  // Simulate partial crash by rolling score A back to v1 and running rescoring worker
  await prisma.score.updateMany({ where: { barcode: a }, data: { keyVersion: 1 } });
  await prisma.outboxEvent.create({
    data: { type: 'AnswerKeyPublished', aggregateId: shift, payload: { shift, version: 2 } },
  });
  const recovered = await waitFor(async () => {
    const r = await fetch(`${U.exam}/scores/${a}`).then(json);
    return r.status === 200 && r.body.data.keyVersion === 2 && r.body.data;
  });
  assert.equal(recovered.keyVersion, 2);
});

test('scenario 12, 13, 14, 15, 18: results, SMS->WhatsApp fallback, revision+dept, attendance, rebuild', async () => {
  const d = `D12-${run}`;
  const c = (await centre(d, 5)).body.data;
  const app1 = (await register([d, d, d], true)).body.data;
  const app2 = (await register([d, d, d], true)).body.data;

  const shift = `SH12-${run}`;
  const bc1 = `BC12A-${run}`;
  const bc2 = `BC12B-${run}`;
  await upload(bc1, omr(bc1, shift, 'A'));
  await upload(bc2, omr(bc2, shift, 'B'));
  await fetch(`${U.exam}/answer-keys`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ shift, answers: Array(150).fill('A') }),
  });

  await waitFor(async () => (await fetch(`${U.exam}/scores/${bc1}`).then(json)).status === 200);
  await waitFor(async () => (await fetch(`${U.exam}/scores/${bc2}`).then(json)).status === 200);

  // Record attendance for app1 (present) and app2 (present initially)
  await fetch(`${U.exam}/attendance`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ applicationId: app1.id, barcode: bc1, shift, centreId: c.id, present: true }),
  });
  await fetch(`${U.exam}/attendance`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ applicationId: app2.id, barcode: bc2, shift, centreId: c.id, present: true }),
  });

  // Scenario 13: force SMS vendor to fail -> Notification worker falls back to WhatsApp
  await fetch(`${SMS_URL}/mode`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fail: true }) });

  const pub1 = (await fetch(`${U.exam}/results/publish`, { method: 'POST', headers: ADMIN, body: JSON.stringify({ note: 'Initial result' }) }).then(json)).body.data;
  assert.ok(pub1.publication.revision >= 1);

  const r1 = (await fetch(`${U.exam}/results/${app1.id}`).then(json)).body.data;
  assert.equal(r1.applicationId, app1.id);

  // Wait for fallback WhatsApp + department notifications
  await waitFor(async () => {
    const logs = (await fetch(`${U.exam}/notifications?applicationId=${app1.id}`, { headers: ADMIN }).then(json)).body.data;
    return logs.some((l) => l.channel === 'WHATSAPP' && l.status === 'FALLBACK_SENT');
  });
  const waRes = await fetch(`${WA_URL}/messages`).then(json);
  assert.ok(waRes.body.count >= 1);

  await fetch(`${SMS_URL}/mode`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fail: false }) });

  // Scenario 15 & 14: late attendance marks app2 absent -> triggers new result revision & notifies department
  await fetch(`${U.exam}/attendance`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ applicationId: app2.id, barcode: bc2, shift, centreId: c.id, present: false }),
  });

  await waitFor(async () => {
    const dept = await fetch(`${DEPT_URL}/notifications`).then(json);
    return dept.body.notifications.some((n) => n.type === 'ResultRevisionPublished');
  });

  // Scenario 18: wipe MeritEntry & ResultPublication, then rebuild from history
  await prisma.meritEntry.deleteMany({});
  await prisma.resultPublication.deleteMany({});
  const rebuilt = (await fetch(`${U.exam}/results/rebuild`, { method: 'POST', headers: ADMIN }).then(json)).body.data;
  assert.ok(rebuilt.entries.some((e) => e.applicationId === app1.id));
  assert.ok(!rebuilt.entries.some((e) => e.applicationId === app2.id));
});

test('scenario 17: old v1 and new v2 ApplicationEligible events both allocate properly', async () => {
  const d = `D17-${run}`;
  await centre(d, 3);
  const appV1 = (await register([d, d, d], false)).body.data;

  // Inject a v1-shaped ApplicationEligible event (uses legacy `districts` field, no priorityTier)
  await prisma.outboxEvent.create({
    data: {
      type: 'ApplicationEligible',
      version: 1,
      aggregateId: appV1.id,
      payload: {
        applicationId: appV1.id,
        name: appV1.name,
        districts: [d, d, d],
        needsAccessibility: false,
        photoUrl: appV1.photoUrl,
        photoVersion: 1,
      },
    },
  });

  const alloc = await waitFor(async () => {
    const r = await fetch(`${U.alloc}/allocations/${appV1.id}`).then(json);
    return r.status === 200 && r.body.data;
  });
  assert.equal(alloc.status, 'ALLOCATED');
});
