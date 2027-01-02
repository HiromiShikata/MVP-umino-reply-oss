import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { PageHeader } from '../components/ui/PageHeader';
import { ScreenState } from '../shared/presentation/ScreenState';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { SettingsTabs } from './adapter/presentation/SettingsTabs';
import { usePhoneReceptionRelease } from './adapter/repository/usePhoneReceptionRelease';
import type { SettingsResource } from './adapter/repository/useSettingsResource';

export const SettingsFrame = ({
  active,
  title,
  children,
}: {
  readonly active: SettingsResource;
  readonly title: string;
  readonly children: (tenantId: string) => ReactNode;
}) => {
  const session = useCurrentSession();
  const release = usePhoneReceptionRelease();
  if (session.kind === 'signedOut') {
    return <Navigate to="/login" replace />;
  }
  if (session.kind === 'loading') {
    return <ScreenState kind="loading" />;
  }
  return (
    <div className="flex max-w-[1040px] flex-col gap-6">
      <PageHeader title={title} />
      <SettingsTabs active={active} phoneReceptionReleased={release.kind === 'loaded' && release.value} />
      {children(session.user.tenantId ?? '')}
    </div>
  );
};
