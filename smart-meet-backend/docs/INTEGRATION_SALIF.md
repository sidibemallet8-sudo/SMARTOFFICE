# Guide d'intégration dans le backend SMARTOFFICE (Salif)

Ce document décrit comment brancher le microservice autonome `smart-meet-backend` sur l'authentification centrale et la base PostgreSQL principale de SMARTOFFICE tout en restant compatible avec les contrats frontend existants (`src/services/api/config.ts`, `src/services/api/meetService.ts`) et sans exiger d'en-tête `X-Google-Access-Token`.

## 1. Branchement de l'authentification centrale SMARTOFFICE

Deux options compatibles sans modifier les routes Meet :

### Option A — Partage de validation JWT (`AUTH_MODE=central_jwt`)
Configurer les variables suivantes dans l'environnement de production :
- `AUTH_MODE=central_jwt`
- `ALLOW_DEV_AUTH=false`
- `SMARTOFFICE_JWT_ALGORITHM` (`HS256`, `RS256` ou `ES256` ; `NONE` interdit)
- `SMARTOFFICE_JWT_SECRET` (pour `HS256`) ou `SMARTOFFICE_JWT_PUBLIC_KEY` (pour `RS256`/`ES256`)
- `SMARTOFFICE_JWT_ISSUER` (**obligatoire et sans valeur par défaut implicite** en mode `central_jwt`, ex. `smartoffice-backend` ; supporte plusieurs émetteurs séparés par virgule)
- `SMARTOFFICE_JWT_AUDIENCE` (**obligatoire et sans valeur par défaut implicite** en mode `central_jwt`, ex. `smartoffice-clients` ; supporte plusieurs audiences séparées par virgule)
- `SMARTOFFICE_JWT_LEEWAY_SECONDS=30`

Claims JWT attendus et validés strictement par `SmartOfficeJwtAuthProvider` (`app/auth/smartoffice_jwt.py`) :
- `sub` : chaîne non vide (ID utilisateur SMARTOFFICE), `exp`, `iss` et `aud` obligatoires en mode `central_jwt` ; si `token_type`/`type`/`tokenUse` est présent, seules les valeurs d'accès (`access`, `access_token`, `bearer`, `jwt`) sont acceptées (les jetons `refresh` sont rejetés en `401`).
- `name` (ou `first_name` + `last_name` / `email`).
- Adhésions organisationnelles (l'un des formats suivants, sans rôle inconnu ni contradiction) :
  - `organizations` ou `memberships` : liste `[{"id": "...", "role": "director", "departmentId": "...", "status": "active", "is_active": true}]` ou dictionnaire `{"org_id": {"role": "...", ...}}`
  - `org_roles` : dictionnaire `{"org_id": "director"}`
  - couple plat `organization_id` (ou `organizationId` / `org_id`) + `role` + `department_id` optionnel.
  - Les entrées dont `is_active=false` ou `status` vaut `pending`/`suspended`/`revoked`/`disabled`/`rejected`/`inactive` sont explicitement exclues (`HTTP 403` sur les routes `/organizations/{org_id}/meet/*`).

### Option B — Implémentation directe de `AuthContextProvider`
Sous-classer `AuthContextProvider` (`app/auth/interfaces.py`) pour interroger directement les tables `smartoffice.utilisateurs` et `smartoffice.organization_members` (vérification temps réel des révocations/rôles en base), puis surcharger la dépendance FastAPI :

```python
from app.auth.dependencies import get_auth_provider
app.dependency_overrides[get_auth_provider] = lambda: SalifSqlAuthContextProvider(session)
```

## 2. Configuration Google Meet OAuth côté serveur

Le frontend SMARTOFFICE n'envoie que `Authorization: Bearer <SMARTOFFICE_JWT>` (via `apiClient.ts`) sans header `X-Google-Access-Token`.
Pour activer `POST /me/meet/google` et `POST /organizations/{org_id}/meet/google` :
1. Définir dans `.env` serveur :
   - `GOOGLE_CALENDAR_API_ENABLED=true`
   - `GOOGLE_OAUTH_CLIENT_ID` & `GOOGLE_OAUTH_CLIENT_SECRET`
   - `GOOGLE_OAUTH_REDIRECT_URI` (ex. `https://api.smartoffice.local/me/meet/oauth/google/callback`)
   - `FRONTEND_OAUTH_RETURN_URL` (ex. `https://app.smartoffice.local/meet`)
   - `MEET_OAUTH_ENCRYPTION_KEY` (clé Fernet Base64 ou secret >= 32 caractères, obligatoire en production)
2. Flux frontend -> backend :
   - Vérifier l'état via `GET /me/meet/oauth/google/status`
   - Initier la connexion via `GET /me/meet/oauth/google/start` puis rediriger vers `authorizationUrl`
   - Si `POST .../meet/google` retourne `HTTP 412`, inviter l'utilisateur à connecter son compte Google via `/me/meet/oauth/google/start` (la session SMARTOFFICE reste valide).

## 3. Configuration LiveKit SFU & Webhook

- Configurer `LIVEKIT_URL=wss://octa-nmxvt0o4.livekit.cloud`, `LIVEKIT_API_KEY` et `LIVEKIT_API_SECRET`.
- Dans la console LiveKit Cloud (`octa-nmxvt0o4`), déclarer le webhook vers `POST https://<backend-public>/webhooks/livekit` afin de synchroniser en temps réel `room_started`, `room_finished`, `participant_joined` et `participant_left`.
- `leave_room` et `close_room` appellent directement l'API serveur LiveKit (`remove_participant` / `delete_room`) avant validation en base.

## 4. Correspondance des tables SQL (Migrations `0001` + `0002`)

| Table autonome (`smart-meet-backend`) | Équivalent prévu (`005_smart_meet_and_mail.sql`) | Remarques d'intégration |
|---|---|---|
| `meet_rooms` | `smartoffice.meetings` | Colonnes alignées (`workspace_key`, `organization_id`, `host_user_id`, `security_level`, `invited_member_ids`, `sfu_room_name`, `sfu_provider`, `engine_mode`, `external_meet_url`). |
| `meet_participants` | `smartoffice.meeting_participants` | Ajoute `org_role`, `livekit_identity`, `is_active` et contraintes d'unicité `(room_id, user_id)` / `(room_id, livekit_identity)`. |
| `meet_access_requests` | `smartoffice.meeting_access_requests` | Contrat aligné avec `SmartMeetAccessRequest`. |
| `meet_sessions` | *(suivi SFU)* | Suivi de cycle de vie des sessions LiveKit (`active`/`ended`, `peak_participants`). |
| `meet_events` | *(audit + dédup webhook)* | Ajoute `webhook_event_id` unique (`0002`) pour l'idempotence des webhooks LiveKit. |
| `meet_oauth_states` | *(OAuth PKCE CSRF)* | Ajoutée en `0002` pour sécuriser les échanges `state` + `code_verifier` à usage unique. |
| `meet_oauth_connections` | *(coffre OAuth chiffré)* | Ajoutée en `0002` pour persister `access_token_encrypted` et `refresh_token_encrypted` par utilisateur. |

*Note sur les clés étrangères* : `organization_id`, `host_user_id`, `user_id`, `requester_user_id` restent en `VARCHAR(120)` dans le service autonome pour compatibilité UUID/string ; lors de la fusion dans `smartoffice.*`, Salif peut ajouter les clés étrangères vers `smartoffice.organizations(id)` et `smartoffice.utilisateurs(id)`.
