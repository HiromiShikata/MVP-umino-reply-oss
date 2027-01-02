import type { Permission } from '../../domain/entity/permission/Permission';
import type { PhoneReceptionMode, PhoneRecordingMode } from '../../domain/entity/phone-line/PhoneLineModes';
import type { InquiryServiceState } from '../../domain/entity/service-release/InquiryServiceState';
import type { PhoneReceptionState } from '../../domain/entity/service-release/PhoneReceptionState';

export interface ServiceReleaseReadResponse {
  readonly inquiryServiceState: InquiryServiceState;
  readonly phoneReceptionState: PhoneReceptionState;
}

export type NotificationDestinationKindDto = 'email' | 'slack' | 'teams' | 'google_chat';
export interface NotificationDestinationDto {
  readonly id: string;
  readonly kind: NotificationDestinationKindDto;
  readonly name: string;
  readonly emailAddress: string | null;
  readonly webhookUrlTail: string | null;
  readonly state: 'active' | 'stopped';
  readonly createdAt: string;
}
export interface NotificationDestinationListResponse {
  readonly destinations: readonly NotificationDestinationDto[];
  readonly webhookRegistrationAvailable: boolean;
}
export interface NotificationDestinationCreateRequest {
  readonly kind: NotificationDestinationKindDto;
  readonly name: string;
  readonly emailAddress?: string;
  readonly webhookUrl?: string;
}
export interface NotificationDestinationStateRequest {
  readonly state: 'active' | 'stopped';
}
export interface NotificationDestinationResponse {
  readonly destination: NotificationDestinationDto;
}
export interface NotificationDestinationTestResponse {
  readonly delivered: boolean;
  readonly failure: string | null;
}
export interface NotificationDeliveryDto {
  readonly id: string;
  readonly callId: string;
  readonly destinationId: string;
  readonly destinationName: string;
  readonly destinationKind: NotificationDestinationKindDto;
  readonly state: 'pending' | 'delivered' | 'failed';
  readonly attemptCount: number;
  readonly failure: string | null;
  readonly callStartedAt: string;
  readonly updatedAt: string;
}
export interface NotificationDeliveryListResponse {
  readonly deliveries: readonly NotificationDeliveryDto[];
  readonly total: number;
}

export interface ApiSessionUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roleKind: 'superAdmin' | 'owner' | 'custom';
  readonly roleName: string;
  readonly tenantId: string | null;
  readonly tenantName: string | null;
  readonly permissions: readonly Permission[];
}

export interface SessionCreateRequest {
  readonly email: string;
  readonly password: string;
}
export interface SessionCreateResponse {
  readonly user: ApiSessionUser;
  readonly expiresAt: string;
}
export interface SessionReadResponse {
  readonly user: ApiSessionUser;
}

export interface AccountUpdateRequest {
  readonly displayName: string;
  readonly email: string;
}

export interface AccountPasswordChangeRequest {
  readonly currentPassword: string;
  readonly newPassword: string;
}
export interface AccountReadResponse {
  readonly user: ApiSessionUser;
}

export interface TenantSummary {
  readonly id: string;
  readonly name: string;
  readonly status: 'active' | 'suspended';
  readonly createdAt: string;
}
export interface TenantListItem extends TenantSummary {
  readonly usage: {
    readonly users: number;
    readonly inquiries: number;
    readonly calls: number;
  };
}
export interface TenantListResponse {
  readonly tenants: readonly TenantListItem[];
}
export interface TenantCreateRequest {
  readonly name: string;
  readonly ownerEmail: string;
}
export interface TenantUsageSummary {
  readonly users: number;
  readonly organizations: number;
  readonly inquiries: number;
  readonly calls: number;
  readonly callDurationSeconds: number;
  readonly answerDocuments: number;
}
export interface TenantAiUsage {
  readonly monthYen: number;
  readonly capYen: number;
}
export interface TenantDetailResponse {
  readonly tenant: TenantSummary;
  readonly phoneNumbers: readonly { readonly id: string; readonly phoneNumber: string }[];
  readonly usage: TenantUsageSummary;
  readonly aiUsage: TenantAiUsage;
  readonly expiredOwnerInvitation: { readonly email: string; readonly expiresAt: string } | null;
}
export interface TenantPhoneNumberRequest {
  readonly phoneNumber: string;
}
export interface TenantPhoneNumberCreateResponse {
  readonly phoneNumber: { readonly id: string; readonly phoneNumber: string };
}
export interface TenantPhoneNumberDeleteResponse {
  readonly phoneNumber: null;
}
export interface TenantStatusChangeRequest {
  readonly status: 'active' | 'suspended';
}
export interface TenantStatusChangeResponse {
  readonly tenant: TenantSummary;
}
export interface TenantOwnerInvitationResendResponse {
  readonly invitation: { readonly email: string; readonly expiresAt: string } | null;
}

