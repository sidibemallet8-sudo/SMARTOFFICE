-- =============================================================================
-- SMARTOFFICE — Migration proposée 001 : Socle Utilisateurs, Organisations, RBAC
-- Cible : PostgreSQL 15+ · Schéma existant : smartoffice
-- Compatibilité : Préserve smartoffice.utilisateurs(id UUID) existante de Salif
-- NOTE : Script de proposition à valider et appliquer via Alembic/psql côté serveur.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS smartoffice;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Enrichissement non destructif de la table existante smartoffice.utilisateurs
-- (suppose que id UUID, nom, prenom, email, mot_de_passe_hash, statut existent déjà)
ALTER TABLE smartoffice.utilisateurs
  ADD COLUMN IF NOT EXISTS active_organization_id UUID NULL,
  ADD COLUMN IF NOT EXISTS job_title VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS department VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(10) NOT NULL DEFAULT 'fr',
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Rôles et Permissions (7 rôles alignés avec src/types/roles.ts & src/services/permissions/rbac.ts)
CREATE TABLE IF NOT EXISTS smartoffice.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(40) NOT NULL UNIQUE, -- owner, admin, director, manager, project_lead, employee, external
  label VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  hierarchy_level INTEGER NOT NULL DEFAULT 10,
  is_system BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS smartoffice.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) NOT NULL UNIQUE, -- ex: can_manage_roles, can_approve_workflows, can_access_lia
  label VARCHAR(120) NOT NULL,
  module VARCHAR(40) NOT NULL
);

CREATE TABLE IF NOT EXISTS smartoffice.role_permissions (
  role_id UUID NOT NULL REFERENCES smartoffice.roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES smartoffice.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- Seed minimal des 7 rôles officiels SMARTOFFICE
INSERT INTO smartoffice.roles (code, label, description, hierarchy_level)
VALUES
  ('owner', 'Propriétaire / Fondateur', 'Contrôle complet de l''organisation, gouvernance et sécurité.', 100),
  ('admin', 'Administration système', 'Administration technique, gestion des rôles, LIA et permissions.', 90),
  ('director', 'Direction générale', 'Supervision transversale, projets, validations et rapports.', 80),
  ('manager', 'Responsable de service', 'Pilotage d''équipe, validation de demandes et projets du service.', 60),
  ('project_lead', 'Chef de projet', 'Coordination de projets, tâches et documents dédiés.', 50),
  ('employee', 'Employé / Collaborateur', 'Exécution de tâches, demandes internes et documents autorisés.', 30),
  ('external', 'Partenaire externe', 'Accès strictement restreint aux ressources partagées.', 10)
ON CONFLICT (code) DO NOTHING;

-- 3. Organisations (Multi-tenant isolation)
CREATE TABLE IF NOT EXISTS smartoffice.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  sector VARCHAR(120) NOT NULL DEFAULT 'Autre',
  size_tier VARCHAR(40) NOT NULL DEFAULT '1-10',
  status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  owner_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE RESTRICT,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  storage_quota_bytes BIGINT NOT NULL DEFAULT 10737418240, -- 10 Go par défaut
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organizations_owner ON smartoffice.organizations(owner_user_id);

-- 4. Membres d'organisation (Liaison User <-> Organization <-> Role)
CREATE TABLE IF NOT EXISTS smartoffice.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  role_code VARCHAR(40) NOT NULL REFERENCES smartoffice.roles(code),
  job_title VARCHAR(120) NOT NULL DEFAULT 'Collaborateur',
  department VARCHAR(120) NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending_approval', 'suspended')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ NULL,
  UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_org_status ON smartoffice.organization_members(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON smartoffice.organization_members(user_id);

-- 5. Invitations sécurisées (stockage du hash du code + aperçu masqué)
CREATE TABLE IF NOT EXISTS smartoffice.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  email VARCHAR(255) NULL, -- NULL si code ouvert multi-usages ou générique
  code_hash VARCHAR(128) NOT NULL UNIQUE,
  code_preview VARCHAR(32) NOT NULL, -- ex: "SMRT-****-9F2A"
  target_role_code VARCHAR(40) NOT NULL REFERENCES smartoffice.roles(code),
  requires_admin_approval BOOLEAN NOT NULL DEFAULT TRUE,
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses_count INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_by UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invitations_org_status ON smartoffice.invitations(organization_id, status);

-- 6. Sessions & Refresh Tokens révocables / Récupération mot de passe
CREATE TABLE IF NOT EXISTS smartoffice.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  refresh_token_hash VARCHAR(128) NOT NULL UNIQUE,
  device_label VARCHAR(160) NULL,
  user_agent TEXT NULL,
  ip_address INET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON smartoffice.user_sessions(user_id, revoked_at);

CREATE TABLE IF NOT EXISTS smartoffice.password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
