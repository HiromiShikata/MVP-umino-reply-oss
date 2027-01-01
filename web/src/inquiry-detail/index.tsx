import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert, AlertDescription } from '../components/ui/Alert';
import { ScreenState } from '../shared/presentation/ScreenState';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { InquiryDeleteDialog } from './adapter/presentation/InquiryDeleteDialog';
import { InquiryDetailHeader } from './adapter/presentation/InquiryDetailHeader';
import { InquiryHandoffPanel } from './adapter/presentation/InquiryHandoffPanel';
import { InquiryMessageList } from './adapter/presentation/InquiryMessageList';
import { InquiryReplyForm } from './adapter/presentation/InquiryReplyForm';
import { useInquiryAssigneeCandidates } from './adapter/repository/useInquiryAssigneeCandidates';
import { useInquiryDetail } from './adapter/repository/useInquiryDetail';

export const InquiryDetailPage = () => {
  const { inquiryId } = useParams();
  const session = useCurrentSession();
  const navigate = useNavigate();
  const tenant = session.kind === 'signedIn' ? session.user.tenantId : null;
  const detail = useInquiryDetail(tenant, inquiryId);
  const assigneeCandidates = useInquiryAssigneeCandidates(tenant, inquiryId);
  const [success, setSuccess] = useState<string | null>(null);
  if (session.kind !== 'signedIn') return null;
  if (detail.loading) return <ScreenState kind="loading" />;
  if (detail.notFound)
    return (
      <ScreenState
        kind="failure"
        failure={{ status: 404, message: detail.error ?? '見つかりません。' }}
        onReload={detail.reload}
        onBack={() => navigate(-1)}
      />
    );
  if (!detail.data)
    return (
      <ScreenState
        kind="failure"
        failure={{ status: 500, message: detail.error ?? '読み込みに失敗しました。' }}
        onReload={detail.reload}
        onBack={() => navigate(-1)}
      />
    );
  const { inquiry, messages, handoff } = detail.data;
  const handleReply = async (body: string) => {
    const result = await detail.reply({ body });
    if (!result.ok) return false;
    setSuccess(result.data.mailed ? 'メールで送りました' : null);
    detail.reload();
    return true;
  };
  const reloadWhenDone = async (request: Promise<{ readonly ok: boolean }>) => {
    if ((await request).ok) detail.reload();
  };
  return (
    <div className="flex flex-col gap-6">
      {detail.error ? (
        <Alert variant="destructive">
          <AlertDescription>{detail.error}</AlertDescription>
        </Alert>
      ) : null}
      {assigneeCandidates.error ? (
        <Alert variant="destructive">
          <AlertDescription>{assigneeCandidates.error}</AlertDescription>
        </Alert>
      ) : null}
      {success ? (
        <Alert className="border-0 bg-soft text-on-soft">
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      ) : null}
      <InquiryDetailHeader inquiry={inquiry} />
      <div className="flex flex-col gap-6 min-[1000px]:grid min-[1000px]:grid-cols-[minmax(0,1fr)_340px] min-[1000px]:items-start">
        <InquiryHandoffPanel
          inquiry={inquiry}
          handoff={handoff}
          candidates={assigneeCandidates.candidates}
          currentUserId={session.user.id}
          onAssigneeChange={(assigneeUserId) => void reloadWhenDone(detail.updateAssignee({ assigneeUserId }))}
          onHandoffStatusChange={(status) => void reloadWhenDone(detail.updateHandoff({ status }))}
        />
        <section className="flex flex-col gap-4 min-[1000px]:col-start-1 min-[1000px]:row-start-1">
          <InquiryMessageList
            messages={messages}
            onReportError={(messageId) => void reloadWhenDone(detail.reportError(messageId, { reason: '' }))}
          />
          <InquiryReplyForm onSend={handleReply} />
        </section>
      </div>
      {session.user.permissions.includes('CallRecordManagement') ? (
        <div className="flex justify-end">
          <InquiryDeleteDialog
            onDelete={async () => {
              const result = await detail.deleteInquiry();
              if (result.ok) navigate('/inquiries');
            }}
          />
        </div>
      ) : null}
    </div>
  );
};
