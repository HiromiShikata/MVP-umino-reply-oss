import { visitorRequestWindowStart } from '../../policy/VisitorRequestRate';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { VisitorRequestRepository } from '../adapter-interface/repository/VisitorRequestRepository';
import { failure, type Result, success } from '../Result';

export const visitorRequestAccept =
  (deps: {
    readonly visitorRequestRepository: VisitorRequestRepository;
    readonly runtime: RuntimePort;
    readonly limitPerMinute: number;
  }) =>
  async (sourceKey: string): Promise<Result<void>> => {
    const now = deps.runtime.nowIso();
    const accepted = await deps.visitorRequestRepository.insertWithinLimit(
      { id: deps.runtime.newId(), sourceKey, requestedAt: now },
      visitorRequestWindowStart(now),
      deps.limitPerMinute,
    );
    if (!accepted) {
      return failure({ code: 'rate_limited' });
    }
    await deps.visitorRequestRepository.deleteBefore(new Date(Date.parse(now) - 60 * 60 * 1000).toISOString());
    return success(undefined);
  };
