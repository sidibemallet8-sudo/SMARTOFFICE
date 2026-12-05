-- =============================================================================
-- SMARTOFFICE — Migration proposée 003 : SMART WORK, SMART FLOW, SMART CONNECT,
-- Notifications & SMART GUARD Audit Logs
-- =============================================================================

-- 1. Projets (Mode Solo si organization_id IS NULL, sinon scope Organisation)
-- ID VARCHAR(120) pour accepter les IDs Solo (`proj_...`) et UUIDs serveur (`gen_random_uuid()::text`)
CREATE TABLE IF NOT EXISTS smartoffice.projects (
  id VARCHAR(120) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT NULL,
  department VARCHAR(120) NULL,
  lead_name VARCHAR(160) NOT NULL DEFAULT '',
  status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'at_risk', 'planned', 'completed')),
  progress SMALLINT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  due_date VARCHAR(60) NOT NULL DEFAULT 'Non définie',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_org ON smartoffice.projects(organization_id);
CREATE INDEX IF NOT EXISTS idx_projects_owner ON smartoffice.projects(owner_user_id);

-- 2. Tâches
CREATE TABLE IF NOT EXISTS smartoffice.tasks (
  id VARCHAR(120) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  project_id VARCHAR(120) NULL REFERENCES smartoffice.projects(id) ON DELETE SET NULL,
  project_name VARCHAR(200) NULL,
  creator_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  assignee_user_id UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE SET NULL,
  title VARCHAR(240) NOT NULL,
  description TEXT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status VARCHAR(20) NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  due_date VARCHAR(60) NOT NULL DEFAULT 'À planifier',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_org_status ON smartoffice.tasks(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON smartoffice.tasks(assignee_user_id);

-- 3. Demandes de validation (SMART FLOW)
CREATE TABLE IF NOT EXISTS smartoffice.workflow_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  reference VARCHAR(40) NOT NULL,
  title VARCHAR(240) NOT NULL,
  category VARCHAR(80) NOT NULL, -- Congés, Achat matériel, Accès applicatif, Note de frais
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  requester_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  approver_user_id UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_comment TEXT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_workflow_org_status ON smartoffice.workflow_requests(organization_id, status);

-- 4. Canaux & Messages internes (SMART CONNECT)
CREATE TABLE IF NOT EXISTS smartoffice.channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  topic VARCHAR(240) NOT NULL DEFAULT '',
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS smartoffice.channel_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES smartoffice.channels(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  edited_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_channel_messages_chan_time ON smartoffice.channel_messages(channel_id, created_at DESC);

-- 5. Notifications persistantes
CREATE TABLE IF NOT EXISTS smartoffice.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  recipient_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'system' CHECK (category IN ('workflow', 'task', 'document', 'security', 'system', 'meet', 'mail')),
  target_path VARCHAR(240) NOT NULL DEFAULT '/',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON smartoffice.notifications(recipient_user_id, is_read, created_at DESC);

-- 6. Journal d'audit de sécurité (SMART GUARD & LIA)
CREATE TABLE IF NOT EXISTS smartoffice.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE SET NULL,
  actor_user_id UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE SET NULL,
  action VARCHAR(120) NOT NULL, -- ex: auth.login_failed, guard.role_updated, drive.file_downloaded
  resource_type VARCHAR(60) NULL,
  resource_id VARCHAR(120) NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_time ON smartoffice.audit_logs(organization_id, created_at DESC);
