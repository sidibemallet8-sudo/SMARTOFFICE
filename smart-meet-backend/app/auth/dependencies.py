from __future__ import annotations

from fastapi import Depends, HTTPException, Path, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth.interfaces import (
    AuthContextProvider,
    AuthenticatedUser,
    OrganizationMembership,
)
from app.auth.smartoffice_jwt import SmartOfficeJwtAuthProvider
from app.core.config import Settings, get_settings

_bearer_scheme = HTTPBearer(auto_error=False)


def get_auth_provider(
    settings: Settings = Depends(get_settings),
) -> AuthContextProvider:
    return SmartOfficeJwtAuthProvider(settings)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    auth_provider: AuthContextProvider = Depends(get_auth_provider),
) -> AuthenticatedUser:
    if not credentials or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentification Bearer requise.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return await auth_provider.authenticate_token(credentials.credentials)


async def require_org_membership(
    org_id: str = Path(..., min_length=1, max_length=120),
    current_user: AuthenticatedUser = Depends(get_current_user),
    auth_provider: AuthContextProvider = Depends(get_auth_provider),
) -> OrganizationMembership:
    clean_org_id = org_id.strip()
    if not clean_org_id or any(ch in clean_org_id for ch in ("/", "\\", "\r", "\n", "\x00")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Identifiant d'organisation invalide.",
        )

    membership = await auth_provider.resolve_org_membership(current_user, clean_org_id)
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accès refusé : vous n'êtes pas membre vérifié de cette organisation.",
        )
    return membership
