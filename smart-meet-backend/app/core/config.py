from __future__ import annotations

import json
import secrets
from functools import lru_cache
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "SMART MEET Backend"
    app_env: Literal["development", "test", "staging", "production"] = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8010
    log_level: str = "INFO"

    database_url: str = "postgresql+psycopg://smartmeet:smartmeet@localhost:5432/smartmeet"
    db_echo: bool = False

    cors_allow_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Authentication (Salif central JWT integration or standalone dev JWT)
    auth_mode: Literal["central_jwt", "dev_jwt"] = "dev_jwt"
    allow_dev_auth: bool = True
    smartoffice_jwt_secret: str = ""
    smartoffice_jwt_public_key: str = ""
    smartoffice_jwt_algorithm: str = "HS256"
    smartoffice_jwt_issuer: str | None = None
    smartoffice_jwt_audience: str | None = None
    smartoffice_jwt_leeway_seconds: int = Field(default=30, ge=0, le=300)
    dev_jwt_secret: str = ""
    dev_jwt_ttl_seconds: int = 3600

    # Ephemeral runtime fallbacks only for dev/test when secrets are unset
    _ephemeral_dev_secret: str = secrets.token_urlsafe(48)
    _ephemeral_oauth_fernet_key: bytes = secrets.token_bytes(32)

    # LiveKit SFU configuration
    livekit_url: str = "wss://octa-nmxvt0o4.livekit.cloud"
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    livekit_token_ttl_seconds: int = Field(default=900, ge=60, le=3600)

    # Optional TURN media relay configuration
    turn_urls: str = ""
    turn_secret: str = ""

    # Server-side Google Meet / Calendar OAuth 2.0 configuration
    google_calendar_api_enabled: bool = False
    google_oauth_client_id: str = ""
    google_oauth_client_secret: str = ""
    google_oauth_redirect_uri: str = "http://localhost:8010/me/meet/oauth/google/callback"
    google_oauth_scopes: str = (
        "openid email profile https://www.googleapis.com/auth/calendar.events"
    )
    frontend_oauth_return_url: str = "http://localhost:3000/tools/meet"
    meet_oauth_encryption_key: str = ""

    # Rate limits (requests per minute)
    rate_limit_token_per_minute: int = Field(default=20, ge=1, le=600)
    rate_limit_default_per_minute: int = Field(default=120, ge=10, le=5000)

    @field_validator("livekit_url")
    @classmethod
    def validate_livekit_url(cls, value: str) -> str:
        clean = value.strip().rstrip("/")
        if not clean:
            return ""
        parsed = urlparse(clean)
        if parsed.scheme not in {"ws", "wss"} or not parsed.netloc:
            raise ValueError("LIVEKIT_URL must be a valid ws:// or wss:// URL.")
        return clean

    @model_validator(mode="after")
    def validate_central_jwt_claims_config(self) -> Settings:
        if self.auth_mode == "central_jwt":
            raw_iss = self.smartoffice_jwt_issuer or ""
            raw_aud = self.smartoffice_jwt_audience or ""
            issuers = [item.strip() for item in raw_iss.split(",") if item.strip()]
            audiences = [item.strip() for item in raw_aud.split(",") if item.strip()]
            if not issuers:
                raise ValueError(
                    "SMARTOFFICE_JWT_ISSUER must be explicitly defined and non-empty when AUTH_MODE=central_jwt."
                )
            if not audiences:
                raise ValueError(
                    "SMARTOFFICE_JWT_AUDIENCE must be explicitly defined and non-empty when AUTH_MODE=central_jwt."
                )
        return self

    @property
    def livekit_http_url(self) -> str:
        if not self.livekit_url:
            return ""
        if self.livekit_url.startswith("wss://"):
            return "https://" + self.livekit_url[len("wss://") :]
        if self.livekit_url.startswith("ws://"):
            return "http://" + self.livekit_url[len("ws://") :]
        return self.livekit_url

    @property
    def cors_origins_list(self) -> list[str]:
        raw = self.cors_allow_origins.strip()
        if not raw:
            return []
        if raw.startswith("["):
            parsed = json.loads(raw)
            origins = [str(item).strip().rstrip("/") for item in parsed if str(item).strip()]
        else:
            origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]

        if self.app_env == "production" and "*" in origins:
            raise ValueError("Wildcard CORS ('*') is forbidden in production.")
        return origins

    @property
    def turn_urls_list(self) -> list[str]:
        raw = self.turn_urls.strip()
        if not raw:
            return []
        return [item.strip() for item in raw.split(",") if item.strip()]

    @property
    def google_oauth_scopes_list(self) -> list[str]:
        return [s.strip() for s in self.google_oauth_scopes.split() if s.strip()]

    @property
    def google_oauth_configured(self) -> bool:
        return bool(
            self.google_calendar_api_enabled
            and self.google_oauth_client_id.strip()
            and self.google_oauth_client_secret.strip()
            and self.google_oauth_redirect_uri.strip()
        )

    @property
    def livekit_configured(self) -> bool:
        return bool(
            self.livekit_url.strip()
            and self.livekit_api_key.strip()
            and self.livekit_api_secret.strip()
        )

    @property
    def dev_auth_enabled(self) -> bool:
        return self.allow_dev_auth and self.app_env in {"development", "test"}

    @property
    def effective_dev_jwt_secret(self) -> str:
        if self.dev_jwt_secret.strip():
            return self.dev_jwt_secret.strip()
        return self._ephemeral_dev_secret

    @property
    def effective_oauth_encryption_key(self) -> bytes:
        import base64

        return base64.urlsafe_b64encode(self._ephemeral_oauth_fernet_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
