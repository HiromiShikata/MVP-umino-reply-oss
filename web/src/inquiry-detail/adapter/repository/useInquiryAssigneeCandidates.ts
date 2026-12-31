import { useEffect, useState } from 'react';
import type { InquiryAssigneeCandidate, InquiryAssigneeCandidatesResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

type CandidateState = {
  readonly candidates: readonly InquiryAssigneeCandidate[];
  readonly error: string | null;
};

export const useInquiryAssigneeCandidates = (
  tenantId: string | null,
  inquiryId: string | undefined,
): CandidateState => {
  const [state, setState] = useState<CandidateState>({ candidates: [], error: null });
  useEffect(() => {
    if (!tenantId || !inquiryId) return;
    let active = true;
    void apiRequest<InquiryAssigneeCandidatesResponse>(
      'GET',
      `/tenants/${tenantId}/inquiries/${inquiryId}/assignee-candidates`,
    ).then((result) => {
      if (!active) return;
      setState(
        result.ok ? { candidates: result.data.candidates, error: null } : { candidates: [], error: result.message },
      );
    });
    return () => {
      active = false;
    };
  }, [tenantId, inquiryId]);
  return state;
};
