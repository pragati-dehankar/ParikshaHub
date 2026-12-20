# ParikshaHub — Event Catalogue

All events are stored in `OutboxEvent` (`id`, `type`, `version`, `aggregateId`, `payload`, `createdAt`, `publishedAt`) and routed via `SUBSCRIPTIONS` in `backend/src/domain/events.js`.

| Event | Version | Producer | Consumers | Key Payload Fields |
|---|---|---|---|---|
| `ApplicationSubmitted` | 1 | `ApplicationService` | — | `applicationId`, `feeWaiver` |
| `PaymentConfirmed` | 1 | `PaymentService` | `application`, `objection`, `notification` | `paymentId`, `applicationId`, `kind`, `ref`, `amountPaise` |
| `ApplicationEligible` | 1 / 2 | `ApplicationService` | `allocation` | v1: `applicationId`, `name`, `districtPrefs`, `needsAccessibility`, `photoUrl`, `photoVersion`; v2 adds `priorityTier`, `schemaVersion` |
| `CentreAllocated` | 1 | `AllocationService` | `admitcard`, `notification` | `applicationId`, `centreId`, `shift`, `name`, `photoUrl`, `photoVersion` |
| `AllocationWaitlisted` | 1 | `AllocationService` | `notification` | `applicationId` |
| `CentreCancelled` | 1 | `AllocationService` | `allocation` | `centreId` |
| `AdmitCardGenerated` | 1 | `AdmitCardService` | `notification` | `applicationId`, `centreId`, `shift`, `pdfKey` |
| `PhotoUpdated` | 1 | `ApplicationService` | `admitcard` | `applicationId`, `photoUrl`, `photoVersion` |
| `SheetUploaded` | 1 | `ScanService` | `scanning` | `sheetId`, `barcode` |
| `SheetReady` | 1 | `ScanService` | `scoring` | `sheetId`, `barcode`, `shift` |
| `SheetFlagged` | 1 | `ScanService` | — | `sheetId`, `reason` |
| `AnswerKeyPublished` | 1 | `ScoringService` | `rescoring` | `shift`, `version` |
| `ScoringCompleted` | 1 | `ScoringService` | — | `shift` |
| `ObjectionSubmitted` | 1 | `ObjectionService` | — | `objectionId`, `applicationId`, `shift`, `questionNo` |
| `ObjectionResolved` | 1 | `ObjectionService` | `payment` | `objectionId`, `applicationId`, `decision`, `shift`, `questionNo` |
| `RefundIssued` | 1 | `PaymentService` | `notification` | `refundId`, `applicationId`, `objectionId`, `amountPaise` |
| `AttendanceRecorded` | 1 | `AttendanceService` | `rescoring` | `applicationId`, `barcode`, `shift`, `centreId`, `present` |
| `ResultPublished` | 1 | `ResultService` | `notification`, `department` | `revision`, `totalScored`, `note`, `applicationIds` |
| `ResultRevisionPublished` | 1 | `ResultService` | `notification`, `department` | `revision`, `totalScored`, `note`, `applicationIds` |

## Versioning Policy
- Consumers normalize payloads defensively (e.g., `AllocationService.normalizeEligiblePayload` handles both v1 `districtPrefs` and v2 `priorityTier`/`schemaVersion`).
- Additive fields never break existing consumers; structural changes bump `OutboxEvent.version`.
