# Guide d'intégration dans le backend SMARTOFFICE (Salif)

Ce document décrit comment brancher le microservice autonome `smart-meet-backend` sur l'authentification centrale et la base PostgreSQL principale de SMARTOFFICE sans casser les contrats frontend déjà intégrés dans `src/services/api/meetService.ts`.

## 1. Branchement de l'authentification centrale SMARTOFFICE

Deux options compatibles sans modifier les routes Meet :

### Option A — Partage de validation JWT (`AUTH_MODE=central_jwt`)
Configurer les variables suivantes dans l'environnement de production :
- `AUTH_MODE=central_jwt`
- `ALLOW_DEV_AUTH=false`
- `SMARTOFFICE_JWT_SECRET` (pour HS256) ou `SMARTOFFICE_JWT_PUBLIC_KEY` (pour RS256)
- `SMARTOFFICE_JWT_ISSUER=smartoffice-backend`
- `SMARTOFFICE_JWT_AUDIENCE=smartoffice-clients`

Claims JWT reconnus nativement par `SmartOfficeJwtAuthProvider` (`app/auth/smartoffice_jwt.py`) :
- `sub` : ID utilisateur SMARTOFFICE
- `name` (ou `first_name` + `last_name` / `email`)
- `organizations` : liste `[{"id": "...", "role": "director", "departmentId": "..."}]` ou dictionnaire `{"org_id": {"role": "...", "departmentId": "..."}}`, ou couple plat `organization_id` + `role` + `department_id`.

### Option B — Implémentation directe de `AuthContextProvider`
Sous-classer `AuthContextProvider` (`app/auth/interfaces.py`) pour interroger directement les tables `smartoffice.utilisateurs` et `smartoffice.organization_members`, puis surcharger la dépendance FastAPI :

```python
from app.auth.dependencies import get_auth_provider
app.dependency_overrides[get_auth_provider] = lambda: SalifSqlAuthContextProvider(session)
```

## 2. Correspondance des tables SQL avec `docs/migrations/005_smart_meet_and_mail.sql`

| Table autonome (`smart-meet-backend`) | Équivalent prévu (`005_smart_meet_and_mail.sql`) | Remarques d'intégration |
|---|---|---|
| `meet_rooms` | `smartoffice.meetings` | Colonnes alignées (`workspace_key`, `organization_id`, `host_user_id`, `security_level`, `invited_member_ids`, `sfu_room_name`, `sfu_provider`, `engine_mode`, `external_meet_url`). |
| `meet_participants` | `smartoffice.meeting_participants` | Ajoute `org_role`, `livekit_identity`, `is_active` et contraintes d'unicité `(room_id, user_id)` / `(room_id, livekit_identity)`. |
| `meet_access_requests` | `smartoffice.meeting_access_requests` | Contrat 100% aligné avec `SmartMeetAccessRequest` (`status`, `requester_role`, `decided_by`, `requested_at`, `decided_at`). |
| `meet_sessions` | *(nouveau suivi SFU)* | Suivi de cycle de vie des sessions LiveKit (`active`/`ended`, `peak_participants`). |
| `meet_events` | *(audit Meet)* | Journal horodaté (`room_created`, `token_issued`, `access_approved`, `room_closed`, etc.). |

*Note sur les clés étrangères* : dans le module autonome, `organization_id`, `host_user_id`, `user_id`, `requester_user_id` sont stockés en `VARCHAR(120)` afin d'accepter à la fois des UUIDs et des identifiants string sans créer de table concurrente `users`/`organizations`. Lors de la fusion dans le schéma `smartoffice.*`, Salif peut ajouter des FK vers `smartoffice.organizations(id)` et `smartoffice.utilisateurs(id)` selon le type retenu (`UUID`).

## 3. Montage direct des routeurs dans l'application FastAPI principale

Si Salif souhaite fusionner le module dans son monolithe FastAPI au lieu de le déployer en microservice séparé :
1. Importer `solo_meet.router` et `org_meet.router` depuis `app/api/routes/`.
2. Fournir sa propre dépendance `get_current_user` / `require_org_membership` et sa session SQLAlchemy `get_db`.
3. Conserver intactes les signatures exactes des routes `/me/meet/*` et `/organizations/{org_id}/meet/*` attendues par `src/services/api/config.ts`.
