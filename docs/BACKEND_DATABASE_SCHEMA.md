# Schéma de Base de Données PostgreSQL Cible — SMARTOFFICE

**Moteur** : PostgreSQL 15+  
**Schéma existant** : `smartoffice` (déjà utilisé par Salif pour `smartoffice.utilisateurs`)  
**Scripts SQL proposés (non exécutés)** : `docs/migrations/001_*.sql` à `005_*.sql`

> **Compatibilité socle Salif** : Dans `docs/backend-reference/main_03fce0b6.py` (ligne 29), `smartoffice.utilisateurs.id` est un **`UUID`**. Toutes les clés étrangères ci-dessous référençant `utilisateurs(id)` respectent strictement le type **`UUID`**.

---

## 1. Diagramme relationnel synthétique (ERD)

```
smartoffice.utilisateurs (id UUID PK)
  ├──< organization_members (user_id, organization_id, role_code) >── organizations (id UUID PK)
  ├──< user_sessions (user_id)
  ├──< password_reset_tokens (user_id)
  ├──< notes / checklists / personal_tables / calendar_events / user_preferences (user_id, organization_id NULLABLE)
  ├──< sync_operations (operation_id VARCHAR(120) PK, user_id, workspace_key)
  ├──< projects (id VARCHAR(120) PK, owner_user_id, organization_id NULLABLE) ──< tasks (id VARCHAR(120) PK, project_id, assignee_user_id)
  ├──< folders (VARCHAR(120)) ──< files (VARCHAR(120)) ──< document_versions & file_permissions
  ├──< meetings ──< meeting_participants & meeting_invitations & meeting_access_requests
  ├──< connected_accounts (SMART MAIL OAuth tokens chiffrés)
  ├──< notifications (recipient_user_id)
  └──< audit_logs (actor_user_id, organization_id)

organizations (id UUID PK)
  ├──< invitations (organization_id, created_by)
  ├──< workflow_requests (organization_id, requester_user_id, approver_user_id)
  └──< channels ──< channel_messages

roles (code PK) ──< role_permissions >── permissions (code PK)
```

---

## 2. Inventaire complet des tables

### 2.1 Socle Utilisateurs, Organisations & RBAC (`docs/migrations/001_core_users_orgs_rbac.sql`)

| Table | Statut | Clé primaire | Colonnes principales & Contraintes | Index recommandés |
| :--- | :--- | :--- | :--- | :--- |
| `smartoffice.utilisateurs` | **Existante (À enrichir)** | `id UUID` | Existantes : `nom`, `prenom`, `email` (UNIQUE lower), `mot_de_passe_hash`, `statut`. **Ajouts** : `active_organization_id UUID NULL`, `job_title`, `department`, `preferred_language`, `last_login_at`, `created_at`, `updated_at`. | `lower(email)` unique |
| `smartoffice.roles` | `À CRÉER` | `id UUID` | `code VARCHAR(40) UNIQUE` (`owner`, `admin`, `director`, `manager`, `project_lead`, `employee`, `external`), `label`, `description`, `hierarchy_level INT`, `is_system BOOL`. | `code` unique |
| `smartoffice.permissions` | `À CRÉER` | `id UUID` | `code VARCHAR(80) UNIQUE` (`can_manage_roles`, `can_approve_workflows`, `can_access_lia`, etc.), `label`, `module`. | `code` unique |
| `smartoffice.role_permissions` | `À CRÉER` | `(role_id, permission_id)` | FK `roles(id) ON DELETE CASCADE`, FK `permissions(id) ON DELETE CASCADE`. | PK composite |
| `smartoffice.organizations` | `À CRÉER` | `id UUID` | `name`, `slug UNIQUE`, `sector`, `size_tier`, `status` (`active\|suspended\|archived`), `owner_user_id FK`, `settings_json JSONB`, `storage_quota_bytes BIGINT`, `created_at`, `updated_at`. | `(owner_user_id)`, `(slug)` |
| `smartoffice.organization_members` | `À CRÉER` | `id UUID` | `organization_id FK`, `user_id FK`, `role_code FK roles(code)`, `job_title`, `department`, `status` (`active\|pending_approval\|suspended`), `joined_at`, `approved_by`, `approved_at`. `UNIQUE(organization_id, user_id)`. | `(organization_id, status)`, `(user_id)` |
| `smartoffice.invitations` | `À CRÉER` | `id UUID` | `organization_id FK`, `email NULLABLE`, `code_hash VARCHAR(128) UNIQUE`, `code_preview`, `target_role_code FK`, `requires_admin_approval BOOL`, `max_uses`, `uses_count`, `status` (`pending\|accepted\|expired\|revoked`), `expires_at`, `created_by FK`. | `(organization_id, status)` |
| `smartoffice.user_sessions` | `À CRÉER` | `id UUID` | `user_id FK`, `refresh_token_hash UNIQUE`, `device_label`, `user_agent`, `ip_address INET`, `expires_at`, `revoked_at`, `created_at`. | `(user_id, revoked_at)` |
| `smartoffice.password_reset_tokens` | `À CRÉER` | `id UUID` | `user_id FK`, `token_hash UNIQUE`, `expires_at`, `used_at`, `created_at`. | `(token_hash)` |

