CREATE TABLE audit_log_target_names (
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_name TEXT NOT NULL,
  PRIMARY KEY (target_type, target_id)
);
CREATE TRIGGER audit_log_organization_name BEFORE DELETE ON organizations
BEGIN
  INSERT OR IGNORE INTO audit_log_target_names VALUES ('organization', OLD.id, OLD.name);
END;
CREATE TRIGGER audit_log_role_name BEFORE DELETE ON roles
BEGIN
  INSERT OR IGNORE INTO audit_log_target_names VALUES ('role', OLD.id, OLD.name);
END;
CREATE TRIGGER audit_log_knowledge_document_name BEFORE DELETE ON knowledge_documents
BEGIN
  INSERT OR IGNORE INTO audit_log_target_names VALUES ('knowledge_document', OLD.id, OLD.title);
END;
