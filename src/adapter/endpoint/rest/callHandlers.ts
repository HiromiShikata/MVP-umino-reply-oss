import type { Context } from 'hono';
import type { CallListResponse, CallSummary, CallTranscriptResponse } from '../../../contract/v1/dto';
import type { AuthenticatedActor } from '../../../domain/policy/AuthenticatedActor';
import { canViewCallOrganization } from '../../../domain/policy/CallViewing';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { organizationListViewable } from '../../../domain/usecase/organization/OrganizationListViewable';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { type CallRow, d1InquiryCallRepository } from '../../repository/d1/D1InquiryCallRepository';
import { d1OrganizationRepository } from '../../repository/d1/D1OrganizationRepository';
import { d1UserViewableOrganizationRepository } from '../../repository/d1/D1UserViewableOrganizationRepository';
import type { AppBindings } from './AppContext';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { mulawRecordingToWav } from './recordingWav';

const handoffReasonOf = (stored: string | null): CallSummary['handoffReason'] => {
  if (
    stored === null ||
    stored === 'outside_reception_hours' ||
    stored === 'ungrounded_answer' ||
    stored === 'monthly_ai_usage_limit'
  ) {
    return stored;
  }
  throw new Error(`Unknown handoff reason stored on a call: ${stored}`);
};

export const toCallSummary = (row: CallRow): CallSummary => ({
  inquiryId: row.inquiryId,
  startedAt: row.startedAt,
  endedAt: row.endedAt,
  durationSeconds: row.durationSeconds,
  recordingConsent: row.recordingConsent,
  transcriptConsent: row.transcriptConsent,
  title: row.transcriptConsent ? row.title : null,
  status: row.handoffReason === null ? 'answered' : 'handoff',
  handoffReason: handoffReasonOf(row.handoffReason),
  handoffContactPhone: row.handoffContactPhone,
  hasRecording: row.recordingStorageKey !== null,
  reception: row.reception,
});

export const callHandlers = ({ sql, runtime, recordings }: HandlerDependencies): HandlerMap => {
  const calls = d1InquiryCallRepository(sql);
  const organizationRepository = d1OrganizationRepository(sql);
  const userViewableOrganizationRepository = d1UserViewableOrganizationRepository(sql);
  const audit = auditLogAppend({ auditLogRepository: d1AuditLogRepository(sql), runtime });

  const viewableCall = async (actor: AuthenticatedActor, row: CallRow): Promise<boolean> => {
    const viewable = await organizationListViewable({ organizationRepository, userViewableOrganizationRepository })(
      actor,
    );
    return canViewCallOrganization({
      actor,
      organizationId: row.organizationId,
      viewableOrganizationIds: viewable.map((organization) => organization.id),
    });
  };

  type Access =
    | { readonly ok: true; readonly actor: AuthenticatedActor; readonly row: CallRow }
    | { readonly ok: false; readonly response: Response };

  const readViewableCall = async (c: Context<AppBindings>): Promise<Access> => {
    const session = c.get('session');
    if (session === null) return { ok: false, response: apiError(c, 'unauthenticated') };
    const tenantId = c.req.param('tenantId') ?? '';
    const inquiryId = c.req.param('inquiryId') ?? '';
    const row = await calls.readCall(tenantId, inquiryId);
    if (row === null || !(await viewableCall(session.actor, row))) {
      return { ok: false, response: apiError(c, 'not_found') };
    }
    return { ok: true, actor: session.actor, row };
  };

  return {
    'call.list': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const rows = await calls.listCalls(c.req.param('tenantId') ?? '');
      const visible: CallSummary[] = [];
      for (const row of rows) {
        if (await viewableCall(session.actor, row)) visible.push(toCallSummary(row));
      }
      const response: CallListResponse = { calls: visible };
      return c.json(response, 200);
    },

    'call.read': async (c) => {
      const access = await readViewableCall(c);
      if (!access.ok) return access.response;
      return c.json(toCallSummary(access.row), 200);
    },

    'call.transcript.read': async (c) => {
      const access = await readViewableCall(c);
      if (!access.ok) return access.response;
      const segments = await calls.listTranscript(access.row.callId);
      await audit({
        tenantId: access.row.tenantId,
        actorUserId: access.actor.userId,
        action: 'call.transcript.view',
        targetType: 'inquiry_call',
        targetId: access.row.inquiryId,
        result: 'success',
      });
      const response: CallTranscriptResponse = { segments };
      return c.json(response, 200);
    },

    'call.recording.read': async (c) => {
      const access = await readViewableCall(c);
      if (!access.ok) return access.response;
      if (access.row.recordingStorageKey === null) return apiError(c, 'not_found');
      const mulaw = await recordings.get(access.row.recordingStorageKey);
      if (mulaw === null) return apiError(c, 'not_found');
      const download = c.req.query('download') === '1';
      await audit({
        tenantId: access.row.tenantId,
        actorUserId: access.actor.userId,
        action: download ? 'call.recording.download' : 'call.recording.play',
        targetType: 'inquiry_call',
        targetId: access.row.inquiryId,
        result: 'success',
      });
      const wav = mulawRecordingToWav(mulaw);
      const headers: Record<string, string> = {
        'content-type': 'audio/wav',
        'cache-control': 'no-store',
        'content-length': String(wav.length),
      };
      if (download) headers['content-disposition'] = `attachment; filename="${access.row.inquiryId}.wav"`;
      return new Response(new Uint8Array(wav), { status: 200, headers });
    },
  };
};
