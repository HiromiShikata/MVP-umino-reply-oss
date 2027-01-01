import { PageHeader } from '../../components/ui/PageHeader';

export const TenantScreenForbidden = ({ title }: { readonly title: string }) => (
  <div className="space-y-6">
    <PageHeader title={title} />
    <p role="alert" className="text-danger-fg">
      この操作をする権限がありません。
    </p>
  </div>
);
