# ParikshaHub backend

Node.js + Express + Prisma + PostgreSQL + Redis (BullMQ) + MinIO (S3). Plain JS via Babel, `@/` = `src/`.

```bash
docker compose up --build -d
npm test            # black-box scenario tests (needs Node 20 on host; no install needed)
```

| Process | Port | Role |
|---|---|---|
| application-service | 3001 | registration, photo |
| payment-service | 3002 | fee, gateway webhook |
| allocation-service | 3003 | centres, allocation read, admit-card download |
| exam-service | 3004 | scan uploads, answer keys, scores |
| worker-outbox | - | outbox -> BullMQ |
| worker-core | - | application + allocation consumers |
| worker-admitcard / worker-scanning / worker-scoring | - | PDF / sheet parsing / scoring + re-scoring |
| payment-gateway-sim | 4001 | sends duplicate callbacks |

MinIO console :9001 (minioadmin/minioadmin). Admin endpoints need header `x-api-key: dev-admin-key`.

## Flow
`ApplicationSubmitted` -> (pay) `PaymentConfirmed` -> `ApplicationEligible` -> `CentreAllocated` -> admit card PDF.
`SheetUploaded` -> `SheetReady` -> score. `AnswerKeyPublished` -> re-score shift -> normalise.

## Quick demo
```bash
curl -F name=Asha -F email=a@x.com -F districtPrefs=Nagpur,Pune,Thane -F photo=@photo.jpg localhost:3001/api/applications
curl -XPOST localhost:3002/api/payments -H 'content-type: application/json' -d '{"applicationId":"<id>"}'
# simulator fires 3 duplicate callbacks; then:
curl localhost:3003/api/allocations/<id>
curl -o card.pdf localhost:3003/api/admit-cards/<id>
```

## Kill tests
```bash
docker compose kill worker-admitcard   # register+pay several candidates
docker compose start worker-admitcard  # stalled jobs resume, every card generated once
docker compose kill worker-scoring     # during a re-score; restart -> continues where it left off
```

## Reliability
- **Outbox:** state + event in one tx; relay publishes with SKIP LOCKED (at-least-once).
- **Inbox:** `ProcessedEvent(consumer,eventId)` in the handler's tx -> duplicate delivery is a no-op.
- **Payments:** conditional `UPDATE ... WHERE status='PENDING'` + unique `(applicationId,kind,ref)`.
- **Allocation:** atomic `UPDATE ... WHERE filled < capacity` + `SKIP LOCKED`.
- **Admit cards:** deterministic S3 key + fingerprint check; old PDF served while regenerating.
- **Scans:** unique barcode + content-hash key; bad sheets -> `MANUAL_REVIEW`, never block the queue.
- **Scoring:** score overwritten only by a higher key version; re-score pages "missing or older than active key" so it resumes with no cursor.

Assumptions: marking +1 / -0.25 (`config.EXAM`); `*` in an answer key = dropped question.
