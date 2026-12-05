# Configuration API & Contrats attendus — SMARTOFFICE

## 1. Endpoints actuellement raccordés (socle FastAPI de Salif)

Le client REST centralisé (`src/services/api/apiClient.ts`) utilise l’URL unique définie dans `src/config/backend.ts` (`BACKEND_URL`) et consomme les 6 routes officielles suivantes :

- `GET /` — Métadonnées de disponibilité du service API.
- `GET /health` — État de santé général de l'application FastAPI.
- `GET /health/database` — État de connectivité à PostgreSQL.
- `POST /auth/register` — Création d'un compte utilisateur (`nom`, `prenom`, `email`, `mot_de_passe`).
- `POST /auth/login` — Authentification par e-mail et mot de passe, retour `access_token` JWT (`token_type: "bearer"`).
- `GET /auth/me` — Récupération du profil utilisateur authentifié via `Authorization: Bearer <token>`.

Voir `docs/BACKEND_CONNECTION.md` pour la configuration CORS et les schémas JSON détaillés.

## 2. Contrats API à implémenter sur FastAPI pour les modules complets

> Le frontend prépare les interfaces TypeScript et formulaires correspondants sans simuler de fausse réussite tant que le backend n'expose pas ces routes.

### Authentification & Accès complémentaires
- `POST /auth/logout` : Révocation côté serveur (si liste de révocation / refresh token).
- `POST /auth/password-recovery` : Demande de réinitialisation de mot de passe.
- `POST /auth/change-password` : Modification du mot de passe authentifié.
- Enrichissement de `GET /auth/me` : ajout de `role` et `organization_id` vérifiés côté serveur.

### Inscription multi-entreprises & Gouvernance
- `POST /organizations/register` :
  - Validation atomique côté serveur : unicité e-mail et organisation, génération serveur de `organization_id`, création du compte avec rôle `owner` attribué côté backend.
- `POST /invitations/verify` et `POST /invitations` :
  - Vérification et génération de codes d'invitation organisationnels.
- `POST /auth/register-employee` :
  - Création du compte rattaché à l'organisation du code validé (avec statut `pending_approval` si validation administrateur requise).

### Espaces métiers (scopés par `organization_id` vérifié côté serveur)

Chaque service frontend (`src/services/api/*Service.ts`) utilise `apiClient.ts` avec `Authorization: Bearer <token>` et exige un `organization_id` fourni par `/auth/me` :

- **SMART PEOPLE (`peopleService.ts`)** :
  - `GET /organizations/{org_id}/members`
  - `POST /organizations/{org_id}/members/{member_id}/approve`
  - `GET /organizations/{org_id}/invitations`, `POST /organizations/{org_id}/invitations`
- **SMART WORK (`workService.ts`)** :
  - `GET /organizations/{org_id}/projects`, `POST /organizations/{org_id}/projects`
  - `GET /organizations/{org_id}/tasks`, `POST /organizations/{org_id}/tasks`, `PATCH /organizations/{org_id}/tasks/{task_id}`
- **SMART FLOW (`flowService.ts`)** :
  - `GET /organizations/{org_id}/workflow-requests`, `POST /organizations/{org_id}/workflow-requests`
  - `POST /organizations/{org_id}/workflow-requests/{request_id}/decision`
- **SMART DRIVE (`driveService.ts`)** :
  - `GET /organizations/{org_id}/drive/folders`, `POST /organizations/{org_id}/drive/folders`, `GET /organizations/{org_id}/drive/documents`, `DELETE /organizations/{org_id}/drive/documents/{document_id}`
  - `POST /organizations/{org_id}/drive/upload-intent`, `POST /organizations/{org_id}/drive/documents/{document_id}/confirm`, `GET /organizations/{org_id}/drive/documents/{document_id}/download`
  - `POST /organizations/{org_id}/drive/documents/{document_id}/office-session` (ONLYOFFICE DocumentServer JWT — fournisseur principal retenu)
- **SMART CONNECT (`connectService.ts`)** :
  - `GET /organizations/{org_id}/connect/channels`
  - `GET /organizations/{org_id}/connect/channels/{channel_id}/messages`, `POST /organizations/{org_id}/connect/channels/{channel_id}/messages`
- **SMART INSIGHT (`insightService.ts`)** :
  - `GET /organizations/{org_id}/insights?period=7d|30d|90d`
  - `GET /organizations/{org_id}/activities`
- **SMART GUARD (`guardService.ts`)** :
  - `GET /organizations/{org_id}/guard/roles`, `PATCH /organizations/{org_id}/guard/members/{member_id}/role`
  - `GET /organizations/{org_id}/guard/audit-logs`
- **Notifications (`notificationService.ts`)** :
  - `GET /organizations/{org_id}/notifications`
  - `PATCH /organizations/{org_id}/notifications/{notification_id}/read`, `POST /organizations/{org_id}/notifications/read-all`
- **SMART AI (`aiService.ts`)** :
  - `GET /organizations/{org_id}/ai/status`, `POST /organizations/{org_id}/ai/assist`
