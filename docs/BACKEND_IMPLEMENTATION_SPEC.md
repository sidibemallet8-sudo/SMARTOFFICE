# Spécification Technique d’Implémentation Backend (FastAPI) — SMARTOFFICE

Ce document est la référence complète destinée au développeur backend (**Salif**) pour étendre le socle FastAPI existant (`docs/backend-reference/`) et raccorder l’intégralité des fonctionnalités de SMARTOFFICE.

> **Convention stricte** :
> - **Déjà présents** : routes déjà implémentées dans `docs/backend-reference/main_03fce0b6.py`
> - **À modifier** : routes existantes nécessitant CORS, enrichissement de payload ou sécurité additionnelle
> - **`À DÉVELOPPER CÔTÉ BACKEND`** : nouvelles routes attendues par les services frontend (`src/services/api/*`)
> - **Intégration externe** : routes nécessitant S3/MinIO, ONLYOFFICE, LiveKit SFU ou OAuth Google/Microsoft

---

## 1. Socle Transverse Obligatoire (CORS, Sécurité, Multi-Tenant & RBAC)

### 1.1 Configuration CORS (`À MODIFIER` dans `main.py` — PRIORITÉ 1)
Actuellement, `main_03fce0b6.py` ne déclare **aucun `CORSMiddleware`**. Ajouter :
```python
from fastapi.middleware.cors import CORSMiddleware
import os

allowed_origins = [
    o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)
```
> Ne jamais utiliser `allow_origins=["*"]` avec `allow_credentials=True` en production.

### 1.2 Sécurité JWT, Argon2, Rate Limiting & HTTPS
- **Argon2id** : conserver `pwdlib.PasswordHash.recommended()` (`security_3dde954a.py`).
- **JWT** : `JWT_SECRET_KEY` >= 64 caractères (`auth_ee191036.py`). Recommandé : ajouter un champ `jti` (UUID) et `type: "access"` dans le payload, plus un endpoint `/auth/refresh` + cookie `HttpOnly` ou table `user_sessions` pour permettre la révocation via `/auth/logout`.
- **Rate Limiting** : limiter par IP + email sur `/auth/login` (ex. 5 tentatives/min), `/auth/register`, `/invitations/verify`, `/auth/password-recovery`.
- **Audit Logs** : enregistrer systématiquement dans `smartoffice.audit_logs` les échecs de login, changements de rôle, approbations de membres, suppressions de documents, accès refusés `403`.

### 1.3 Matrice des Rôles & Permissions Serveur
Le frontend utilise 7 rôles techniques dans `src/types/roles.ts` et `src/services/permissions/rbac.ts` (correspondant aux profils métiers *Directeur, Responsable, Administration, Manager, Employé* + *Propriétaire* et *Partenaire externe*) :

| Code Rôle (`roles.code`) | Libellé | Scope Organisation | Accès LIA / Guard | Validation SMART FLOW | Gestion Membres / Invitations | Rapports INSIGHT |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `owner` | Propriétaire / Fondateur | Total | Guard + LIA | Oui | Oui (+ gestion rôles) | Oui (Tout) |
| `admin` | Administration système | Total | Guard + LIA | Oui | Oui (+ gestion rôles) | Oui (Tout) |
| `director` | Direction générale | Total | Guard uniquement | Oui | Oui (invitations) | Oui (Tout) |
| `manager` | Responsable de service | Service / Équipe | Non | Oui | Oui (invitations service) | Oui (Service) |
| `project_lead` | Chef de projet | Projets assignés | Non | Non | Non | Non |
| `employee` | Employé / Collaborateur | Tâches & docs autorisés | Non | Non (soumission seule) | Non | Non |
| `external` | Partenaire externe | Ressources partagées | Non | Non | Non | Non |

