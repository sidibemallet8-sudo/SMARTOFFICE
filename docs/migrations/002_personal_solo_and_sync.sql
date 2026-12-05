-- =============================================================================
-- SMARTOFFICE — Migration proposée 002 : Mode Solo (Notes, Checklists, Tableaux,
-- Calendrier, Préférences) & Journal de synchronisation incrémentale (sync_operations)
-- =============================================================================
-- NOTE TYPE ID : Le frontend génère hors ligne des identifiants préfixés
-- (`note_<uuid>`, `list_<uuid>`, `tbl_<uuid>`, `evt_<uuid>`, `op_<ts>_<rand>`).
-- Les clés primaires / entity_id de ces tables utilisent donc VARCHAR(120)
-- (et non UUID strict) afin d'accepter les IDs clients sans erreur de cast PostgreSQL.
-- =============================================================================

-- 1. Notes personnelles / organisationnelles (PersonalNote dans src/types/workspace.ts)
CREATE TABLE IF NOT EXISTS smartoffice.notes (
  id VARCHAR(120) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  category VARCHAR(80) NOT NULL DEFAULT 'Général',
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_user_org ON smartoffice.notes(user_id, organization_id, updated_at DESC);

-- 2. Listes de contrôle (PersonalChecklist dans src/types/workspace.ts)
CREATE TABLE IF NOT EXISTS smartoffice.checklists (
  id VARCHAR(120) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{ "id": "...", "text": "...", "done": false }]
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checklists_user_org ON smartoffice.checklists(user_id, organization_id);

-- 3. Tableaux personnels structurés (PersonalTable dans src/types/workspace.ts)
CREATE TABLE IF NOT EXISTS smartoffice.personal_tables (
  id VARCHAR(120) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  columns_json JSONB NOT NULL DEFAULT '[]'::jsonb, -- string[]
  rows_json JSONB NOT NULL DEFAULT '[]'::jsonb,    -- string[][]
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_personal_tables_user ON smartoffice.personal_tables(user_id);

-- 4. Événements calendrier (WorkspaceEvent dans src/types/workspace.ts)
CREATE TABLE IF NOT EXISTS smartoffice.calendar_events (
  id VARCHAR(120) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  date_label VARCHAR(120) NOT NULL,
  time_range VARCHAR(80) NOT NULL DEFAULT 'Journée',
  location_or_mode VARCHAR(160) NOT NULL DEFAULT 'Espace Solo',
  category VARCHAR(80) NOT NULL DEFAULT 'Personnel',
  event_date DATE NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calendar_user_updated ON smartoffice.calendar_events(user_id, updated_at DESC);

-- 5. Préférences utilisateur (entityType = 'preferences' dans OutboxSyncOperation)
CREATE TABLE IF NOT EXISTS smartoffice.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  favorite_tool_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  tool_configs_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  device_label VARCHAR(120) NULL,
  remembered_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Journal d'idempotence de synchronisation hors ligne (OutboxSyncOperation dans syncEngine.ts)
CREATE TABLE IF NOT EXISTS smartoffice.sync_operations (
  operation_id VARCHAR(120) PRIMARY KEY, -- Correspond à operation.id (UUID ou fallback op_...)
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  workspace_key VARCHAR(120) NOT NULL,
  entity_type VARCHAR(40) NOT NULL CHECK (
    entity_type IN ('project', 'task', 'note', 'checklist', 'table', 'event', 'folder', 'document', 'preferences')
  ),
  entity_id VARCHAR(120) NOT NULL,
  action VARCHAR(20) NOT NULL CHECK (action IN ('upsert', 'delete')),
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL, -- Horodatage client operation.updatedAt
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(20) NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'conflict', 'rejected'))
);

CREATE INDEX IF NOT EXISTS idx_sync_ops_user_processed ON smartoffice.sync_operations(user_id, processed_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_ops_workspace ON smartoffice.sync_operations(user_id, workspace_key);
