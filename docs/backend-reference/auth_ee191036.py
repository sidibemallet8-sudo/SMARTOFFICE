
import os
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("JWT_SECRET_KEY")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

if not SECRET_KEY or len(SECRET_KEY) < 64:
    raise RuntimeError("Cle JWT absente ou insuffisamment longue")


def creer_jeton_acces(
    identifiant_utilisateur: str,
    duree: timedelta | None = None
) -> str:
    expiration = datetime.now(timezone.utc) + (
        duree or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )

    donnees = {
        "sub": identifiant_utilisateur,
        "exp": expiration
    }

    return jwt.encode(donnees, SECRET_KEY, algorithm=ALGORITHM)


def verifier_jeton_acces(jeton: str) -> dict:
    return jwt.decode(
        jeton,
        SECRET_KEY,
        algorithms=[ALGORITHM]
    )