export interface UserSummary {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roleId: string;
  readonly roleKind: 'owner' | 'custom';
  readonly status: 'active' | 'suspended';
}
export interface UserDetailResponse {
  readonly user: UserSummary;
  readonly organizationIds: readonly string[];
  readonly viewableOrganizationIds: readonly string[];
}
export interface UserListItem extends UserSummary {
  readonly roleName: string;
  readonly organizationNames: readonly string[];
}
export interface UserListResponse {
  readonly users: readonly UserListItem[];
}

export interface OrganizationSummary {
  readonly id: string;
  readonly name: string;
  readonly parentOrganizationId: string | null;
  readonly userCount: number;
}
export interface OrganizationListResponse {
  readonly organizations: readonly OrganizationSummary[];
}
export interface OrganizationWriteRequest {
  readonly name: string;
  readonly parentOrganizationId: string | null;
}

export interface RoleSummary {
  readonly id: string;
  readonly name: string;
  readonly kind: 'owner' | 'custom';
  readonly permissions: readonly Permission[];
  readonly userCount: number;
}
export interface RoleListResponse {
  readonly roles: readonly RoleSummary[];
}
export interface RoleCreateRequest {
  readonly name: string;
  readonly permissions: readonly Permission[];
}
export interface RoleCreateResponse {
  readonly role: RoleSummary;
}
export interface RoleUpdateRequest {
  readonly name: string;
  readonly permissions: readonly Permission[];
}

export interface AuditLogSummary {
  readonly id: string;
  readonly occurredAt: string;
  readonly actorUserId: string | null;
  readonly actorName: string | null;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly targetName: string | null;
  readonly result: 'success' | 'failure';
}
export interface AuditLogListResponse {
  readonly auditLogs: readonly AuditLogSummary[];
  readonly limit: number;
  readonly offset: number;
}

