export declare const walkRecords: (options: {
  baseURL: string;
  seedAccountsFile: string;
  phoneSimulator?: string;
  fakeRealtimeLog?: string;
}) => Promise<{
  inquiryId: string | undefined;
  organizationId: string;
  hiddenOrganizationId: string;
  knowledgeDocumentId: string;
}>;