**Règle d’isolation Multi-Tenant / Solo** :
- Toute route `/organizations/{org_id}/...` doit utiliser une dépendance FastAPI `require_org_permission(org_id, permission_code)` qui vérifie :
  1. `user.statut == 'actif'`
  2. Présence d’une ligne `smartoffice.organization_members` avec `(organization_id = org_id, user_id = current_user.id, status = 'active')`
  3. Permission associée au `role_code` dans PostgreSQL.
- Toute route `/me/...` filtre exclusivement par `user_id = current_user.id` (et `organization_id IS NULL` pour les ressources Solo).

---

## 2. Spécification Détaillée par Endpoint (13 champs obligatoires)

### Groupe A — Socle & Authentification

#### A.1 `GET /`, `GET /health`, `GET /health/database` (`Déjà présents`)
- **Authentification** : Public (`None`) | **Rôles** : Tous
- **Params / Body** : Aucun
- **Réponses** : `200 OK` (`{"message":..., "statut":...}`, `{"status":"ok","application":"SMARTOFFICE"}`, `{"status":"ok","database":...,"user":...}`) | **Erreur** : `503` si DB injoignable
- **Sécurité** : Ne jamais retourner `DB_PASSWORD`, DSN complet ou stacktrace en cas d’erreur `503`.

#### A.2 `POST /auth/register` (`Déjà présent`)
- **Authentification** : Public | **Params** : Aucun
- **Body JSON** : `{ "nom": str (2..100), "prenom": str (2..100), "email": EmailStr, "mot_de_passe": str (12..128) }`
- **Validation** : `email` normalisé `.strip().lower()`, unicité email.
- **Réponse succès** : `201 Created` `{ "id": "<uuid>", "nom": "...", "prenom": "...", "email": "...", "statut": "actif" }`
- **Erreurs** : `409` email déjà utilisé · `422` validation Pydantic · `500`
- **PostgreSQL** : `INSERT INTO smartoffice.utilisateurs (nom, prenom, email, mot_de_passe_hash) ...`
- **Effets de bord** : Aucun accès organisation attribué (démarre en Mode Solo).

#### A.3 `POST /auth/login` (`Déjà présent` — `À modifier` pour rate limit & audit)
- **Authentification** : Public | **Params** : Aucun
- **Body JSON** : `{ "email": EmailStr, "mot_de_passe": str (1..128) }`
- **Réponse succès** : `200 OK` `{ "access_token": "<jwt>", "token_type": "bearer" }` *(optionnel futur: `refresh_token`, `expires_in`)*
- **Erreurs** : `401` identifiants invalides ou compte inactif · `422` · `429` rate limit
- **PostgreSQL** : `SELECT` sur `smartoffice.utilisateurs` + mise à jour `last_login_at` + insertion `audit_logs`
- **Sécurité** : Vérification Argon2id en temps constant ; message d’erreur identique si email inconnu ou mot de passe faux.

#### A.4 `GET /auth/me` (`À MODIFIER`)
- **Authentification** : `Authorization: Bearer <jwt>` obligatoire | **Rôles** : Tout utilisateur actif
- **Params / Body** : Aucun
- **Réponse succès (`200 OK`)** :
  ```json
  {
    "id": "<uuid>",
    "nom": "string",
    "prenom": "string",
    "email": "string",
    "statut": "actif",
    "role": "owner | admin | director | manager | project_lead | employee | external | null",
    "organization_id": "<uuid> | null",
    "organization": {
      "id": "<uuid>",
      "name": "string",
      "sector": "string",
      "size": "string",
      "status": "active"
    }
  }
  ```
- **Erreurs** : `401` jeton invalide/expiré ou utilisateur inactif
- **PostgreSQL** : `LEFT JOIN smartoffice.organization_members` et `smartoffice.organizations` via `active_organization_id` (ou première adhésion `active`). Si aucune adhésion : `role: null, organization_id: null, organization: null` -> frontend active le Mode Solo.

