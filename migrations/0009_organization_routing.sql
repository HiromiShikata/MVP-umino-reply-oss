
ALTER TABLE web_widgets ADD COLUMN organization_id TEXT REFERENCES organizations (id);

ALTER TABLE phone_lines ADD COLUMN organization_id TEXT REFERENCES organizations (id);