export type InquiryStaffStatus = 'todo' | 'handoff' | 'done' | 'answered';
export interface InquirySummary {
  readonly id: string;
  readonly channel: 'web' | 'phone';
  readonly status: InquiryStaffStatus;
  readonly createdAt: string;
  readonly organizationId: string | null;
  readonly organizationName: string | null;
  readonly assignee: { readonly userId: string; readonly displayName: string } | null;
  readonly question: string;
  readonly handoffReason: string | null;
}
export interface InquiryListResponse {
  readonly inquiries: readonly InquirySummary[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly statusCounts?: Readonly<Record<InquiryStaffStatus, number>>;
}
export interface CitedKnowledgeDocumentDto {
  readonly id: string;
  readonly title: string;
  readonly status: 'draft' | 'published';
}
export interface InquiryMessageDto {
  readonly id: string;
  readonly sender: 'visitor' | 'ai' | 'staff';
  readonly body: string;
  readonly createdAt: string;
  readonly citedKnowledgeDocuments: readonly CitedKnowledgeDocumentDto[];
}
export interface InquiryHandoffDto {
  readonly reason: string;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly status: 'waiting' | 'accepted' | 'done';
}
export interface InquiryCallDto {
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly recordingConsent: boolean;
  readonly transcriptConsent: boolean;
  readonly hasRecording: boolean;
}
export interface InquiryDetailResponse {
  readonly inquiry: InquirySummary;
  readonly messages: readonly InquiryMessageDto[];
  readonly handoff: InquiryHandoffDto | null;
  readonly call: InquiryCallDto | null;
}
export interface InquiryMessageReplyResponse {
  readonly message: InquiryMessageDto;
  readonly mailed: boolean;
}
export interface InquiryAssigneeUpdateRequest {
  readonly assigneeUserId: string | null;
}
export interface InquiryAssigneeCandidate {
  readonly userId: string;
  readonly displayName: string;
}
export interface InquiryAssigneeCandidatesResponse {
  readonly candidates: readonly InquiryAssigneeCandidate[];
}
export interface InquiryMessageReplyRequest {
  readonly body: string;
}
export interface InquiryHandoffUpdateRequest {
  readonly status: 'waiting' | 'accepted' | 'done';
}
export interface ErrorReportRequest {
  readonly reason: string;
}
export interface CallSummary {
  readonly inquiryId: string;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly durationSeconds: number | null;
  readonly recordingConsent: boolean;
  readonly transcriptConsent: boolean;
  readonly title: string | null;
  readonly status: 'answered' | 'handoff';
  readonly handoffReason: 'outside_reception_hours' | 'ungrounded_answer' | 'monthly_ai_usage_limit' | null;
  readonly handoffContactPhone: string | null;
  readonly hasRecording: boolean;
  readonly reception: CallReceptionSummary | null;
}
export interface CallReceptionSummary {
  readonly purpose: string | null;
  readonly companyName: string | null;
  readonly personName: string | null;
  readonly callbackPhoneNumber: string | null;
}
export interface CallListResponse {
  readonly calls: readonly CallSummary[];
}
export interface CallTranscriptSegment {
  readonly startOffsetMs: number;
  readonly speaker: 'visitor' | 'ai';
  readonly text: string;
}
export interface CallTranscriptResponse {
  readonly segments: readonly CallTranscriptSegment[];
}

export interface KnowledgeDocumentSummary {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly sourceUrl: string | null;
  readonly status: 'draft' | 'published';
  readonly organizationId: string | null;
  readonly updatedAt: string;
}
export interface KnowledgeDocumentListResponse {
  readonly knowledgeDocuments: readonly KnowledgeDocumentSummary[];
}
export interface KnowledgeDocumentWriteRequest {
  readonly title: string;
  readonly body: string;
  readonly organizationId: string | null;
  readonly sourceUrl: string | null;
}

export interface TenantSettingsDto {
  readonly companyName: string;
  readonly contactEmail: string | null;
  readonly recordingRetentionDays: number;
  readonly transcriptRetentionDays: number;
  readonly aiMonthlyUsageYen: number;
  readonly aiMonthlyLimitYen: number;
}
export interface TenantSettingsUpdateRequest {
  readonly companyName: string;
  readonly contactEmail?: string | null;
  readonly recordingRetentionDays: number;
  readonly transcriptRetentionDays: number;
}
export interface BotSettingsDto {
  readonly botName: string;
  readonly companyName: string;
  readonly iconDataUrl: string | null;
  readonly accentColor: string;
  readonly firstGreeting: string;
}
export interface WebSettingsDto {
  readonly siteCode: string;
  readonly allowedOrigins: readonly string[];
  readonly acceptingState: 'accepting' | 'paused';
  readonly organizationId: string | null;
}
export interface PhoneSettingsDto {
  readonly phoneNumbers: readonly string[];
  readonly receptionStartTime: string;
  readonly receptionEndTime: string;
  readonly greetingText: string;
  readonly outOfHoursGuidance: string;
  readonly handoffDestination: string | null;
  readonly organizationId: string | null;
  readonly receptionMode: PhoneReceptionMode;
  readonly recordingMode: PhoneRecordingMode;
  readonly receptionFeatureState: PhoneReceptionState;
}

export interface InvitationCreateRequest {
  readonly email: string;
  readonly roleId: string;
}
export interface InvitationCreateResponse {
  readonly invitation: {
    readonly id: string;
    readonly email: string;
    readonly roleId: string;
    readonly expiresAt: string;
  };
}
export interface InvitationListItem {
  readonly id: string;
  readonly email: string;
  readonly roleId: string;
  readonly roleName: string;
  readonly expiresAt: string;
  readonly status: 'pending' | 'expired';
}
export interface InvitationListResponse {
  readonly invitations: readonly InvitationListItem[];
}
export interface UserUpdateRequest {
  readonly roleId: string;
  readonly status: 'active' | 'suspended';
  readonly organizationIds: readonly string[];
  readonly viewableOrganizationIds: readonly string[];
}

export interface DirectoryImportValidateRequest {
  readonly csvText: string;
}
export interface DirectoryImportSummary {
  readonly importId: string;
  readonly kind: 'users' | 'organizations';
  readonly rowCount: number;
  readonly errorCount: number;
  readonly status: 'validated' | 'applied' | 'rejected';
  readonly createdAt: string;
}
export interface DirectoryImportListResponse {
  readonly imports: readonly DirectoryImportSummary[];
}
export interface DirectoryImportRowError {
  readonly row: number;
  readonly reason: string;
}
export interface DirectoryImportResponse {
  readonly importId: string;
  readonly rowCount: number;
  readonly errorCount: number;
  readonly status: 'validated' | 'applied' | 'rejected';
  readonly errors: readonly DirectoryImportRowError[];
  readonly registeredRows?: readonly number[];
}
export interface DirectoryImportRowResponse {
  readonly lineNumber: number;
  readonly result: 'valid' | 'registered' | 'invalid' | 'invited';
  readonly email: string;
  readonly displayName: string;
  readonly roleName: string;
  readonly organizationNames: readonly string[];
  readonly errors: readonly string[];
}
export interface DirectoryImportUsersResponse {
  readonly importId: string;
  readonly rowCount: number;
  readonly errorCount: number;
  readonly status: 'validated' | 'applied' | 'rejected';
  readonly createdAt: string;
  readonly rows: readonly DirectoryImportRowResponse[];
}
export interface GoogleSignInRequest {
  readonly idToken: string;
}
export interface AuthConfigResponse {
  readonly googleClientId: string | null;
}

export interface VisitorWidgetDto {
  readonly siteCode: string;
  readonly botName: string;
  readonly companyName: string;
  readonly firstGreeting: string;
  readonly acceptingState: 'accepting' | 'paused';
}
export interface VisitorInquiryCreateRequest {
  readonly question: string;
}
export interface VisitorMessageRequest {
  readonly visitorToken: string;
  readonly question: string;
}
export interface VisitorHandoffRequest {
  readonly visitorToken: string;
  readonly contactName: string | null;
  readonly contact?: string | null;
}
export interface VisitorMessageView {
  readonly id: string;
  readonly sender: 'visitor' | 'ai' | 'staff';
  readonly body: string;
  readonly createdAt: string;
  readonly citedKnowledgeTitles: readonly string[];
}
export interface VisitorInquiryReadResponse {
  readonly inquiryId: string;
  readonly status: 'open' | 'answered' | 'handoff' | 'closed';
  readonly messages: readonly VisitorMessageView[];
}
export interface VisitorInquiryStartedEvent {
  readonly inquiryId: string;
  readonly visitorToken: string;
}
export interface VisitorAnswerDeltaEvent {
  readonly text: string;
}
export interface VisitorAnswerFinishedEvent {
  readonly message: VisitorMessageView;
  readonly handedOff: boolean;
}
export interface InvitationPreviewResponse {
  readonly tenantName: string;
  readonly email: string;
  readonly roleName: string;
  readonly expiresAt: string;
}
export interface InvitationAcceptRequest {
  readonly displayName: string;
  readonly password: string;
}

export interface ApiErrorBody {
  readonly error: {
    readonly code: ApiErrorCode;
    readonly message: string;
  };
}

export type ApiErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'invalid_input'
  | 'invalid_credentials'
  | 'tenant_suspended'
  | 'conflict'
  | 'too_many_requests'
  | 'rate_limited'
  | 'not_implemented'
  | 'invitation_unavailable'
  | 'mail_failed';
