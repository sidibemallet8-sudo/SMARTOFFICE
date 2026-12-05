-- =============================================================================
-- SMARTOFFICE — Migration proposée 004 : SMART DRIVE (Dossiers, Fichiers,
-- Versions & Permissions) + intégration ONLYOFFICE DocumentServer
-- =============================================================================

CREATE TABLE IF NOT EXISTS smartoffice.folders (
  id VARCHAR(120) PRIMARY KEY DEFAULT gen_random_uuid()::text, -- Accepte `fld_...` Solo et UUID serveur
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  parent_id VARCHAR(120) NULL REFERENCES smartoffice.folders(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  is_personal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_folders_org_parent ON smartoffice.folders(organization_id, parent_id);
CREATE INDEX IF NOT EXISTS idx_folders_owner ON smartoffice.folders(owner_user_id);

CREATE TABLE IF NOT EXISTS smartoffice.files (
  id VARCHAR(120) PRIMARY KEY DEFAULT gen_random_uuid()::text, -- Accepte `doc_...` Solo et UUID serveur
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  folder_id VARCHAR(120) NULL REFERENCES smartoffice.folders(id) ON DELETE SET NULL,
  folder_path TEXT NOT NULL DEFAULT '/',
  name VARCHAR(255) NOT NULL,
  extension VARCHAR(32) NOT NULL DEFAULT '',
  mime_type VARCHAR(180) NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  storage_key TEXT NOT NULL UNIQUE, -- Clé objet S3 / MinIO (ex: org/{org_id}/drive/{doc_id}/{filename})
  sha256_checksum VARCHAR(64) NULL,
  upload_status VARCHAR(30) NOT NULL DEFAULT 'pending_upload' CHECK (upload_status IN ('pending_upload', 'ready', 'quarantined', 'deleted')),
  access_scope VARCHAR(30) NOT NULL DEFAULT 'organization' CHECK (access_scope IN ('private', 'team', 'organization', 'restricted')),
  current_version VARCHAR(32) NOT NULL DEFAULT '1.0',
  onlyoffice_doc_key VARCHAR(128) NULL, -- Clé unique régénérée à chaque sauvegarde ONLYOFFICE
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_files_org_folder ON smartoffice.files(organization_id, folder_id);
CREATE INDEX IF NOT EXISTS idx_files_owner_status ON smartoffice.files(owner_user_id, upload_status);

CREATE TABLE IF NOT EXISTS smartoffice.document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id VARCHAR(120) NOT NULL REFERENCES smartoffice.files(id) ON DELETE CASCADE,
  version_number VARCHAR(32) NOT NULL, -- ex: '1.0', '1.1', '2.0' (WorkspaceDocument.versions)
  storage_key TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  sha256_checksum VARCHAR(64) NULL,
  edited_by_user_id UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE SET NULL,
  source VARCHAR(30) NOT NULL DEFAULT 'upload' CHECK (source IN ('upload', 'onlyoffice_callback')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (file_id, version_number)
);

CREATE TABLE IF NOT EXISTS smartoffice.file_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id VARCHAR(120) NOT NULL REFERENCES smartoffice.files(id) ON DELETE CASCADE,
  target_user_id UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  target_role_code VARCHAR(40) NULL REFERENCES smartoffice.roles(code) ON DELETE CASCADE,
  access_level VARCHAR(20) NOT NULL CHECK (access_level IN ('view', 'comment', 'edit', 'admin')),
  granted_by UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
