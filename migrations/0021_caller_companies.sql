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

ALTER TABLE knowledge_documents ADD COLUMN answer_audience TEXT NOT NULL DEFAULT 'everyone'
  CHECK (answer_audience IN ('everyone', 'caller_companies', 'industries', 'limited'));
ALTER TABLE knowledge_documents ADD COLUMN answers_to_claimed_industry INTEGER NOT NULL DEFAULT 0
  CHECK (answers_to_claimed_industry IN (0, 1));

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
  answers_to_claimed_industry INTEGER NOT NULL DEFAULT 0 CHECK (answers_to_claimed_industry IN (0, 1)),
  PRIMARY KEY (knowledge_document_id, industry_id)
);
