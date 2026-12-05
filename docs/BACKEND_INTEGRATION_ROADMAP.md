# Feuille de Route d’Intégration Backend — SMARTOFFICE (Phases 1 à 11)

Cette feuille de route ordonne les chantiers backend et les raccordements frontend par dépendances techniques. Aucun délai calendaire artificiel n’est promis : la charge est exprimée par niveau de complexité technique.

---

## PHASE 1 — Connexion & Sécurisation du socle existant
- **Objectif** : Rendre le backend actuel de Salif (`main.py`, `auth.py`) immédiatement connectable depuis le navigateur/PWA en local et HTTPS.
- **Fichiers backend concernés** : `main.py`, `auth.py`, `.env` backend, `netlify.toml` (frontend).
- **Endpoints** : `GET /`, `GET /health`, `GET /health/database`, `POST /auth/register`, `POST /auth/login`, `GET /auth/me` (existant + CORS).
- **Tables SQL** : `smartoffice.utilisateurs` (existante).
- **Variables d’environnement** : `CORS_ORIGINS`, `JWT_SECRET_KEY`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`.
- **Dépendances externes** : PostgreSQL déjà en place.
- **Tests de validation** : Sonde LIA (`GET /`, `/health`, `/health/database`), inscription Solo + login + reload `/auth/me` sans erreur CORS.
- **Critères de fin** : 0 erreur CORS depuis `http://localhost:3000` ; `Permissions-Policy` corrigé dans `netlify.toml`.
- **Complexité** : **Faible**.