#### A.5 `POST /auth/logout` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **Authentification** : Bearer | **Rôles** : Tout utilisateur authentifié
- **Body JSON** : `{ "refresh_token"?: str }` (optionnel)
- **Réponse** : `200 OK { "status": "logged_out" }` | **Erreurs** : `401`
- **PostgreSQL / Redis** : Marque `revoked_at = NOW()` dans `user_sessions` et ajoute le `jti` du JWT dans Redis jusqu’à `exp`.

#### A.6 `POST /auth/password-recovery` & `POST /auth/change-password` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **`POST /auth/password-recovery`** : Public. Body `{ "email": EmailStr }`. Réponse toujours `202 Accepted` `{ "message": "Si un compte correspond, un e-mail a été envoyé." }` (anti-énumération). Insère `password_reset_tokens` (hash SHA-256 du jeton aléatoire, TTL 30 min) et déclenche l’envoi SMTP.
- **`POST /auth/change-password`** : Bearer. Body `{ "current_password": str, "new_password": str (12..128) }`. Vérifie Argon2id de `current_password`, met à jour `mot_de_passe_hash`, révoque les anciennes sessions, log `audit_logs`. Erreurs `401`, `422`.

---

### Groupe B — Organisations, Inscriptions Multi-Entreprises & SMART PEOPLE

#### B.1 `POST /organizations/register` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **Authentification** : Public | **Params** : Aucun
- **Body JSON** (`OrganizationRegistrationPayload`) :
  `{ organizationName, organizationSector, organizationSize, adminFirstName, adminLastName, adminEmail, jobTitle, password (12..128) }`
- **Validation** : Unicité `adminEmail` + slug organisation unique, mot de passe >= 12 car.
- **Réponse (`201 Created`)** (`AuthSessionPayload`) : `{ access_token, token_type: "bearer", user: {...}, organization: {...} }`
- **Erreurs** : `409` email ou organisation déjà existante · `422`
- **PostgreSQL (Transaction atomique)** : `INSERT utilisateurs` + `INSERT organizations` (`owner_user_id`) + `INSERT organization_members` (`role_code='owner'`, `status='active'`) + `UPDATE utilisateurs SET active_organization_id`.
- **Sécurité** : Le rôle `owner` est attribué **uniquement par le serveur** lors de cette création atomique.

#### B.2 `POST /invitations/verify` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **Authentification** : Public (rate-limité)
- **Body JSON** : `{ "code": str }`
- **Réponse (`200 OK`)** : `{ "valid": true, "organizationId": "<uuid>", "organizationName": "...", "targetRole": "employee", "requiresApproval": true }` (ou `valid: false`)
- **Erreurs** : `404` / `400` code invalide/expiré · `429` rate limit
- **PostgreSQL** : Compare `sha256(code)` contre `smartoffice.invitations.code_hash`, vérifie `status='pending'`, `expires_at > NOW()`, `uses_count < max_uses`.

#### B.3 `POST /auth/register-employee` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **Authentification** : Public
- **Body JSON** (`EmployeeInvitationPayload`) : `{ invitationCode, firstName, lastName, email, jobTitle, password }`
- **Réponse (`201 Created`)** : `{ access_token, token_type: "bearer", user, organization }`
- **Erreurs** : `400`/`404` code invalide · `409` email déjà utilisé · `422`
- **PostgreSQL (Transaction)** : Verrouille l’invitation (`FOR UPDATE`), crée l’utilisateur, crée `organization_members` avec `role_code = invitation.target_role_code` et `status = 'pending_approval'` (si `requires_admin_approval`) ou `'active'`, incrémente `uses_count`.

#### B.4 `GET /organizations/{org_id}/members`, `POST .../members/{member_id}/approve`, `GET/POST .../invitations` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **Auth & Rôles** : Bearer + appartenance `org_id`. Lecture annuaire : tout membre actif `org_id` (sauf `external`). Invitations & approbation : `canManageInvitations` (`owner`, `admin`, `director`, `manager`).
- **Approve (`POST .../members/{member_id}/approve`)** : Passe `status='pending_approval'` -> `'active'`, renseigne `approved_by` et `approved_at`, crée une notification + entrée `audit_logs`.
- **Create Invitation (`POST .../invitations`)** : Body `{ "email"?: EmailStr, "targetRole": UserRole, "requiresApproval"?: bool }`. Interdit de créer une invitation avec un rôle supérieur à celui de l’émetteur (anti-élévation de privilèges).

