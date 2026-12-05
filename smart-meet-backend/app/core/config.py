from __future__ import annotations

import json
import secrets
from functools import lru_cache
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, field_validator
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
    smartoffice_jwt_issuer: str = "smartoffice-backend"
    smartoffice_jwt_audience: str = "smartoffice-clients"
    dev_jwt_secret: str = ""
    dev_jwt_ttl_seconds: int = 3600

    # Ephemeral runtime fallback only for dev/test when dev_jwt_secret is unset
    _ephemeral_dev_secret: str = secrets.token_urlsafe(48)

    # LiveKit SFU configuration
    livekit_url: str = "wss://octa-nmxvt0o4.livekit.cloud"
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    livekit_token_ttl_seconds: int = Field(default=900, ge=60, le=3600)

    # Optional TURN media relay configuration
    turn_urls: str = ""
    turn_secret: str = ""

    # Optional external Google Meet / Calendar API configuration
    google_calendar_api_enabled: bool = False
    google_oauth_client_id: str = ""
    google_oauth_client_secret: str = ""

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


@lru_cache
def get_settings() -> Settings:
    return Settings()
