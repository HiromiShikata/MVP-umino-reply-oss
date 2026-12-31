import { ArrowLeftRight, Sparkles } from '@/shared/presentation/LucideIcons';

export const CallStatusChip = ({ handoff, label }: { readonly handoff: boolean; readonly label: string }) => (
  <span
    className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-[3px] text-[15px] font-bold ${
      handoff ? 'bg-amber-50 text-amber-800' : 'bg-teal-50 text-teal-800'
    }`}
  >
    {handoff ? (
      <ArrowLeftRight aria-hidden="true" className="size-4" />
    ) : (
      <Sparkles aria-hidden="true" className="size-4" />
    )}
    {label}
  </span>
);
