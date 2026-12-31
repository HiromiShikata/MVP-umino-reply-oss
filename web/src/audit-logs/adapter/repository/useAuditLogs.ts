import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuditLogListResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import type { AuditLogQuery } from '../../domain/AuditLogQuery';
export const useAuditLogs = (tenantId: string | null, query: AuditLogQuery) => {
  const [data, setData] = useState<AuditLogListResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(false);
  const requestVersion = useRef(0);
  const reload = useCallback(() => {
    if (!mounted.current || !tenantId) return;
    const version = ++requestVersion.current;
    const params = new URLSearchParams();
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.actorUserId) params.set('actorUserId', query.actorUserId);
    if (query.action) params.set('action', query.action);
    params.set('limit', String(query.limit));
    params.set('offset', String(query.offset));
    setLoading(true);
    void apiRequest<AuditLogListResponse>('GET', `/tenants/${tenantId}/audit-logs?${params}`).then((result) => {
      if (!mounted.current || requestVersion.current !== version) return;
      if (result.ok) {
        setData(result.data);
        setMessage(null);
      } else {
        setMessage(result.message);
        setStatus(result.status);
      }
      setLoading(false);
    });
  }, [tenantId, query]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, message, status, loading, reload };
};
