# SMARTOFFICE — Audit Technique & Spécification Backend Additive (Salif)

## 1. Audit Technique Phase 0 (État Initial vs Architecture Finale)

### 1.1 Inventaire des modules frontend
| Module | État | Persistance / Transport |
| --- | --- | --- |
| Authentification (`/auth/register`, `/auth/login`, `/auth/me`) | Actif dès connexion au backend FastAPI | JWT Bearer + `tokenStorage.ts` |
| Mode Solo (`personal_workspace`) | Actif localement dès connexion sans `organization_id` | IndexedDB (`smartoffice_local_db_v1`) + file de sync `/me/workspace/sync` |
| Mode Organisation (`organization_workspace`) | Structure & contrats complets, cloisonné par `organization_id` | Endpoints `/organizations/{org_id}/*` |
| Site vitrine public (`/welcome` et `/` navigateur non connecté) | Actif (8 sections, sélecteur de langue, bouton Commencer -> Splash -> `/login`) | Statique client + i18n |
| PWA installée (`display-mode: standalone`) | Saute le site vitrine, joue le Splash (<5s) puis ouvre `/login` ou la session | Service Worker `vite-plugin-pwa` |
| SMART DRIVE (`src/pages/drive/DrivePage.tsx`) | Corrigé : import multi-fichiers, glisser-déposer, validation extension/taille (<=25 Mo), dossiers, aperçu Blob Solo, téléchargement, suppression, erreur explicite si upload org échoue | Solo : IndexedDB `fileBlobs` / Org : `upload-intent` -> URL signée -> `confirm` |
| SMART TOOLS (`ToolsCatalogPage`, `SmartMeetPage`, `SmartMailPage`) | Actif : catalogue filtrable + favoris, studio WebRTC local (caméra, micro, partage d'écran), connecteurs OAuth 2.0 Gmail/Outlook avec états honnêtes | Local WebRTC + contrats API `/meet/*` et `/mail/*` |
| Multilingue i18n & Apparence | 7 langues (`fr`, `en`, `es`, `de`, `ru`, `ar` RTL, `zh-CN`), thème clair/sombre/système, 6 couleurs, 5 polices, taille, densité | `localStorage` + attributs HTML `lang` & `dir` |

### 1.2 Sécurité vérifiée
- Les fichiers Python de référence sont isolés dans `/docs/backend-reference/` et exclus du dossier `public/` et du build `dist/`.
- Aucun mot de passe en clair n'est conservé dans `localStorage`, `sessionStorage` ou `IndexedDB`.
- Validation harmonisée des mots de passe à `12..128` caractères sur toutes les pages d'inscription (`RegisterAccountPage`, `RegisterOrganizationPage`, `JoinOrganizationPage`), alignée sur `docs/backend-reference/schemas_5261acc6.py`.
- Permissions frontend (`ROLE_PERMISSIONS_MAP`) strictement limitées à l'UI ; la sécurité réelle reste côté FastAPI.

---

## 2. Spécifications Additifs Backend pour Salif (FastAPI + PostgreSQL)

> **Important :** Les 6 routes actuelles de `main.py` (`/`, `/health`, `/health/database`, `/auth/register`, `/auth/login`, `/auth/me`) restent intactes. Les extensions ci-dessous sont **additives**.

### 2.1 Extension `/auth/me` recommandée
Ajouter sans casser le contrat existant :
```json
{
  "id": "uuid-utilisateur",
  "nom": "Dupont",
  "prenom": "Claire",
  "email": "claire.dupont@exemple.fr",
  "statut": "actif",
  "role": "employee",
  "organization_id": null,
  "organization": null
}
```
Si `organization_id` est `null`, le frontend bascule automatiquement en **Mode Solo (`personal_workspace`)**.

### 2.2 Tables PostgreSQL additionnelles proposées

```sql
-- 1. Espace Solo & synchronisation incrémentale (Mode Solo — IDs VARCHAR(120) pour préfixes clients)
CREATE TABLE IF NOT EXISTS smartoffice.personal_workspace_entities (
    id VARCHAR(120) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES smartoffice.utilisateurs(id) ON DELETE CASCADE,
    workspace_key VARCHAR(120) NOT NULL,
    entity_type VARCHAR(40) NOT NULL CHECK (
      entity_type IN ('project', 'task', 'note', 'checklist', 'table', 'event', 'folder', 'document', 'preferences')
    ),
    payload JSONB NOT NULL,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_personal_ws_user_updated
    ON smartoffice.personal_workspace_entities (user_id, updated_at);
-- Voir docs/migrations/002_personal_solo_and_sync.sql à 005_smart_meet_and_mail.sql pour le schéma normalisé complet.
```

### 2.3 Endpoints FastAPI attendus par le Frontend (`src/services/api/config.ts`)

1. **Synchronisation Mode Solo (`src/services/local/syncEngine.ts`)**
   - `POST /me/workspace/sync` -> reçoit `{ operations: OutboxSyncOperation[], conflictPolicy: "server_authoritative_with_conflict_copy" }`, applique de manière idempotente via `operation.id` (`upsert` / `delete`) et renvoie `{ acceptedIds: string[], conflicts?: Array<{ operationId, reason, serverUpdatedAt }>, serverTimestamp: string }`.
2. **SMART DRIVE (`src/services/api/driveService.ts`)**
   - `GET /organizations/{org_id}/drive/folders` & `POST /organizations/{org_id}/drive/folders`
   - `GET /organizations/{org_id}/drive/documents`
   - `POST /organizations/{org_id}/drive/upload-intent` -> reçoit `{ fileName, mimeType, sizeBytes, folderId?, accessScope }` et retourne `{ documentId, uploadUrl, method, expiresAt }`
   - `POST /organizations/{org_id}/drive/documents/{doc_id}/confirm` -> passe `upload_status='ready'` et retourne le `WorkspaceDocument`
   - `GET /organizations/{org_id}/drive/documents/{doc_id}/download` -> retourne `{ downloadUrl, fileName, expiresAt }`
   - `DELETE /organizations/{org_id}/drive/documents/{doc_id}`
   - `POST /organizations/{org_id}/drive/documents/{doc_id}/office-session` -> retourne `{ provider, editorUrl, accessToken?, expiresAt }`
3. **SMART MEET (`src/services/api/meetService.ts`)**
   - `GET/POST /me/meet/rooms` & `GET/POST /organizations/{org_id}/meet/rooms`
   - `POST /organizations/{org_id}/meet/rooms/{room_id}/token` -> génère un JWT LiveKit côté serveur et retourne `{ provider, signalingUrl, roomName, participantToken, expiresAt }`
   - `GET /organizations/{org_id}/meet/rooms/{room_id}/access-requests`
   - `POST /organizations/{org_id}/meet/rooms/{room_id}/access-requests/{request_id}` -> reçoit `{ "decision": "approved" | "rejected" }`
4. **SMART MAIL (`src/services/api/mailService.ts`)**
   - `GET /me/mail/accounts` -> retourne `SmartMailAccount[]` (`{ id, provider, email, displayName, status, scopes, connectedAt }`)
   - `POST /me/mail/oauth/{provider}/start` -> retourne `{ authorizationUrl, state }`
   - `GET /me/mail/accounts/{account_id}/messages?folder=inbox|sent|drafts|archive`
   - `POST /me/mail/accounts/{account_id}/send`

---

## 3. Variables d'environnement nécessaires

### Frontend (`.env`) — publiques uniquement
- `VITE_APP_ENV="production"`
- `VITE_API_BASE_URL=""` (surcharge optionnelle de `BACKEND_URL` dans `src/config/backend.ts`)
- `VITE_STORAGE_API_URL=""` (API FastAPI Drive metadata / URLs présignées, défaut `API_BASE_URL`)
- `VITE_OFFICE_EDITOR_PROVIDER=""` (`"onlyoffice"` retenu en principal)
- `VITE_ONLYOFFICE_DOCUMENT_SERVER_URL=""` (`https://office.votre-domaine.com`)
- `VITE_MEET_SFU_PROVIDER=""` (`"livekit"`, `"mediasoup"` ou `"jitsi"`)
- `VITE_MEET_WS_URL=""` (`wss://meet-sfu.votre-domaine.com`)
- `VITE_GOOGLE_OAUTH_CLIENT_ID=""`
- `VITE_MICROSOFT_OAUTH_CLIENT_ID=""`
- URL par défaut du backend centralisée dans `src/config/backend.ts` (`BACKEND_URL`) et `src/config/services.ts`.

### Backend FastAPI (Salif) — privées serveur uniquement (`backend/.env.example`)
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (connexion `psycopg` de `database_731f6264.py`), `REDIS_URL`
- `JWT_SECRET_KEY`, `CORS_ORIGINS`, `FRONTEND_ORIGIN`
- `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL`, `TURN_URLS`, `TURN_SECRET`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
- `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_REDIRECT_URI`, `MAIL_TOKEN_ENCRYPTION_KEY`
- `OFFICE_PROVIDER="onlyoffice"`, `ONLYOFFICE_DOCUMENT_SERVER_URL`, `ONLYOFFICE_JWT_SECRET`, `ONLYOFFICE_CALLBACK_BASE_URL`
- `S3_ENDPOINT_URL`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`
