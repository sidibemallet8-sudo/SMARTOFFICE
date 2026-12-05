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
    - `POST /me/meet/rooms/{room_id}/close`
    - `GET /me/meet/rooms/{room_id}/participants`
    - `POST /me/meet/rooms/{room_id}/participants/leave`
    - `GET /me/meet/rooms/{room_id}/events`
    - `GET /me/meet/history`
    - `POST /me/meet/google`
  - **Mode Organisation** :
    - `GET /organizations/{org_id}/meet/rooms`
    - `POST /organizations/{org_id}/meet/rooms`
    - `GET /organizations/{org_id}/meet/rooms/{room_id}`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/token`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/access-requests`
    - `GET /organizations/{org_id}/meet/rooms/{room_id}/access-requests`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/access-requests/{request_id}`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/close`
    - `GET /organizations/{org_id}/meet/rooms/{room_id}/participants`
    - `POST /organizations/{org_id}/meet/rooms/{room_id}/participants/leave`
    - `GET /organizations/{org_id}/meet/rooms/{room_id}/events`
    - `GET /organizations/{org_id}/meet/history`
    - `POST /organizations/{org_id}/meet/google`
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
- `TURN_URLS` & `TURN_SECRET` : relais média optionnel
- `AUTH_MODE` : `dev_jwt` (test autonome) ou `central_jwt` (production SMARTOFFICE)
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

- Sécurité : [`docs/SECURITY.md`](docs/SECURITY.md)
- Intégration Salif : [`docs/INTEGRATION_SALIF.md`](docs/INTEGRATION_SALIF.md)
- Rapport de tests : [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md)
- Spécification OpenAPI : [`docs/openapi.json`](docs/openapi.json)
