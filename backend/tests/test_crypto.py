from pydantic import SecretStr

from app.core.config import Settings
from app.core.crypto import decrypt, encrypt


def make_settings(key: str = "a-test-encryption-key-0123456789") -> Settings:
    return Settings(
        postgres_user="u",
        postgres_password=SecretStr("p"),
        postgres_db="d",
        settings_encryption_key=SecretStr(key),
    )


def test_a_secret_round_trips_through_encrypt_and_decrypt() -> None:
    settings = make_settings()
    encrypted = encrypt("a-real-bale-bot-token", settings)
    assert encrypted != "a-real-bale-bot-token"  # never stored as plaintext
    assert decrypt(encrypted, settings) == "a-real-bale-bot-token"


def test_an_empty_secret_stays_empty_in_both_directions() -> None:
    settings = make_settings()
    assert encrypt("", settings) == ""
    assert decrypt("", settings) == ""


def test_decrypting_with_the_wrong_key_gives_an_empty_string_not_an_error() -> None:
    key_one = make_settings("key-one-0123456789abcdefghijklmnop")
    key_two = make_settings("key-two-0123456789abcdefghijklmnop")
    encrypted = encrypt("a-real-bale-bot-token", key_one)
    assert decrypt(encrypted, key_two) == ""


def test_decrypting_garbage_gives_an_empty_string_not_an_error() -> None:
    assert decrypt("not a real fernet token", make_settings()) == ""
