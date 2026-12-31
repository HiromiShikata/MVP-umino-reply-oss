import { ArrowLeftRight, ChevronDown } from '@/shared/presentation/LucideIcons';
import type { InquiryAssigneeCandidate, InquiryHandoffDto, InquirySummary } from '../../../../../src/contract/v1/dto';
import { handoffReasonTextOf } from '../../../calls/domain/callsViewModel';
import { InquiryStatusPill } from '../../../inquiries/adapter/presentation/InquiryStatusPill';

const selectClassName =
  'min-h-12 w-full appearance-none rounded-lg border border-line bg-surface px-3 pr-9 text-base font-normal';

type Props = {
  readonly inquiry: InquirySummary;
  readonly handoff: InquiryHandoffDto | null;
  readonly candidates: readonly InquiryAssigneeCandidate[];
  readonly currentUserId: string;
  readonly onAssigneeChange: (assigneeUserId: string | null) => void;
  readonly onHandoffStatusChange: (status: InquiryHandoffDto['status']) => void;
};

export const InquiryHandoffPanel = ({
  inquiry,
  handoff,
  candidates,
  currentUserId,
  onAssigneeChange,
  onHandoffStatusChange,
}: Props) => {
  const contact = [handoff?.contactEmail, handoff?.contactPhone].filter((value): value is string => Boolean(value));
  const assigneeLabel = (userId: string, displayName: string) =>
    userId === currentUserId ? `${displayName}（自分）` : displayName;
  const currentAssignee = inquiry.assignee;
  const currentAssigneeIsCandidate =
    currentAssignee !== null && candidates.some((candidate) => candidate.userId === currentAssignee.userId);
  const assigneeChoices = [
    ...candidates.map((candidate) => ({
      userId: candidate.userId,
      label: assigneeLabel(candidate.userId, candidate.displayName),
      disabled: false,
    })),
    ...(currentAssignee !== null && !currentAssigneeIsCandidate
      ? [
          {
            userId: currentAssignee.userId,
            label: assigneeLabel(currentAssignee.userId, currentAssignee.displayName),
            disabled: true,
          },
        ]
      : []),
  ];
  return (
    <section className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-6 min-[1000px]:col-start-2 min-[1000px]:row-start-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {handoff ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#FDF0D5] px-2.5 py-1 text-[15px] font-bold text-[#854A00]">
            <ArrowLeftRight aria-hidden="true" className="size-4" />
            引き継ぎの理由
          </span>
        ) : null}
        <strong className="break-words">{handoff?.reason ? handoffReasonTextOf(handoff.reason) : 'なし'}</strong>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-2 font-bold">
          担当者
          <div className="relative">
            <select
              aria-label="担当"
              className={selectClassName}
              value={inquiry.assignee?.userId ?? ''}
              onChange={(event) => onAssigneeChange(event.target.value || null)}
            >
              <option value="">未設定</option>
              {assigneeChoices.map((choice) => (
                <option key={choice.userId} value={choice.userId} disabled={choice.disabled}>
                  {choice.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
            />
          </div>
        </label>
        <div className="flex flex-col gap-2 font-bold">
          状態
          {handoff ? (
            <div className="relative">
              <select
                aria-label="状態"
                className={selectClassName}
                value={handoff.status}
                onChange={(event) => onHandoffStatusChange(event.target.value as InquiryHandoffDto['status'])}
              >
                <option value="waiting">要対応</option>
                <option value="accepted">引き継ぎ中</option>
                <option value="done">対応済み</option>
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
              />
            </div>
          ) : (
            <span className="flex min-h-12 items-center">
              <InquiryStatusPill status={inquiry.status} />
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4">
        <strong>連絡先</strong>
        {contact.length ? (
          <span className="flex min-w-0 flex-col items-end break-all">
            {contact.map((value) => (
              <span key={value}>{value}</span>
            ))}
          </span>
        ) : (
          <span className="whitespace-nowrap text-muted">未入力</span>
        )}
      </div>
    </section>
  );
};
