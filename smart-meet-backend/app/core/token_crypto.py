from __future__ import annotations

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken
from fastapi import status

from app.core.config import Settings
from app.core.exceptions import SmartMeetError


def _derive_fernet_key(raw_key: str) -> bytes:
    clean = raw_key.strip()
    if len(clean) == 44:
        try:
            Fernet(clean.encode("utf-8"))
            return clean.encode("utf-8")
        except Exception:
            pass
    if len(clean) < 32:
        raise SmartMeetError(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "MEET_OAUTH_ENCRYPTION_KEY doit contenir au moins 32 caractères.",
        )
    digest = hashlib.sha256(clean.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest)


class OAuthTokenCipher:
    """Authenticated symmetric encryption (Fernet AES-CBC + HMAC-SHA256) for stored OAuth tokens."""

    def __init__(self, settings: Settings) -> None:
        raw_key = settings.meet_oauth_encryption_key.strip()
        if raw_key:
            key_bytes = _derive_fernet_key(raw_key)
        elif settings.app_env in {"development", "test"}:
            key_bytes = settings.effective_oauth_encryption_key
        else:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "MEET_OAUTH_ENCRYPTION_KEY requis en production pour chiffrer les jetons OAuth.",
            )
        self._fernet = Fernet(key_bytes)

    def encrypt(self, plaintext: str) -> bytes:
        return self._fernet.encrypt(plaintext.encode("utf-8"))

    def decrypt(self, ciphertext: bytes) -> str:
        try:
            return self._fernet.decrypt(ciphertext).decode("utf-8")
        except InvalidToken as exc:
            raise SmartMeetError(
                status.HTTP_412_PRECONDITION_FAILED,
                "Jeton Google OAuth illisible ou clé de chiffrement modifiée. Reconnectez votre compte Google.",
            ) from exc
