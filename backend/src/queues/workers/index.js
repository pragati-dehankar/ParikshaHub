import { startApplicationWorker } from './application.worker.js';
import { startAllocationWorker } from './allocation.worker.js';
import { startAdmitCardWorker } from './admitCard.worker.js';
import { startScanningWorker } from './scanning.worker.js';
import { startScoringWorker, startRescoringWorker } from './scoring.worker.js';
import { startObjectionWorker } from './objection.worker.js';
import { startPaymentWorker } from './payment.worker.js';
import { startNotificationWorker } from './notification.worker.js';
import { startDepartmentWorker } from './department.worker.js';

const registry = {
  application: startApplicationWorker,
  allocation: startAllocationWorker,
  admitcard: startAdmitCardWorker,
  scanning: startScanningWorker,
  scoring: startScoringWorker,
  rescoring: startRescoringWorker,
  objection: startObjectionWorker,
  payment: startPaymentWorker,
  notification: startNotificationWorker,
  department: startDepartmentWorker,
};

const names = process.argv.slice(2);
const toStart = names.length ? names : Object.keys(registry);
const workers = toStart.map((n) => {
  if (!registry[n]) throw new Error(`unknown worker "${n}"`);
  return registry[n]();
});

const shutdown = async () => {
  await Promise.all(workers.map((w) => w.close()));
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
