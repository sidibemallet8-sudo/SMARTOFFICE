
import psycopg
from fastapi import Depends, FastAPI, HTTPException

from database import get_db_connection
from security import hacher_mot_de_passe
from schemas import InscriptionUtilisateur, UtilisateurReponse
from security import verifier_mot_de_passe
from auth import creer_jeton_acces, verifier_jeton_acces
from schemas import ConnexionUtilisateur
import jwt
from uuid import UUID
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

app = FastAPI(
    title="SMARTOFFICE",
    description="Plateforme intelligente de gestion du travail",
    version="1.0.0"
)
securite = HTTPBearer()

def obtenir_utilisateur_connecte(
    identifiants: HTTPAuthorizationCredentials = Depends(securite)
):
    jeton = identifiants.credentials

    try:
        contenu = verifier_jeton_acces(jeton)
        identifiant = UUID(contenu["sub"])
    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Jeton invalide ou expire"
        )

    with get_db_connection() as conn:
        utilisateur = conn.execute(
            """
            SELECT id, nom, prenom, email, statut
            FROM smartoffice.utilisateurs
            WHERE id = %s
            """,
            (identifiant,)
        ).fetchone()

    if not utilisateur or utilisateur[4] != "actif":
        raise HTTPException(
            status_code=401,
            detail="Utilisateur non autorise"
        )

    return {
        "id": str(utilisateur[0]),
        "nom": utilisateur[1],
        "prenom": utilisateur[2],
        "email": utilisateur[3],
        "statut": utilisateur[4]
    }


@app.get("/")
def accueil():
    return {
        "message": "Bienvenue sur SMARTOFFICE",
        "statut": "operationnel"
    }


@app.get("/health")
def verification():
    return {
        "status": "ok",
        "application": "SMARTOFFICE"
    }


@app.get("/health/database")
def verification_database():
    try:
        with get_db_connection() as conn:
            resultat = conn.execute(
                "SELECT current_database(), current_user"
            ).fetchone()

        return {
            "status": "ok",
            "database": resultat[0],
            "user": resultat[1]
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Connexion a la base de donnees indisponible"
        )


@app.post(
    "/auth/register",
    response_model=UtilisateurReponse,
    status_code=201
)
def inscrire_utilisateur(donnees: InscriptionUtilisateur):
    nom = donnees.nom.strip()
    prenom = donnees.prenom.strip()
    email = str(donnees.email).strip().lower()

    if not nom or not prenom:
        raise HTTPException(
            status_code=422,
            detail="Le nom et le prenom sont obligatoires"
        )

    mot_de_passe_hash = hacher_mot_de_passe(
        donnees.mot_de_passe
    )

    try:
        with get_db_connection() as conn:
            utilisateur = conn.execute(
                """
                INSERT INTO smartoffice.utilisateurs
                    (nom, prenom, email, mot_de_passe_hash)
                VALUES
                    (%s, %s, %s, %s)
                RETURNING id, nom, prenom, email, statut
                """,
                (nom, prenom, email, mot_de_passe_hash)
            ).fetchone()

        return {
            "id": str(utilisateur[0]),
            "nom": utilisateur[1],
            "prenom": utilisateur[2],
            "email": utilisateur[3],
            "statut": utilisateur[4]
        }

    except psycopg.errors.UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="Cette adresse email est deja utilisee"
        )
@app.post("/auth/login")
def connecter_utilisateur(donnees: ConnexionUtilisateur):
    email = str(donnees.email).strip().lower()

    with get_db_connection() as conn:
        utilisateur = conn.execute(
            """
            SELECT id, mot_de_passe_hash, statut
            FROM smartoffice.utilisateurs
            WHERE lower(email) = lower(%s)
            """,
            (email,)
        ).fetchone()

    if (
        not utilisateur
        or utilisateur[2] != "actif"
        or not verifier_mot_de_passe(
            donnees.mot_de_passe,
            utilisateur[1]
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Email ou mot de passe incorrect"
        )

    jeton = creer_jeton_acces(str(utilisateur[0]))

    return {
        "access_token": jeton,
        "token_type": "bearer"
    }

@app.get("/auth/me")
def profil_utilisateur(
    utilisateur: dict = Depends(obtenir_utilisateur_connecte)
):
    return utilisateur
