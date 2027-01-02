import type { PhoneNumberAssignmentDto } from '../../../../../src/contract/v1/dto';

export const PhoneNumberAssignmentSection = ({ assignment }: { readonly assignment: PhoneNumberAssignmentDto }) => (
  <section className="flex w-full max-w-[640px] flex-col gap-3 rounded-xl border border-line bg-surface p-5">
    <h2 className="m-0 text-lg font-bold text-text">転送先の番号</h2>
    <p className="m-0 break-words text-xl font-bold tracking-wide text-text">{assignment.phoneNumber}</p>
    <p className="m-0 text-[15px] font-bold text-text">この番号は連絡先として公表できない番号です</p>
    <p className="m-0 text-[15px] text-muted">既存の番号からこの番号へ転送されます。</p>
  </section>
);
