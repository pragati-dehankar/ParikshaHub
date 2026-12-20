# ParikshaHub

## Purpose

ParikshaHub manages the end-to-end lifecycle of **large-scale government recruitment examinations**: candidate registration, fee payments, zero-overfill centre allocation, admit cards, OMR scanning, answer-key evaluation, objections, normalised results, and multi-channel notifications. Every state transition is backed by transactional events so crashes, retries, and duplicate callbacks never corrupt data.

| Problem | Objective |
|---|---|
| Duplicate fee charges or missed payment confirmations | Record each fee and refund once using unique keys and conditional updates |
| Overfilled exam centres and stale admit card photos | Allocate seats atomically with `SKIP LOCKED` and regenerate cards per candidate |
| Inconsistent shift keys, corrupt scans, and result crashes | Isolate bad scans, resume scoring without cursors, and serve results from Redis |

Limits: payment gateways, SMS/WhatsApp vendors, district scanning hubs, and department endpoints are represented by local vendor simulators in `backend/scripts/simulators/` during development and testing.

## Flow

### End-to-end journey

```mermaid
flowchart TD
    A(["Candidate registers"]) --> B["Pay Rs. 500 or fee waiver"]
    B --> C["Application marked eligible"]

    subgraph LV ["Allocation and Admit Card"]
        D["Allocate centre and shift"] -->|"CentreAllocated"| E["Generate QR admit card PDF"]
    end

    C -->|"ApplicationEligible"| D
    E --> F["Exam and attendance recorded"]
    F --> G["District hub uploads OMR scan"]
    G --> H["Score sheet against active key"]
    H --> I{"Final result decision"}
    I -->|"publish"| J["Merit list cached in Redis"]
    J --> K["Notify candidate and department"]
    K --> L(["Exam cycle closed"])

    D -.->|"centre cancelled: reallocate"| D
    E -.->|"photo updated: regenerate card"| E
    G -.->|"unreadable or corrupt: manual review"| G
    H -.->|"revised key or objection accepted"| H
    K -.->|"SMS fails: WhatsApp fallback"| K

    classDef reg fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef lvl fill:#FAECE7,stroke:#993C1D,color:#4A1B0C
    classDef eval fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef dec fill:#FAEEDA,stroke:#854F0B,color:#412402
    classDef done fill:#F1EFE8,stroke:#5F5E5A,color:#2C2C2A
    class A,B,C reg
    class D,E lvl
    class F,G,H eval
    class I,J,K dec
    class L done
```

Purple is registration and payment, coral is seat allocation and admit cards, teal is exam scanning and scoring, amber is results and notifications, and gray is closure. Dashed arrows represent crash-safe recovery, reallocation, manual review, re-scoring, and channel fallback paths.

### Every event handover

```mermaid
flowchart LR
    S["Service updates DB + OutboxEvent in 1 tx"] --> R["Outbox Relay polls with SKIP LOCKED"]
    R --> Q["BullMQ queue deduped by jobId"]
    Q --> W{"Worker processes event"}
    W -->|"new eventId"| OK["Inbox ProcessedEvent + state commit"]
    W -->|"duplicate delivery"| DUP["No-op skipped safely"]
    W -->|"transient failure"| RET["Exponential backoff retry"]

    classDef step fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    classDef warn fill:#FAEEDA,stroke:#854F0B,color:#412402
    classDef ok fill:#EAF3DE,stroke:#3B6D11,color:#173404
    class S,R,Q step
    class W,RET warn
    class OK,DUP ok
```

| # | Screen | Used by | Goes to |
|---|---|---|---|
| 1 | Overview | Admin | KPI summary, centre capacity bars, priority queues |
| 2 | Candidate Portal — Register & Pay | Candidate | Submit application, pay Rs. 500, trigger callback |
| 3 | Candidate Portal — Track & Photo | Candidate | Allocation status, replacement photo upload |
| 4 | Candidate Portal — Admit Card & Result | Candidate | Download PDF, check score and merit rank |
| 5 | Candidate Portal — Objections | Candidate | Challenge answer key (Rs. 100) and track refund |
| 6 | Centres & Seats | Admin | Create centres, cancel centre, lookup allocations |
| 7 | Exam & Results | Admin | Upload/resolve scans, publish keys, resolve objections, publish/rebuild merit list |

