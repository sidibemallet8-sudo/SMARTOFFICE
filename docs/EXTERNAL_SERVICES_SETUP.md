# Guide de Configuration des Services Externes & Infrastructure — SMARTOFFICE

Ce guide détaille la mise en place réelle de chaque brique externe nécessaire aux modules avancés de SMARTOFFICE.

---

## 1. SMART MEET — Choix & Configuration Serveur WebRTC (SFU)

### 1.1 Comparatif technique des solutions SFU

| Critère | **LiveKit SFU (Recommandé)** | **mediasoup** | **Jitsi Meet (JVB/Prosody)** |
| :--- | :--- | :--- | :--- |
| **Architecture & Déploiement** | Binaire Go unique + Redis (Docker très léger) | Bibliothèque Node.js/C++ à encapsuler soi-même | Stack lourde multi-conteneurs (Prosody + Jicofo + JVB + Web) |
| **Intégration UI SMARTOFFICE** | Totale : on garde 100% notre UI `SmartMeetPage.tsx` via `livekit-client` | Totale, mais nécessite d’écrire tout le signaling WebSocket & gestion rooms | Faible si iframe Jitsi (UI imposée) ou complexe via `lib-jitsi-meet` |
| **Génération tokens & RBAC FastAPI** | Native : JWT signé côté FastAPI (`livekit-api` Python) avec droits `canPublish`/`canSubscribe` | A développer entièrement à la main | JWT Prosody complexe |
| **Chat / DataChannel / ScreenShare** | Natifs dans le SDK `livekit-client` | A implémenter manuellement | Couplé à XMPP Prosody |
| **Coût de maintenance** | **Faible / Optimal** | Élevé (C++/workers à maintenir) | Moyen à élevé |

**Décision recommandée** : **LiveKit SFU + Coturn (TURN/STUN)**.

### 1.2 Ports réseau & pare-feu LiveKit + Coturn
- `443/tcp` (HTTPS/WSS reverse proxy vers LiveKit `:7880`)
- `7881/tcp` (ICE/TCP fallback WebRTC)
- `50000-60000/udp` (flux RTP média WebRTC)
- `3478/udp,tcp` & `5349/tcp` (Coturn STUN/TURN TLS pour réseaux d’entreprise restrictifs)

### 1.3 Variables d’environnement requises
- **Côté FastAPI (privées)** :
  - `LIVEKIT_URL=wss://meet-sfu.smartoffice.exemple`
  - `LIVEKIT_API_KEY=...`
  - `LIVEKIT_API_SECRET=...` (secret >= 32 car.)
  - `TURN_URLS`, `TURN_SECRET`
- **Côté Frontend (`.env` public)** :
  - `VITE_MEET_SFU_PROVIDER="livekit"`
  - `VITE_MEET_WS_URL="wss://meet-sfu.smartoffice.exemple"`
- **Prérequis `netlify.toml` (Critique)** : remplacer `Permissions-Policy = "camera=(), microphone=(), geolocation=()"` par `"camera=(self), microphone=(self), geolocation=()"`.

---

## 2. SMART MAIL — Configuration OAuth 2.0 (Google & Microsoft)

### 2.1 Google Cloud Console (Gmail API)
1. Créer un projet Google Cloud et configurer l’**écran de consentement OAuth** (type Externe ou Interne Workspace).
2. Activer l’API **Gmail API**.
3. Créer des identifiants **Application Web OAuth 2.0** :
   - **Redirect URI dev** : `http://127.0.0.1:8000/me/mail/oauth/gmail/callback`
   - **Redirect URI prod** : `https://api.smartoffice.exemple/me/mail/oauth/gmail/callback`
4. Scopes recommandés (principe du moindre privilège) :
   - `openid email profile`
   - `https://www.googleapis.com/auth/gmail.readonly` (ou `gmail.modify` si archivage/suppression requis)
   - `https://www.googleapis.com/auth/gmail.send`
   - Paramètres URL d’autorisation : `access_type=offline&prompt=consent` pour obtenir un `refresh_token`.

### 2.2 Microsoft Entra ID / Azure Portal (Outlook / Microsoft Graph)
1. Enregistrer une application dans **Microsoft Entra ID > App registrations**.
2. Ajouter un **Redirect URI Web** :
   - Dev : `http://127.0.0.1:8000/me/mail/oauth/outlook/callback`
   - Prod : `https://api.smartoffice.exemple/me/mail/oauth/outlook/callback`
3. Ajouter les permissions **Microsoft Graph (Delegated)** :
   - `offline_access`, `User.Read`, `Mail.Read`, `Mail.Send` (ou `Mail.ReadWrite`).
