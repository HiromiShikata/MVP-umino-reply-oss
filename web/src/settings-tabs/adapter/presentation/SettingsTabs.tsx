import { Link } from 'react-router';
import type { SettingsResource } from '../repository/useSettingsResource';

const TABS: readonly { readonly resource: SettingsResource; readonly label: string }[] = [
  { resource: 'tenant', label: '会社' },
  { resource: 'bot', label: 'ボット' },
  { resource: 'web', label: 'Web' },
  { resource: 'phone', label: '電話' },
  { resource: 'notifications', label: '通知先' },
];

export const SettingsTabs = ({
  active,
  phoneReceptionReleased,
}: {
  readonly active: SettingsResource;
  readonly phoneReceptionReleased: boolean;
}) => {
  return (
    <nav aria-label="設定" className="flex gap-2 border-b border-line">
      {TABS.filter((tab) => tab.resource !== 'notifications' || phoneReceptionReleased).map((tab) => (
        <Link
          key={tab.resource}
          to={`/settings/${tab.resource}`}
          aria-current={tab.resource === active ? 'page' : undefined}
          className={`-mb-px flex min-h-11 items-center border-b-2 px-3 font-medium ${
            tab.resource === active ? 'border-primary text-primary' : 'border-transparent text-muted'
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
};