---

### Groupe C — Mode Solo & Synchronisation (`syncEngine.ts`, `src/types/workspace.ts`)

#### C.1 `GET /me/workspace` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **Auth** : Bearer | **Scope** : `user_id = sub` (`organization_id IS NULL`)
- **Réponse (`200 OK`)** : `{ "workspaceKey": "personal:<user_id>", "userId": "<user_id>", "projects": [...], "tasks": [...], "folders": [...], "documents": [...], "events": [...], "notes": [...], "checklists": [...], "tables": [...], "preferences": { "favoriteToolIds": [...], "toolConfigs": {} }, "updatedAt": ISO8601, "lastSyncedAt": ISO8601|null }`

#### C.2 `POST /me/workspace/sync` (`À DÉVELOPPER CÔTÉ BACKEND`)
- **Auth** : Bearer | **Scope** : `user_id = sub`
- **Body JSON** *(Contrat exact émis par `syncEngine.ts#runIncrementalSyncCycle`)* :
  ```json
  {
    "operations": [
      {
        "id": "uuid-ou-op_1733000000_ab12cd34",
        "userId": "<uuid-utilisateur>",
        "workspaceKey": "personal:<uuid-utilisateur>",
        "entityType": "project | task | note | checklist | table | event | folder | document | preferences",
        "entityId": "note_... | list_... | tbl_... | evt_... | proj_... | task_... | fld_... | doc_... | <userId>",
        "action": "upsert | delete",
        "payload": {},
        "updatedAt": "2026-12-01T12:00:00.000Z",
        "attempts": 0,
        "lastError": "string (optionnel)"
      }
    ],
    "conflictPolicy": "server_authoritative_with_conflict_copy"
  }
  ```
- **Réponse (`200 OK`)** *(Contrat exact requis par `src/services/local/syncEngine.ts`)* :
  ```json
  {
    "acceptedIds": ["op-id-1", "op-id-2"],
    "conflicts": [{ "operationId": "op-id-3", "reason": "server_newer", "serverUpdatedAt": "2026-12-01T12:05:00Z" }],
    "serverTimestamp": "2026-12-01T12:05:01Z"
  }
  ```
- **PostgreSQL** : Transaction vérifiant `sync_operations.operation_id` (`VARCHAR(120)` pour idempotence), et appliquant chaque `upsert` / `delete` sur `projects`, `tasks`, `notes`, `checklists`, `personal_tables`, `calendar_events`, `folders`, `files`, `user_preferences` scopés `user_id = sub`. Note : le frontend vérifie `userId` côté client, mais le serveur doit **toujours forcer `user_id = JWT.sub`**.

---

### Groupe D — SMART WORK, SMART FLOW, SMART CONNECT

- **SMART WORK (`GET/POST /organizations/{org_id}/projects`, `GET/POST .../tasks`, `PATCH .../tasks/{task_id}`)** (`À DÉVELOPPER CÔTÉ BACKEND`) :
  - Auth Bearer + membre actif `org_id`. `POST projects` réservé à `owner|admin|director|manager|project_lead`. `PATCH tasks/{task_id}` autorisé à l’assigné ou chef de projet/manager. Filtrage strict par `organization_id` (et service/assignation pour `employee`).
- **SMART FLOW (`GET/POST /organizations/{org_id}/workflow-requests`, `POST .../workflow-requests/{request_id}/decision`)** (`À DÉVELOPPER CÔTÉ BACKEND`) :
  - `GET` : `employee` voit uniquement ses demandes (`requester_user_id = sub`), `manager|director|admin|owner` voient celles à approuver.
  - `POST .../decision` : Body `{ "decision": "approved" | "rejected", "comment"?: str }`. Réservé aux rôles `canApproveWorkflows`. Interdit d’approuver sa propre demande si politique stricte. Notifie le demandeur + `audit_logs`.
