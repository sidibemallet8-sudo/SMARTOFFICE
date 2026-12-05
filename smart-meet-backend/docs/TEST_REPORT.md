# Rapport de Tests — SMART MEET Backend (`smart-meet-backend`)

- **Date d'exécution** : 2026-12-05
- **Environnement Python** : Python `3.11.2` (`.venv`, incluant `cryptography==46.0.7`, `livekit-api==2.0.1`, `psycopg==3.2.x`)
- **Résultat global Pytest dans ce conteneur** : **30 / 33 tests exécutés réussis, 3 tests PostgreSQL ignorés (`SKIPPED`)** faute de démon PostgreSQL disponible localement.

## 1. Couverture de la suite Pytest (`pytest -v`)

| Fichier de test | Cas vérifiés | Statut local |
|---|---|---|
| `tests/test_health_and_config.py` | `/`, `/health`, `/health/database`, `/openapi.json` sans fuite de secrets, blocage CORS `*` en production, désactivation `/auth/dev/token` en production, validation `wss://`, rejet `central_jwt` avec `issuer`/`audience` absents, vides ou blancs, acceptation `central_jwt` valide et `dev_jwt` sans `iss`/`aud` | PASS (6/6) |
| `tests/test_auth_and_isolation.py` | Rejet `401` sans Bearer, rejet JWT expiré/tamponné, blocage spoofing cross-organisation (`403`), rejet jeton `refresh` (`401`), rejet rôle inconnu ou claims contradictoires/malformés (`401`), blocage adhésions inactives/`pending`/`is_active=false` (`403`), mode `central_jwt` HS256 et **RS256** réel (rejet `401` si `iss` ou `aud` absent/invalide, échec fermé `503` si non configuré), surcharge `AuthContextProvider` | PASS (7/7) |
| `tests/test_livekit_tokens.py` | Génération réelle JWT via `livekit-api`, vérification cryptographique par `livekit_api.TokenVerifier` (identité unique, salle, droits audio/vidéo/data, `room_admin`, TTL 900s), rejet honnête `503` si clés LiveKit absentes | PASS (2/2) |
| `tests/test_livekit_webhooks.py` | Rejet `401` sur webhook non signé, signature invalide ou hash SHA-256 falsifié ; vérification réelle via `livekit_api.WebhookReceiver` (en-tête brut LiveKit et préfixe `Bearer`), synchronisation DB `participant_left`, `participant_joined`, `room_finished` et déduplication idempotente par `webhook_event_id` | PASS (2/2) |
| `tests/test_solo_meet_api.py` | CRUD Solo (`/me/meet/rooms`), isolation stricte par propriétaire (`403`), validation `scheduledFor` (`422`), validation URL `https://meet.google.com/...` (`422`), blocage `/token` sur salle `google_meet` (`400`) | PASS (2/2) |
| `tests/test_org_meet_and_rbac.py` | Interdiction création par rôle `external` (`403`), restriction `directors_only`, restriction `department_only`, restriction `private_invite` aux membres invités | PASS (1/1) |
| `tests/test_access_requests.py` | Flux complet `host_approval` : refus avant approbation (`403`), création demande (`201`), protection liste/décision hôte ou admin (`403`), approbation puis obtention jeton (`200`), refus durable (`403`) | PASS (1/1) |
| `tests/test_room_lifecycle_and_history.py` | Appels réels `remove_participant` et `delete_room` sur `LiveKitAdminAdapter` lors de `leave_room` et `close_room`, préservation de la base locale en cas d'échec SFU (`502`), idempotence sur `not_found`, historique, audit `meet_events`, suppression en cascade | PASS (2/2) |
| `tests/test_google_meet_and_rate_limit.py` | Rejet `503` si désactivé, rejet `412` si aucun compte Google connecté (sans `X-Google-Access-Token`), protection Open Redirect (`400`), flux PKCE `S256` complet, persistance chiffrée Fernet, consommation atomique du `state` sous callbacks concurrents (SQLite) + simulation `SQLSTATE 40001` PostgreSQL, rafraîchissement automatique via `refresh_token`, création lien Google Meet Solo & Org, déconnexion `DELETE /oauth/google`, limitation de débit `429` | PASS (6/6) |
| `tests/test_alembic_migrations.py` | Exécution réelle `alembic upgrade head` -> vérification des 7 tables (`meet_rooms`, `meet_participants`, `meet_access_requests`, `meet_sessions`, `meet_events` avec `webhook_event_id`, `meet_oauth_states`, `meet_oauth_connections`) -> `alembic downgrade 20261205_0001` -> `alembic downgrade base` -> `alembic upgrade head` | PASS (1/1) |
| `tests/test_postgres_oauth_concurrency.py` | Concurrence réelle multi-sessions avec `threading.Barrier(2)` sur schéma PostgreSQL isolé sous niveaux d'isolation **`READ COMMITTED`**, **`REPEATABLE READ`** et **`SERIALIZABLE`** (`rowcount == 1`, échange OAuth unique, rejet d'état expiré et de rejeu) | **SKIPPED (3/3)** *(à exécuter avec `SMART_MEET_TEST_POSTGRES_URL`)* |

## 2. Démarrage réel & Validation de configuration par sous-processus

- `AUTH_MODE=central_jwt` avec `iss`/`aud` **absents**, `iss=""`, ou `aud="   "` : échec immédiat au démarrage (`rc=1`, `ValidationError`).
- `AUTH_MODE=central_jwt` avec `iss` et `aud` définis : démarrage valide (`rc=0`).
- `AUTH_MODE=dev_jwt` sans `iss` ni `aud` : démarrage valide (`rc=0`), génération de jeton `/auth/dev/token` et opérations Solo/Org fonctionnelles.

## 3. Éléments restant à valider hors conteneur (prérequis avant mise en production)

- **Exécution réelle de `tests/test_postgres_oauth_concurrency.py`** contre une instance PostgreSQL 16 isolée :
  ```bash
  docker compose up -d postgres
  SMART_MEET_TEST_POSTGRES_URL="postgresql+psycopg://smartmeet:smartmeet@localhost:5432/smartmeet" pytest -v tests/test_postgres_oauth_concurrency.py
  ```
- **LiveKit Cloud (`wss://octa-nmxvt0o4.livekit.cloud`)** : validation réseau réelle de `delete_room`, `remove_participant` et de la réception de webhooks signés.
- **Google OAuth 2.0 & Calendar API réels** : validation de bout en bout avec de vrais identifiants OAuth Google Cloud Console.
- **Intégration backend principal de Salif** : validation des migrations `0001`/`0002` et de l'authentification `central_jwt` avec un jeton réel émis par le backend SMARTOFFICE.
