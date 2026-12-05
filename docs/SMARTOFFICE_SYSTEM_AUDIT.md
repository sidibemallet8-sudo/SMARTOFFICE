# Audit Technique Complet du Frontend — SMARTOFFICE

**Date de l’audit** : 2026-12-01  
**Périmètre analysé** : intégralité du code source réel (`src/`, `docs/backend-reference/`, `.env.example`, `netlify.toml`, `vite.config.ts`, `package.json`).  
**Règle d’audit** : aucune fonctionnalité non connectée au backend n’est déclarée fonctionnelle en production ; chaque écart constaté dans le code est signalé tel quel.

---

## 1. Grille de classification officielle utilisée

| Statut | Signification exacte |
| :--- | :--- |
| **`TERMINÉ ET FONCTIONNEL`** | Implémentation complète, vérifiée dans le code, autonome côté client ou branchée sur une route existante dans `docs/backend-reference/main_03fce0b6.py`. |
| **`FRONTEND TERMINÉ, BACKEND MANQUANT`** | Interface, validation, types et client service (`src/services/api/*`) prêts côté frontend ; route absente des 6 endpoints actuels du backend de Salif. |
| **`PARTIELLEMENT IMPLÉMENTÉ`** | Base existante mais action utilisateur, appel service, synchronisation, SDK externe ou gestion d’état incomplète côté frontend et/ou backend. |
| **`SIMULÉ / NON CONNECTÉ`** | Interface présente à l’écran mais comportement purement local, statique ou informatif sans persistance serveur (`INTERFACE PRÉSENTE — FONCTIONNEMENT NON VALIDÉ`). |
| **`CONFIGURATION EXTERNE NÉCESSAIRE`** | Dépend d’un serveur tiers ou fournisseur externe (PostgreSQL étendu, S3/MinIO, ONLYOFFICE, LiveKit SFU, OAuth Google/Microsoft, SMTP, Redis). |
| **`NON IMPLÉMENTÉ`** | Fonctionnalité attendue pour la mise en production mais absente côté frontend et backend. |

---

## 2. État exact du backend existant de Salif (`docs/backend-reference/`)

L’inspection directe de `docs/backend-reference/main_03fce0b6.py`, `auth_ee191036.py`, `database_731f6264.py`, `schemas_5261acc6.py` et `security_3dde954a.py` établit avec certitude les faits suivants :

1. **6 routes uniquement sont exposées aujourd’hui** :
   - `GET /` (`{"message": "Bienvenue sur SMARTOFFICE", "statut": "operationnel"}`)
   - `GET /health` (`{"status": "ok", "application": "SMARTOFFICE"}`)
   - `GET /health/database` (`{"status": "ok", "database": ..., "user": ...}` ou HTTP 503)
   - `POST /auth/register` (crée un ligne dans `smartoffice.utilisateurs` avec `nom`, `prenom`, `email`, `mot_de_passe_hash` Argon2id, retourne `id`, `nom`, `prenom`, `email`, `statut`)
   - `POST /auth/login` (retourne `{"access_token": "<jwt>", "token_type": "bearer"}`, JWT HS256 expirant à 30 min, payload `{"sub": "<uuid>", "exp": ...}`)
   - `GET /auth/me` (retourne uniquement `{id, nom, prenom, email, statut}`)
2. **Absences bloquantes dans le socle Python actuel** :
   - **Aucun `CORSMiddleware`** dans `main_03fce0b6.py` : tout appel depuis le navigateur (`http://localhost:3000` ou domaine déployé) sera **bloqué par la politique CORS du navigateur** tant que `CORSMiddleware` n’est pas ajouté.
   - `GET /auth/me` ne retourne **ni `role`**, **ni `organization_id`**, **ni `organization`**.
   - Aucun refresh token, aucune révocation `/auth/logout`, aucune réinitialisation de mot de passe, aucune table d’organisations, projets, tâches, fichiers, visioconférences ou mails.
   - L’ID utilisateur `smartoffice.utilisateurs.id` est un **UUID** (`UUID(contenu["sub"])` ligne 29 de `main_03fce0b6.py`).

