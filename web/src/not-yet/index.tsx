import { Construction } from '@/shared/presentation/LucideIcons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';

export const NotYetPage = () => (
  <div className="flex max-w-[1040px] flex-col gap-6">
    <PageHeader title="準備中" />
    <EmptyState icon={<Construction aria-hidden="true" className="size-8" />} title="この画面は次の工程で作ります。" />
  </div>
);