4. Créer un **Client Secret** (conservé exclusivement côté FastAPI).

### 2.3 Règles de sécurité OAuth FastAPI
- Générer un `state` aléatoire anti-CSRF + **PKCE** (`code_verifier` / `code_challenge`) conservés 10 min dans Redis.
- Ne **jamais** exposer `client_secret`, `access_token` Google/Microsoft ni `refresh_token` au frontend.
- Chiffrer les tokens en base (`smartoffice.connected_accounts`) avec AES-256-GCM / Fernet (`MAIL_TOKEN_ENCRYPTION_KEY`).

---

## 3. SMART DRIVE Office — ONLYOFFICE DocumentServer

### 3.1 Déploiement Docker & Dimensionnement
- Image officielle : `onlyoffice/documentserver:latest` (ou version figée ex. `8.2`).
- Dimensionnement minimum recommandé : **2 vCPU, 4 Go RAM** (8 Go RAM si > 20 éditeurs simultanés).
- Variables Docker obligatoires :
  - `JWT_ENABLED=true`
  - `JWT_SECRET=<MEME_SECRET_QUE_FASTAPI>` (min 64 car.)
  - `JWT_HEADER=Authorization`
  - `JWT_IN_BODY=true`

### 3.2 Flux d’intégration avec FastAPI
1. Le frontend appelle `POST /organizations/{org_id}/drive/documents/{doc_id}/office-session`.
2. FastAPI génère une URL GET présignée S3 (TTL 15 min) pour que DocumentServer télécharge le fichier, calcule une `document.key` unique (`{file_id}_v{current_version}`), et signe la session avec `ONLYOFFICE_JWT_SECRET`. FastAPI retourne `{ provider: "onlyoffice", editorUrl, accessToken, expiresAt }`.
3. Le frontend ouvre l’éditeur via `editorUrl` (ou charge `${ONLYOFFICE_DOCUMENT_SERVER_URL}/web-apps/apps/api/documents/api.js` avec `accessToken`).
4. A la sauvegarde/fermeture, ONLYOFFICE envoie `POST /api/drive/onlyoffice/callback` :
   - `status === 2` (prêt pour sauvegarde après fermeture) ou `status === 6` (force save) : FastAPI vérifie le JWT, télécharge le document modifié depuis `payload.url`, l’enregistre sur S3 comme version `v+1`, incrémente `current_version` + `onlyoffice_doc_key` en PostgreSQL et répond `{"error": 0}`.
   - Tous les autres statuts (`1`, `4`, etc.) : répondre `{"error": 0}`.

---

## 4. SMART DRIVE Stockage Objet — MinIO / S3

- **Dev / Auto-hébergé** : conteneur `minio/minio` (`:9000` S3 API, `:9001` console privée) ou AWS S3 / Cloudflare R2 / Scaleway Object Storage en production.
- **Configuration CORS obligatoire sur le bucket S3/MinIO** pour permettre les `PUT` directs depuis le navigateur via URL présignée :
  - `AllowedOrigins` : origines frontend autorisées (`http://localhost:3000`, `https://app.smartoffice.exemple`)
  - `AllowedMethods` : `GET`, `PUT`, `HEAD`
  - `AllowedHeaders` : `Content-Type`, `Content-Length`, `x-amz-*`
  - `ExposeHeaders` : `ETag`
- **Limites & validation** : taille max **`25 Mo`** (`26 214 400` octets, alignée avec `MAX_LOCAL_SOLO_FILE_BYTES` dans `src/services/api/driveService.ts`), liste blanche MIME côté serveur + contrôle `HEAD Object` lors de `POST .../confirm`. *(Si le serveur souhaite autoriser > 25 Mo en Mode Organisation plus tard, la limite client devra être ajustée en parallèle.)*

---

## 5. Notifications Temps Réel (SSE / WebSocket + Web Push)

1. **Canal actif navigateur** :
   - Option A (recommandée pour simplicité HTTP/2) : **SSE** `GET /me/notifications/stream` / `GET /organizations/{org_id}/notifications/stream` (via `@microsoft/fetch-event-source` ou query/cookie session court car `EventSource` natif ne supporte pas le header `Authorization`).
   - Option B : **WebSocket** `wss://api.smartoffice.exemple/ws/notifications` authentifié au premier message ou via sous-protocole/token court éphémère (utilisable aussi pour SMART CONNECT).
2. **Notifications hors application (PWA Web Push)** :
   - Générer une paire de clés **VAPID** (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`), exposer la clé publique au frontend et ajouter une table `push_subscriptions` si des notifications OS en arrière-plan sont souhaitées.
