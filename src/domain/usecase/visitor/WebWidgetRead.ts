import type { BotProfile } from '../../entity/bot-profile/BotProfile';
import type { WebWidget } from '../../entity/web-widget/WebWidget';
import type { BotProfileRepository } from '../adapter-interface/repository/BotProfileRepository';
import { failure, type Result, success } from '../Result';
import { resolveServedWidget, type VisitorAccessDependencies } from './VisitorAccess';

export interface VisitorWidgetView {
  readonly siteCode: string;
  readonly botName: string;
  readonly companyName: string;
  readonly firstGreeting: string;
  readonly acceptingState: WebWidget['acceptingState'];
}

export const webWidgetRead =
  (deps: VisitorAccessDependencies & { readonly botProfileRepository: BotProfileRepository }) =>
  async (siteCode: string, parentOrigin: string | null): Promise<Result<VisitorWidgetView>> => {
    const served = await resolveServedWidget(deps, siteCode, parentOrigin);
    if (!served.ok) {
      return failure(served.error);
    }
    const profile: BotProfile | null = await deps.botProfileRepository.findByTenantId(served.value.tenant.id);
    if (profile === null) {
      return failure({ code: 'not_found' });
    }
    return success({
      siteCode: served.value.widget.siteCode,
      botName: profile.botName,
      companyName: profile.companyName,
      firstGreeting: profile.firstGreeting,
      acceptingState: served.value.widget.acceptingState,
    });
  };
