# Contrats API Frontend ↔ Backend — Mapping Exact 1-pour-1

Ce document relie **exactement** chaque service et appel du frontend (`src/services/api/*`, `src/services/local/syncEngine.ts`, `src/pages/*`) à la route FastAPI attendue.

---

## 1. Harmonisation des contrats vérifiée (Code Source ↔ Documentation)

Les anciens écarts identifiés entre le code TypeScript (`src/services/api/config.ts`, `syncEngine.ts`, `meetService.ts`, `driveService.ts`, `mailService.ts`) et les documents historiques (`docs/AUDIT_ET_PLAN_EXECUTION.md`, `ToolsCatalogPage.tsx`) ont été **entièrement résolus**. Le tableau ci-dessous récapitule le contrat unique retenu pour le backend de Salif :

| Point | Contrat réel exécuté par le Frontend | Décision officielle pour le backend |
| :--- | :--- | :--- |
| **1. Sync Solo** (`syncEngine.ts:111-125`) | Req `{ operations: OutboxSyncOperation[], conflictPolicy: "server_authoritative_with_conflict_copy" }` -> Res `{ acceptedIds: string[], conflicts?: Array<{ operationId, reason, serverUpdatedAt }>, serverTimestamp: string }` | **Implémenter ce contrat exact** (`upsert` \| `delete` et 9 `entityType`) |
| **2. Drive download & upload** (`config.ts:91-95`, `driveService.ts`) | `POST .../upload-intent` `{ fileName, mimeType, sizeBytes, folderId?, accessScope }` · `GET .../download` -> `{ downloadUrl, fileName, expiresAt }` | **Implémenter `.../download` et `fileName`/`accessScope`** (limite client `25 Mo`) |
| **3. Meet join token** (`config.ts:104`, `meetService.ts:19-25`) | `POST /organizations/{org_id}/meet/rooms/{room_id}/token` -> `{ provider, signalingUrl, roomName, participantToken, expiresAt }` | **Implémenter `.../token` avec ces clés JSON exactes** |
| **4. Meet access decision** (`config.ts:112`, `meetService.ts:122`) | `POST /organizations/{org_id}/meet/rooms/{room_id}/access-requests/{request_id}` avec `{ "decision": "approved" \| "rejected" }` | **Implémenter `.../access-requests/{request_id}` avec `"approved" \| "rejected"`** |
| **5. Solo Meet & Mail routes** (`config.ts:67,114-122`) | `/me/meet/rooms`, `/me/mail/accounts`, `/me/mail/oauth/{provider}/start`, `/me/mail/accounts/{id}/messages`, `/me/mail/accounts/{id}/send` | **Implémenter `/me/meet/rooms` et `/me/mail/*`** conformément à `config.ts` |

---

## 2. Table de correspondance complète Service Frontend → Endpoint Backend

### 2.1 Santé & Socle (`healthService.ts`, `authService.ts`, `PREPARED_FASTAPI_ENDPOINTS`)

| Service & Méthode Frontend | Endpoint & Méthode HTTP | Auth | Statut Backend Salif | Notes contrat JSON |
| :--- | :--- | :--- | :--- | :--- |
| `healthService.checkRoot()` | `GET /` | Public | **Déjà présent** | `{ message, statut }` |
| `healthService.checkHealth()` | `GET /health` | Public | **Déjà présent** | `{ status, application }` |
| `healthService.checkDatabaseHealth()` | `GET /health/database` | Public | **Déjà présent** | `{ status, database, user }` |
| `authService.registerAccount()` | `POST /auth/register` | Public | **Déjà présent** | Req `{ nom, prenom, email, mot_de_passe }` -> `201 { id, nom, prenom, email, statut }` |
| `authService.login()` | `POST /auth/login` | Public | **Déjà présent** | Req `{ email, mot_de_passe }` -> `200 { access_token, token_type }` |
| `authService.getMe()` | `GET /auth/me` | Bearer | **À modifier** | Doit ajouter `role?`, `organization_id?`, `organization?` |
| `authService.logout()` *(prévu)* | `POST /auth/logout` | Bearer | `À DÉVELOPPER CÔTÉ BACKEND` | Révocation session / refresh |
| `authService.registerOrganization()` | `POST /organizations/register` | Public | `À DÉVELOPPER CÔTÉ BACKEND` | Req `OrganizationRegistrationPayload` -> `201 { access_token, user, organization }` |
| `authService.verifyInvitationCode()` | `POST /invitations/verify` | Public | `À DÉVELOPPER CÔTÉ BACKEND` | Req `{ code }` -> `{ valid, organizationId?, organizationName?, targetRole?, requiresApproval? }` |
| `authService.registerEmployeeWithInvitation()` | `POST /auth/register-employee` | Public | `À DÉVELOPPER CÔTÉ BACKEND` | Req `EmployeeInvitationPayload` -> `201 AuthSessionPayload` |
| *(À connecter dans `ForgotPasswordPage.tsx`)* | `POST /auth/password-recovery` | Public | `À DÉVELOPPER CÔTÉ BACKEND` | Req `{ email }` -> `202` générique anti-énumération |
| *(À connecter dans `SettingsPage.tsx`)* | `POST /auth/change-password` | Bearer | `À DÉVELOPPER CÔTÉ BACKEND` | Req `{ current_password, new_password }` |

