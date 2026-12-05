# SMART MEET — Backend Autonome FastAPI

Service backend autonome pour **SMARTOFFICE SMART MEET** (LiveKit SFU & Google Meet externe), conçu pour être testé indépendamment puis intégré dans le backend principal Python/FastAPI/PostgreSQL de Salif.

## 1. Architecture et périmètre

- **Isolation stricte** : tout le code est contenu dans `smart-meet-backend/` sans modification du frontend ni du backend principal SMARTOFFICE.
- **Contrats API respectés** (`src/services/api/config.ts` & `src/services/api/meetService.ts`) :
  - **Mode Solo** :
    - `GET /me/meet/rooms`
    - `POST /me/meet/rooms`
    - `GET /me/meet/rooms/{room_id}`
    - `POST /me/meet/rooms/{room_id}/token`
    - `POST /me/meet/rooms/{room_id}/close` *(synchronisé avec `LiveKitAPI.room.delete_room`)*
    - `GET /me/meet/rooms/{room_id}/participants`
    - `POST /me/meet/rooms/{room_id}/participants/leave` *(synchronisé avec `LiveKitAPI.room.remove_participant`)*
    - `GET /me/meet/rooms/{room_id}/events`
    - `GET /me/meet/history`
    - `GET /me/meet/oauth/google/start` *(flux PKCE côté serveur)*
    - `GET /me/meet/oauth/google/callback`
    - `GET /me/meet/oauth/google/status`
    - `DELETE /me/meet/oauth/google`
    - `POST /me/meet/google` *(utilise le coffre OAuth chiffré côté serveur sans header `X-Google-Access-Token`)*
  - **Mode Organisation** :
    - `GET /organizations/{org_id}/meet/rooms`
    - `POST /organizations/{org_id}/meet/rooms`
    - `GET /organizations/{org_id}/meet/rooms/{room_id}`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/token`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/access-requests`
    - `GET /organizations/{org_id}/meet/rooms/{room_id}/access-requests`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/access-requests/{request_id}`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/close` *(synchronisé avec `LiveKitAPI.room.delete_room`)*
    - `GET /organizations/{org_id}/meet/rooms/{room_id}/participants`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/participants/leave` *(synchronisé avec `LiveKitAPI.room.remove_participant`)*
    - `GET /organizations/{org_id}/meet/rooms/{room_id}/events`
    - `GET /organizations/{org_id}/meet/history`
    - `POST /organizations/{org_id}/meet/google` *(utilise le coffre OAuth chiffré côté serveur sans header `X-Google-Access-Token`)*
  - **Webhooks SFU** :
    - `POST /webhooks/livekit` *(vérifié via `livekit.api.WebhookReceiver`, déduplication par `webhook_event_id`)*
  - **Santé** : `GET /`, `GET /health`, `GET /health/database`

## 2. Configuration

Copier `.env.example` vers `.env` et renseigner les variables serveur :

```bash
cp .env.example .env
```

Variables principales :
- `DATABASE_URL` : chaîne PostgreSQL (`postgresql+psycopg://...`)
- `LIVEKIT_URL` : `wss://octa-nmxvt0o4.livekit.cloud`
- `LIVEKIT_API_KEY` & `LIVEKIT_API_SECRET` : clés serveur LiveKit Cloud OCTA (jamais exposées côté frontend ni dans les logs)
- `LIVEKIT_TOKEN_TTL_SECONDS` : durée de vie courte des jetons LiveKit (par défaut `900` s)
- `GOOGLE_CALENDAR_API_ENABLED`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, `FRONTEND_OAUTH_RETURN_URL`, `MEET_OAUTH_ENCRYPTION_KEY` : configuration OAuth Google serveur et chiffrement Fernet
- `TURN_URLS` & `TURN_SECRET` : relais média optionnel
- `AUTH_MODE` : `dev_jwt` (test autonome) ou `central_jwt` (production SMARTOFFICE, validation stricte des claims `sub`, rôles et statuts d'adhésion)
- `CORS_ALLOW_ORIGINS` : origines frontend autorisées (jamais `*` en production)

## 3. Démarrage local (Python 3.11)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8010 --reload
```

Documentation interactive locale : `http://localhost:8010/docs` et schéma statique dans `docs/openapi.json`.

## 4. Démarrage Docker Compose

```bash
docker compose up --build
```

## 5. Tests et documentation complémentaire

```bash
pytest -v
```

Pour exécuter également le test d'intégration concurrent **PostgreSQL** (`READ COMMITTED`, `REPEATABLE READ`, `SERIALIZABLE`) sur une base PostgreSQL de test isolée (dans un schéma éphémère dédié `smartmeet_it_*`, jamais sur la base de production de Salif) :

```bash
SMART_MEET_TEST_POSTGRES_URL="postgresql+psycopg://smartmeet:smartmeet@localhost:5432/smartmeet" pytest -v tests/test_postgres_oauth_concurrency.py
```

- Sécurité : [`docs/SECURITY.md`](docs/SECURITY.md)
- Intégration Salif : [`docs/INTEGRATION_SALIF.md`](docs/INTEGRATION_SALIF.md)
- Rapport de tests : [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md)
- Spécification OpenAPI : [`docs/openapi.json`](docs/openapi.json)
