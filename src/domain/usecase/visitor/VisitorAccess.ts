import type { Inquiry } from '../../entity/inquiry/Inquiry';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { WebWidget } from '../../entity/web-widget/WebWidget';
import { constantTimeEquals } from '../../policy/ConstantTimeEquals';
import { isAllowedParentOrigin } from '../../policy/VisitorSiteAccess';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { VisitorInquiryRepository } from '../adapter-interface/repository/VisitorInquiryRepository';
import type { WebWidgetRepository } from '../adapter-interface/repository/WebWidgetRepository';
import { failure, type Result, success } from '../Result';

export interface VisitorAccessDependencies {
  readonly webWidgetRepository: WebWidgetRepository;
  readonly tenantRepository: TenantRepository;
  readonly inquiryRepository: VisitorInquiryRepository;
  readonly runtime: RuntimePort;
}

export const resolveServedWidget = async (
  deps: VisitorAccessDependencies,
  siteCode: string,
  parentOrigin: string | null,
): Promise<Result<{ widget: WebWidget; tenant: Tenant }>> => {
  const widget = await deps.webWidgetRepository.findBySiteCode(siteCode);
  if (widget === null) {
    return failure({ code: 'not_found' });
  }
  const tenant = await deps.tenantRepository.findById(widget.tenantId);
  if (tenant === null || tenant.status !== 'active') {
    return failure({ code: 'not_found' });
  }
  if (!isAllowedParentOrigin(widget.allowedOrigins, parentOrigin)) {
    return failure({ code: 'forbidden' });
  }
  return success({ widget, tenant });
};

export const resolveVisitorInquiry = async (
  deps: VisitorAccessDependencies,
  inquiryId: string,
  visitorToken: string | null,
  parentOrigin: string | null,
): Promise<Result<{ inquiry: Inquiry; widget: WebWidget; tenant: Tenant }>> => {
  const access = await deps.inquiryRepository.findWithVisitorAccess(inquiryId);
  if (access === null || access.visitorTokenHash === null || visitorToken === null || visitorToken === '') {
    return failure({ code: 'not_found' });
  }
  if (!constantTimeEquals(await deps.runtime.hashSecret(visitorToken), access.visitorTokenHash)) {
    return failure({ code: 'not_found' });
  }
  if (access.inquiry.webWidgetId === null) {
    return failure({ code: 'not_found' });
  }
  const widget = await deps.webWidgetRepository.findById(access.inquiry.webWidgetId);
  if (widget === null) {
    return failure({ code: 'not_found' });
  }
  const tenant = await deps.tenantRepository.findById(widget.tenantId);
  if (tenant === null || tenant.status !== 'active') {
    return failure({ code: 'not_found' });
  }
  if (!isAllowedParentOrigin(widget.allowedOrigins, parentOrigin)) {
    return failure({ code: 'forbidden' });
  }
  return success({ inquiry: access.inquiry, widget, tenant });
};
