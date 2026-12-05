from __future__ import annotations

from fastapi import APIRouter, Depends, status

from app.auth.smartoffice_jwt import issue_dev_jwt
from app.core.config import Settings, get_settings
from app.core.exceptions import SmartMeetError
from app.schemas.meet import DevTokenIssueRequest, DevTokenIssueResponse

router = APIRouter(prefix="/auth/dev", tags=["Dev Auth"])


@router.post("/token", response_model=DevTokenIssueResponse)
def create_dev_token(
    payload: DevTokenIssueRequest,
    settings: Settings = Depends(get_settings),
) -> DevTokenIssueResponse:
    if not settings.dev_auth_enabled:
        raise SmartMeetError(
            status.HTTP_403_FORBIDDEN,
            "L'émission de jetons dev est désactivée.",
        )

    token, expires_at = issue_dev_jwt(
        settings,
        user_id=payload.userId,
        display_name=payload.displayName,
        email=payload.email,
        organizations=[org.model_dump() for org in payload.organizations],
    )
    return DevTokenIssueResponse(accessToken=token, expiresAt=expires_at)
