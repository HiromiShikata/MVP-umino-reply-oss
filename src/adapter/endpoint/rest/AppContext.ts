import type { ResolvedSession } from '../../../domain/usecase/session/SessionResolve';

export interface AppVariables {
  session: ResolvedSession | null;
}

export interface AppBindings {
  Variables: AppVariables;
}