---

## 3. Audit détaillé module par module

### 3.1 Configuration, Client API & Sécurité Transverse

| Composant / Fichier | Statut | État réel constaté dans le code |
| :--- | :--- | :--- |
| `src/config/backend.ts` | **`TERMINÉ ET FONCTIONNEL`** | Source unique `BACKEND_URL = "http://127.0.0.1:8000"`, `validateBackendUrl()`, timeout `8000 ms`. Aucune autre URL backend codée en dur dans `src/`. |
| `src/config/services.ts` & `.env.example` | **`TERMINÉ ET FONCTIONNEL`** | Ajoutés lors de ce dossier : centralisent `API_BASE_URL`, `STORAGE_API_URL`, `ONLYOFFICE_DOCUMENT_SERVER_URL`, `MEET_API_URL`, `MEET_WS_URL`, `NOTIFICATION_API_URL`, `NOTIFICATION_WS_URL` sans secrets. |
| `src/services/api/apiClient.ts` | **`TERMINÉ ET FONCTIONNEL`** | Gère `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `AbortController` timeout, JSON, parsing erreurs FastAPI (`detail`, tableaux Pydantic 422), injection `Authorization: Bearer`, détection `401` via `emitUnauthorized()`, journalisation sans secrets dans `liaBuffer.ts`. |
| `src/services/api/tokenStorage.ts` | **`TERMINÉ ET FONCTIONNEL`** | Stockage JWT dans `window.sessionStorage` (`smartoffice_access_token`) + registre callback `401`. Pas de mot de passe stocké en clair. Note : session perdue à la fermeture de l’onglet tant qu’un mécanisme refresh cookie `HttpOnly` ou reconnexion n’est pas ajouté. |
| `netlify.toml` (Headers sécurité) | **`PARTIELLEMENT IMPLÉMENTÉ`** | **Point d’attention critique** : ligne 16 `Permissions-Policy = "camera=(), microphone=(), geolocation=()"`. En production sur Netlify, cette politique **empêchera SMART MEET d’accéder à la caméra et au microphone** (`camera=(self), microphone=(self)` requis). |

---

### 3.2 Authentification, Mode Solo & Multi-Organisations

| Sous-fonctionnalité & Fichiers | Statut | Constat technique précis |
| :--- | :--- | :--- |
| Connexion standard (`LoginPage.tsx`, `authService.ts#login`) | **`FRONTEND TERMINÉ, BACKEND MANQUANT`** (partiel CORS) | Compatible 100% avec `POST /auth/login` + `GET /auth/me` de Salif, mais bloqué côté navigateur tant que CORS n’est pas activé sur FastAPI. |
| Inscription Solo (`RegisterAccountPage.tsx`, `authService.ts#registerAccount`) | **`FRONTEND TERMINÉ, BACKEND MANQUANT`** (partiel CORS) | Compatible 100% avec `POST /auth/register` (`nom`, `prenom`, `email`, `mot_de_passe` 12–128 car.) puis auto-login `/auth/login`. |
| Hydratation rôle & organisation (`AuthContext.tsx`) | **`PARTIELLEMENT IMPLÉMENTÉ`** | Prêt à lire `me.role` et `me.organization_id` dès que `GET /auth/me` les renverra. Si absents, bascule proprement en Mode Solo ou état « non configuré » sans attribuer de rôle admin arbitraire. |
| Création d’organisation (`RegisterOrganizationPage.tsx`, `authService.ts#registerOrganization`) | **`FRONTEND TERMINÉ, BACKEND MANQUANT`** | Formulaire multi-étapes complet. Appelle `POST /organizations/register` (`À DÉVELOPPER CÔTÉ BACKEND`). |
| Rejoindre une organisation (`JoinOrganizationPage.tsx`, `authService.ts#verifyInvitationCode`, `registerEmployeeWithInvitation`) | **`FRONTEND TERMINÉ, BACKEND MANQUANT`** | Formulaire complet. Appelle `POST /invitations/verify` et `POST /auth/register-employee` (`À DÉVELOPPER CÔTÉ BACKEND`). |
| Mot de passe oublié (`ForgotPasswordPage.tsx`) | **`SIMULÉ / NON CONNECTÉ`** | `INTERFACE PRÉSENTE — FONCTIONNEMENT NON VALIDÉ` : affiche uniquement un message indiquant que `/auth/password-recovery` doit être activé sur le serveur. Aucun appel réseau envoyé. |
| Changement de mot de passe (`SettingsPage.tsx`) | **`SIMULÉ / NON CONNECTÉ`** | `INTERFACE PRÉSENTE — FONCTIONNEMENT NON VALIDÉ` : validation locale 12–128 car. puis message informant de l’absence de `POST /auth/change-password`. |
| Déconnexion (`AuthContext.tsx#exitWorkspace`) | **`PARTIELLEMENT IMPLÉMENTÉ`** | Purge le JWT `sessionStorage` et réinitialise le state React, mais n’appelle pas `POST /auth/logout` côté serveur (pas de révocation JWT/refresh côté backend). |
| Mode Prévisualisation (`PreviewModeBanner.tsx`, `AuthContext.tsx#enterPreviewMode`) | **`TERMINÉ ET FONCTIONNEL`** | Strictement isolé en mémoire sans token JWT ni pollution IndexedDB utilisateur. |

