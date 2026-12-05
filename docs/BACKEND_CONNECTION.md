# Instructions de connexion Backend & CORS — SMARTOFFICE

Document destiné au responsable backend (**Salif**) pour le raccordement du serveur **Python / FastAPI / PostgreSQL** avec le frontend React **SMARTOFFICE**.

> **État constaté** : dans la version fournie de `main.py`, le middleware `CORSMiddleware` n'est pas encore configuré. Tant qu'il n'est pas ajouté et déployé sur le serveur, le navigateur bloquera les requêtes émises depuis le frontend.

---

## 1. Exigences CORS côté FastAPI

Pour permettre au frontend SMARTOFFICE de communiquer avec les 6 routes existantes (`GET /`, `GET /health`, `GET /health/database`, `POST /auth/register`, `POST /auth/login`, `GET /auth/me`), le serveur FastAPI doit respecter impérativement les points suivants :

1. **Origine exacte du frontend (sans chemin)** :
   - Autoriser l'origine exacte sur laquelle le frontend est servi (protocole + domaine + port éventuel, **sans barre oblique `/` finale ni chemin**).
   - Exemple en développement local : `"http://localhost:3000"` ou `"http://127.0.0.1:3000"`.
   - Exemple en production : `"https://smartoffice.votre-domaine.com"`.
2. **Méthodes HTTP autorisées** :
   - `GET`, `POST` et `OPTIONS` (indispensable pour les requêtes de pré-vérification CORS / *preflight* envoyées automatiquement par le navigateur avant `POST` ou avant `GET` avec en-tête `Authorization`).
3. **En-têtes HTTP autorisés** :
   - `Authorization` (indispensable pour transmettre `Authorization: Bearer <access_token>` vers `GET /auth/me` et les futures routes protégées).
   - `Content-Type` (indispensable pour les corps JSON envoyés vers `POST /auth/register` et `POST /auth/login`).
4. **Compatibilité JWT (`Authorization: Bearer ...`)** :
   - L'authentification utilise un jeton JWT dans l'en-tête `Authorization`, sans cookies cross-site requis.
   - Vérifier que les requêtes `OPTIONS` sur `/auth/login`, `/auth/register` et `/auth/me` renvoient bien un statut `200` / `204` avec les en-têtes `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods` et `Access-Control-Allow-Headers`.
5. **Restriction stricte en production** :
   - **Ne jamais laisser `allow_origins=["*"]` en production** (et ne jamais combiner `allow_origins=["*"]` avec `allow_credentials=True`).
   - Lire la liste des origines autorisées depuis une variable d'environnement serveur (ex. `CORS_ORIGINS`).

---

## 2. Exemple prêt à intégrer dans `main.py`

À ajouter immédiatement après la création de `app = FastAPI(...)` dans `main.py` :

```python
import os
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="SMARTOFFICE",
    description="Plateforme intelligente de gestion du travail",
    version="1.0.0",
)

# Exemple : CORS_ORIGINS="https://votre-frontend.exemple.com,http://localhost:3000"
raw_origins = os.getenv("CORS_ORIGINS", "")
allowed_origins = [
    origin.strip().rstrip("/")
    for origin in raw_origins.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
```

> **Note** : si vous déployez le backend derrière un reverse proxy (Nginx, Caddy, Cloud Run, Render, Railway), vérifier également que le proxy ne supprime pas l'en-tête `Authorization` ni les en-têtes `Access-Control-Allow-*` renvoyés par FastAPI.

---

## 3. Contrats JSON attendus entre Frontend et FastAPI

| Route | Méthode | En-tête | Corps / Réponse |
| :--- | :--- | :--- | :--- |
| `/` | `GET` | — | `{"message": "...", "statut": "operationnel"}` |
| `/health` | `GET` | — | `{"status": "ok", "application": "SMARTOFFICE"}` |
| `/health/database` | `GET` | — | `{"status": "ok", "database": "...", "user": "..."}` (ou HTTP `503`) |
| `/auth/register` | `POST` | `Content-Type: application/json` | Entrée : `nom` (2–100), `prenom` (2–100), `email`, `mot_de_passe` (12–128) → HTTP `201` `{id, nom, prenom, email, statut}` |
| `/auth/login` | `POST` | `Content-Type: application/json` | Entrée : `email`, `mot_de_passe` → HTTP `200` `{"access_token": "...", "token_type": "bearer"}` |
| `/auth/me` | `GET` | `Authorization: Bearer <token>` | HTTP `200` `{id, nom, prenom, email, statut}` (ou HTTP `401`) |

---

## 4. Contrat attendu pour le rattachement rôle & organisation (`GET /auth/me`)

Tant que `GET /auth/me` renvoie uniquement `{id, nom, prenom, email, statut}`, le frontend maintient un **état non configuré** sans attribuer arbitrairement de rôle administrateur ni d'organisation.

Pour activer les espaces multi-entreprises et l'affichage adapté au rôle, `GET /auth/me` devra retourner en complément :

```json
{
  "id": "uuid-utilisateur",
  "nom": "Dupont",
  "prenom": "Claire",
  "email": "claire.dupont@organisation.fr",
  "statut": "actif",
  "role": "employee",
  "organization_id": "uuid-organisation",
  "organization": {
    "id": "uuid-organisation",
    "name": "Organisation Exemple"
  }
}
```

- Valeurs de `role` reconnues : `"owner"`, `"admin"`, `"director"`, `"manager"`, `"project_lead"`, `"employee"`, `"external"`.
- Toute vérification d'accès et tout filtrage par `organization_id` doivent être appliqués côté FastAPI à chaque requête protégée.