## Key rules

1. **Transactional Outbox & Inbox.** State changes and `OutboxEvent` rows commit in one PostgreSQL transaction. Consumers insert `(consumer, eventId)` into `ProcessedEvent` inside their transaction so duplicate deliveries are no-ops.
2. **Idempotent payments & refunds.** `Payment` enforces unique `(applicationId, kind, ref)` and conditional `UPDATE ... WHERE status = 'PENDING'`. Accepted objections issue a single `OBJECTION_REFUND` record.
3. **Zero-overfill seat allocation.** `AllocationService.takeSeat` grabs seats atomically with `UPDATE ... WHERE filled < capacity` and `FOR UPDATE SKIP LOCKED`, prioritizing accessible centres when `needsAccessibility` is set.
4. **Centre cancellation recovery.** Cancelling an active centre emits `CentreCancelled`, automatically moving affected candidates to remaining active centres or waitlist and regenerating their admit cards.
5. **Crash-safe admit cards.** PDFs are stored at deterministic S3 keys (`admit-cards/<applicationId>/<fingerprint>.pdf`). Existing PDFs remain downloadable (`REGENERATING`) while a photo update regenerates only that candidate's card.
6. **Non-blocking scan ingestion.** Duplicate uploads return the existing sheet via barcode + SHA-256 checksum; unreadable or corrupt sheets move to `MANUAL_REVIEW` without blocking healthy sheets.
7. **Resumable re-scoring.** Publishing a revised answer key re-scores only sheets missing a score or having `keyVersion < activeKey.version`, guarded by `WHERE Score.keyVersion < EXCLUDED.keyVersion`, then normalises across shifts.
8. **Merit cache, revisions & notifications.** Published merit lists are served from Redis with PostgreSQL fallback, support reconstruction from history (`POST /api/results/rebuild`), notify the department endpoint on revisions, and fall back from SMS to WhatsApp automatically.

## Core data model

```mermaid
erDiagram
    APPLICATION ||--o{ PAYMENT : "pays fee or objection"
    APPLICATION ||--o| ALLOCATION : "assigned seat"
    APPLICATION ||--o| WAITLIST : "if districts full"
    APPLICATION ||--o| ADMIT_CARD : generates
    APPLICATION ||--o{ OBJECTION : challenges
    APPLICATION ||--o| ATTENDANCE : records
    APPLICATION ||--o{ NOTIFICATION_LOG : receives
    CENTRE ||--o{ ALLOCATION : hosts
    SHEET ||--o| SCORE : "evaluated into"
    ANSWER_KEY }o--o{ SCORE : "grades shift"
    RESULT_PUBLICATION ||--o{ MERIT_ENTRY : contains

    APPLICATION {
        uuid id PK
        string name
        string email UK
        string_array districtPrefs
        boolean needsAccessibility
        boolean feeWaiver
        string photoUrl
        int photoVersion
        string status
    }
    PAYMENT {
        uuid id PK
        string applicationId
        string kind "FEE, OBJECTION, OBJECTION_REFUND"
        string ref
        int amountPaise
        string status "PENDING, SUCCESS, FAILED, REFUNDED"
        string gatewayTxnId UK
    }
    CENTRE {
        string id PK
        string district
        int capacity
        int filled
        boolean isAccessible
        string status "ACTIVE, CANCELLED"
    }
    ALLOCATION {
        string applicationId PK
        string centreId
        string shift
    }
    WAITLIST {
        string applicationId PK
        string reason
    }
    ADMIT_CARD {
        string applicationId PK
        string centreId
        string shift
        string status "PENDING, REGENERATING, READY"
        string pdfKey
        string pdfFingerprint
    }
    SHEET {
        uuid id PK
        string barcode UK
        string hubId
        string fileKey
        string checksum
        string status "UPLOADED, READY, MANUAL_REVIEW"
        string shift
        json answers
    }
    ANSWER_KEY {
        uuid id PK
        string shift
        int version
        json answers
        boolean active
    }
    SCORE {
        string sheetId PK
        string barcode
        string shift
        int keyVersion
        int correct
        int wrong
        float rawMarks
        float normalized
    }
    OBJECTION {
        uuid id PK
        string applicationId
        string shift
        int questionNo
        string proposedAns
        string status "FEE_PENDING, SUBMITTED, ACCEPTED, REJECTED"
    }
    ATTENDANCE {
        string applicationId PK
        string barcode UK
        string shift
        string centreId
        boolean present
    }
    RESULT_PUBLICATION {
        int revision PK
        boolean isActive
        string note
        int totalScored
    }
    MERIT_ENTRY {
        int revision PK
        string applicationId PK
        int rank
        float rawMarks
        float normalized
        string status
    }
    NOTIFICATION_LOG {
        uuid id PK
        string eventId
        string applicationId
        string channel "SMS, WHATSAPP"
        string status "SENT, FALLBACK_SENT, FAILED"
    }
    OUTBOX_EVENT {
        uuid id PK
        string type
        int version
        string aggregateId
        json payload
        timestamp publishedAt
    }
    PROCESSED_EVENT {
        string consumer PK
        string eventId PK
    }
```

