import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../../shared/api/apiClient';
import type { LoadState } from '../../../shared/api/loadState';

export type SettingsResource = 'tenant' | 'bot' | 'web' | 'phone' | 'notifications';

export type SettingsSaveState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'saved' };

export const useSettingsResource = <T>(tenantId: string, resource: SettingsResource) => {
  const [load, setLoad] = useState<LoadState<T>>({ kind: 'loading' });
  const [save, setSave] = useState<SettingsSaveState>({ kind: 'idle' });
  const reload = useCallback(async () => {
    let active = true;
    const result = await apiRequest<T>('GET', `/tenants/${tenantId}/settings/${resource}`);
    if (active)
      setLoad(
        result.ok
          ? { kind: 'loaded', value: result.data }
          : { kind: 'failed', message: result.message, status: result.status },
      );
    active = false;
  }, [tenantId, resource]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const saveSettings = useCallback(
    async (body: unknown) => {
      setSave({ kind: 'saving' });
      const result = await apiRequest<T>('PUT', `/tenants/${tenantId}/settings/${resource}`, body);
      if (result.ok) {
        setLoad({ kind: 'loaded', value: result.data });
        setSave({ kind: 'saved' });
      } else {
        setSave({ kind: 'failed', message: result.message });
      }
    },
    [tenantId, resource],
  );
  return { load, save, saveSettings, reload };
};
