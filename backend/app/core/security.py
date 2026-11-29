import hashlib
import secrets
import unicodedata
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import Settings

_hasher = PasswordHasher()  # Argon2id with the library's current recommended parameters
_DUMMY_HASH = _hasher.hash("dummy-password-for-timing")
_JWT_ALGORITHM = "HS256"

USERNAME_MIN_LENGTH = 3
USERNAME_MAX_LENGTH = 32
_USERNAME_PUNCTUATION = "._-"
# Arabic letters that look identical to their Persian forms, and digit forms (D120).
_LOOKALIKES = str.maketrans(
    {
        "ي": "ی",
        "ى": "ی",
        "ك": "ک",
        **{chr(0x06F0 + i): str(i) for i in range(10)},  # Persian digits
        **{chr(0x0660 + i): str(i) for i in range(10)},  # Arabic-Indic digits
    }
)


def now_utc() -> datetime:
    return datetime.now(UTC)


def normalize_username(raw: str) -> str:
    """Return the comparison form of a username; look-alike spellings collapse to one."""
    text = unicodedata.normalize("NFKC", raw).translate(_LOOKALIKES).casefold()
    # Drop whitespace and invisible format characters such as the zero-width non-joiner.
    return "".join(
        char for char in text if not char.isspace() and unicodedata.category(char) != "Cf"
    )


def validate_username(raw: str) -> str:
    """Return the normalized username, or raise ValueError with the reason."""
    normalized = normalize_username(raw)
    if not USERNAME_MIN_LENGTH <= len(normalized) <= USERNAME_MAX_LENGTH:
        raise ValueError(
            f"Username must be {USERNAME_MIN_LENGTH}-{USERNAME_MAX_LENGTH} characters long"
        )
    if not all(char.isalnum() or char in _USERNAME_PUNCTUATION for char in normalized):
        raise ValueError("Username may contain only letters, digits, '.', '_' and '-'")
    return normalized


def password_problems(password: str, settings: Settings) -> list[str]:
    """Return the password rules (D52) that `password` breaks, as stable codes."""
    problems = []
    if len(password) < settings.password_min_length:
        problems.append("too_short")
    if len(password) > 128:
        problems.append("too_long")
    if not any(char.isupper() for char in password):
        problems.append("needs_uppercase")
    if not any(char.islower() for char in password):
        problems.append("needs_lowercase")
    if not any(char.isdigit() for char in password):
        problems.append("needs_digit")
    return problems


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Verify in roughly constant time; a missing account still costs one hash."""
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and bool(password_hash)
    except (VerificationError, InvalidHashError):
        return False


def new_refresh_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_access_token(user_id: int, session_id: uuid.UUID, settings: Settings) -> str:
    now = now_utc()
    payload = {
        "sub": str(user_id),
        "sid": str(session_id),
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
    }
    return jwt.encode(payload, settings.jwt_key, algorithm=_JWT_ALGORITHM)


def read_access_token(token: str, settings: Settings) -> uuid.UUID | None:
    """Return the session id of a valid, unexpired access token."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_key,
            algorithms=[_JWT_ALGORITHM],
            options={"require": ["exp", "sub", "sid"]},
        )
        return uuid.UUID(payload["sid"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        return None