---

### 2.2 Mode Solo & Synchronisation (`docs/migrations/002_personal_solo_and_sync.sql`)

| Table | Statut | Clé primaire | Colonnes principales & Isolation | Index recommandés |
| :--- | :--- | :--- | :--- | :--- |
| `smartoffice.notes` | `À CRÉER` | `id VARCHAR(120)` | `user_id FK`, `organization_id UUID NULL`, `title`, `content`, `category`, `pinned BOOL`, `version INT`, `deleted_at`, `created_at`, `updated_at`. | `(user_id, organization_id, updated_at DESC)` |
| `smartoffice.checklists` | `À CRÉER` | `id VARCHAR(120)` | `user_id FK`, `organization_id UUID NULL`, `title`, `items_json JSONB` (`[{id, text, done}]`), `version INT`, `deleted_at`, `created_at`, `updated_at`. | `(user_id, organization_id)` |
| `smartoffice.personal_tables` | `À CRÉER` | `id VARCHAR(120)` | `user_id FK`, `title`, `columns_json JSONB`, `rows_json JSONB`, `version INT`, `deleted_at`, `created_at`, `updated_at`. | `(user_id)` |
| `smartoffice.calendar_events` | `À CRÉER` | `id VARCHAR(120)` | `user_id FK`, `organization_id UUID NULL`, `title`, `date_label`, `time_range`, `location_or_mode`, `category`, `event_date DATE NULL`, `version INT`, `deleted_at`. | `(user_id, updated_at DESC)` |
| `smartoffice.user_preferences` | `À CRÉER` | `user_id UUID` | `favorite_tool_ids JSONB`, `tool_configs_json JSONB`, `device_label`, `remembered_at`, `updated_at`. | PK `user_id` |
| `smartoffice.sync_operations` | `À CRÉER` | `operation_id VARCHAR(120)` | `user_id FK`, `workspace_key`, `entity_type` (`project\|task\|note\|checklist\|table\|event\|folder\|document\|preferences`), `entity_id`, `action` (`upsert\|delete`), `payload_json JSONB`, `updated_at`, `attempts INT`, `last_error`, `processed_at`, `status` (`accepted\|conflict\|rejected`). | `(user_id, processed_at DESC)`, `(user_id, workspace_key)` |

> **Idempotence Sync & IDs Clients** : `id` / `operation_id` utilisent `VARCHAR(120)` (et non `UUID`) car le mode hors ligne génère des préfixes (`note_...`, `list_...`, `tbl_...`, `evt_...`, `proj_...`, `task_...`, `fld_...`, `doc_...`, `op_...`). Si le client renvoie une opération déjà traitée, FastAPI retourne simplement son `operation_id` dans `acceptedIds` sans ré-appliquer la mutation.

---

### 2.3 Modules Métiers, Notifications & Audit (`docs/migrations/003_work_flow_connect_notifications_audit.sql`)

| Table | Statut | Clé primaire | Colonnes principales & Contraintes | Index recommandés |
| :--- | :--- | :--- | :--- | :--- |
| `smartoffice.projects` | `À CRÉER` | `id VARCHAR(120)` | `organization_id UUID NULL FK`, `owner_user_id FK`, `code`, `name`, `description`, `department`, `lead_name`, `status` (`active\|at_risk\|planned\|completed`), `progress SMALLINT (0..100)`, `due_date`. | `(organization_id)`, `(owner_user_id)` |
| `smartoffice.tasks` | `À CRÉER` | `id VARCHAR(120)` | `organization_id UUID NULL FK`, `project_id NULL FK`, `project_name`, `creator_user_id FK`, `assignee_user_id NULL FK`, `title`, `description`, `priority` (`low\|medium\|high`), `status` (`todo\|in_progress\|done`), `due_date`. | `(organization_id, status)`, `(assignee_user_id)` |
| `smartoffice.workflow_requests` | `À CRÉER` | `id UUID` | `organization_id NOT NULL FK`, `reference`, `title`, `category`, `payload_json JSONB`, `requester_user_id FK`, `approver_user_id NULL FK`, `status` (`pending\|approved\|rejected`), `decision_comment`, `submitted_at`, `decided_at`. | `(organization_id, status)` |
| `smartoffice.channels` | `À CRÉER` | `id UUID` | `organization_id NOT NULL FK`, `name`, `topic`, `is_private BOOL`, `created_by FK`, `created_at`. | `(organization_id)` |
| `smartoffice.channel_messages` | `À CRÉER` | `id UUID` | `channel_id FK`, `organization_id NOT NULL FK`, `author_user_id FK`, `body TEXT`, `created_at`, `edited_at`. | `(channel_id, created_at DESC)` |
| `smartoffice.notifications` | `À CRÉER` | `id UUID` | `organization_id UUID NULL FK`, `recipient_user_id FK`, `title`, `description`, `category`, `target_path`, `is_read BOOL`, `read_at`, `created_at`. | `(recipient_user_id, is_read, created_at DESC)` |
| `smartoffice.audit_logs` | `À CRÉER` | `id UUID` | `organization_id UUID NULL FK`, `actor_user_id NULL FK`, `action`, `resource_type`, `resource_id`, `severity` (`info\|warning\|critical`), `metadata_json JSONB`, `ip_address INET`, `created_at`. | `(organization_id, created_at DESC)` |

