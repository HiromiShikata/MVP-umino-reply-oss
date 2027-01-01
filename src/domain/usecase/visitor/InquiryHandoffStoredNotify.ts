import type { InquiryHandoffNotifier } from '../adapter-interface/InquiryHandoffNotifier';

export const inquiryHandoffStoredNotify = async (
  notifier: InquiryHandoffNotifier | null,
  handoff: { readonly tenantId: string; readonly inquiryId: string },
): Promise<void> => {
  try {
    await notifier?.notify(handoff);
  } catch (error) {
    console.error(
      `handoff notice for inquiry ${handoff.inquiryId} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
};