- **SMART CONNECT (`GET /organizations/{org_id}/connect/channels`, `GET/POST .../channels/{channel_id}/messages`)** (`À DÉVELOPPER CÔTÉ BACKEND`) :
  - Auth Bearer + membre actif `org_id`. Body `POST messages` : `{ "body": str (1..4000) }`. Sanitization texte (jamais de HTML brut exécuté).

---

### Groupe E — SMART DRIVE & ONLYOFFICE (`driveService.ts`)

- **`GET/POST /organizations/{org_id}/drive/folders`**, **`GET .../documents`**, **`DELETE .../documents/{doc_id}`** (`À DÉVELOPPER CÔTÉ BACKEND`)
- **`POST /organizations/{org_id}/drive/upload-intent`** (`À DÉVELOPPER CÔTÉ BACKEND` + **Intégration S3/MinIO**) :
  - Body (`UploadIntentRequest`) : `{ "fileName": str, "mimeType": str, "sizeBytes": int (1..26214400), "folderId"?: str, "accessScope": "private|team|organization|restricted" }`. *(Limite actuelle validée par `driveService.ts#MAX_LOCAL_SOLO_FILE_BYTES` : **25 Mo** = `26 214 400` octets.)*
  - Validation MIME whitelist & quota organisationnel. Crée ligne `files(upload_status='pending_upload')` et génère une URL `PUT` présignée S3 (TTL 15 min). Retourne (`UploadIntentResponse`) `{ documentId, uploadUrl, method?: "PUT" | "POST", expiresAt }`.
- **`POST /organizations/{org_id}/drive/documents/{doc_id}/confirm`** (`À DÉVELOPPER CÔTÉ BACKEND` + S3 `HEAD Object`) :
  - Vérifie présence réelle sur S3, passe `upload_status='ready'`, crée `document_versions('1.0')` et retourne `WorkspaceDocument`.
- **`GET /organizations/{org_id}/drive/documents/{doc_id}/download`** (`À DÉVELOPPER CÔTÉ BACKEND` + S3) :
  - Retourne (`DriveDownloadResponse`) `{ downloadUrl, fileName, expiresAt }`, log téléchargement dans `audit_logs`.
- **`POST /organizations/{org_id}/drive/documents/{doc_id}/office-session`** (`À DÉVELOPPER CÔTÉ BACKEND` + **Intégration ONLYOFFICE**) :
  - Vérifie permission `edit` / `view` selon l’utilisateur. Retourne (`OfficeSessionResponse`) `{ provider: "onlyoffice" | "collabora", editorUrl, accessToken?, expiresAt }` (fournisseur principal retenu : `onlyoffice`).
- **`POST /api/drive/onlyoffice/callback`** (`À DÉVELOPPER CÔTÉ BACKEND` + **Webhook ONLYOFFICE**) :
  - Authentifié par **JWT ONLYOFFICE** (`ONLYOFFICE_JWT_SECRET`), jamais par session utilisateur navigateur. Quand `status in (2, 6)`, télécharge le fichier édité, écrit nouvelle version sur S3, insère `document_versions(v+1)`, répond `{"error": 0}`.

---

### Groupe F — SMART MEET (`meetService.ts`, `src/types/tools.ts`)

- **`GET/POST /me/meet/rooms`** & **`GET/POST /organizations/{org_id}/meet/rooms`** (`À DÉVELOPPER CÔTÉ BACKEND`) :
  - Body création (`CreateMeetRoomPayload`) : `{ title, type: "instant" | "scheduled", scheduledFor?, securityLevel: "private_invite" | "host_approval" | "department_only" | "directors_only", invitedMemberIds: string[] }`.
  - Retourne `SmartMeetRoom` (`{ id, workspaceKey, title, type, scheduledFor?, securityLevel, hostId, hostName, invitedMemberIds, status: "scheduled"|"ready"|"ended", createdAt, sfuProvider? }`).
