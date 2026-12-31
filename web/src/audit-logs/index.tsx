import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { AuditLogList } from './adapter/presentation/AuditLogList';
import { useAuditLogs } from './adapter/repository/useAuditLogs';
import { parseAuditLogQuery } from './domain/AuditLogQuery';
export const AuditLogsPage = () => {
  const session = useCurrentSession();
  const [params] = useSearchParams();
  const search = params.toString();
  const query = useMemo(() => parseAuditLogQuery(`?${search}`), [search]);
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const audit = useAuditLogs(tenantId, query);
  return <AuditLogList {...audit} query={query} onReload={audit.reload} />;
};
