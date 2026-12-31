import { useParams } from 'react-router';
import { Phone } from '@/shared/presentation/LucideIcons';
import { useInquiryAssigneeCandidates } from '../inquiry-detail/adapter/repository/useInquiryAssigneeCandidates';
import { useInquiryDetail } from '../inquiry-detail/adapter/repository/useInquiryDetail';
import { ScreenState } from '../shared/presentation/ScreenState';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { CallAssigneeSelect } from './adapter/presentation/CallAssigneeSelect';
import { CallDetailView } from './adapter/presentation/CallDetailView';
import { useCallDetail } from './adapter/repository/useCallDetail';
import { buildCallDetailViewModel } from './domain/callDetailViewModel';

const CallAssignee = ({ tenantId, inquiryId }: { readonly tenantId: string; readonly inquiryId: string }) => {
  const inquiry = useInquiryDetail(tenantId, inquiryId);
  const assigneeCandidates = useInquiryAssigneeCandidates(tenantId, inquiryId);
  if (inquiry.data === null || assigneeCandidates.error !== null) {
    return null;
  }
  return (
    <div className="mt-4">
      <CallAssigneeSelect
        assignee={inquiry.data.inquiry.assignee}
        candidates={assigneeCandidates.candidates}
        onAssigneeChange={(assigneeUserId) =>
          void inquiry.updateAssignee({ assigneeUserId }).then((result) => {
            if (result.ok) inquiry.reload();
          })
        }
      />
    </div>
  );
};

const CallDetailContainer = ({ tenantId, inquiryId }: { readonly tenantId: string; readonly inquiryId: string }) => {
  const detail = useCallDetail(tenantId, inquiryId);
  if (detail.kind === 'loading') {
    return <ScreenState kind="loading" />;
  }
  if (detail.kind === 'failed') {
    return (
      <ScreenState
        kind="failure"
        failure={{ status: detail.status, message: detail.message }}
        onReload={detail.reload}
        onBack={() => window.history.back()}
      />
    );
  }
  return (
    <>
      <CallDetailView view={buildCallDetailViewModel({ tenantId, call: detail.call, segments: detail.segments })} />
      <CallAssignee tenantId={tenantId} inquiryId={inquiryId} />
    </>
  );
};

export const CallDetailPage = () => {
  const { inquiryId = '' } = useParams();
  const session = useCurrentSession();
  if (session.kind === 'loading') {
    return <ScreenState kind="loading" />;
  }
  if (session.kind !== 'signedIn' || session.user.tenantId === null) {
    return <ScreenState kind="empty" icon={Phone} title="テナントに所属していないため、通話を表示できません。" />;
  }
  return <CallDetailContainer tenantId={session.user.tenantId} inquiryId={inquiryId} />;
};
