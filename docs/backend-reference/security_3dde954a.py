
from pwdlib import PasswordHash

# Gestion du hachage des mots de passe
password_hash = PasswordHash.recommended()


def hacher_mot_de_passe(mot_de_passe: str) -> str:
    """Transforme un mot de passe en hash sécurisé."""
    return password_hash.hash(mot_de_passe)


def verifier_mot_de_passe(
    mot_de_passe: str,
    mot_de_passe_hash: str
) -> bool:
    """Vérifie un mot de passe avec son hash."""
    return password_hash.verify(mot_de_passe, mot_de_passe_hash)