---

### 3.3 Mode Solo, Stockage Local IndexedDB & Moteur de Synchronisation

| Sous-fonctionnalité & Fichiers | Statut | Constat technique précis |
| :--- | :--- | :--- |
| IndexedDB cloisonné (`src/services/local/indexedDbStore.ts`) | **`TERMINÉ ET FONCTIONNEL`** | Base `smartoffice_local_db_v1` avec 4 object stores (`workspaces`, `fileBlobs`, `syncOutbox`, `preferences`). Clés préfixées/indexées par `userId`. Purge ciblée par utilisateur opérationnelle (`SettingsPage`). |
| Tableau de bord Solo (`PersonalDashboard.tsx`) | **`TERMINÉ ET FONCTIONNEL`** *(en local & mise en file outbox)* | CRUD local complet pour notes, checklists, tableaux structurés, projets, tâches, événements calendrier et favoris. Toutes les mutations Solo authentifiées (y compris `toggleChecklistItem`, `addChecklistItem`, `addPersonalTableRow` et `toggleFavoriteTool`, corrigées lors de la phase d’harmonisation) alimentent désormais `syncOutbox` via `enqueueLocalSyncOperation()`. |
| Moteur de synchronisation (`src/services/local/syncEngine.ts`) | **`FRONTEND TERMINÉ, BACKEND MANQUANT`** | Appelle `POST /me/workspace/sync` avec `{ operations, conflictPolicy: "server_authoritative_with_conflict_copy" }` et attend `{ acceptedIds, conflicts?, serverTimestamp }`. Contrats documentaires et `AUDIT_ET_PLAN_EXECUTION.md` alignés sur ce format exact. La synchronisation descendante (`GET /me/workspace`) reste à appeler au démarrage dans `AuthContext.tsx` dès que la route existera côté serveur. |

---

### 3.4 SMART PEOPLE (`PeoplePage.tsx`, `peopleService.ts`)

