"""Encrypts secrets kept in `app_settings` (D61, D179): the Bale bot token now,
S3 credentials in P8. Decrypt only in memory, right before use; never log the
plaintext or the encrypted value.
"""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import Settings


def _fernet(settings: Settings) -> Fernet:
    # Fernet needs a 32-byte urlsafe-base64 key specifically; SETTINGS_ENCRYPTION_KEY
    # is just "a long random string" like JWT_SECRET, so derive a valid key from it.
    digest = hashlib.sha256(settings.encryption_key.encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt(value: str, settings: Settings) -> str:
    """`""` stays `""`: an unset secret needs no key and must not become a token."""
    if not value:
        return ""
    encrypted: bytes = _fernet(settings).encrypt(value.encode())
    return encrypted.decode()


def decrypt(token: str, settings: Settings) -> str:
    """Returns `""` for an empty or unreadable token instead of raising.

    A changed `SETTINGS_ENCRYPTION_KEY` or a hand-edited row must not crash the
    worker or the Settings page; it is the same as the secret never having been set.
    """
    if not token:
        return ""
    try:
        decrypted: bytes = _fernet(settings).decrypt(token.encode())
    except InvalidToken:
        return ""
    return decrypted.decode()
