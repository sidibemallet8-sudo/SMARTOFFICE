-- =============================================================================
-- SMARTOFFICE — Migration proposée 005 : SMART MEET (Salles, Participants,
-- Invitations, Demandes d'accès) & SMART MAIL (Comptes OAuth 2.0 chiffrés)
-- =============================================================================

-- 1. Salles de visioconférence (SMART MEET — SmartMeetRoom dans src/types/tools.ts)
CREATE TABLE IF NOT EXISTS smartoffice.meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_key VARCHAR(120) NOT NULL, -- 'personal:{user_id}' ou 'org:{org_id}'
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  host_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  host_name VARCHAR(160) NOT NULL DEFAULT '',
  title VARCHAR(200) NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'instant' CHECK (type IN ('instant', 'scheduled')),
  scheduled_for TIMESTAMPTZ NULL,
  security_level VARCHAR(32) NOT NULL DEFAULT 'host_approval' CHECK (
    security_level IN ('private_invite', 'host_approval', 'department_only', 'directors_only')
  ),
  invited_member_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'ready' CHECK (status IN ('scheduled', 'ready', 'ended')),
  sfu_provider VARCHAR(24) NOT NULL DEFAULT 'livekit' CHECK (
    sfu_provider IN ('livekit', 'mediasoup', 'jitsi', 'unconfigured')
  ),
  sfu_room_name VARCHAR(120) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_meetings_org_status ON smartoffice.meetings(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_meetings_workspace_key ON smartoffice.meetings(workspace_key);

CREATE TABLE IF NOT EXISTS smartoffice.meeting_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES smartoffice.meetings(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE SET NULL,
  display_name VARCHAR(140) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'participant' CHECK (role IN ('host', 'moderator', 'participant', 'guest')),
  joined_at TIMESTAMPTZ NULL,
  left_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS smartoffice.meeting_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES smartoffice.meetings(id) ON DELETE CASCADE,
  invited_user_id UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  invited_email VARCHAR(255) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Demandes d'accès (SmartMeetAccessRequest dans src/types/tools.ts)
CREATE TABLE IF NOT EXISTS smartoffice.meeting_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES smartoffice.meetings(id) ON DELETE CASCADE,
  requester_user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  requester_name VARCHAR(140) NOT NULL,
  requester_role VARCHAR(40) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by UUID NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE SET NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_meet_requests_meeting_status ON smartoffice.meeting_access_requests(meeting_id, status);

-- 2. Comptes de messagerie connectés (SMART MAIL OAuth 2.0 — SmartMailAccount dans src/types/tools.ts)
-- IMPORTANT : access_token_encrypted & refresh_token_encrypted doivent être
-- chiffrés applicativement (AES-256-GCM / Fernet) avec MAIL_TOKEN_ENCRYPTION_KEY côté backend.
CREATE TABLE IF NOT EXISTS smartoffice.connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
  organization_id UUID NULL REFERENCES smartoffice.organizations(id) ON DELETE CASCADE,
  provider VARCHAR(20) NOT NULL CHECK (provider IN ('gmail', 'outlook')),
  email VARCHAR(255) NOT NULL,
  display_name VARCHAR(200) NOT NULL DEFAULT '',
  scopes_json JSONB NOT NULL DEFAULT '[]'::jsonb, -- string[]
  access_token_encrypted BYTEA NOT NULL,
  refresh_token_encrypted BYTEA NULL,
  token_expires_at TIMESTAMPTZ NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'token_expired')),
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, provider, email)
);

CREATE INDEX IF NOT EXISTS idx_connected_accounts_user ON smartoffice.connected_accounts(user_id, provider);