- **`POST /organizations/{org_id}/meet/rooms/{room_id}/token`** *(+ `/me/meet/rooms/{room_id}/token` recommandé pour Solo)* (`À DÉVELOPPER CÔTÉ BACKEND` + **Intégration LiveKit**) :
  - Vérifie `security_level` (`private_invite`, `host_approval`, `department_only`, `directors_only`). Si autorisé, génère un JWT LiveKit (`livekit-api`) et retourne (`MeetJoinTokenResponse`) `{ provider: "livekit" | "mediasoup" | "jitsi", signalingUrl, roomName, participantToken, expiresAt }`. Si `host_approval` et non approuvé, crée `meeting_access_requests(pending)` et retourne statut d’attente.
- **`GET /organizations/{org_id}/meet/rooms/{room_id}/access-requests`** & **`POST .../access-requests/{request_id}`** (`À DÉVELOPPER CÔTÉ BACKEND`) :
  - Réservé à l’hôte (`host_user_id = sub`) ou modérateur/admin. Body `{ "decision": "approved" | "rejected" }`. Retourne `SmartMeetAccessRequest` (`{ id, roomId, requesterId, requesterName, requesterRole?, requestedAt, status }`).

---

### Groupe G — SMART MAIL (`mailService.ts`, `src/types/tools.ts`)

- **`GET /me/mail/accounts`** (`À DÉVELOPPER CÔTÉ BACKEND`) : retourne `SmartMailAccount[]` avec uniquement `{ id, provider, email, displayName, status: "connected" | "disconnected" | "token_expired", scopes, connectedAt? }` (jamais les tokens OAuth).
- **`POST /me/mail/oauth/{provider}/start`** (`À DÉVELOPPER CÔTÉ BACKEND` + **OAuth Google/Microsoft**) : `provider in ("gmail", "outlook")`. Génère `state` + PKCE dans Redis, retourne `{ authorizationUrl, state }`.
- **`GET /me/mail/oauth/{provider}/callback`** (`À DÉVELOPPER CÔTÉ BACKEND`) : vérifie `state`, échange `code` + `client_secret`, chiffre `access_token` + `refresh_token`, stocke dans `connected_accounts`, redirige `302` vers `${FRONTEND_ORIGIN}/tools/mail?connected=${provider}`.
- **`GET /me/mail/accounts/{account_id}/messages?folder=inbox|sent|drafts|archive`** & **`POST /me/mail/accounts/{account_id}/send`** (`À DÉVELOPPER CÔTÉ BACKEND`) : vérifie `connected_accounts.user_id == sub`, rafraîchit le token OAuth si expiré, appelle Gmail API / Microsoft Graph. *(Recommandé à ajouter : `DELETE /me/mail/accounts/{account_id}` pour déconnexion/révocation.)*

---

### Groupe H — SMART INSIGHT, SMART GUARD, Notifications, SMART AI

- **`GET /organizations/{org_id}/insights?period=7d|30d|90d`** & **`GET .../activities`** : réservé aux rôles `canViewReports` (`owner`, `admin`, `director`, `manager`). Agrégations SQL strictement scopées `organization_id`.
- **`GET .../guard/roles`**, **`PATCH .../guard/members/{member_id}/role`**, **`GET .../guard/audit-logs`** : réservé aux rôles `canAccessGuard` / `canManageRoles` (`owner`, `admin`, `director`). Interdiction d’auto-rétrogradation du dernier `owner` et d’attribution d’un rôle > rôle de l’appelant.
- **`GET .../notifications`**, **`PATCH .../notifications/{id}/read`**, **`POST .../notifications/read-all`** + **`GET /me/notifications/stream` (SSE)** : filtrés `recipient_user_id = sub`.
- **`GET .../ai/status`** & **`POST .../ai/assist`** : vérifie permissions utilisateur avant toute interrogation documentaire (RAG scopé par droits réels).
