# Adresses Centralisées des Serveurs & Services — SMARTOFFICE

> **Règle d’or du projet** : aucune adresse de serveur ne doit être codée en dur dans les pages ou composants React (`src/pages/`, `src/components/`).
> La configuration réseau repose exclusivement sur :
> - `src/config/backend.ts` (`BACKEND_URL`)
> - `src/config/services.ts` (`API_BASE_URL`, `STORAGE_API_URL`, `ONLYOFFICE_DOCUMENT_SERVER_URL`, `MEET_API_URL`, `MEET_WS_URL`, `NOTIFICATION_API_URL`, `NOTIFICATION_WS_URL`)
> - `.env.example` (variables publiques `VITE_*`)

---

## 1. Adresses réellement trouvées dans le projet actuel

| Élément | Valeur actuelle dans le dépôt | Fichier source | Remarque |
| :--- | :--- | :--- | :--- |
| **Backend FastAPI (développement local)** | `http://127.0.0.1:8000` | `src/config/backend.ts` (ligne 9) | Seule URL serveur codée dans tout le frontend. Valeur provisoire avant URL HTTPS publique. |
| **PostgreSQL (référencé dans doc backend)** | `127.0.0.1:5432` (placeholder) | `backend/.env.example` | Jamais exposé au navigateur. |
| **Surcharge Vite / Services externes** | `""` (vides par défaut) | `.env.example`, `src/config/services.ts` | Aucune URL LAN Wi-Fi ou de production n'a encore été définie dans le dépôt. |

> **Important** : aucune adresse IP LAN Wi-Fi spécifique (ex. `192.168.x.x`) ni domaine de production définitif n'existe à ce jour dans le code source. Toutes les URLs LAN et de production ci-dessous sont marquées `« À CONFIRMER »` avec le responsable backend (Salif) et l’administrateur infrastructure.

---

## 2. Tableau centralisé des serveurs & services (Localhost / Wi-Fi LAN / Production HTTPS)

| Service / Serveur | Variable Frontend (`src/config/services.ts` / `.env`) | Environnement Localhost (Dev PC) | Environnement Réseau local Wi-Fi (Tests mobiles / multi-postes) | Environnement Production (Public HTTPS / WSS) | Protocole & Ports | Visibilité |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Frontend Web / PWA (Vite / Static CDN)** | *(Origine navigateur)* | `http://localhost:3000` | `http://<IP-LAN-POSTE-DEV>:3000` `« À CONFIRMER »` | `https://app.smartoffice.exemple` `« À CONFIRMER »` | HTTPS `:443` (Vite dev `:3000`) | Public |
| **Backend API Principal (FastAPI — Salif)** | `BACKEND_URL` (`src/config/backend.ts`) ou `VITE_API_BASE_URL` (`API_BASE_URL`) | `http://127.0.0.1:8000` *(existant)* | `http://<IP-LAN-BACKEND>:8000` `« À CONFIRMER »` | `https://api.smartoffice.exemple` `« À CONFIRMER »` | HTTP dev `:8000` · HTTPS prod `:443` -> proxy `:8000` | Public (via TLS Reverse Proxy) |
| **Base de données PostgreSQL** | *(Backend privé uniquement : `DB_HOST`, `DB_PORT`)* | `127.0.0.1:5432` | `127.0.0.1:5432` (ou réseau privé Docker) | Réseau privé / VPC interne `:5432` | TCP PostgreSQL `:5432` (TLS interne) | **Privé strict (jamais exposé)** |
| **Cache / Sessions / PubSub Redis (Recommandé)** | *(Backend privé uniquement : `REDIS_URL`)* | `redis://127.0.0.1:6379/0` | Réseau privé Docker `:6379` | Réseau privé VPC `:6379` | TCP Redis `:6379` | **Privé strict** |
| **Stockage Objet S3 / MinIO (Backend privé)** | *(Backend privé uniquement : `S3_ENDPOINT_URL`, `S3_BUCKET` — jamais de secret S3 en `VITE_*`)* | `http://127.0.0.1:9000` *(console `:9001`)* `« À CONFIRMER »` | `http://<IP-LAN-MINIO>:9000` `« À CONFIRMER »` | `https://storage.smartoffice.exemple` `« À CONFIRMER »` | S3 HTTP/HTTPS `:443` (interne `:9000`) | Privé backend ; navigateur via **URL présignée dynamique** uniquement |
| **SMART DRIVE — API Métadonnées & URLs Présignées (FastAPI)** | `VITE_STORAGE_API_URL` (`STORAGE_API_URL`, défaut = `API_BASE_URL`) | `http://127.0.0.1:8000` | `http://<IP-LAN-BACKEND>:8000` `« À CONFIRMER »` | `https://api.smartoffice.exemple` `« À CONFIRMER »` | REST HTTPS `:443` | Public (JWT Bearer) |
| **Serveur Bureautique ONLYOFFICE DocumentServer** | `VITE_ONLYOFFICE_DOCUMENT_SERVER_URL` (`ONLYOFFICE_DOCUMENT_SERVER_URL`) | `http://127.0.0.1:8080` `« À CONFIRMER »` | `http://<IP-LAN-OFFICE>:8080` `« À CONFIRMER »` | `https://office.smartoffice.exemple` `« À CONFIRMER »` | HTTP dev `:8080` · HTTPS prod `:443` | Public (protégé par JWT + CORS) |
| **SMART MEET — API Signaling (FastAPI)** | `VITE_MEET_API_URL` (`MEET_API_URL`, défaut `API_BASE_URL`) | `http://127.0.0.1:8000` | `http://<IP-LAN-BACKEND>:8000` `« À CONFIRMER »` | `https://api.smartoffice.exemple` `« À CONFIRMER »` | REST HTTPS `:443` | Public (JWT Bearer) |
| **SMART MEET — Serveur SFU WebRTC (LiveKit recommandé)** | `VITE_MEET_WS_URL` (`MEET_WS_URL`, alias `VITE_MEET_SIGNALING_URL`) | `ws://127.0.0.1:7880` `« À CONFIRMER »` | `ws://<IP-LAN-SFU>:7880` `« À CONFIRMER »` | `wss://meet-sfu.smartoffice.exemple` `« À CONFIRMER »` | WSS `:443` (`:7880`), ICE/TCP `:7881`, UDP `:50000-60000` | Public (JWT salle LiveKit) |
| **SMART MEET — Serveur TURN/STUN (Coturn)** | *(Optionnel : fourni via config LiveKit ou champ additif `iceServers`)* | *(Optionnel en localhost)* | `turn:<IP-LAN-TURN>:3478` `« À CONFIRMER »` | `turns:turn.smartoffice.exemple:5349` `« À CONFIRMER »` | UDP/TCP `:3478`, TLS `:5349` | Public (identifiants éphémères) |
| **Notifications Temps Réel (SSE / WebSocket)** | `VITE_NOTIFICATION_API_URL` & `VITE_NOTIFICATION_WS_URL` | `http://127.0.0.1:8000` / `ws://127.0.0.1:8000` | `http://<IP-LAN-BACKEND>:8000` | `https://api.smartoffice.exemple` / `wss://api.smartoffice.exemple` `« À CONFIRMER »` | HTTPS SSE ou WSS `:443` | Public (JWT Bearer) |
| **SMART MAIL — OAuth 2.0 Google & Microsoft** | `VITE_GOOGLE_OAUTH_CLIENT_ID`, `VITE_MICROSOFT_OAUTH_CLIENT_ID` | Callback `http://127.0.0.1:8000/me/mail/oauth/{provider}/callback` | *(Attention: Google/Microsoft exigent `localhost` ou `https://` public pour les redirect URIs)* | `https://api.smartoffice.exemple/me/mail/oauth/{provider}/callback` | HTTPS `:443` | Redirection navigateur + échange S2S |

