import type { ReactNode } from 'react';
import { ArrowLeftRight, Check, CircleAlert, Sparkles } from '@/shared/presentation/LucideIcons';
import { inquiryStatusLabel } from '../../domain/InquiryStatusLabel';

export type InquiryStatusPillStatus = 'todo' | 'handoff' | 'done' | 'answered';

const tones: Record<InquiryStatusPillStatus, { designClass: string; className: string; icon: ReactNode }> = {
  todo: { designClass: 'todo', className: 'bg-[#FDEDEB] text-[#B42318]', icon: <CircleAlert aria-hidden="true" /> },
  handoff: {
    designClass: 'hand',
    className: 'bg-[#FDF0D5] text-[#854A00]',
    icon: <ArrowLeftRight aria-hidden="true" />,
  },
  done: { designClass: 'done', className: 'bg-[#E7F4EA] text-[#1F6B36]', icon: <Check aria-hidden="true" /> },
  answered: { designClass: 'ai', className: 'bg-[#E3F4F5] text-[#0A6570]', icon: <Sparkles aria-hidden="true" /> },
};

export const InquiryStatusPill = ({ status }: { status: InquiryStatusPillStatus }) => {
  const tone = tones[status];
  return (
    <span
      className={`${tone.designClass} inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[15px] font-bold ${tone.className}`}
    >
      <span className="inline-flex size-4 items-center justify-center [&>svg]:size-4">{tone.icon}</span>
      {inquiryStatusLabel(status)}
    </span>
  );
};