## PHASE 2 — Authentification Complète, Rôles & Multi-Organisations
- **Objectif** : Activer les inscriptions d’organisations, adhésions par code d’invitation, enrichissement `/auth/me`, révocation de session et récupération de mot de passe.
- **Fichiers backend** : `routers/auth.py`, `routers/organizations.py`, `routers/invitations.py`, `dependencies/rbac.py`.
- **Endpoints** : `GET /auth/me` (enrichi `role`, `organization_id`, `organization`), `POST /auth/logout`, `POST /auth/refresh`, `POST /auth/password-recovery`, `POST /auth/change-password`, `POST /organizations/register`, `POST /invitations/verify`, `POST /auth/register-employee`.
- **Tables SQL** : `001_core_users_orgs_rbac.sql` (`roles`, `permissions`, `role_permissions`, `organizations`, `organization_members`, `invitations`, `user_sessions`, `password_reset_tokens`).
- **Variables d’environnement** : `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `REDIS_URL`.
- **Dépendances externes** : Serveur SMTP transactionnel, Redis (rate-limiting + révocation).
- **Tests de validation** : Création org (`owner` côté serveur), vérification code, inscription employé (`pending_approval`), isolation tenant 403.
- **Critères de fin** : Tous les flux `/register/*`, `/login`, `/forgot-password` fonctionnent de bout en bout.
- **Complexité** : **Élevée**.

## PHASE 3 — SMART PEOPLE & SMART GUARD
- **Objectif** : Gérer annuaire, approbation des membres, codes d’invitation, matrice des 7 rôles et journal d’audit.
- **Fichiers backend** : `routers/people.py`, `routers/guard.py`, `services/audit_service.py`.
- **Endpoints** : `GET/POST /organizations/{org_id}/members*`, `GET/POST .../invitations`, `GET .../guard/roles`, `PATCH .../guard/members/{id}/role`, `GET .../guard/audit-logs`.
- **Tables SQL** : Tables de Phase 2 + `audit_logs` (`003_*.sql`).
- **Variables d’environnement** : Aucune nouvelle.
- **Dépendances externes** : Aucune.
- **Tests de validation** : Création invitation, approbation employé, blocage élévation de privilèges (`employee` -> `403` sur `/guard/*`).
- **Critères de fin** : `PeoplePage.tsx` et `GuardPage.tsx` hydratés depuis l’API réelle.
- **Complexité** : **Moyenne**.

## PHASE 4 — SMART WORK & SMART FLOW
- **Objectif** : Activer projets, tâches et circuits d’approbation internes scopés par organisation.
- **Fichiers backend** : `routers/work.py`, `routers/flow.py`.
- **Endpoints** : `GET/POST .../projects`, `GET/POST/PATCH .../tasks*`, `GET/POST .../workflow-requests`, `POST .../workflow-requests/{id}/decision`.
- **Tables SQL** : `projects`, `tasks`, `workflow_requests` (`003_*.sql`).
- **Variables d’environnement** : Aucune.
- **Dépendances externes** : Aucune.
- **Tests de validation** : Création projet, assignation tâche, soumission demande, approbation par manager/directeur.
- **Critères de fin** : `WorkPage.tsx`, `FlowPage.tsx` et `Director/Manager/EmployeeDashboard` alimentés par PostgreSQL.
- **Complexité** : **Moyenne**.

## PHASE 5 — SMART CONNECT & SMART INSIGHT
- **Objectif** : Activer les canaux de discussion internes et les agrégats statistiques autorisés.
- **Fichiers backend** : `routers/connect.py`, `routers/insight.py`.
- **Endpoints** : `GET .../connect/channels`, `GET/POST .../connect/channels/{id}/messages`, `GET .../insights?period=`, `GET .../activities`.
- **Tables SQL** : `channels`, `channel_messages`, `audit_logs` (`003_*.sql`).
- **Variables d’environnement** : Aucune (Redis Pub/Sub si temps réel sur CONNECT).
- **Dépendances externes** : Aucune (ou WebSocket via Phase 10).
- **Tests de validation** : Publication message dans canal org, blocage accès `INSIGHT` pour rôle `employee`.
- **Critères de fin** : `ConnectPage.tsx` et `InsightPage.tsx` connectés.
- **Complexité** : **Moyenne**.

## PHASE 6 — Mode Solo Cloud & Synchronisation Hors Ligne
- **Objectif** : Synchroniser l’outbox IndexedDB (`syncEngine.ts`) et restaurer l’espace Solo multi-appareils.
- **Fichiers backend** : `routers/solo_workspace.py`, `services/sync_service.py`.
- **Endpoints** : `GET /me/workspace`, `POST /me/workspace/sync` (requête `{ operations, conflictPolicy }`, réponse `{ acceptedIds, conflicts, serverTimestamp }`).
- **Tables SQL** : `002_personal_solo_and_sync.sql` (`notes`, `checklists`, `personal_tables`, `calendar_events`, `user_preferences`, `sync_operations`).
- **Variables d’environnement** : Aucune.
- **Dépendances externes** : Aucune.
- **Tests de validation** : Création/modification offline (y compris checklists, tableaux structurés, favoris) -> reconnexion -> purge `syncOutbox` -> relecture sur un autre navigateur via `GET /me/workspace`.
- **Critères de fin** : Zéro perte de données offline -> online, idempotence vérifiée.
- **Complexité** : **Moyenne à Élevée**.

## PHASE 7 — SMART DRIVE Stockage Objet (S3 / MinIO)
- **Objectif** : Permettre l’upload, le classement et le téléchargement sécurisé de fichiers jusqu’à **25 Mo** (limite actuelle validée dans `driveService.ts`) sans transiter par le disque FastAPI.
- **Fichiers backend** : `routers/drive.py`, `services/s3_service.py`.
- **Endpoints** : `GET/POST .../drive/folders`, `GET/DELETE .../drive/documents*`, `POST .../upload-intent`, `POST .../confirm`, `GET .../download` (+ équivalents `/me/drive/*`).
- **Tables SQL** : `004_smart_drive_and_onlyoffice.sql` (`folders`, `files`, `document_versions`, `file_permissions`).
- **Variables d’environnement** : `S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`.
- **Dépendances externes** : MinIO ou S3 compatible + CORS bucket configuré.
- **Tests de validation** : Upload fichier réel -> `PUT` S3 -> `confirm` -> `download` sur autre poste -> rejet MIME interdit / >25 Mo.
- **Critères de fin** : `DrivePage.tsx` opérationnel en Mode Solo et Mode Organisation.
- **Complexité** : **Élevée**.

## PHASE 8 — SMART DRIVE Édition Bureautique (ONLYOFFICE DocumentServer)
- **Objectif** : Ouvrir, éditer et versionner en ligne `.docx`, `.xlsx`, `.pptx` depuis `DrivePage.tsx`.
- **Fichiers backend** : `services/onlyoffice_service.py`, `routers/drive_office.py`.
- **Endpoints** : `POST .../drive/documents/{doc_id}/office-session`, `POST /api/drive/onlyoffice/callback`.
- **Tables SQL** : `files`, `document_versions` (`004_*.sql`).
- **Variables d’environnement** : `ONLYOFFICE_DOCUMENT_SERVER_URL`, `ONLYOFFICE_JWT_SECRET` (backend) + `VITE_ONLYOFFICE_DOCUMENT_SERVER_URL`, `VITE_OFFICE_EDITOR_PROVIDER="onlyoffice"` (frontend).
- **Dépendances externes** : Conteneur Docker `onlyoffice/documentserver` HTTPS.
- **Tests de validation** : Édition `.docx` -> callback `status=2|6` -> création version `v+1` sur S3.
- **Critères de fin** : `DocsAPI.DocEditor` monté dans `DrivePage.tsx` et sauvegarde vérifiée.
- **Complexité** : **Élevée**.

## PHASE 9 — SMART MEET Visioconférence (LiveKit SFU + Coturn)
- **Objectif** : Connecter les salles multi-participants temps réel avec contrôle d’accès par rôle.
- **Fichiers backend** : `routers/meet.py`, `services/livekit_service.py`.
- **Endpoints** : `GET/POST /me/meet/rooms`, `GET/POST /organizations/{org_id}/meet/rooms`, `POST .../token`, `GET/POST .../access-requests*`.
- **Tables SQL** : `meetings`, `meeting_participants`, `meeting_invitations`, `meeting_access_requests` (`005_*.sql`).
- **Variables d’environnement** : `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `TURN_URLS`, `TURN_SECRET` + `VITE_MEET_SFU_PROVIDER="livekit"`, `VITE_MEET_WS_URL`.
- **Dépendances externes** : Serveur LiveKit SFU + Coturn TURN/STUN + paquet npm `livekit-client` côté frontend.
- **Tests de validation** : Salle 2+ navigateurs sur réseaux différents, validation d’entrée par l’hôte, partage d’écran et chat DataChannel.
- **Critères de fin** : Audio/vidéo/partage d’écran multi-utilisateurs stables.
- **Complexité** : **Élevée**.

## PHASE 10 — SMART MAIL OAuth 2.0 (Gmail & Outlook) & Notifications Temps Réel
- **Objectif** : Connecter les boîtes mail professionnelles et pousser les notifications en temps réel.
- **Fichiers backend** : `routers/mail.py`, `services/oauth_mail_service.py`, `routers/notifications.py`.
- **Endpoints** : `/me/mail/accounts`, `/me/mail/oauth/{provider}/start`, `/me/mail/oauth/{provider}/callback`, `/me/mail/.../messages`, `/me/mail/.../send`, `/organizations/{org_id}/notifications*`, `/me/notifications/stream`.
- **Tables SQL** : `connected_accounts` (`005_*.sql`), `notifications` (`003_*.sql`).
- **Variables d’environnement** : `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MAIL_TOKEN_ENCRYPTION_KEY`, `VAPID_*`.
- **Dépendances externes** : Google Cloud Console, Microsoft Entra ID, Redis Pub/Sub.
- **Tests de validation** : Flow OAuth complet Gmail & Outlook, chiffrement tokens vérifié en base, lecture/envoi mail, notification SSE instantanée.
- **Critères de fin** : `SmartMailPage.tsx` et `NotificationContext.tsx` 100% temps réel.
- **Complexité** : **Élevée**.

## PHASE 11 — SMART AI & Industrialisation Production
- **Objectif** : Activer l’assistant contextuel respectueux des permissions RBAC, monitoring et durcissement final.
- **Fichiers backend** : `routers/ai.py`, `services/ai_gateway.py`.
- **Endpoints** : `GET .../ai/status`, `POST .../ai/assist`.
- **Tables SQL** : Réutilisation `audit_logs` + indexation/permissions documentaires existantes.
- **Variables d’environnement** : Clé LLM côté serveur uniquement (`AI_PROVIDER_API_KEY`).
- **Dépendances externes** : Fournisseur LLM API, Reverse Proxy TLS, sauvegardes PostgreSQL/MinIO, monitoring (Sentry/Prometheus).
- **Tests de validation** : Vérification stricte qu’un employé ne peut pas faire résumer par l’IA un document auquel il n’a pas accès ; exécution complète des 15 tests E2E de `SMARTOFFICE_HANDOVER.md`.
- **Critères de fin** : Tous les tests de sécurité et d’intégration passés.
- **Complexité** : **Moyenne à Élevée**.
