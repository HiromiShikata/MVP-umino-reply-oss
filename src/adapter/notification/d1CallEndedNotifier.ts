import type { CallEndedNotifier } from '../../domain/usecase/adapter-interface/CallEndedNotifier';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';

export const d1CallEndedNotifier = (deps: {
  sql: SqlClient;
  runtime: RuntimePort;
  reportUnexpectedError?: (e: unknown) => Promise<void>;
}): CallEndedNotifier => ({
  async notify(input) {
    const report = async (error: unknown) => {
      try {
        if (deps.reportUnexpectedError !== undefined) await deps.reportUnexpectedError(error);
      } catch {
        return;
      }
    };
    try {
      const destinations = await deps.sql.all<{ id: string }>(
        "SELECT id FROM notification_destinations WHERE tenant_id = ? AND state = 'active'",
        [input.tenantId],
      );
      for (const destination of destinations) {
        try {
          const now = deps.runtime.nowIso();
          await deps.sql.run(
            `INSERT INTO notification_deliveries (id, tenant_id, inquiry_call_id, destination_id, state, attempt_count, next_attempt_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'pending', 0, ?, ?, ?) ON CONFLICT(inquiry_call_id, destination_id) DO NOTHING`,
            [deps.runtime.newId(), input.tenantId, input.inquiryId, destination.id, now, now, now],
          );
        } catch (error) {
          await report(error);
        }
      }
    } catch (error) {
      await report(error);
    }
  },
});
