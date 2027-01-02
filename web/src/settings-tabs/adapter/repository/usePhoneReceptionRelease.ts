import { useEffect, useState } from 'react';
import { apiRequest } from '../../../shared/api/apiClient';
import type { LoadState } from '../../../shared/api/loadState';

export const usePhoneReceptionRelease = (): LoadState<boolean> => {
  const [state, setState] = useState<LoadState<boolean>>({ kind: 'loading' });
  useEffect(() => {
    let active = true;
    void apiRequest<{ phoneReceptionState: string }>('GET', '/service-release').then((result) => {
      if (!active) return;
      setState(
        result.ok
          ? { kind: 'loaded', value: result.data.phoneReceptionState === 'released' }
          : { kind: 'failed', message: result.message, status: result.status },
      );
    });
    return () => {
      active = false;
    };
  }, []);
  return state;
};
