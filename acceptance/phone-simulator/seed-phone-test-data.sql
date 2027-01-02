INSERT OR IGNORE INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination) VALUES
  ('phone-line-test-open', 'tenant-sample-kobo', '+15550100001', '{"open":"00:00","close":"23:59"}', 'ただいま受付時間外です。', NULL),
  ('phone-line-test-closed', 'tenant-sample-kobo', '+15550100002', '{"open":"00:00","close":"00:01"}', 'ただいま受付時間外です。', NULL);
INSERT OR IGNORE INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES
  ('kd-test-ses', 'tenant-sample-kobo', NULL, '準委任・SES契約', '作業時間や月数で費用が増える契約（準委任、SES）は受けていません。', 'https://sample-kobo.example.com/', 'published', '2026-12-29T00:00:00.000Z');
