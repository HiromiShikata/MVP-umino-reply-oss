import { Link } from 'react-router';
import { ChevronDown, LogOut, UserRound } from '@/shared/presentation/LucideIcons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/DropdownMenu';

export const UserMenu = ({
  displayName,
  onSignOut,
}: {
  readonly displayName: string;
  readonly onSignOut: () => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger className="group flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-2 text-text hover:bg-soft focus-visible:outline-2 focus-visible:outline-primary">
      <span className="truncate">{displayName}</span>
      <ChevronDown aria-hidden="true" className="size-5 shrink-0 group-data-[state=open]:rotate-180" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-48">
      <DropdownMenuItem asChild className="min-h-11">
        <Link to="/account">
          <UserRound aria-hidden="true" className="size-5" />
          アカウント
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem className="min-h-11" onSelect={onSignOut}>
        <LogOut aria-hidden="true" className="size-5" />
        ログアウト
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);
