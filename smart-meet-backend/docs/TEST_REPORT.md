# Rapport de Tests — SMART MEET Backend (`smart-meet-backend`)

- **Date d'exécution** : 2026-12-05
- **Environnement Python** : Python `3.11.2` (`.venv`)
- **Base de tests utilisée** : SQLite isolée par test + cycle complet de migration Alembic (`20261205_0001`)
- **Résultat global Pytest** : **19 / 19 tests réussis**

## 1. Couverture de la suite Pytest (`pytest -v`)

| Fichier de test | Cas vérifiés | Statut |
|---|---|---|
| `tests/test_health_and_config.py` | `/`, `/health`, `/health/database`, `/openapi.json` sans fuite de secrets, blocage CORS `*` en production, désactivation `/auth/dev/token` en production, validation `wss://` pour `LIVEKIT_URL` | PASS (4/4) |
| `tests/test_auth_and_isolation.py` | Rejet `401` sans Bearer, rejet JWT expiré ou signature invalide, blocage spoofing cross-organisation (`403`), mode `central_jwt` avec `iss`/`aud`, surcharge `AuthContextProvider` | PASS (4/4) |
| `tests/test_livekit_tokens.py` | Génération réelle JWT via `livekit-api`, vérification cryptographique par `livekit_api.TokenVerifier` (identité unique, salle, droits audio/vidéo/data, `room_admin`, TTL 900s), rejet honnête `503` si clés LiveKit absentes | PASS (2/2) |
| `tests/test_solo_meet_api.py` | CRUD Solo (`/me/meet/rooms`), isolation stricte par propriétaire (`403`), validation `scheduledFor` (`422`), validation URL `https://meet.google.com/...` (`422`), blocage `/token` sur salle `google_meet` (`400`) | PASS (2/2) |
| `tests/test_org_meet_and_rbac.py` | Interdiction création par rôle `external` (`403`), restriction `directors_only`, restriction `department_only`, restriction `private_invite` aux membres invités | PASS (1/1) |
| `tests/test_access_requests.py` | Flux complet `host_approval` : refus avant approbation (`403`), création demande (`201`), protection liste/décision hôte ou admin (`403`), approbation puis obtention jeton (`200`), refus durable (`403`) | PASS (1/1) |
| `tests/test_room_lifecycle_and_history.py` | Rejoindre/quitter participants, clôture salle (`ended`), blocage jeton sur salle clôturée (`409`), historique (`sessionsCount`, `participantsCount`), journal `meet_events`, suppression en cascade | PASS (1/1) |
| `tests/test_google_meet_and_rate_limit.py` | Rejet honnête `503` si Google Calendar API désactivée, rejet `401` sans `X-Google-Access-Token`, test unitaire Google Calendar API via `httpx.MockTransport`, limitation de débit `429` sur `/token` | PASS (3/3) |
| `tests/test_alembic_migrations.py` | Exécution réelle `alembic upgrade head` -> vérification des 5 tables -> `alembic downgrade base` -> `alembic upgrade head` | PASS (1/1) |

## 2. Démarrage réel Uvicorn & Fumée HTTP

- Démarrage du serveur ASGI `uvicorn app.main:app` sur port local `8019` après `alembic upgrade head` : **réussi**.
- Requêtes HTTP réelles vérifiées :
  - `GET /health` -> `200 OK`
  - `GET /health/database` -> `200 OK` (`database: connected`)
  - `POST /auth/dev/token` -> `200 OK` (jeton Bearer signé)
  - `POST /me/meet/rooms` & `GET /me/meet/rooms` -> `201 Created` & `200 OK` (`rooms_count: 1`)

## 3. Éléments non exécutables dans ce conteneur (à valider en environnement cible)

- **Connexion réelle LiveKit Cloud (`wss://octa-nmxvt0o4.livekit.cloud`)** : non testée en réseau réel faute de `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` fournis (les jetons sont néanmoins générés et vérifiés cryptographiquement par `livekit.api.TokenVerifier`).
- **PostgreSQL 16 en exécution réelle** : le conteneur ne dispose pas de démon PostgreSQL actif ni Docker Engine ; le dialecte `postgresql+psycopg` et les migrations Alembic sont prêts pour `docker compose up` ou l'instance Postgres de Salif.
- **Google Calendar / Google Meet API réel** : non appelé avec un compte OAuth utilisateur réel dans ce test automatisé (vérifié via `httpx.MockTransport` et refus honnête `503`/`401` hors configuration).