| Entity | Why it matters |
|---|---|
| `APPLICATION` | Candidate profile, 3 district preferences, fee waiver, and `photoVersion` |
| `PAYMENT` | Unique `(applicationId, kind, ref)` prevents double fees and double refunds |
| `CENTRE` / `ALLOCATION` | Atomic seat counter (`filled < capacity`) and centre cancellation recovery |
| `ADMIT_CARD` | Tracks PDF fingerprint and serves last good PDF during regeneration |
| `SHEET` / `ANSWER_KEY` / `SCORE` | Idempotent scan ingestion, versioned keys, and monotonic re-scoring |
| `OBJECTION` / `ATTENDANCE` | Rs. 100 answer challenges and late attendance sync |
| `RESULT_PUBLICATION` / `MERIT_ENTRY` | Versioned merit list snapshots cached in Redis and rebuildable from history |
| `OUTBOX_EVENT` / `PROCESSED_EVENT` | Guarantees at-least-once publishing and idempotent event consumption |
| `NOTIFICATION_LOG` | Tracks SMS delivery and WhatsApp fallback without duplicate sends |

Integrity rules:
- Only one fee payment (`kind='FEE'`) and one refund (`kind='OBJECTION_REFUND', ref=objectionId`) can exist per target.
- `Centre.filled` is updated atomically inside `UPDATE ... WHERE filled < capacity`, never read-then-written in application memory.
- `Score` rows only accept updates from strictly newer `keyVersion` values (`Score.keyVersion < EXCLUDED.keyVersion`).
- `OutboxEvent` and `ProcessedEvent` rows preserve the full event audit trail.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite (JavaScript, responsive CSS) |
| Backend API | Node.js + Express (JavaScript via Babel) |
| Database & ORM | PostgreSQL (Supabase or Docker) + Prisma |
| Queue & Read Cache | Redis + BullMQ (`ioredis`) |
| Object Storage | S3-compatible (`@aws-sdk/client-s3`: Supabase Storage, MinIO, or `local`) |
| PDF & Image | `pdfkit`, `qrcode`, `sharp`, `multer`, `zod` |

## Quick start

```powershell
# 1. Backend setup (inside backend/)
cd backend
npm install
npx prisma db push
npm run seed
npm run start:api

# 2. Workers & simulators (requires Redis running on :6379 or REDIS_URL in .env)
npm run worker:outbox
npm run worker:events
npm run sim:gateway
npm run sim:sms
npm run sim:whatsapp
npm run sim:department

# 3. Frontend (inside frontend/)
cd frontend
npm install
npm run dev
```

* Scenario tests: `cd backend && npm test` (18 scenarios covered in `backend/src/tests/scenarios.test.mjs`).
* Architecture & API docs: [docs/solution.md](docs/solution.md), [docs/events.md](docs/events.md), [docs/openapi.yaml](docs/openapi.yaml), [docs/operations.md](docs/operations.md).
