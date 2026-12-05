from __future__ import annotations

from fastapi import status

from app.auth.interfaces import AuthenticatedUser, OrganizationMembership
from app.core.exceptions import SmartMeetError
from app.db.models import MeetAccessRequest, MeetRoom

ORG_LEADERSHIP_ROLES = {"owner", "admin", "director"}
ORG_ADMIN_ROLES = {"owner", "admin"}
ORG_MODERATOR_ROLES = {"owner", "admin", "director", "manager"}


def assert_can_create_org_room(
    membership: OrganizationMembership,
    security_level: str,
) -> None:
    if membership.role == "external":
        raise SmartMeetError(
            status.HTTP_403_FORBIDDEN,
            "Un collaborateur externe ne peut pas créer une salle organisationnelle.",
        )
    if security_level == "directors_only" and membership.role not in ORG_LEADERSHIP_ROLES:
        raise SmartMeetError(
            status.HTTP_403_FORBIDDEN,
            "Seuls les rôles owner, admin ou director peuvent créer une salle réservée à la direction.",
        )


def can_view_org_room(
    room: MeetRoom,
    user: AuthenticatedUser,
    membership: OrganizationMembership,
    access_request: MeetAccessRequest | None = None,
) -> bool:
    if room.scope != "organization" or room.organization_id != membership.organization_id:
        return False
    if room.host_user_id == user.user_id:
        return True
    if room.security_level == "directors_only":
        return membership.role in ORG_LEADERSHIP_ROLES
    if room.security_level == "private_invite":
        return (
            membership.role in ORG_ADMIN_ROLES
            or user.user_id in (room.invited_member_ids or [])
            or (access_request is not None and access_request.status == "approved")
        )
    if room.security_level == "department_only":
        if membership.role in ORG_LEADERSHIP_ROLES:
            return True
        if user.user_id in (room.invited_member_ids or []):
            return True
        if room.department_id and membership.department_id == room.department_id:
            return True
        return access_request is not None and access_request.status == "approved"
    # host_approval rooms are discoverable by organization members so they can request entry
    return True


def assert_can_join_room(
    room: MeetRoom,
    user: AuthenticatedUser,
    membership: OrganizationMembership | None,
    access_request: MeetAccessRequest | None = None,
) -> None:
    if room.status == "ended":
        raise SmartMeetError(
            status.HTTP_409_CONFLICT,
            "Cette salle de réunion est clôturée.",
        )
    if room.engine_mode != "livekit":
        raise SmartMeetError(
            status.HTTP_400_BAD_REQUEST,
            "Cette salle utilise Google Meet externe et ne génère pas de jeton LiveKit.",
        )

    if room.scope == "solo":
        if room.host_user_id != user.user_id:
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Accès refusé : cette salle personnelle appartient à un autre utilisateur.",
            )
        return

    if membership is None or room.organization_id != membership.organization_id:
        raise SmartMeetError(
            status.HTTP_403_FORBIDDEN,
            "Accès refusé : adhésion à l'organisation requise.",
        )

    if room.host_user_id == user.user_id:
        return

    is_invited = user.user_id in (room.invited_member_ids or [])
    is_approved = access_request is not None and access_request.status == "approved"

    if room.security_level == "directors_only":
        if membership.role not in ORG_LEADERSHIP_ROLES:
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Accès refusé : salle strictement réservée à la direction.",
            )
        return

    if room.security_level == "private_invite":
        if not (is_invited or is_approved):
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Accès refusé : invitation nominative requise pour cette salle privée.",
            )
        return

    if room.security_level == "department_only":
        same_dept = bool(room.department_id and membership.department_id == room.department_id)
        if not (same_dept or is_invited or is_approved or membership.role in ORG_LEADERSHIP_ROLES):
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Accès refusé : cette salle est restreinte à un autre service.",
            )
        return

    if room.security_level == "host_approval":
        if not (is_invited or is_approved):
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Approbation de l'organisateur requise avant d'obtenir un jeton d'accès.",
            )


def assert_can_manage_access_requests(
    room: MeetRoom,
    user: AuthenticatedUser,
    membership: OrganizationMembership,
) -> None:
    if room.organization_id != membership.organization_id:
        raise SmartMeetError(status.HTTP_404_NOT_FOUND, "Salle introuvable dans cette organisation.")
    if room.host_user_id == user.user_id or membership.role in ORG_ADMIN_ROLES:
        return
    raise SmartMeetError(
        status.HTTP_403_FORBIDDEN,
        "Seul l'hôte ou un administrateur peut consulter ou valider les demandes d'accès.",
    )


def assert_can_close_room(
    room: MeetRoom,
    user: AuthenticatedUser,
    membership: OrganizationMembership | None,
) -> None:
    if room.scope == "solo":
        if room.host_user_id != user.user_id:
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Seul le propriétaire peut clôturer cette salle personnelle.",
            )
        return

    if membership is None or room.organization_id != membership.organization_id:
        raise SmartMeetError(status.HTTP_403_FORBIDDEN, "Accès organisationnel refusé.")
    if room.host_user_id == user.user_id or membership.role in ORG_LEADERSHIP_ROLES:
        return
    raise SmartMeetError(
        status.HTTP_403_FORBIDDEN,
        "Seul l'hôte ou la direction (owner/admin/director) peut clôturer cette salle.",
    )


def resolve_participant_role(
    room: MeetRoom,
    user: AuthenticatedUser,
    membership: OrganizationMembership | None,
) -> str:
    if room.host_user_id == user.user_id:
        return "host"
    if membership is None:
        return "participant"
    if membership.role in ORG_ADMIN_ROLES:
        return "moderator"
    if membership.role == "external":
        return "guest"
    return "participant"