---

## 3. Flux publics vs Flux privés (Sécurité réseau)

### Flux publics (Accessibles depuis le navigateur / PWA)
1. Frontend statique PWA (`https://app...`)
2. API FastAPI derrière Reverse Proxy TLS (`https://api...`) avec CORS restreint aux origines autorisées (`CORS_ORIGINS`), incluant `STORAGE_API_URL` pour les routes `/drive/*`
3. ONLYOFFICE DocumentServer (`https://office...`) — uniquement script `api.js`, iframe éditeur et WebSockets d'édition authentifiés par JWT
4. LiveKit SFU (`wss://meet-sfu...`) + Coturn (`turns:...`) — uniquement avec jeton de salle signé à durée limitée
5. URLs présignées S3/MinIO (`https://storage...`) — obtenues dynamiquement via `POST .../drive/upload-intent` ou `GET .../drive/documents/{doc_id}/download`, avec expiration courte (5 à 15 min) ; **jamais configurées en dur via `VITE_STORAGE_API_URL`**

### Flux strictement privés (Inter-serveurs / VPC uniquement)
1. **FastAPI ↔ PostgreSQL (`:5432`)** : jamais exposé sur Internet ni accessible au frontend
2. **FastAPI ↔ Redis (`:6379`)** : jamais exposé
3. **FastAPI ↔ MinIO/S3 (clés `S3_ACCESS_KEY` / `S3_SECRET_KEY`)** : jamais envoyées au navigateur
4. **ONLYOFFICE ↔ FastAPI Callback (`POST /api/drive/onlyoffice/callback`)** & **ONLYOFFICE ↔ S3** : idéalement sur réseau privé interne Docker/VPC ; sinon obligatoirement signé via `ONLYOFFICE_JWT_SECRET`
5. **FastAPI ↔ LiveKit API (`LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`)** : génération de tokens uniquement côté serveur
6. **FastAPI ↔ Google / Microsoft (`client_secret`, `refresh_token`)** : échange OAuth et stockage chiffré uniquement côté FastAPI

---

## 4. Comment basculer d'un environnement à l'autre sans casser le code

1. **Pour pointer uniquement le socle FastAPI** : modifier la constante unique `BACKEND_URL` dans `src/config/backend.ts` (ligne 9).
2. **Pour configurer les serveurs additionnels (ONLYOFFICE, LiveKit SFU, Storage, Notifications)** : renseigner les variables `VITE_*` dans `.env` (copié depuis `.env.example`) ; `src/config/services.ts` valide automatiquement les protocoles (`http://`, `https://`, `ws://`, `wss://`) et expose leur statut sans jamais exposer de secret.
3. **Contrainte importante pour tests sur Wi-Fi LAN (téléphone / tablette)** :
   - Les navigateurs mobiles **bloquent** `navigator.mediaDevices.getUserMedia()` (caméra/micro dans SMART MEET) et les **Service Workers PWA** sur des origines `http://<IP-LAN>` non sécurisées (seuls `https://` et `http://localhost` sont des *Secure Contexts*).
   - Pour tester SMART MEET et la PWA sur téléphone en réseau local, utiliser soit un tunnel HTTPS temporaire (`mkcert`, Caddy HTTPS local, Cloudflared/Ngrok), soit un reverse proxy TLS local.