| Sous-fonctionnalité | Statut | Constat technique précis |
| :--- | :--- | :--- |
| Annuaire, recherche locale, onglets Invitations & Adhésions | **`PARTIELLEMENT IMPLÉMENTÉ`** | `PeoplePage.tsx` lit `scopedData.members` et `scopedData.invitations` depuis `AuthContext`, mais **`AuthContext` ne charge pas encore `peopleService.listMembers()` ni `peopleService.listInvitations()`** au montage ! |
| Soumission formulaire invitation (`handleInviteSubmit`) | **`SIMULÉ / NON CONNECTÉ`** | `INTERFACE PRÉSENTE — FONCTIONNEMENT NON VALIDÉ` : valide l’email puis affiche un message texte statique au lieu d’appeler `peopleService.createInvitation()`. |
| Bouton d’approbation d’adhésion (`approveMember`) | **`FRONTEND TERMINÉ, BACKEND MANQUANT`** | Méthode présente dans `peopleService.ts`, mais aucun bouton d’action dans l’onglet `approvals` de `PeoplePage.tsx`. |

---

### 3.5 SMART WORK (`WorkPage.tsx`, `workService.ts`) & Tableaux de bord Organisation

| Sous-fonctionnalité | Statut | Constat technique précis |
| :--- | :--- | :--- |
| Projets & Tâches Mode Solo | **`TERMINÉ ET FONCTIONNEL`** *(en local IndexedDB)* | Création de projets, création de tâches et changement de statut fonctionnent localement et alimentent la file de sync. |
| Projets & Tâches Mode Organisation (`WorkPage.tsx`, `workService.ts`) | **`PARTIELLEMENT IMPLÉMENTÉ`** | `workService.ts` définit `listProjects`, `createProject`, `listTasks`, `createTask`, `updateTaskStatus`, mais `WorkPage.tsx` affiche encore une notice statique en mode Organisation au lieu d’appeler `workService`, et `AuthContext` ne hydrate pas les données depuis `workService`. |
| Dashboards `DirectorDashboard`, `ManagerDashboard`, `EmployeeDashboard` | **`PARTIELLEMENT IMPLÉMENTÉ`** | Lisent fidèlement `scopedData` sans fausses données, mais dépendent de l’hydratation backend de `scopedData` (actuellement vide tant que les routes API manquent). |

---

### 3.6 SMART FLOW (`FlowPage.tsx`, `flowService.ts`)

| Sous-fonctionnalité | Statut | Constat technique précis |
| :--- | :--- | :--- |
| Liste des demandes & onglets À valider / Mes demandes | **`PARTIELLEMENT IMPLÉMENTÉ`** | Interface prête, lit `scopedData.workflowRequests`. Aucun appel à `flowService.listRequests()`. |
| Création demande & Décision d’approbation | **`SIMULÉ / NON CONNECTÉ`** | `handleSubmitRequest` affiche une notice statique (`INTERFACE PRÉSENTE — FONCTIONNEMENT NON VALIDÉ`) ; pas de boutons Approuver/Refuser branchés sur `flowService.decideRequest()` dans l’UI. |

---

### 3.7 SMART DRIVE & Édition Bureautique (`DrivePage.tsx`, `driveService.ts`, `driveContracts.ts`)

| Sous-fonctionnalité | Statut | Constat technique précis |
| :--- | :--- | :--- |
| Upload multi-fichiers, drag & drop, dossiers, preview, téléchargement en Mode Solo | **`TERMINÉ ET FONCTIONNEL`** *(en local IndexedDB)* | Validation MIME/taille (**`25 Mo`** = `MAX_LOCAL_SOLO_FILE_BYTES`), stockage binaire réel dans IndexedDB (`fileBlobs`), prévisualisation image/PDF/texte/audio/vidéo, création de dossiers. |
| Upload signé & CRUD Organisation (`driveService.ts`) | **`PARTIELLEMENT IMPLÉMENTÉ`** | `driveService.ts` implémente `listFolders`, `listDocuments`, `requestUploadIntent`, `confirmUpload`, `getDownloadUrl`, `deleteDocument`, `createOfficeSession`, mais `DrivePage.tsx` ne les appelle pas encore en Mode Organisation (ni chargement depuis `driveService`, ni upload `PUT` vers S3/MinIO, ni `rename`/`move`/`deleteFolder`). |
| Édition collaborative ONLYOFFICE / Collabora (`activeTab === 'office'` dans `DrivePage.tsx`) | **`SIMULÉ / NON CONNECTÉ`** + **`CONFIGURATION EXTERNE NÉCESSAIRE`** | `INTERFACE PRÉSENTE — FONCTIONNEMENT NON VALIDÉ` : l’onglet Éditeur affiche uniquement l’état de configuration (`VITE_OFFICE_EDITOR_PROVIDER`) et des cartes descriptives. Le conteneur DOM `DocsAPI.DocEditor` et l’appel à `driveService.createOfficeSession()` ne sont **pas encore intégrés** dans `DrivePage.tsx`, et aucun serveur ONLYOFFICE DocumentServer n’est déployé. |

