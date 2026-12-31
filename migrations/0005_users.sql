CREATE TABLE invitation_organizations (
  invitation_id TEXT NOT NULL REFERENCES invitations (id),
  organization_id TEXT NOT NULL REFERENCES organizations (id),
  PRIMARY KEY (invitation_id, organization_id)
);