### 2.2 Mode Solo & Synchronisation (`syncEngine.ts`, `config.ts#solo`)

| Service Frontend | Endpoint & Méthode HTTP | Statut Backend | Contrat exact attendu |
| :--- | :--- | :--- | :--- |
| *(Hydratation Solo prévue)* | `GET /me/workspace` | `À DÉVELOPPER CÔTÉ BACKEND` | Retourne snapshot complet `{ workspaceKey, userId, projects, tasks, folders, documents, events, notes, checklists, tables, preferences, updatedAt, lastSyncedAt }` |
| `syncEngine.runIncrementalSyncCycle()` | `POST /me/workspace/sync` | `À DÉVELOPPER CÔTÉ BACKEND` | Req `{ operations: [{ id, userId, workspaceKey, entityType: "project\|task\|note\|checklist\|table\|event\|folder\|document\|preferences", entityId, action: "upsert\|delete", payload, updatedAt, attempts, lastError? }], conflictPolicy: "server_authoritative_with_conflict_copy" }` -> Res `{ acceptedIds: string[], conflicts?: [{ operationId, reason, serverUpdatedAt }], serverTimestamp: string }` |
| *(Solo Drive prévu)* | `GET/POST /me/drive/folders`, `GET /me/drive/documents`, `POST /me/drive/upload-intent` | `À DÉVELOPPER CÔTÉ BACKEND` | Mêmes DTOs que `driveService.ts` scopés `user_id` |

### 2.3 SMART PEOPLE, WORK, FLOW, CONNECT, INSIGHT, GUARD, AI, NOTIFICATIONS

| Service Frontend (`src/services/api/`) | Méthodes TypeScript | Endpoints exacts (`config.ts`) | Statut Backend |
| :--- | :--- | :--- | :--- |
| `peopleService.ts` | `listMembers(orgId)` | `GET /organizations/{org_id}/members` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `peopleService.ts` | `approveMember(orgId, memberId)` | `POST /organizations/{org_id}/members/{member_id}/approve` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `peopleService.ts` | `listInvitations(orgId)` / `createInvitation(orgId, payload)` | `GET / POST /organizations/{org_id}/invitations` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `workService.ts` | `listProjects(orgId)` / `createProject(orgId, payload)` | `GET / POST /organizations/{org_id}/projects` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `workService.ts` | `listTasks(orgId)` / `createTask(orgId, payload)` | `GET / POST /organizations/{org_id}/tasks` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `workService.ts` | `updateTaskStatus(orgId, taskId, status)` | `PATCH /organizations/{org_id}/tasks/{task_id}` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `flowService.ts` | `listRequests(orgId)` / `createRequest(orgId, payload)` | `GET / POST /organizations/{org_id}/workflow-requests` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `flowService.ts` | `decideRequest(orgId, reqId, decision)` | `POST /organizations/{org_id}/workflow-requests/{request_id}/decision` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `connectService.ts` | `listChannels(orgId)` | `GET /organizations/{org_id}/connect/channels` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `connectService.ts` | `listMessages(orgId, chId)` / `postMessage(orgId, chId, body)` | `GET / POST /organizations/{org_id}/connect/channels/{channel_id}/messages` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `insightService.ts` | `getSummary(orgId, period)` | `GET /organizations/{org_id}/insights?period=7d\|30d\|90d` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `insightService.ts` | `listActivities(orgId)` | `GET /organizations/{org_id}/activities` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `guardService.ts` | `listRoles(orgId)` | `GET /organizations/{org_id}/guard/roles` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `guardService.ts` | `updateMemberRole(orgId, mId, role)` | `PATCH /organizations/{org_id}/guard/members/{member_id}/role` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `guardService.ts` | `listAuditLogs(orgId)` | `GET /organizations/{org_id}/guard/audit-logs` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `notificationService.ts` | `list(orgId)` | `GET /organizations/{org_id}/notifications` *(+ `/me/notifications` en Solo)* | `À DÉVELOPPER CÔTÉ BACKEND` |
| `notificationService.ts` | `markAsRead(orgId, id)` / `markAllAsRead(orgId)` | `PATCH .../notifications/{id}/read`, `POST .../notifications/read-all` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `aiService.ts` | `getStatus(orgId)` / `askAssistant(orgId, payload)` | `GET /organizations/{org_id}/ai/status`, `POST .../ai/assist` | `À DÉVELOPPER CÔTÉ BACKEND` |

