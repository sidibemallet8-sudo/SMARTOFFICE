from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import status

from app.auth.interfaces import (
    AuthContextProvider,
    AuthenticatedUser,
    OrganizationMembership,
)
from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.schemas.meet import UserRole

_VALID_ROLES: set[str] = {
    "owner",
    "admin",
    "director",
    "manager",
    "project_lead",
    "employee",
    "external",
}


def _normalize_role(raw_role: Any) -> UserRole:
    role_str = str(raw_role or "employee").strip().lower()
    if role_str not in _VALID_ROLES:
        return "employee"
    return role_str  # type: ignore[return-value]


def _extract_memberships(claims: dict[str, Any]) -> dict[str, OrganizationMembership]:
    memberships: dict[str, OrganizationMembership] = {}

    raw_orgs = claims.get("organizations")
    if isinstance(raw_orgs, list):
        for item in raw_orgs:
            if not isinstance(item, dict):
                continue
            org_id = str(item.get("id") or item.get("organization_id") or item.get("organizationId") or "").strip()
            if not org_id:
                continue
            dept = item.get("departmentId") or item.get("department_id") or item.get("department")
            memberships[org_id] = OrganizationMembership(
                organization_id=org_id,
                role=_normalize_role(item.get("role")),
                department_id=str(dept).strip() if dept else None,
            )
    elif isinstance(raw_orgs, dict):
        for org_id_raw, item in raw_orgs.items():
            org_id = str(org_id_raw).strip()
            if not org_id or not isinstance(item, dict):
                continue
            dept = item.get("departmentId") or item.get("department_id") or item.get("department")
            memberships[org_id] = OrganizationMembership(
                organization_id=org_id,
                role=_normalize_role(item.get("role")),
                department_id=str(dept).strip() if dept else None,
            )

    single_org_id = str(
        claims.get("organization_id") or claims.get("organizationId") or claims.get("org_id") or ""
    ).strip()
    if single_org_id and single_org_id not in memberships:
        dept = claims.get("departmentId") or claims.get("department_id") or claims.get("department")
        memberships[single_org_id] = OrganizationMembership(
            organization_id=single_org_id,
            role=_normalize_role(claims.get("role")),
            department_id=str(dept).strip() if dept else None,
        )

    return memberships


class SmartOfficeJwtAuthProvider(AuthContextProvider):
    """JWT authentication provider compatible with Salif central JWT and standalone dev JWT."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def _resolve_verification_key(self) -> tuple[str, list[str]]:
        if self._settings.auth_mode == "central_jwt":
            alg = self._settings.smartoffice_jwt_algorithm.upper()
            if alg.startswith("RS") or alg.startswith("ES"):
                key = self._settings.smartoffice_jwt_public_key.strip()
                if not key:
                    raise SmartMeetError(
                        status.HTTP_503_SERVICE_UNAVAILABLE,
                        "SMARTOFFICE_JWT_PUBLIC_KEY manquant pour la vérification JWT.",
                    )
                return key, [alg]
            key = self._settings.smartoffice_jwt_secret.strip()
            if not key:
                raise SmartMeetError(
                    status.HTTP_503_SERVICE_UNAVAILABLE,
                    "SMARTOFFICE_JWT_SECRET manquant pour la vérification JWT.",
                )
            return key, [alg]

        if not self._settings.dev_auth_enabled:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Le mode dev_jwt est désactivé hors environnement de développement/test.",
            )
        return self._settings.effective_dev_jwt_secret, ["HS256"]

    async def authenticate_token(self, token: str) -> AuthenticatedUser:
        key, algorithms = self._resolve_verification_key()
        decode_kwargs: dict[str, Any] = {
            "algorithms": algorithms,
            "options": {"require": ["sub", "exp"]},
        }
        if self._settings.auth_mode == "central_jwt":
            if self._settings.smartoffice_jwt_issuer:
                decode_kwargs["issuer"] = self._settings.smartoffice_jwt_issuer
            if self._settings.smartoffice_jwt_audience:
                decode_kwargs["audience"] = self._settings.smartoffice_jwt_audience

        try:
            claims = jwt.decode(token, key, **decode_kwargs)
        except jwt.ExpiredSignatureError as exc:
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Jeton d'authentification expiré.",
            ) from exc
        except jwt.PyJWTError as exc:
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Jeton d'authentification invalide.",
            ) from exc

        user_id = str(claims.get("sub") or "").strip()
        if not user_id:
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Identifiant utilisateur (sub) absent du jeton.",
            )

        first = str(claims.get("first_name") or claims.get("firstName") or "").strip()
        last = str(claims.get("last_name") or claims.get("lastName") or "").strip()
        full_name = " ".join(part for part in (first, last) if part)
        display_name = str(
            claims.get("name")
            or claims.get("display_name")
            or claims.get("displayName")
            or full_name
            or claims.get("email")
            or user_id
        ).strip()
        email = str(claims.get("email")).strip() if claims.get("email") else None

        return AuthenticatedUser(
            user_id=user_id,
            display_name=display_name,
            email=email,
            memberships=_extract_memberships(claims),
        )

    async def resolve_org_membership(
        self,
        user: AuthenticatedUser,
        organization_id: str,
    ) -> OrganizationMembership | None:
        return user.get_membership(organization_id)


def issue_dev_jwt(
    settings: Settings,
    *,
    user_id: str,
    display_name: str,
    email: str | None = None,
    organizations: list[dict[str, Any]] | None = None,
) -> tuple[str, datetime]:
    if not settings.dev_auth_enabled:
        raise SmartMeetError(
            status.HTTP_403_FORBIDDEN,
            "La génération de jetons de développement est désactivée.",
        )

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=settings.dev_jwt_ttl_seconds)
    payload: dict[str, Any] = {
        "sub": user_id,
        "name": display_name,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "organizations": organizations or [],
    }
    if email:
        payload["email"] = email

    token = jwt.encode(payload, settings.effective_dev_jwt_secret, algorithm="HS256")
    return token, expires_at