---

### 2.4 SMART DRIVE & ONLYOFFICE (`docs/migrations/004_smart_drive_and_onlyoffice.sql`)

| Table | Statut | Clé primaire | Colonnes principales & Contraintes | Index recommandés |
| :--- | :--- | :--- | :--- | :--- |
| `smartoffice.folders` | `À CRÉER` | `id VARCHAR(120)` | `organization_id UUID NULL FK`, `owner_user_id FK`, `parent_id NULL FK`, `name`, `path`, `is_personal BOOL`. | `(organization_id, parent_id)`, `(owner_user_id)` |
| `smartoffice.files` | `À CRÉER` | `id VARCHAR(120)` | `organization_id UUID NULL FK`, `owner_user_id FK`, `folder_id NULL FK`, `folder_path`, `name`, `extension`, `mime_type`, `size_bytes BIGINT`, `storage_key TEXT UNIQUE`, `sha256_checksum`, `upload_status` (`pending_upload\|ready\|quarantined\|deleted`), `access_scope` (`private\|team\|organization\|restricted`), `current_version VARCHAR(32)`, `onlyoffice_doc_key`. | `(organization_id, folder_id)`, `(owner_user_id, upload_status)` |
| `smartoffice.document_versions` | `À CRÉER` | `id UUID` | `file_id FK`, `version_number VARCHAR(32)`, `storage_key`, `size_bytes`, `sha256_checksum`, `edited_by_user_id FK`, `source` (`upload\|onlyoffice_callback`), `created_at`. `UNIQUE(file_id, version_number)`. | `(file_id, version_number)` |
| `smartoffice.file_permissions` | `À CRÉER` | `id UUID` | `file_id FK`, `target_user_id NULL FK`, `target_role_code NULL FK`, `access_level` (`view\|comment\|edit\|admin`), `granted_by FK`. | `(file_id)` |

---

### 2.5 SMART MEET & SMART MAIL (`docs/migrations/005_smart_meet_and_mail.sql`)

| Table | Statut | Clé primaire | Colonnes principales & Sécurité | Index recommandés |
| :--- | :--- | :--- | :--- | :--- |
| `smartoffice.meetings` | `À CRÉER` | `id UUID` | `workspace_key`, `organization_id UUID NULL FK`, `host_user_id FK`, `host_name`, `title`, `type` (`instant\|scheduled`), `scheduled_for`, `security_level` (`private_invite\|host_approval\|department_only\|directors_only`), `invited_member_ids_json JSONB`, `status` (`scheduled\|ready\|ended`), `sfu_provider`, `sfu_room_name UNIQUE`. | `(organization_id, status)`, `(workspace_key)` |
| `smartoffice.meeting_participants` | `À CRÉER` | `id UUID` | `meeting_id FK`, `user_id NULL FK`, `display_name`, `role` (`host\|moderator\|participant\|guest`), `joined_at`, `left_at`. | `(meeting_id)` |
| `smartoffice.meeting_invitations` | `À CRÉER` | `id UUID` | `meeting_id FK`, `invited_user_id NULL FK`, `invited_email`, `status` (`pending\|accepted\|declined`). | `(meeting_id)` |
| `smartoffice.meeting_access_requests` | `À CRÉER` | `id UUID` | `meeting_id FK`, `requester_user_id FK`, `requester_name`, `requester_role`, `status` (`pending\|approved\|rejected`), `decided_by`, `requested_at`, `decided_at`. | `(meeting_id, status)` |
| `smartoffice.connected_accounts` | `À CRÉER` | `id UUID` | `user_id FK`, `organization_id NULL FK`, `provider` (`gmail\|outlook`), `email`, `display_name`, `scopes_json JSONB`, `access_token_encrypted BYTEA`, `refresh_token_encrypted BYTEA`, `token_expires_at`, `status` (`connected\|disconnected\|token_expired`), `connected_at`. `UNIQUE(user_id, provider, email)`. | `(user_id, provider)` |

> **Chiffrement obligatoire** : `access_token_encrypted` et `refresh_token_encrypted` dans `connected_accounts` ne doivent **jamais** être stockés en clair ; utiliser AES-256-GCM ou Fernet côté FastAPI avec une clé maîtresse dédiée (`MAIL_TOKEN_ENCRYPTION_KEY`) issue du gestionnaire de secrets.
