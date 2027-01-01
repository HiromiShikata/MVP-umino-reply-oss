import type { InquiryAssigneeCandidate } from '../../../../../src/contract/v1/dto';

export const CallAssigneeSelect = ({
  assignee,
  candidates,
  onAssigneeChange,
}: {
  readonly assignee: InquiryAssigneeCandidate | null;
  readonly candidates: readonly InquiryAssigneeCandidate[];
  readonly onAssigneeChange: (assigneeUserId: string | null) => void;
}) => (
  <label className="flex max-w-xs flex-col gap-2 font-bold">
    担当者
    <select
      className="rounded-md border border-line bg-surface px-3 py-2 font-normal"
      value={assignee?.userId ?? ''}
      onChange={(event) => onAssigneeChange(event.target.value || null)}
    >
      <option value="">未設定</option>
      {assignee !== null && !candidates.some((candidate) => candidate.userId === assignee.userId) ? (
        <option value={assignee.userId} disabled>
          {assignee.displayName}
        </option>
      ) : null}
      {candidates.map((candidate) => (
        <option key={candidate.userId} value={candidate.userId}>
          {candidate.displayName}
        </option>
      ))}
    </select>
  </label>
);
