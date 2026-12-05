# Dossier de Passation Exécutif & Plan de Tests — SMARTOFFICE

**Destinataires** : Responsable Backend (**Salif**), Direction Technique / Chef de Projet.  
**Objectif** : Fournir une synthèse opérationnelle immédiate, la liste exacte des actions côté backend, et la matrice complète des tests d’intégration frontend ↔ backend.

---

## 1. Synthèse exécutive de l’existant

### Ce qui fonctionne déjà côté Frontend (vérifié dans le code)
- **Architecture & Configuration** : `src/config/backend.ts` (adresse unique `http://127.0.0.1:8000`) et `src/config/services.ts` (centralisation des services), client REST complet `apiClient.ts`, gestion token `sessionStorage`, i18n complet en **7 langues** (`fr`, `en`, `es`, `de`, `ru`, `ar` RTL, `zh-CN`), PWA installable + Splash Screen 15 s, site vitrine public, console technique `LIA`.
- **Mode Solo hors ligne (IndexedDB)** : Notes, checklists, tableaux structurés, projets, tâches, calendrier, préférences favoris et **SMART DRIVE Solo** (import multi-fichiers, drag & drop, dossiers, prévisualisation, téléchargement jusqu’à **25 Mo**) fonctionnent localement et alimentent systématiquement la file `syncOutbox` en session authentifiée.
- **Contrats TypeScript & Services API prêts** : `authService`, `healthService`, `peopleService`, `workService`, `flowService`, `driveService`, `meetService`, `mailService`, `connectService`, `insightService`, `guardService`, `notificationService`, `aiService`, `syncEngine`.

### Ce qui existe déjà côté Backend Salif (`docs/backend-reference/`)
- FastAPI v1.0.0 + PostgreSQL (`smartoffice.utilisateurs` avec ID `UUID`) + Argon2id + JWT `HS256` (30 min).
- **6 routes opérationnelles** : `GET /`, `GET /health`, `GET /health/database`, `POST /auth/register`, `POST /auth/login`, `GET /auth/me`.

### Ce qui bloque aujourd’hui la mise en production complète
1. **CORS absent** dans `main_03fce0b6.py` (bloque tout appel navigateur).
2. **`GET /auth/me`** ne renvoie pas encore `role` ni `organization_id`.
3. **Toutes les routes métiers** (organisations, invitations, Solo sync `/me/workspace/sync`, SMART PEOPLE/WORK/FLOW/DRIVE/CONNECT/MEET/MAIL/INSIGHT/GUARD/AI/Notifications) sont **`À DÉVELOPPER CÔTÉ BACKEND`**.
4. **Services externes non déployés/configurés** : MinIO/S3, ONLYOFFICE DocumentServer, LiveKit SFU + Coturn, OAuth Google & Microsoft, Redis, SMTP.
5. **Ajustement frontend requis sur `netlify.toml`** : autoriser `camera=(self), microphone=(self)` pour SMART MEET.

---

## 2. Ordre de lecture conseillé pour le développeur backend

1. `docs/SMARTOFFICE_SYSTEM_AUDIT.md` — État exact et sans complaisance de chaque module.
2. `docs/SERVER_ENDPOINTS.md` — Ports, domaines, localhost vs LAN vs HTTPS prod.
3. `docs/SMARTOFFICE_ARCHITECTURE.md` & `docs/diagrams/*.mmd` — Flux multi-serveurs et séparation public/privé.
4. `docs/FRONTEND_BACKEND_API_CONTRACTS.md` — Mapping exact 1-pour-1 harmonisé (Code Source ↔ Docs ↔ SQL).
5. `docs/BACKEND_IMPLEMENTATION_SPEC.md` — Spécification détaillée des endpoints, RBAC et sécurité.
6. `docs/BACKEND_DATABASE_SCHEMA.md` & `docs/migrations/*.sql` — Modèle PostgreSQL complet (25+ tables).
7. `docs/EXTERNAL_SERVICES_SETUP.md` — Procédures MinIO/S3, ONLYOFFICE, LiveKit, OAuth Mail, Notifications.
8. `docs/BACKEND_INTEGRATION_ROADMAP.md` — Plan par phases (Phases 1 à 11).

---

## 3. Plan de Tests d’Intégration & Recette (15 Scénarios Obligatoires)

> **Distinction honnête** :
> - **Tests déjà exécutés sur le frontend seul** : compilation TypeScript (`npm run lint`), build Vite PWA (`npm run build`), vérification statique des imports/contrats.
> - **Tests backend / E2E ci-dessous** : **NON EXÉCUTÉS À CE JOUR** (à exécuter dès que Salif exposera chaque phase du backend).

