# Rapport de Tests — SMART MEET Backend (`smart-meet-backend`)

- **Date d'exécution** : 2026-12-05
- **Environnement Python** : Python `3.11.2` (`.venv`, incluant `cryptography==46.0.7` et `livekit-api==2.0.1`)
- **Base de tests utilisée** : SQLite isolée par test + cycle complet de migrations Alembic (`20261205_0001` + `20261205_0002`)
- **Résultat global Pytest** : **25 / 25 tests réussis**

## 1. Couverture de la suite Pytest (`pytest -v`)

| Fichier de test | Cas vérifiés | Statut |
|---|---|---|
| `tests/test_health_and_config.py` | `/`, `/health`, `/health/database`, `/openapi.json` sans fuite de secrets, blocage CORS `*` en production, désactivation `/auth/dev/token` en production, validation `wss://` pour `LIVEKIT_URL` | PASS (4/4) |
| `tests/test_auth_and_isolation.py` | Rejet `401` sans Bearer, rejet JWT expiré/tamponné, blocage spoofing cross-organisation (`403`), rejet jeton `refresh` (`401`), rejet rôle inconnu ou claims contradictoires/malformés (`401`), blocage adhésions inactives/`pending`/`is_active=false` (`403`), mode `central_jwt` HS256 et **RS256** réel (avec vérification `aud`), surcharge `AuthContextProvider` | PASS (6/6) |
| `tests/test_livekit_tokens.py` | Génération réelle JWT via `livekit-api`, vérification cryptographique par `livekit_api.TokenVerifier` (identité unique, salle, droits audio/vidéo/data, `room_admin`, TTL 900s), rejet honnête `503` si clés LiveKit absentes | PASS (2/2) |
| `tests/test_livekit_webhooks.py` | Rejet `401` sur webhook non signé, signature invalide ou hash SHA-256 falsifié ; vérification réelle via `livekit_api.WebhookReceiver` (en-tête brut LiveKit et préfixe `Bearer`), synchronisation DB `participant_left`, `participant_joined`, `room_finished` et déduplication idempotente par `webhook_event_id` | PASS (2/2) |
| `tests/test_solo_meet_api.py` | CRUD Solo (`/me/meet/rooms`), isolation stricte par propriétaire (`403`), validation `scheduledFor` (`422`), validation URL `https://meet.google.com/...` (`422`), blocage `/token` sur salle `google_meet` (`400`) | PASS (2/2) |
| `tests/test_org_meet_and_rbac.py` | Interdiction création par rôle `external` (`403`), restriction `directors_only`, restriction `department_only`, restriction `private_invite` aux membres invités | PASS (1/1) |
| `tests/test_access_requests.py` | Flux complet `host_approval` : refus avant approbation (`403`), création demande (`201`), protection liste/décision hôte ou admin (`403`), approbation puis obtention jeton (`200`), refus durable (`403`) | PASS (1/1) |
| `tests/test_room_lifecycle_and_history.py` | Appels réels `remove_participant` et `delete_room` sur `LiveKitAdminAdapter` lors de `leave_room` et `close_room`, préservation de la base locale en cas d'échec SFU (`502`), idempotence sur `not_found`, historique, audit `meet_events`, suppression en cascade | PASS (2/2) |
| `tests/test_google_meet_and_rate_limit.py` | Rejet `503` si désactivé, rejet `412` si aucun compte Google connecté (sans `X-Google-Access-Token`), protection Open Redirect (`400`), flux PKCE `S256` complet, persistance chiffrée Fernet (`access_token_encrypted` / `refresh_token_encrypted`), blocage rejeu `state` (`400`), rafraîchissement automatique via `refresh_token`, création lien Google Meet en mode Solo & Organisation sans header Google côté client, déconnexion `DELETE /oauth/google`, limitation de débit `429` sur `/token` | PASS (4/4) |
| `tests/test_alembic_migrations.py` | Exécution réelle `alembic upgrade head` -> vérification des 7 tables (`meet_rooms`, `meet_participants`, `meet_access_requests`, `meet_sessions`, `meet_events` avec `webhook_event_id`, `meet_oauth_states`, `meet_oauth_connections`) -> `alembic downgrade 20261205_0001` -> `alembic downgrade base` -> `alembic upgrade head` | PASS (1/1) |

## 2. Démarrage réel Uvicorn & Fumée HTTP

- Migration réelle `alembic -c alembic.ini upgrade head` (`20261205_0001` -> `20261205_0002`) sur base SQLite dédiée : **réussie**.
- Démarrage du serveur ASGI `uvicorn app.main:app` sur port local `8019` : **réussi**.
- Requêtes HTTP réelles vérifiées :
  - `GET /health` -> `200 OK`
  - `GET /health/database` -> `200 OK` (`database: connected`)
  - `POST /auth/dev/token` -> `200 OK`
  - `POST /me/meet/rooms` -> `201 Created`
  - `GET /me/meet/oauth/google/status` -> `200 OK` (`status: disconnected`)
  - `POST /webhooks/livekit` (sans signature) -> `401 Unauthorized`

## 3. Éléments à valider en environnement cible (hors conteneur)

- **LiveKit Cloud (`wss://octa-nmxvt0o4.livekit.cloud`)** : la synchronisation `delete_room`, `remove_participant` et la réception de webhooks signés sont validées contre l'adaptateur SDK `livekit.api` et un espion déterministe, mais n'ont pas pu appeler LiveKit Cloud en réseau réel faute de `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` de production fournis dans l'environnement.
- **Google OAuth 2.0 & Calendar API réels** : l'échange PKCE, le rafraîchissement et l'appel Calendar API sont validés via `httpx.MockTransport` ; le test de bout en bout nécessite un `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` et `GOOGLE_OAUTH_REDIRECT_URI` enregistrés dans Google Cloud Console.
- **PostgreSQL 16 & Backend principal de Salif** : ce conteneur n'exécute pas de démon PostgreSQL ni le backend principal de Salif ; les migrations `0001`/`0002` et l'authentification `central_jwt` doivent être testées sur l'instance PostgreSQL cible avec un vrai JWT issu du backend de Salif.
