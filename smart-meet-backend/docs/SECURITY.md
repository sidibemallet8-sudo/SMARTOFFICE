# Documentation Sécurité — SMART MEET Backend

## 1. Gestion des secrets et données sensibles

- **LiveKit (`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`)** : chargés exclusivement depuis l'environnement serveur (`app/core/config.py`). Ils ne sont jamais renvoyés par `/health`, `/openapi.json`, ni les réponses d'erreur.
- **TURN (`TURN_SECRET`)** : conservé strictement côté serveur et exclu de toute sérialisation API.
- **Google OAuth (`GOOGLE_OAUTH_CLIENT_SECRET`, `MEET_OAUTH_ENCRYPTION_KEY`)** : conservés strictement côté serveur. Les `access_token` et `refresh_token` Google OAuth sont chiffrés au repos via Fernet (`app/core/token_crypto.py`) dans `meet_oauth_connections`. En `APP_ENV=production`, l'absence de `MEET_OAUTH_ENCRYPTION_KEY` ou une clé inférieure à 32 caractères lève explicitement `HTTP 503` (aucune clé éphémère en production).
- **Journaux structurés (`app/core/logging.py`)** : format JSON avec filtre `SecretRedactingFilter` masquant automatiquement les jetons `Bearer`, `participantToken`, `code=`, `state=`, `client_secret`, `code_verifier`, `encryption_key` et en-têtes sensibles.
- **Aucune fausse connexion** :
  - Si `LIVEKIT_API_KEY` ou `LIVEKIT_API_SECRET` sont absents, `/token`, la fermeture/expulsion SFU et la vérification de webhook échouent explicitement (`503`).
  - Si `GOOGLE_CALENDAR_API_ENABLED=false` ou si la configuration OAuth serveur est incomplète, `/me/meet/oauth/google/start` et `/google` renvoient `HTTP 503`.
  - Si l'utilisateur n'a pas encore lié son compte Google (ou si le jeton/refresh est révoqué), `/me/meet/google` et `/organizations/{org_id}/meet/google` renvoient `HTTP 412 Precondition Failed` (et non `401`) afin de ne pas déconnecter la session SMARTOFFICE côté frontend.

## 2. Flux Google OAuth 2.0 sécurisé côté serveur (PKCE + anti-CSRF)

- **`GET /me/meet/oauth/google/start`** : génère un `state` aléatoire (`secrets.token_urlsafe(32)`) et une paire PKCE `S256` (`code_verifier` / `code_challenge`), persistés dans `meet_oauth_states` avec expiration de 10 minutes. L'URL `returnTo` est validée contre la liste blanche `CORS_ALLOW_ORIGINS` / `FRONTEND_OAUTH_RETURN_URL` pour bloquer toute redirection ouverte (*Open Redirect*).
- **`GET /me/meet/oauth/google/callback`** : consomme le `state` par une opération SQL atomique conditionnelle (`UPDATE meet_oauth_states SET used_at = :now WHERE state_token = :state AND used_at IS NULL AND expires_at > :now` avec vérification `rowcount == 1`), empêchant toute course critique (*race condition* / rejeu simultané). Les erreurs de sérialisation ou interblocage PostgreSQL (`SQLSTATE 40001` / `40P01` sous `REPEATABLE READ` ou `SERIALIZABLE`) sont interceptées explicitement avec `rollback()` et réponse contrôlée (`400` si déjà consommé, `409` sinon) ; le code d'autorisation est ensuite échangé avec `code_verifier` et `client_secret` côté serveur, puis les jetons sont chiffrés dans `meet_oauth_connections`.
- **Aucune transmission de jeton Google en en-tête client** : le header obsolète `X-Google-Access-Token` a été supprimé ; `POST /me/meet/google` et `POST /organizations/{org_id}/meet/google` utilisent uniquement le JWT SMARTOFFICE authentifié et le coffre OAuth chiffré côté serveur (avec rafraîchissement automatique via `refresh_token`).

## 3. Authentification JWT centrale et isolation multi-tenant

- **Validation stricte des claims JWT (`app/auth/smartoffice_jwt.py`)** :
  - Vérification obligatoire de la signature (`verify_signature=True`, algorithme `NONE` refusé), `sub` non vide (chaîne), `exp`, `nbf`, `iat` (`leeway` configurable). En mode `central_jwt`, `SMARTOFFICE_JWT_ISSUER` et `SMARTOFFICE_JWT_AUDIENCE` n'ont **aucune valeur par défaut implicite** (`None`) et doivent être explicitement définis et non vides (rejet au démarrage via `Settings` si absents/vides et échec fermé `HTTP 503` au runtime ; vérification `verify_iss=True`, `verify_aud=True` et claims `iss`/`aud` requis dans chaque jeton).
  - Rejet `401` des jetons qui ne sont pas des jetons d'accès (`token_type` / `type` / `tokenUse` = `refresh`, etc.).
  - Rejet explicite `401` sur structure malformée (`organizations`, `memberships`, `org_roles`), rôle inconnu (aucun repli silencieux vers `employee`) ou rôles contradictoires pour un même `org_id`.
  - Respect strict du statut d'adhésion (`is_active`, `isActive`, `active`, `status`, `membership_status`, `org_status`) : une adhésion `pending`, `suspended`, `revoked`, `disabled`, `rejected` ou `inactive` n'accorde aucun droit organisationnel (`HTTP 403`).
- **Zéro confiance sur l'`org_id` client** : `require_org_membership` (`app/auth/dependencies.py`) rejette les caractères de traversée/contrôle et vérifie l'appartenance active via `AuthContextProvider.resolve_org_membership()`.
- **Mode Dev isolé** : `/auth/dev/token` n'est monté que lorsque `ALLOW_DEV_AUTH=true` et `APP_ENV` vaut `development` ou `test`. En `production`, la route est absente (`404`).

## 4. Synchronisation bidirectionnelle LiveKit SFU et Webhooks signés

- **Synchronisation sortante (`leave_room` & `close_room`)** : `MeetRoomService.leave_room()` appelle `LiveKitAdminAdapter.remove_participant()` et `MeetRoomService.close_room()` appelle `LiveKitAdminAdapter.delete_room()` via `livekit.api.LiveKitAPI` **avant** le `commit` SQL. Si LiveKit SFU répond `not_found` (`404`), l'opération reste idempotente ; si LiveKit échoue (`502` / `503`), la base locale n'est pas corrompue.
- **Webhooks LiveKit signés (`POST /webhooks/livekit`)** : signature vérifiée cryptographiquement par `livekit.api.WebhookReceiver` (JWT signé + hash SHA-256 du corps brut). Les événements `room_started`, `room_finished`, `participant_joined`, `participant_left`, `track_published`, `track_unpublished` sont dédupliqués via `meet_events.webhook_event_id` (contrainte `UNIQUE`).
- **Jetons LiveKit courts & CORS & Rate Limit** : TTL borné `[60, 3600]` secondes (`900` s par défaut), CORS sans wildcard en production, limitation de débit (`429 Retry-After`) sur `/token`.