| # | Scénario de test | Prérequis phase | Résultat attendu vérifiable | Statut actuel |
| :- | :--- | :--- | :--- | :--- |
| **T01** | **Santé API & CORS (`LIA`)** | Phase 1 | `GET /`, `/health`, `/health/database` répondent HTTP 200 avec en-têtes CORS valides ; latence affichée dans `/lia`. | **À exécuter après CORS** |
| **T02** | **Inscription Solo -> Login -> `/auth/me`** | Phase 1 | `POST /auth/register` (201) -> `POST /auth/login` (200 JWT) -> `GET /auth/me` (200) -> redirection `/` en Mode Solo. | **À exécuter après CORS** |
| **T03** | **Inscription Organisation atomique** | Phase 2 | `POST /organizations/register` crée org + compte avec rôle serveur `owner` ; tentative avec email existant -> `409`. | **À exécuter (Backend manquant)** |
| **T04** | **Adhésion par code d’invitation** | Phase 2–3 | `POST /invitations/verify` valide -> `POST /auth/register-employee` -> membre `pending_approval` -> approbation admin -> accès actif. | **À exécuter (Backend manquant)** |
| **T05** | **Cloisonnement Multi-Tenant & RBAC** | Phase 2–3 | Un membre d’Org A appelant `/organizations/{orgB}/...` reçoit `403` ; un `employee` appelant `/guard/*` ou `/insights` reçoit `403`. | **À exécuter (Backend manquant)** |
| **T06** | **Déconnexion & Expiration JWT (401)** | Phase 2 | `POST /auth/logout` révoque la session ; un appel avec JWT expiré retourne `401`, déclenche `emitUnauthorized()` et redirige vers `/login`. | **À exécuter (Backend manquant)** |
| **T07** | **Réinitialisation & Changement mot de passe** | Phase 2 | `POST /auth/password-recovery` retourne `202` générique ; `POST /auth/change-password` vérifie l’ancien mot de passe Argon2id et hache le nouveau. | **À exécuter (Backend manquant)** |
| **T08** | **Mode Solo Offline -> Online (`syncEngine`)** | Phase 6 | Création note/projet/tâche hors ligne -> stockage IndexedDB `syncOutbox` -> reconnexion -> `POST /me/workspace/sync` retourne `acceptedIds` -> file vidée et restauration via `GET /me/workspace`. | **À exécuter (Backend manquant)** |
| **T09** | **SMART WORK & SMART FLOW E2E** | Phase 4 | Création projet/tâche org -> soumission demande congé -> validation par `manager`/`director` -> notification au demandeur. | **À exécuter (Backend manquant)** |
| **T10** | **SMART DRIVE Upload S3 & Download** | Phase 7 | `upload-intent` -> `PUT` direct MinIO/S3 -> `confirm` -> fichier visible sur un 2e navigateur -> téléchargement via URL présignée ; MIME invalide ou >25 Mo rejeté (`422`). | **À exécuter (Backend + S3)** |
| **T11** | **SMART DRIVE Édition ONLYOFFICE** | Phase 8 | `office-session` charge `DocsAPI.DocEditor` sur un `.docx` -> modification -> callback `status=2|6` -> création version `v2` sur S3/PostgreSQL. | **À exécuter (Backend + ONLYOFFICE)** |
| **T12** | **SMART MEET Multi-Utilisateurs LiveKit** | Phase 9 | Hôte crée salle -> invité demande accès -> hôte approuve -> `token` LiveKit délivré -> audio/vidéo/partage d’écran actifs entre 2 appareils distants. | **À exécuter (Backend + LiveKit)** |
| **T13** | **SMART MAIL OAuth Gmail & Outlook** | Phase 10 | `oauth/start` -> consentement Google/Microsoft -> callback serveur -> tokens chiffrés en base -> liste messages & envoi e-mail réussis. | **À exécuter (Backend + OAuth)** |
| **T14** | **Notifications Temps Réel & Badge** | Phase 10 | Événement métier (validation/assignation) -> réception temps réel SSE/WS -> `markAsRead` persiste en base après rechargement. | **À exécuter (Backend manquant)** |
| **T15** | **Audit Sécurité & Zéro Secret Exposé** | Phase 1–11 | Aucun secret dans `dist/` ou bundle JS, `docs/backend-reference/*.py` hors `public/`, rate-limiting actif sur `/auth/login`, `audit_logs` alimentés. | **Partiellement vérifié (frontend OK, serveur à tester)** |
