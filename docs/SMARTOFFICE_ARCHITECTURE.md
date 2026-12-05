# Architecture Cible Multi-Serveurs — SMARTOFFICE

Ce document définit l’architecture complète de déploiement et d’intégration entre le frontend SMARTOFFICE, le backend FastAPI de Salif, PostgreSQL et les services spécialisés (Stockage S3/MinIO, ONLYOFFICE DocumentServer, LiveKit SFU WebRTC, Notifications temps réel et OAuth 2.0 Mail).

Les diagrammes sources Mermaid associés sont disponibles dans `docs/diagrams/`.

---

## 1. Vue d’ensemble de l’architecture (`docs/diagrams/01_global_architecture.mmd`)

```mermaid
flowchart TB
  Client["Navigateur / PWA SMARTOFFICE<br/>React 19 + IndexedDB + Workbox"]
  Proxy["Reverse Proxy TLS (Nginx / Caddy / Cloud LB)<br/>HTTPS :443 · WSS :443 · CORS · Rate Limit"]
  API["Backend FastAPI (Salif) :8000<br/>Auth JWT/Argon2 · RBAC · Multi-tenant · Sync"]
  PG[("PostgreSQL :5432 (Privé)<br/>Schéma smartoffice.*")]
  Redis[("Redis :6379 (Privé)<br/>Revocation · Rate Limit · PubSub")]
  S3["MinIO / S3 Object Storage<br/>Buckets chiffrés + URLs présignées"]
  OO["ONLYOFFICE DocumentServer<br/>Docker + JWT + Save Callback"]
  LK["LiveKit SFU + Coturn TURN<br/>WebRTC DTLS-SRTP"]
  OAuth["Google Workspace & Microsoft Entra ID<br/>OAuth 2.0 + Gmail/Graph API"]

  Client -->|"REST HTTPS + Bearer JWT"| Proxy --> API
  Client <-->|"SSE / WSS Notifications"| Proxy
  Client -->|"PUT/GET Binaire (URL présignée)"| S3
  Client <-->|"DocsAPI.DocEditor (iframe + JWT)"| OO
  Client <-->|"Signaling WSS + Media WebRTC"| LK

  API <--> PG
  API <--> Redis
  API -->|"Signature URLs présignées S3"| S3
  OO <-->|"Callback JWT + Téléchargement"| API
  API -->|"Génération Room Token"| LK
  API <-->|"Code Exchange + Refresh Token"| OAuth
```

---

## 2. Inventaire des serveurs & composants

### 2.1 Frontend Web & PWA (Netlify / CDN Statique / Nginx)
- **Technologie** : React 19, TypeScript, Vite 8, Tailwind CSS v4, `vite-plugin-pwa` (Workbox), i18next (7 langues).
- **Port** : `:3000` en développement, `:443` HTTPS en production.
- **Rôle** : Interface utilisateur, cache hors ligne dans IndexedDB (`smartoffice_local_db_v1`), file de synchronisation incrémentale (`syncOutbox`), zéro secret embarqué.
- **Sécurité Netlify** : Mettre à jour `netlify.toml` (`Permissions-Policy = "camera=(self), microphone=(self), geolocation=()"`), et si CSP activée, autoriser `connect-src` vers API/S3/LiveKit WSS et `frame-src` vers `ONLYOFFICE_DOCUMENT_SERVER_URL`.

### 2.2 Backend Applicatif Principal — FastAPI (Salif)
- **Technologie** : Python 3.11+, FastAPI, Uvicorn/Gunicorn (`workers` ASGI), `psycopg` (pool de connexions `psycopg_pool`), `pwdlib` (Argon2id), `PyJWT`, `httpx`, `boto3`.
- **Port** : `:8000` (derrière Reverse Proxy HTTPS `:443`).
- **Responsabilités souveraines** :
  - Authentification (JWT `HS256` ou rotation `RS256`, refresh tokens révocables).
  - Vérification **systématique côté serveur** des rôles (`owner`..`external`) et de l’isolation par `organization_id` ou Mode Solo (`user_id` avec `organization_id IS NULL`).
  - Orchestration des URLs présignées S3, signature des configs ONLYOFFICE + validation des callbacks, génération de tokens LiveKit SFU, flux OAuth 2.0 Mail, synchronisation hors ligne et audit logs.

### 2.3 Base de données PostgreSQL
- **Port** : `:5432` (**strictement privé**, jamais exposé sur Internet).
- **Schéma** : `smartoffice` (extension de la table existante `smartoffice.utilisateurs(id UUID, ...)`).
- **Exigences** : Pool de connexions (`psycopg_pool`), migrations versionnées (Alembic), sauvegardes automatisées chiffrées, accès limité par IP/VPC au serveur FastAPI uniquement.

