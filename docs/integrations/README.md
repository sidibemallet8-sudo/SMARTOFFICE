# Architecture des intégrations — SMARTOFFICE

Ce répertoire documente la séparation stricte entre la configuration publique du frontend React et les secrets privés du backend Python FastAPI.

## Principes de sécurité

1. **Aucune clé secrète dans le navigateur** :
   - Les variables `VITE_*` sont compilées dans le code client et lisibles par tout utilisateur.
   - L'adresse publique du backend est centralisée dans `src/config/backend.ts` (`BACKEND_URL`), et les variables `VITE_*` éventuelles ne doivent contenir que des indicateurs publics non confidentiels.
2. **Contrôle serveur obligatoire** :
   - Toutes les clés API tierces, identifiants PostgreSQL, secrets JWT et jetons WOPI/ONLYOFFICE résident exclusivement dans l'environnement du serveur backend (`backend/.env`).
   - Les rôles, permissions et l'appartenance à une organisation (`organization_id`) sont vérifiés côté FastAPI à chaque requête.
3. **Environnement technique LIA** :
   - Les diagnostics d'état système (`GET /`, `GET /health`, `GET /health/database`), l'historique d'erreurs techniques et l'état des intégrations sont regroupés dans **LIA** (`/lia`), inaccessible aux utilisateurs standards.

## Intégration bureautique prévue (SMART DRIVE)

- **Fournisseur principal retenu : ONLYOFFICE DocumentServer** via API DocumentServer et signature JWT (`HS256`) côté backend (`OFFICE_PROVIDER="onlyoffice"`, `ONLYOFFICE_DOCUMENT_SERVER_URL`).
- **Compatibilité secondaire préparée dans les types frontend (`driveContracts.ts`)** : Collabora Online (WOPI) reste reconnu dans le modèle frontend mais n'est pas le fournisseur cible principal de déploiement.
- Le frontend expose uniquement un conteneur d'édition préparé recevant une session signée par le backend (`{ provider, editorUrl, accessToken, expiresAt }`) ; aucun secret d'édition n'est stocké côté client.
