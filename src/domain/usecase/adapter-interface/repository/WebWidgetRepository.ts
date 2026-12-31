import type { WebWidget } from '../../../entity/web-widget/WebWidget';

export interface WebWidgetRepository {
  findBySiteCode(siteCode: string): Promise<WebWidget | null>;
  findById(webWidgetId: string): Promise<WebWidget | null>;
  findByTenant(tenantId: string): Promise<WebWidget | null>;
  save(widget: WebWidget): Promise<void>;
}
