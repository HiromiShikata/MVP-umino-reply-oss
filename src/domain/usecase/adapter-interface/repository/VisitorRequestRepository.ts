import type { VisitorRequest } from '../../../entity/visitor-request/VisitorRequest';

export interface VisitorRequestRepository {
  /**
   * Records the request only when fewer than `limitPerMinute` requests from the same source
   * were recorded since `windowStartIso`. The check and the record are one atomic operation.
   * Returns false when the request was refused and nothing was recorded.
   */
  insertWithinLimit(request: VisitorRequest, windowStartIso: string, limitPerMinute: number): Promise<boolean>;
  deleteBefore(beforeIso: string): Promise<void>;
}
