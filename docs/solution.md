# ParikshaHub — Solution Architecture

## 1. Overview
ParikshaHub is an event-driven, fault-tolerant recruitment examination platform built with **Node.js + Express (JavaScript / Babel)**, **PostgreSQL (Prisma)**, **Redis + BullMQ**, **S3-compatible Object Storage**, and **React + Vite (JavaScript)**.

The system separates domain responsibilities across independent services (`application`, `payment`, `allocation`, `exam`) and asynchronous BullMQ workers (`outboxRelay`, `application`, `allocation`, `admitcard`, `scanning`, `scoring`, `rescoring`, `objection`, `payment`, `notification`, `department`).

## 2. Core Reliability Guarantees
- **Transactional Outbox (`OutboxEvent`):** State updates and domain events are committed inside the same PostgreSQL transaction (`OutboxService.emit`). The relay polls unpublished rows with `FOR UPDATE SKIP LOCKED` and enqueues deduplicated BullMQ jobs (`jobId = event.id`).
- **Idempotent Inbox (`ProcessedEvent`):** Transactional consumers insert `(consumer, eventId)` with `skipDuplicates: true` inside the handler transaction (`createEventWorker`), guaranteeing at-most-once side effects under duplicate delivery.
- **Idempotent Payments & Refunds:** `Payment` enforces unique `(applicationId, kind, ref)` and conditional `UPDATE ... WHERE status='PENDING'` on gateway callbacks. Accepted objections issue a single `OBJECTION_REFUND` record guarded by the same unique key.
- **Zero-Overfill Seat Allocation:** `AllocationService.takeSeat` performs an atomic `UPDATE "Centre" SET filled = filled + 1 ... WHERE filled < capacity` with `FOR UPDATE SKIP LOCKED` (prioritizing `isAccessible = true` when `needsAccessibility = true`).
- **Centre Cancellation Recovery:** Cancelling a centre emits `CentreCancelled`, atomically reassigning affected candidates into remaining active centres or waitlist and triggering admit card regeneration.
- **Crash-Safe Admit Cards & Re-Scoring:**
  - `AdmitCard` uses deterministic S3 keys (`admit-cards/<applicationId>/<fingerprint>.pdf`) and serves the previous `pdfKey` (`X-Admit-Card-Status: REGENERATING`) while regenerating after photo updates or centre moves.
  - `ScoringService.rescoreShift` pages sheets with missing scores or `keyVersion < activeKey.version` (cursorless resumption) and overwrites only when `Score.keyVersion < EXCLUDED.keyVersion`.
- **High-Traffic Result Read Model & Reconstruction:** `ResultService.publish` builds ranked `MeritEntry` rows per `revision`, caches them in Redis (`results:active_revision`, `results:rev:<rev>:entries`, `results:rev:<rev>:app:<id>`), and falls back to PostgreSQL on cache miss. `rebuildFromHistory` reconstructs deleted merit lists from `Score`, `Attendance`, and `OutboxEvent` history.
- **Notification Fallback:** `NotificationService` dispatches SMS first and falls back automatically to WhatsApp on 5xx/network failure, guarded by unique `(eventId, applicationId)` in `NotificationLog`.