---

### 3.8 SMART CONNECT (`ConnectPage.tsx`, `connectService.ts`)

| Sous-fonctionnalité | Statut | Constat technique précis |
| :--- | :--- | :--- |
| Canaux internes & messages | **`PARTIELLEMENT IMPLÉMENTÉ`** | `connectService.ts` expose `listChannels`, `listMessages`, `postMessage`. `ConnectPage.tsx` n’affiche que la liste des canaux de `scopedData.channels` : aucune vue de conversation, aucun formulaire d’envoi de message, aucun WebSocket temps réel. |

---

### 3.9 SMART TOOLS, SMART MEET & SMART MAIL (`pages/tools/*`, `meetService.ts`, `mailService.ts`)

| Sous-fonctionnalité | Statut | Constat technique précis |
| :--- | :--- | :--- |
| Catalogue SMART TOOLS (`ToolsCatalogPage.tsx`) | **`TERMINÉ ET FONCTIONNEL`** | Navigation propre vers SMART MEET (`/tools/meet`) et SMART MAIL (`/tools/mail`). Descriptions alignées sur `config.ts` (`/me/meet/rooms`, `/me/mail/accounts`, `/me/mail/oauth/{provider}/start`, `VITE_MEET_WS_URL`). |
| Studio média local SMART MEET (`SmartMeetPage.tsx`) | **`TERMINÉ ET FONCTIONNEL`** *(aperçu matériel local)* | Caméra (`getUserMedia`), micro, mute/unmute, partage d’écran (`getDisplayMedia`), sélection participants, configuration politiques d’accès et modules. |
| Visioconférence multi-utilisateurs SFU (`SmartMeetPage.tsx`, `meetService.ts`) | **`PARTIELLEMENT IMPLÉMENTÉ`** + **`CONFIGURATION EXTERNE NÉCESSAIRE`** | Le chat de réunion (`chatMessages`) est **100% local en mémoire React**, la liste `accessRequests` démarre vide et n’appelle jamais `meetService.listAccessRequests()`, `requestJoinToken` n’est pas appelé, et aucun SDK SFU (`livekit-client`) n’est installé dans `package.json`. |
| Messagerie SMART MAIL (`SmartMailPage.tsx`, `mailService.ts`) | **`FRONTEND TERMINÉ, BACKEND MANQUANT`** + **`CONFIGURATION EXTERNE NÉCESSAIRE`** | Connecté à `mailService` (`listAccounts`, `startOAuth`, `listMessages`, `sendMessage`). Requiert le backend OAuth 2.0 + Google Cloud / Microsoft Entra ID. Manquent côté UI : déconnexion de compte, pièces jointes, réponse/transfert, rafraîchissement paginé. |

---

### 3.10 SMART INSIGHT, SMART AI, SMART GUARD, Notifications, LIA, i18n & PWA

