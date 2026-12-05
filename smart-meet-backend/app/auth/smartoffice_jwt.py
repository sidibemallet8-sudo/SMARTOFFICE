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

_ACTIVE_MEMBERSHIP_STATUSES = {"active", "approved"}
_INACTIVE_MEMBERSHIP_STATUSES = {
    "pending",
    "suspended",
    "revoked",
    "disabled",
    "rejected",
    "inactive",
}
_ALLOWED_ACCESS_TOKEN_TYPES = {"access", "access_token", "bearer", "jwt"}


def _require_non_empty_str(value: Any, field_name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise SmartMeetError(
            status.HTTP_401_UNAUTHORIZED,
            f"Claim JWT '{field_name}' invalide ou manquant.",
        )
    return value.strip()


def _optional_str(value: Any, field_name: str) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise SmartMeetError(
            status.HTTP_401_UNAUTHORIZED,
            f"Claim JWT '{field_name}' doit être une chaîne de caractères.",
        )
    clean = value.strip()
    return clean or None


def _validate_role(raw_role: Any, context_label: str) -> UserRole:
    if not isinstance(raw_role, str) or not raw_role.strip():
        raise SmartMeetError(
            status.HTTP_401_UNAUTHORIZED,
            f"Rôle organisationnel absent ou invalide ({context_label}).",
        )
    role_str = raw_role.strip().lower()
    if role_str not in _VALID_ROLES:
        raise SmartMeetError(
            status.HTTP_401_UNAUTHORIZED,
            f"Rôle organisationnel non reconnu ({context_label}).",
        )
    return role_str  # type: ignore[return-value]


def _is_entry_active(entry: dict[str, Any], context_label: str) -> bool:
    for bool_key in ("is_active", "isActive", "active"):
        if bool_key in entry and entry[bool_key] is not None:
            if not isinstance(entry[bool_key], bool):
                raise SmartMeetError(
                    status.HTTP_401_UNAUTHORIZED,
                    f"Indicateur '{bool_key}' invalide ({context_label}).",
                )
            if not entry[bool_key]:
                return False

    for status_key in ("status", "membership_status", "membershipStatus"):
        if status_key in entry and entry[status_key] is not None:
            raw_status = _require_non_empty_str(entry[status_key], f"{context_label}.{status_key}").lower()
            if raw_status in _ACTIVE_MEMBERSHIP_STATUSES:
                continue
            if raw_status in _INACTIVE_MEMBERSHIP_STATUSES:
                return False
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                f"Statut d'adhésion inconnu ({context_label}.{status_key}).",
            )
    return True


def _register_membership(
    memberships: dict[str, OrganizationMembership],
    inactive_org_ids: set[str],
    *,
    org_id: str,
    role: UserRole,
    department_id: str | None,
    is_active: bool,
) -> None:
    if not is_active:
        inactive_org_ids.add(org_id)
        memberships.pop(org_id, None)
        return

    if org_id in inactive_org_ids:
        raise SmartMeetError(
            status.HTTP_401_UNAUTHORIZED,
            f"Claims d'adhésion contradictoires pour l'organisation '{org_id}'.",
        )

    existing = memberships.get(org_id)
    if existing is not None:
        if existing.role != role or (
            department_id is not None
            and existing.department_id is not None
            and existing.department_id != department_id
        ):
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                f"Claims d'organisation incohérents pour '{org_id}'.",
            )
        return

    memberships[org_id] = OrganizationMembership(
        organization_id=org_id,
        role=role,
        department_id=department_id,
    )


