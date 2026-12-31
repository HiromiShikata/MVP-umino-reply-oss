import type { Inquiry, InquiryStatus } from '../../../domain/entity/inquiry/Inquiry';
import type { InquiryHandoff } from '../../../domain/entity/inquiry-handoff/InquiryHandoff';
import type { InquiryMessage, InquiryMessageSender } from '../../../domain/entity/inquiry-message/InquiryMessage';
import type {
  InquiryMessageWithCitations,
  VisitorInquiryRepository,
} from '../../../domain/usecase/adapter-interface/repository/VisitorInquiryRepository';
import type { SqlClient } from '../SqlClient';

interface InquiryRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  channel: Inquiry['channel'];
  web_widget_id: string | null;
  phone_line_id: string | null;
  status: InquiryStatus;
  created_at: string;
  visitor_token_hash: string | null;
}

interface MessageRow {
  id: string;
  inquiry_id: string;
  sender: InquiryMessageSender;
  body: string;
  created_at: string;
  cited_title: string | null;
}

interface HandoffRow {
  id: string;
  inquiry_id: string;
  reason: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  status: InquiryHandoff['status'];
}

const toInquiry = (row: InquiryRow): Inquiry => ({
  id: row.id,
  tenantId: row.tenant_id,
  organizationId: row.organization_id,
  channel: row.channel,
  webWidgetId: row.web_widget_id,
  phoneLineId: row.phone_line_id,
  status: row.status,
  createdAt: row.created_at,
});

const toHandoff = (row: HandoffRow): InquiryHandoff => ({
  id: row.id,
  inquiryId: row.inquiry_id,
  reason: row.reason,
  contactName: row.contact_name,
  contactEmail: row.contact_email,
  contactPhone: row.contact_phone,
  status: row.status,
});

const groupMessages = (rows: MessageRow[]): InquiryMessageWithCitations[] => {
  const groups: InquiryMessageWithCitations[] = [];
  let current: { message: InquiryMessage; titles: string[] } | null = null;
  for (const row of rows) {
    if (current === null || current.message.id !== row.id) {
      current = {
        message: {
          id: row.id,
          inquiryId: row.inquiry_id,
          sender: row.sender,
          body: row.body,
          createdAt: row.created_at,
        },
        titles: [],
      };
      groups.push({ message: current.message, citedKnowledgeTitles: current.titles });
    }
    if (row.cited_title !== null) {
      current.titles.push(row.cited_title);
    }
  }
  return groups;
};

const MESSAGE_SELECT = `SELECT m.id, m.inquiry_id, m.sender, m.body, m.created_at, kd.title AS cited_title
  FROM inquiry_messages m
  LEFT JOIN inquiry_message_knowledge_documents imkd ON imkd.inquiry_message_id = m.id
  LEFT JOIN knowledge_documents kd ON kd.id = imkd.knowledge_document_id`;

export const d1VisitorInquiryRepository = (sql: SqlClient): VisitorInquiryRepository => {
  const listMessages = async (inquiryId: string): Promise<InquiryMessageWithCitations[]> => {
    const rows = await sql.all<MessageRow>(`${MESSAGE_SELECT} WHERE m.inquiry_id = ? ORDER BY m.rowid, imkd.rowid`, [
      inquiryId,
    ]);
    return groupMessages(rows);
  };
  return {
    async findWithVisitorAccess(inquiryId) {
      const row = await sql.first<InquiryRow>(
        'SELECT id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at, visitor_token_hash FROM inquiries WHERE id = ?',
        [inquiryId],
      );
      if (row === null) {
        return null;
      }
      return { inquiry: toInquiry(row), visitorTokenHash: row.visitor_token_hash };
    },
    async insert(inquiry, visitorTokenHash) {
      await sql.run(
        'INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at, visitor_token_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          inquiry.id,
          inquiry.tenantId,
          inquiry.organizationId,
          inquiry.channel,
          inquiry.webWidgetId,
          inquiry.phoneLineId,
          inquiry.status,
          inquiry.createdAt,
          visitorTokenHash,
        ],
      );
    },
    async updateStatus(inquiryId, status) {
      await sql.run('UPDATE inquiries SET status = ? WHERE id = ?', [status, inquiryId]);
    },
    async insertMessage(message) {
      await sql.run('INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES (?, ?, ?, ?, ?)', [
        message.id,
        message.inquiryId,
        message.sender,
        message.body,
        message.createdAt,
      ]);
    },
    async listRecentMessages(inquiryId, limit) {
      const all = await listMessages(inquiryId);
      return all.slice(Math.max(0, all.length - limit));
    },
    listMessages,
    async linkCitations(inquiryMessageId, knowledgeDocumentIds) {
      for (const knowledgeDocumentId of knowledgeDocumentIds) {
        await sql.run(
          'INSERT INTO inquiry_message_knowledge_documents (inquiry_message_id, knowledge_document_id) VALUES (?, ?)',
          [inquiryMessageId, knowledgeDocumentId],
        );
      }
    },
    async findHandoff(inquiryId) {
      const row = await sql.first<HandoffRow>(
        'SELECT id, inquiry_id, reason, contact_name, contact_email, contact_phone, status FROM inquiry_handoffs WHERE inquiry_id = ?',
        [inquiryId],
      );
      return row ? toHandoff(row) : null;
    },
    async insertHandoff(handoff) {
      await sql.run(
        'INSERT INTO inquiry_handoffs (id, inquiry_id, reason, contact_name, contact_email, contact_phone, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          handoff.id,
          handoff.inquiryId,
          handoff.reason,
          handoff.contactName,
          handoff.contactEmail,
          handoff.contactPhone,
          handoff.status,
        ],
      );
    },
    async updateHandoffContact(inquiryId, contact) {
      await sql.run(
        'UPDATE inquiry_handoffs SET contact_name = ?, contact_email = ?, contact_phone = ? WHERE inquiry_id = ?',
        [contact.contactName, contact.contactEmail, contact.contactPhone, inquiryId],
      );
    },
  };
};
