import { COMPANY_LOGO_SRC, COMPANY_NAME } from '@/shared/companyBranding';
import { Search } from '@/shared/presentation/LucideIcons';
import { PRODUCT_NAME } from '@/shared/productName';
import { Card } from '../../../components/ui/Card';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import { InvitationForm } from './InvitationForm';

export type InvitationViewProps =
  | { readonly kind: 'loading' }
  | { readonly kind: 'unavailable'; readonly message: string }
  | {
      readonly kind: 'form';
      readonly tenantName: string;
      readonly roleName: string;
      readonly email: string;
      readonly busy: boolean;
      readonly error: string | null;
      readonly onSubmit: (displayName: string, password: string) => void;
    };

export const InvitationView = (props: InvitationViewProps) => (
  <main className="flex min-h-screen items-center justify-center p-4 sm:p-6">
    <Card className="flex w-full max-w-[420px] flex-col gap-6 px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col items-center gap-3">
        <img src={COMPANY_LOGO_SRC} alt={COMPANY_NAME} className="w-[200px] max-w-full" />
        <h1 className="text-2xl font-bold">{PRODUCT_NAME}</h1>
      </div>
      {props.kind === 'loading' ? <ScreenState kind="loading" /> : null}
      {props.kind === 'unavailable' ? <ScreenState kind="empty" title={props.message} icon={Search} /> : null}
      {props.kind === 'form' ? (
        <>
          <div className="flex flex-col items-center gap-1 rounded-lg bg-soft p-3 text-[15px]">
            <span className="text-muted">参加先</span>
            <strong className="break-all text-center">{props.tenantName}</strong>
          </div>
          <InvitationForm email={props.email} busy={props.busy} error={props.error} onSubmit={props.onSubmit} />
        </>
      ) : null}
    </Card>
  </main>
);
