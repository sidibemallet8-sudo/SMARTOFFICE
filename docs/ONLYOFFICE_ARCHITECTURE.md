# SMARTOFFICE — Architecture Technique ONLYOFFICE DocumentServer & Collabora Online

> **Statut actuel :** Documentation d'architecture et contrats frontend préparés (`src/services/api/driveContracts.ts`, `src/services/api/driveService.ts`, `src/pages/drive/DrivePage.tsx`). **Aucun serveur ONLYOFFICE DocumentServer n'est installé dans ce dépôt.**

---

## 1. Principes d'intégration et sécurité

1. **Séparation des responsabilités :**
   - **Frontend SMARTOFFICE (React/Vite)** : Affiche l'état du connecteur (`VITE_OFFICE_EDITOR_PROVIDER`), demande une session d'édition authentifiée à FastAPI (`POST /organizations/{org_id}/drive/documents/{doc_id}/office-session`) et charge l'éditeur uniquement avec une URL signée et un jeton éphémère renvoyés par le serveur.
   - **Backend FastAPI (Salif)** : Génère la configuration DocumentServer, signe les charges utiles via `ONLYOFFICE_JWT_SECRET` (algorithme HS256), vérifie les permissions RBAC + cloisonnement `organization_id`, et reçoit le webhook `callbackUrl` lors de la sauvegarde du document.
   - **ONLYOFFICE DocumentServer (Docker indépendant)** : Exécuté sur un hôte ou conteneur dédié derrière un reverse proxy HTTPS (`https://office.votre-domaine.com`), jamais accessible sans JWT.

2. **Prérequis matériels recommandés (DocumentServer Docker) :**
   - **CPU** : 2 vCPU minimum (4 vCPU recommandés pour > 20 éditeurs simultanés)
   - **RAM** : 4 Go minimum (8 Go recommandés)
   - **Stockage** : 20 Go SSD minimum (cache temporaire de conversion et polices)
   - **Réseau** : TLS/HTTPS obligatoire entre le navigateur, FastAPI et DocumentServer (les téléchargements de fichiers signés entre DocumentServer et FastAPI/S3 doivent utiliser des URLs internes sécurisées ou pré-signées à courte durée de vie).

---

## 2. Protocoles supportés

| Critère | ONLYOFFICE DocumentServer API (JWT) | Collabora Online (WOPI) |
| --- | --- | --- |
| Format principal | OOXML natif (`.docx`, `.xlsx`, `.pptx`) + ODF | ODF natif (`.odt`, `.ods`, `.odp`) + OOXML |
| Sécurité | JWT HS256 obligatoire sur `config` et `callback` | Jeton `access_token` WOPI + `CheckFileInfo` / `PutFile` |
| Sauvegarde | Webhook `callbackUrl` vers FastAPI (`status = 2` ou `6`) | `POST /wopi/files/{id}/contents` |
| Variable frontend | `VITE_OFFICE_EDITOR_PROVIDER="onlyoffice"` | `VITE_OFFICE_EDITOR_PROVIDER="collabora"` |

---

## 3. Flux complet d'ouverture et de sauvegarde (ONLYOFFICE)

```text
[Navigateur SMARTOFFICE]
   | 1. POST /organizations/{org_id}/drive/documents/{doc_id}/office-session (Bearer JWT utilisateur)
   v
[Backend FastAPI (Salif)]
   | 2. Vérifie membre + organization_id + ACL document
   | 3. Génère URL pré-signée de lecture (ex. 5 min) + clé de session document.key (unique par révision)
   | 4. Signe l'objet config DocumentServer avec ONLYOFFICE_JWT_SECRET
   v
[Navigateur SMARTOFFICE]
   | 5. Charge DocsAPI.DocEditor(containerId, signedConfig) depuis ONLYOFFICE_URL/web-apps/apps/api/documents/api.js
   v
[ONLYOFFICE DocumentServer]
   | 6. Télécharge le fichier source via config.document.url
   | 7. À la fermeture / sauvegarde forcée -> POST callbackUrl (FastAPI) avec Authorization: Bearer <JWT>
   v
[Backend FastAPI]
   | 8. Vérifie la signature JWT du callback
   | 9. Si status == 2 (prêt à sauvegarder) ou status == 6 (force save) :
   |    - Télécharge le nouveau binaire depuis payload.url
   |    - Enregistre une nouvelle révision (v1.1, v1.2...) dans S3/MinIO + PostgreSQL
   |    - Retourne {"error": 0}
```

---

## 4. Contrat API attendu côté FastAPI

### `POST /organizations/{org_id}/drive/documents/{doc_id}/office-session`
Réponse attendue par `driveService.createOfficeSession`:
```json
{
  "provider": "onlyoffice",
  "editorUrl": "https://office.exemple.com/...",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresAt": "2026-12-01T12:00:00Z"
}
```

### Variables d'environnement serveur requises (jamais dans le frontend)
- `OFFICE_PROVIDER=onlyoffice`
- `ONLYOFFICE_DOCUMENT_SERVER_URL=https://office.votre-domaine.com`
- `ONLYOFFICE_JWT_SECRET=<secret-aleatoire-long>`
- `ONLYOFFICE_JWT_ENABLED=true`
- `ONLYOFFICE_CALLBACK_BASE_URL=https://api.votre-domaine.com`

---

## 5. Règles de verrouillage et gestion de versions
- Chaque version validée d'un document possède un `document_key` immuable (ex. `{doc_id}_v{version_number}_{updated_timestamp}`).
- Si deux utilisateurs ouvrent la même version avec le même `document.key`, ONLYOFFICE active automatiquement la co-édition en temps réel.
- Lorsqu'une sauvegarde (`status == 2`) crée une nouvelle version en base PostgreSQL, le `document.key` suivant est incrémenté pour éviter tout conflit de cache côté DocumentServer.
