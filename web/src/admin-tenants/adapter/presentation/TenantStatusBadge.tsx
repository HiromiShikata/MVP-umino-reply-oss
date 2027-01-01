import { CircleCheck, CirclePause } from '@/shared/presentation/LucideIcons';

export const TenantStatusBadge = ({ status }: { readonly status: 'active' | 'suspended' }) =>
  status === 'active' ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-[#E7F4EA] px-2 py-1 text-sm font-bold text-[#1F6B36]">
      <CircleCheck className="size-4" />
      稼働中
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF2DC] px-2 py-1 text-sm font-bold text-[#854A00]">
      <CirclePause className="size-4" />
      停止中
    </span>
  );