def _extract_memberships(claims: dict[str, Any]) -> dict[str, OrganizationMembership]:
    memberships: dict[str, OrganizationMembership] = {}
    inactive_org_ids: set[str] = set()

    for container_key in ("organizations", "memberships"):
        if container_key not in claims or claims[container_key] is None:
            continue
        raw_orgs = claims[container_key]

        if isinstance(raw_orgs, list):
            for idx, item in enumerate(raw_orgs):
                if not isinstance(item, dict):
                    raise SmartMeetError(
                        status.HTTP_401_UNAUTHORIZED,
                        f"Structure '{container_key}[{idx}]' invalide dans le JWT.",
                    )
                raw_id = item.get("id")
                if raw_id is None:
                    raw_id = item.get("organization_id")
                if raw_id is None:
                    raw_id = item.get("organizationId")
                org_id = _require_non_empty_str(raw_id, f"{container_key}[{idx}].id")
                role = _validate_role(item.get("role"), f"{container_key}[{idx}]")
                dept = _optional_str(
                    item.get("departmentId")
                    if item.get("departmentId") is not None
                    else item.get("department_id")
                    if item.get("department_id") is not None
                    else item.get("department"),
                    f"{container_key}[{idx}].department",
                )
                active = _is_entry_active(item, f"{container_key}[{idx}]")
                _register_membership(
                    memberships,
                    inactive_org_ids,
                    org_id=org_id,
                    role=role,
                    department_id=dept,
                    is_active=active,
                )
        elif isinstance(raw_orgs, dict):
            for org_id_raw, item in raw_orgs.items():
                org_id = _require_non_empty_str(org_id_raw, f"{container_key}.key")
                if not isinstance(item, dict):
                    raise SmartMeetError(
                        status.HTTP_401_UNAUTHORIZED,
                        f"Structure '{container_key}[{org_id}]' invalide dans le JWT.",
                    )
                role = _validate_role(item.get("role"), f"{container_key}.{org_id}")
                dept = _optional_str(
                    item.get("departmentId")
                    if item.get("departmentId") is not None
                    else item.get("department_id")
                    if item.get("department_id") is not None
                    else item.get("department"),
                    f"{container_key}.{org_id}.department",
                )
                active = _is_entry_active(item, f"{container_key}.{org_id}")
                _register_membership(
                    memberships,
                    inactive_org_ids,
                    org_id=org_id,
                    role=role,
                    department_id=dept,
                    is_active=active,
                )
        else:
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                f"Claim JWT '{container_key}' doit être une liste ou un objet.",
            )

    if "org_roles" in claims and claims["org_roles"] is not None:
        raw_org_roles = claims["org_roles"]
        if not isinstance(raw_org_roles, dict):
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Claim JWT 'org_roles' doit être un objet {org_id: role}.",
            )
        for org_id_raw, role_or_obj in raw_org_roles.items():
            org_id = _require_non_empty_str(org_id_raw, "org_roles.key")
            if isinstance(role_or_obj, dict):
                role = _validate_role(role_or_obj.get("role"), f"org_roles.{org_id}")
                dept = _optional_str(
                    role_or_obj.get("departmentId")
                    if role_or_obj.get("departmentId") is not None
                    else role_or_obj.get("department_id"),
                    f"org_roles.{org_id}.department",
                )
                active = _is_entry_active(role_or_obj, f"org_roles.{org_id}")
            else:
                role = _validate_role(role_or_obj, f"org_roles.{org_id}")
                dept = None
                active = True
            _register_membership(
                memberships,
                inactive_org_ids,
                org_id=org_id,
                role=role,
                department_id=dept,
                is_active=active,
            )

    single_org_key = next(
        (k for k in ("organization_id", "organizationId", "org_id") if k in claims and claims[k] is not None),
        None,
    )
    if single_org_key is not None:
        single_org_id = _require_non_empty_str(claims[single_org_key], single_org_key)
        single_role = _validate_role(claims.get("role"), single_org_key)
        single_dept = _optional_str(
            claims.get("departmentId")
            if claims.get("departmentId") is not None
            else claims.get("department_id")
            if claims.get("department_id") is not None
            else claims.get("department"),
            "department",
        )
        single_active = _is_entry_active(
            {
                k: claims[k]
                for k in ("is_active", "isActive", "active", "membership_status", "membershipStatus", "org_status")
                if k in claims
            }
            if any(
                k in claims
                for k in ("is_active", "isActive", "active", "membership_status", "membershipStatus", "org_status")
            )
            else {},
            single_org_key,
        )
        if "org_status" in claims and claims["org_status"] is not None:
            org_status = _require_non_empty_str(claims["org_status"], "org_status").lower()
            if org_status in _INACTIVE_MEMBERSHIP_STATUSES:
                single_active = False
            elif org_status not in _ACTIVE_MEMBERSHIP_STATUSES:
                raise SmartMeetError(
                    status.HTTP_401_UNAUTHORIZED,
                    "Statut 'org_status' invalide dans le jeton.",
                )

        _register_membership(
            memberships,
            inactive_org_ids,
            org_id=single_org_id,
            role=single_role,
            department_id=single_dept,
            is_active=single_active,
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
            if alg == "NONE":
                raise SmartMeetError(
                    status.HTTP_503_SERVICE_UNAVAILABLE,
                    "Algorithme JWT 'none' interdit.",
                )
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
        is_central = self._settings.auth_mode == "central_jwt"
        raw_iss = self._settings.smartoffice_jwt_issuer or ""
        raw_aud = self._settings.smartoffice_jwt_audience or ""
        issuers = [item.strip() for item in raw_iss.split(",") if item.strip()]
        audiences = [item.strip() for item in raw_aud.split(",") if item.strip()]

        if is_central and (not issuers or not audiences):
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Configuration JWT centrale incomplète : SMARTOFFICE_JWT_ISSUER et SMARTOFFICE_JWT_AUDIENCE sont obligatoires en mode central_jwt.",
            )

        required_claims = ["sub", "exp", "iss", "aud"] if is_central else ["sub", "exp"]
        decode_kwargs: dict[str, Any] = {
            "algorithms": algorithms,
            "leeway": self._settings.smartoffice_jwt_leeway_seconds,
            "options": {
                "require": required_claims,
                "verify_signature": True,
                "verify_exp": True,
                "verify_nbf": True,
                "verify_iat": True,
                "verify_iss": is_central,
                "verify_aud": is_central,
            },
        }
        if is_central:
            decode_kwargs["issuer"] = issuers[0] if len(issuers) == 1 else issuers
            decode_kwargs["audience"] = audiences[0] if len(audiences) == 1 else audiences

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

        if not isinstance(claims, dict):
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Payload JWT invalide.",
            )

        # Reject refresh tokens or non-access tokens masquerading as Bearer access tokens
        for type_key in ("token_type", "type", "tokenUse"):
            if type_key in claims and claims[type_key] is not None:
                token_type = _require_non_empty_str(claims[type_key], type_key).lower()
                if token_type not in _ALLOWED_ACCESS_TOKEN_TYPES:
                    raise SmartMeetError(
                        status.HTTP_401_UNAUTHORIZED,
                        "Type de jeton non autorisé pour l'authentification API.",
                    )

        user_id = _require_non_empty_str(claims.get("sub"), "sub")

        first = _optional_str(
            claims.get("first_name") if "first_name" in claims else claims.get("firstName"),
            "first_name",
        ) or ""
        last = _optional_str(
            claims.get("last_name") if "last_name" in claims else claims.get("lastName"),
            "last_name",
        ) or ""
        full_name = " ".join(part for part in (first, last) if part)
        email = _optional_str(claims.get("email"), "email")
        explicit_name = (
            _optional_str(claims.get("name"), "name")
            or _optional_str(claims.get("display_name"), "display_name")
            or _optional_str(claims.get("displayName"), "displayName")
        )
        display_name = explicit_name or full_name or email or user_id

        memberships = _extract_memberships(claims)

        return AuthenticatedUser(
            user_id=user_id,
            display_name=display_name,
            email=email,
            memberships=memberships,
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
        "token_type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "organizations": organizations or [],
    }
    if email:
        payload["email"] = email

    token = jwt.encode(payload, settings.effective_dev_jwt_secret, algorithm="HS256")
    return token, expires_at
