export const inquiryRecordingStorageKey = (location: { tenantId: string; inquiryId: string }): string =>
  `tenants/${location.tenantId}/calls/${location.inquiryId}/recording.mulaw`;