### 2.4 SMART DRIVE, ONLYOFFICE, SMART MEET & SMART MAIL

| Service Frontend | Méthodes TypeScript | Endpoints exacts (`config.ts`) | Statut Backend / Externe |
| :--- | :--- | :--- | :--- |
| `driveService.ts` | `listFolders`, `createFolder` | `GET / POST /organizations/{org_id}/drive/folders` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `driveService.ts` | `listDocuments`, `deleteDocument` | `GET .../drive/documents`, `DELETE .../drive/documents/{doc_id}` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `driveService.ts` | `requestUploadIntent`, `confirmUpload`, `getDownloadUrl` | `POST .../upload-intent`, `POST .../confirm`, `GET .../download` | `À DÉVELOPPER CÔTÉ BACKEND` + S3/MinIO |
| `driveService.ts` | `createOfficeSession(orgId, docId, mode)` | `POST /organizations/{org_id}/drive/documents/{doc_id}/office-session` | `À DÉVELOPPER CÔTÉ BACKEND` + ONLYOFFICE |
| *(Serveur -> Serveur ONLYOFFICE)* | *(Webhook ONLYOFFICE)* | `POST /api/drive/onlyoffice/callback` | `À DÉVELOPPER CÔTÉ BACKEND` (JWT ONLYOFFICE) |
| `meetService.ts` | `listRooms`, `createRoom` (Solo) | `GET / POST /me/meet/rooms` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `meetService.ts` | `listRooms`, `createRoom` (Org) | `GET / POST /organizations/{org_id}/meet/rooms` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `meetService.ts` | `requestJoinToken` | `POST /organizations/{org_id}/meet/rooms/{room_id}/token` *(+ `/me/meet/rooms/{id}/token`)* | `À DÉVELOPPER CÔTÉ BACKEND` + LiveKit |
| `meetService.ts` | `listAccessRequests`, `decideAccessRequest` | `GET / POST .../meet/rooms/{room_id}/access-requests/{request_id?}` | `À DÉVELOPPER CÔTÉ BACKEND` |
| `mailService.ts` | `listAccounts`, `startOAuth`, `listMessages`, `sendMessage` | `GET /me/mail/accounts`, `POST /me/mail/oauth/{provider}/start`, `GET .../messages?folder=`, `POST .../send` | `À DÉVELOPPER CÔTÉ BACKEND` + Google/Microsoft OAuth |
| *(Callback OAuth Mail)* | *(Redirect serveur)* | `GET /me/mail/oauth/{provider}/callback` | `À DÉVELOPPER CÔTÉ BACKEND` |

---

## 3. Règles de câblage restantes côté Frontend (lorsque le backend exposera ces routes)

1. **`AuthContext.tsx`** :
   - *(Corrigé)* `addChecklistItem`, `toggleChecklistItem`, `addPersonalTableRow` et `toggleFavoriteTool` appellent désormais `enqueueLocalSyncOperation()` en session authentifiée.
   - *(Restant à raccorder dès disponibilité backend)* Ajouter l’appel initial `GET /me/workspace` en Mode Solo, et l’hydratation de `scopedData` via `peopleService`, `workService`, `flowService`, `connectService`, `driveService` en Mode Organisation.
2. **`NotificationContext.tsx`** : relier `markAsRead`, `markAllAsRead` à `notificationService` et ouvrir le flux SSE/WebSocket.
3. **`DrivePage.tsx`** : appeler `driveService` en Mode Organisation, exécuter le `PUT` vers l’URL présignée S3, et monter `DocsAPI.DocEditor` avec le payload de `createOfficeSession()`.
4. **`SmartMeetPage.tsx`** : installer `livekit-client`, appeler `meetService.requestJoinToken()`, `listAccessRequests()`, et remplacer le chat local React par le DataChannel LiveKit.
5. **`WorkPage.tsx`, `FlowPage.tsx`, `PeoplePage.tsx`, `ConnectPage.tsx`, `InsightPage.tsx`, `GuardPage.tsx`, `ForgotPasswordPage.tsx`, `SettingsPage.tsx`** : remplacer les notices statiques restantes par les appels effectifs aux services API déjà créés.
