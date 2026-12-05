from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field

from app.schemas.meet import UserRole


@dataclass(frozen=True, slots=True)
class OrganizationMembership:
    organization_id: str
    role: UserRole
    department_id: str | None = None


@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    user_id: str
    display_name: str
    email: str | None = None
    memberships: dict[str, OrganizationMembership] = field(default_factory=dict)

    def get_membership(self, organization_id: str) -> OrganizationMembership | None:
        return self.memberships.get(organization_id)


class AuthContextProvider(ABC):
    """Pluggable contract allowing Salif to plug central SMARTOFFICE auth/RBAC."""

    @abstractmethod
    async def authenticate_token(self, token: str) -> AuthenticatedUser:
        """Validate Bearer JWT / session token and return verified user identity."""

    @abstractmethod
    async def resolve_org_membership(
        self,
        user: AuthenticatedUser,
        organization_id: str,
    ) -> OrganizationMembership | None:
        """Verify on the server that `user` belongs to `organization_id`."""