| Module | Statut | Constat technique précis |
| :--- | :--- | :--- |
| **SMART INSIGHT** (`InsightPage.tsx`, `insightService.ts`) | **`PARTIELLEMENT IMPLÉMENTÉ`** | Contrôle d’accès (`canViewReports`) et sélecteur période `7d/30d/90d` présents, mais `InsightPage.tsx` affiche toujours l’`EmptyState` sans appeler `insightService.getSummary()`. |
| **SMART AI** (`AiPage.tsx`, `aiService.ts`) | **`SIMULÉ / NON CONNECTÉ`** | `INTERFACE PRÉSENTE — FONCTIONNEMENT NON VALIDÉ` : affiche 3 cartes descriptives « Bientôt disponible ». Aucun appel à `aiService` ni prompt interactif. |
| **SMART GUARD** (`GuardPage.tsx`, `guardService.ts`) | **`PARTIELLEMENT IMPLÉMENTÉ`** | Affiche les 7 rôles statiques (`ROLE_PERMISSIONS_MAP`) mais ne charge pas encore `guardService.listRoles()`, `listAuditLogs()` ni ne permet d’appeler `updateMemberRole()`. |
| **Notifications** (`NotificationContext.tsx`, `Header.tsx`, `notificationService.ts`) | **`PARTIELLEMENT IMPLÉMENTÉ`** | Popover header prêt. `NotificationContext` ne charge pas encore `notificationService.list()` et `markAsRead`/`markAllAsRead` ne modifient que l’état React local sans appeler l’API ni flux SSE/WebSocket. |
| **LIA Supervision** (`LiaPage.tsx`, `useBackendHealth.ts`) | **`TERMINÉ ET FONCTIONNEL`** | Sonde réellement `GET /`, `GET /health`, `GET /health/database`, affiche latence, erreurs, état PWA, et logs techniques sans secrets. |
| **i18n (7 langues + RTL Arabe)** (`src/i18n/*`) | **`TERMINÉ ET FONCTIONNEL`** | `fr`, `en`, `es`, `de`, `ru`, `ar` (`dir="rtl"`), `zh-CN` avec sélecteur au 1er lancement (`LanguageFirstRunModal`) et dans `SettingsPage`/`Header`. |
| **PWA & Splash Screen** (`vite.config.ts`, `LaunchSplashScreen.tsx`, `usePWAInstall.ts`) | **`TERMINÉ ET FONCTIONNEL`** | Manifest, Workbox, offline fallback, écran de démarrage 15 s style WhatsApp avec icônes détourées, installation multi-OS. |
| **Site vitrine public** (`PublicHomePage.tsx`) | **`TERMINÉ ET FONCTIONNEL`** | Vitrine éditoriale complète, aperçu interactif isolé, redirection vers `/login`. |

---

## 4. Points bloquants restants avant mise en production

1. **CORS absent de `main_03fce0b6.py`** : bloquera immédiatement toute connexion navigateur tant que `CORSMiddleware` (`CORS_ORIGINS`) n’est pas ajouté côté serveur.
2. **Routes métiers & enrichissement `/auth/me` manquants côté backend** : `role` et `organization_id` dans `/auth/me`, ainsi que toutes les routes `/me/workspace*`, `/organizations/{org_id}/*`, `/me/meet/*`, `/me/mail/*`.
3. **`Permissions-Policy` dans `netlify.toml`** : `camera=(), microphone=()` interdit WebRTC en production pour SMART MEET (`camera=(self), microphone=(self)` requis).
4. **Câblage final des pages UI une fois les routes serveur exposées** : appel `GET /me/workspace` et hydratation `scopedData` dans `AuthContext.tsx`, montage `DocsAPI.DocEditor` dans `DrivePage.tsx`, installation `livekit-client` dans `SmartMeetPage.tsx`, branchement effectif de `WorkPage`, `FlowPage`, `PeoplePage`, `ConnectPage`, `InsightPage`, `GuardPage`, `NotificationContext`, `ForgotPasswordPage`, `SettingsPage`.
5. **Infrastructure externe à provisionner** : MinIO/S3, ONLYOFFICE DocumentServer (`OFFICE_PROVIDER="onlyoffice"`), LiveKit SFU + Coturn, OAuth Google/Microsoft, Redis, SMTP.
