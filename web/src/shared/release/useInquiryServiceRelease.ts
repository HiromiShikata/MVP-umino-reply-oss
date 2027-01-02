import { useCallback, useEffect, useState } from 'react';
import type { ServiceReleaseReadResponse } from '../../../../src/contract/v1/dto';
import type { InquiryServiceState } from '../../../../src/domain/entity/service-release/InquiryServiceState';
import type { PhoneReceptionState } from '../../../../src/domain/entity/service-release/PhoneReceptionState';
import { apiRequest } from '../api/apiClient';

export type InquiryServiceReleaseState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly inquiryServiceState: InquiryServiceState;
      readonly phoneReceptionState: PhoneReceptionState;
    }
  | { readonly status: 'failed'; readonly retry: () => void };

export const useInquiryServiceRelease = (): InquiryServiceReleaseState => {
  const [state, setState] = useState<InquiryServiceReleaseState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    void apiRequest<ServiceReleaseReadResponse>('GET', '/service-release').then((result) => {
      if (!active) return;
      if (
        result.ok &&
        (result.data.inquiryServiceState === 'released' || result.data.inquiryServiceState === 'unreleased')
      ) {
        setState({
          status: 'ready',
          inquiryServiceState: result.data.inquiryServiceState,
          phoneReceptionState: result.data.phoneReceptionState,
        });
      } else {
        setState({ status: 'failed', retry });
      }
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  return state;
};
