CREATE TABLE industries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  UNIQUE (tenant_id, name)
);

CREATE TABLE caller_companies (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  industry_id TEXT REFERENCES industries(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE caller_company_phone_numbers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  caller_company_id TEXT NOT NULL REFERENCES caller_companies(id) ON DELETE CASCADE,
  phone_number TEXT NOT NULL CHECK (phone_number GLOB '+[1-9]*' AND length(phone_number) BETWEEN 9 AND 16),
  UNIQUE (tenant_id, phone_number)
);

CREATE TABLE knowledge_document_audiences (
  knowledge_document_id TEXT PRIMARY KEY REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  answer_audience TEXT NOT NULL CHECK (answer_audience IN ('everyone', 'caller_companies', 'industries')),
  answers_to_claimed_industry INTEGER NOT NULL CHECK (answers_to_claimed_industry IN (0, 1))
);

CREATE TRIGGER audit_log_caller_company_name BEFORE DELETE ON caller_companies
BEGIN
  INSERT OR IGNORE INTO audit_log_target_names VALUES ('caller_company', OLD.id, OLD.name);
END;

CREATE TRIGGER audit_log_industry_name BEFORE DELETE ON industries
BEGIN
  INSERT OR IGNORE INTO audit_log_target_names VALUES ('industry', OLD.id, OLD.name);
END;

CREATE TABLE knowledge_document_caller_companies (
  knowledge_document_id TEXT NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  caller_company_id TEXT NOT NULL REFERENCES caller_companies(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  PRIMARY KEY (knowledge_document_id, caller_company_id)
);

CREATE TABLE knowledge_document_industries (
  knowledge_document_id TEXT NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  industry_id TEXT NOT NULL REFERENCES industries(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  PRIMARY KEY (knowledge_document_id, industry_id)
);
