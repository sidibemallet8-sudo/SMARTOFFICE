
from pydantic import BaseModel, EmailStr, Field


class InscriptionUtilisateur(BaseModel):
    nom: str = Field(min_length=2, max_length=100)
    prenom: str = Field(min_length=2, max_length=100)
    email: EmailStr
    mot_de_passe: str = Field(min_length=12, max_length=128)


class UtilisateurReponse(BaseModel):
    id: str
    nom: str
    prenom: str
    email: EmailStr
    statut: str
class ConnexionUtilisateur(BaseModel):
    email: EmailStr
    mot_de_passe: str = Field(min_length=1, max_length=128)