### 2.4 Cache & Bus Temps Réel — Redis (Recommandé dès la Phase 2/7)
- **Port** : `:6379` (**strictement privé**).
- **Usages** :
  - Limitation de débit (*rate limiting*) sur `/auth/login`, `/auth/register`, `/invitations/verify`.
  - Liste noire de révocation JWT / stockage éphémère des `state` + PKCE OAuth 2.0 (TTL 10 min).
  - Redis Pub/Sub pour diffuser les notifications en temps réel sur plusieurs workers FastAPI (SSE/WebSocket).

### 2.5 Stockage Objet S3 / MinIO (SMART DRIVE)
- **Port** : `:9000` interne (API S3) exposé en HTTPS `:443` via reverse proxy ; console admin `:9001` restreinte au VPN/privé.
- **Principe clé** : **Aucun binaire lourd ne transite durablement par le disque du serveur FastAPI.** Le navigateur téléverse (`PUT`) et télécharge (`GET`) directement auprès de MinIO/S3 via des **URLs présignées** (durée 5 à 15 min) générées après contrôle RBAC par FastAPI.

### 2.6 Serveur Bureautique ONLYOFFICE DocumentServer (SMART DRIVE Office)
- **Déploiement** : Conteneur Docker dédié `onlyoffice/documentserver` (`:8080` interne -> `https://office...` `:443`).
- **Sécurité** : JWT obligatoire activé (`JWT_ENABLED=true`, `JWT_SECRET` partagé uniquement entre ONLYOFFICE et FastAPI).
- **Cycle de vie** (`docs/diagrams/03_smart_drive_onlyoffice_flow.mmd`) : FastAPI génère la config signée -> navigateur charge `DocsAPI.DocEditor` -> DocumentServer récupère le fichier via URL présignée -> lors de la fermeture/sauvegarde (`status=2` ou `6`), ONLYOFFICE appelle `POST /api/drive/onlyoffice/callback` sur FastAPI -> FastAPI crée une nouvelle version dans S3 et PostgreSQL.

### 2.7 Serveur Visioconférence LiveKit SFU + Coturn (SMART MEET)
- **Pourquoi LiveKit SFU** : Comparatif complet dans `docs/EXTERNAL_SERVICES_SETUP.md`. LiveKit offre un SFU Go moderne, léger, avec SDK TypeScript natif (`livekit-client`), génération de JWT serveur ultra simple (`livekit-api`), gestion native du DataChannel (chat/réactions), et support TURN intégré/Coturn.
- **Ports** : `:7880` (WSS signaling via `:443`), `:7881` (ICE/TCP), `50000-60000/udp` (flux RTP média WebRTC) + Coturn `:3478` / `:5349 TLS`.

### 2.8 Notifications Temps Réel (SSE ou WebSocket)
- **Recommandation principale** : **Server-Sent Events (`GET /me/notifications/stream`)** ou **WebSocket (`wss://.../ws/notifications`)** servi par FastAPI + Redis Pub/Sub, complété par **Web Push API (VAPID)** pour les alertes PWA en arrière-plan.
- Avantage SSE sur HTTP/2 : passe facilement tous les proxies/pare-feu d’entreprise avec reconnexion automatique native côté navigateur, ou WebSocket si bidirectionnel requis (couplé avec SMART CONNECT chat).

---

## 3. Séparation stricte des données : Mode Solo vs Mode Organisation vs Prévisualisation

| Mode | Identité serveur (`JWT sub`) | `organization_id` | Données accessibles | Persistance |
| :--- | :--- | :--- | :--- | :--- |
| **Prévisualisation** | Aucun token JWT | `null` | Données vides / structure UI | Mémoire React uniquement (aucune écriture IndexedDB utilisateur, aucun appel API protégé) |
| **Mode Solo** | UUID utilisateur réel | `null` | Uniquement les ressources personnelles (`user_id = sub AND organization_id IS NULL`) | IndexedDB (`userId`) + Sync incrémentale `/me/workspace/sync` + `/me/*` |
| **Mode Organisation** | UUID utilisateur réel | UUID validé dans `organization_members` | Uniquement les ressources de `org_id` autorisées selon le **rôle serveur** | PostgreSQL / S3 scopé `organization_id` (+ cache local sécurisé) |

> **Règle de sécurité absolue** : Le backend **ne doit jamais** faire confiance à un `role`, un `user_id` ou un `organization_id` envoyé dans un corps JSON sans vérifier dans PostgreSQL que l’utilisateur `sub` du JWT appartient réellement à `organization_id` avec statut `active` et dispose de la permission requise.
