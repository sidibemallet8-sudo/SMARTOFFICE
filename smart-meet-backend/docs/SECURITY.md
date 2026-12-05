# Documentation Sécurité — SMART MEET Backend

## 1. Gestion des secrets et données sensibles

- **LiveKit (`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`)** : chargés exclusivement depuis l'environnement serveur (`app/core/config.py`). Ils ne sont jamais renvoyés par `/health`, `/openapi.json`, ni les réponses d'erreur.
- **TURN (`TURN_SECRET`)** : conservé strictement côté serveur et exclu de toute sérialisation API.
- **Journaux structurés (`app/core/logging.py`)** : format JSON avec filtre `SecretRedactingFilter` masquant automatiquement les jetons `Bearer`, `participantToken`, secrets et en-têtes `X-Google-Access-Token`.
- **Aucune fausse connexion** : si `LIVEKIT_API_KEY` ou `LIVEKIT_API_SECRET` sont absents, `/token` échoue explicitement en `HTTP 503`. Si `GOOGLE_CALENDAR_API_ENABLED=false` ou si `X-Google-Access-Token` est absent, `/google` échoue explicitement (`503` / `401`) sans jamais générer d'URL factice.

## 2. Authentification et isolation multi-tenant

- **Zéro confiance sur l'`org_id` client** : la dépendance `require_org_membership` (`app/auth/dependencies.py`) vérifie côté serveur l'appartenance de l'utilisateur authentifié à l'organisation demandée dans l'URL via `AuthContextProvider.resolve_org_membership()`. Une requête avec un `org_id` étranger renvoie `HTTP 403`.
- **Mode Dev isolé** : `/auth/dev/token` n'est monté que lorsque `ALLOW_DEV_AUTH=true` et `APP_ENV` vaut `development` ou `test`. En `production`, la route est absente (`404`).

## 3. Contrôle d'accès par niveau de sécurité (`rbac_service.py`)

Contrôle exécuté **avant** toute génération de jeton LiveKit :
- `private_invite` : hôte, membres présents dans `invitedMemberIds` ou demande d'accès approuvée.
- `host_approval` : membres autorisés après validation explicite (`approved`) par l'hôte ou `owner`/`admin`.
- `department_only` : membres du même `departmentId`, invités, approuvés ou direction (`owner`/`admin`/`director`).
- `directors_only` : strictement limité aux rôles `owner`, `admin`, `director` et à l'hôte (création également interdite aux autres rôles).
- `external` : interdit de créer une salle organisationnelle (`HTTP 403`).

## 4. Durcissement réseau et LiveKit JWT

- **Jetons LiveKit courts** : TTL borné entre `60` et `3600` secondes (`900` s par défaut), signés cryptographiquement via `livekit-api` (`AccessToken` + `VideoGrants`).
- **Identité participant unique** : dérivée du `user_id` vérifié (`sm_{user_id}`), contrainte d'unicité `(room_id, user_id)` et `(room_id, livekit_identity)` en base.
- **CORS restrictif** : liste explicite configurée dans `CORS_ALLOW_ORIGINS`; le wildcard `*` lève une erreur de configuration lorsque `APP_ENV=production`.
- **Limitation de débit** : fenêtre glissante (`RATE_LIMIT_TOKEN_PER_MINUTE`, 20 req/min par défaut) sur les endpoints `/token`, retournant `HTTP 429` avec `Retry-After`.
