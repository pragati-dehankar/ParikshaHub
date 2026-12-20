export class OutboxService {
  static emit(tx, type, aggregateId, payload, version = 1) {
    return tx.outboxEvent.create({ data: { type, aggregateId, payload, version } });
  }
}
