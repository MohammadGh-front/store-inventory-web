"""Bounded, atomic GnuPG archives. Subprocess errors never expose credentials.

Plaintext exists only in private temporary directories outside the web root and is
removed on every exit. Passphrases use stdin, never process arguments or files.
"""

import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import tarfile
from contextlib import suppress
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import BinaryIO

from app.core.config import Settings

IMAGE_NAME = re.compile(r"[0-9a-f]{32}\.webp\Z")


class ArchiveError(Exception):
    """A stable, non-secret error code safe for logs and the Admin dashboard."""


def private_directory(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    if path.is_symlink():
        raise ArchiveError("unsafe_directory")
    path.chmod(0o700)


def cleanup_work(settings: Settings) -> None:
    """Called only under the worker lock: discard plaintext left by a hard crash."""
    root = Path(settings.backup_dir).resolve()
    if not root.exists():
        return
    for path in root.iterdir():
        if re.fullmatch(r"\.(work|restore)-[a-zA-Z0-9_]+", path.name):
            if path.is_symlink() or not path.resolve().is_relative_to(root):
                raise ArchiveError("unsafe_work_directory")
            if path.is_dir():
                shutil.rmtree(path)


def pg_environment(settings: Settings) -> dict[str, str]:
    return {
        "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
        "PGHOST": settings.postgres_host,
        "PGPORT": str(settings.postgres_port),
        "PGUSER": settings.postgres_user,
        "PGPASSWORD": settings.postgres_password.get_secret_value(),
        "PGDATABASE": settings.postgres_db,
        "PGCONNECT_TIMEOUT": "10",
    }


def _command(
    args: list[str],
    settings: Settings,
    *,
    secret: bytes | None = None,
    env: dict[str, str] | None = None,
    stdin: BinaryIO | None = None,
) -> None:
    try:
        subprocess.run(
            args,
            input=secret,
            stdin=stdin,
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
            timeout=settings.backup_command_timeout_seconds,
        )
    except (OSError, subprocess.SubprocessError) as error:
        raise ArchiveError(f"{Path(args[0]).name}_failed") from error


def digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def dump_database(settings: Settings, work: Path) -> None:
    raw = work / "db.sql"
    _command(
        ["pg_dump", "--no-owner", "--no-acl", "--clean", "--if-exists", "--file", str(raw)],
        settings,
        env=pg_environment(settings),
    )
    with raw.open("rb") as source, gzip.open(work / "db.sql.gz", "wb") as target:
        shutil.copyfileobj(source, target)
    raw.unlink()


def pack(settings: Settings, work: Path) -> Path:
    media = Path(settings.media_dir)
    if not media.is_dir() or media.is_symlink():
        raise ArchiveError("media_unavailable")
    files = list(media.iterdir())
    if any(p.is_symlink() or not p.is_file() or not IMAGE_NAME.fullmatch(p.name) for p in files):
        raise ArchiveError("unsafe_media_file")
    hashes = {"db.sql.gz": digest(work / "db.sql.gz")}
    hashes.update({f"uploads/{p.name}": digest(p) for p in files})
    manifest = {
        "version": 1,
        "database": settings.postgres_db,
        "files": hashes,
    }
    (work / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    archive = work / "archive.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        tar.add(work / "db.sql.gz", arcname="db.sql.gz", recursive=False)
        tar.add(work / "manifest.json", arcname="manifest.json", recursive=False)
        for image in files:
            tar.add(image, arcname=f"uploads/{image.name}", recursive=False)
    return archive


def crypt(settings: Settings, source: Path, target: Path, *, decrypt: bool) -> None:
    operation = ["--decrypt"] if decrypt else ["--cipher-algo", "AES256", "--symmetric"]
    # gpg-agent uses Unix-domain sockets; a deeply nested backup directory can
    # exceed their path limit. Its empty private keyring uses a short /tmp path.
    with TemporaryDirectory(prefix="inventory-gpg-") as runtime:
        try:
            _command(
                [
                    "gpg",
                    "--no-options",
                    "--homedir",
                    runtime,
                    "--batch",
                    "--yes",
                    "--pinentry-mode",
                    "loopback",
                    "--no-symkey-cache",
                    "--passphrase-fd",
                    "0",
                    "--output",
                    str(target),
                    *operation,
                    str(source),
                ],
                settings,
                secret=(settings.backup_key + "\n").encode(),
            )
        finally:
            with suppress(OSError, subprocess.SubprocessError):
                subprocess.run(
                    ["gpgconf", "--homedir", runtime, "--kill", "gpg-agent"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=10,
                )
    target.chmod(0o600)


def encrypt_archive(settings: Settings, work: Path, destination: Path) -> None:
    partial = destination.with_suffix(".partial")
    try:
        crypt(settings, work / "archive.tar.gz", partial, decrypt=False)
        with partial.open("rb") as stream:
            os.fsync(stream.fileno())
        os.replace(partial, destination)
    finally:
        partial.unlink(missing_ok=True)


def create_archive(settings: Settings, destination: Path) -> str:
    """CLI safety-backup path; the worker uses these same steps with stage updates."""
    private_directory(destination.parent)
    with TemporaryDirectory(prefix=".work-", dir=settings.backup_dir) as temporary:
        work = Path(temporary)
        dump_database(settings, work)
        pack(settings, work)
        encrypt_archive(settings, work, destination)
    return digest(destination)


def unpack(settings: Settings, source: Path, work: Path) -> None:
    """Validate the entire archive and hashes before changing either DB or media."""
    decrypted = work / "archive.tar.gz"
    crypt(settings, source, decrypted, decrypt=True)
    names: set[str] = set()
    total = 0
    with tarfile.open(decrypted, "r:gz") as tar:
        for member in tar:
            name = member.name
            valid = name in {"db.sql.gz", "manifest.json"} or (
                name.startswith("uploads/") and IMAGE_NAME.fullmatch(name[8:]) is not None
            )
            total += member.size
            if (
                not valid
                or name in names
                or not member.isfile()
                or total > settings.backup_max_unpacked_bytes
                or (name == "manifest.json" and member.size > 1024**2)
            ):
                raise ArchiveError("invalid_archive")
            names.add(name)
            target = work / name
            target.parent.mkdir(exist_ok=True, mode=0o700)
            stream = tar.extractfile(member)
            if stream is None:
                raise ArchiveError("invalid_archive")
            with stream, target.open("xb") as output:
                shutil.copyfileobj(stream, output)
    if not {"db.sql.gz", "manifest.json"} <= names:
        raise ArchiveError("invalid_archive")
    manifest = json.loads((work / "manifest.json").read_text(encoding="utf-8"))
    hashes = manifest.get("files", {})
    if manifest.get("version") != 1 or set(hashes) != names - {"manifest.json"}:
        raise ArchiveError("invalid_manifest")
    if any(digest(work / name) != checksum for name, checksum in hashes.items()):
        raise ArchiveError("checksum_mismatch")
    # Bound the inner gzip as well, so a tiny nested gzip cannot exhaust disk.
    count = 0
    with gzip.open(work / "db.sql.gz", "rb") as compressed, (work / "db.sql").open("xb") as raw:
        while chunk := compressed.read(1024**2):
            count += len(chunk)
            if count > settings.backup_max_unpacked_bytes:
                raise ArchiveError("archive_too_large")
            raw.write(chunk)
    (work / "uploads").mkdir(exist_ok=True, mode=0o700)


def restore_database(settings: Settings, work: Path) -> None:
    with (work / "db.sql").open("rb") as stream:
        _command(
            ["psql", "--no-psqlrc", "--single-transaction", "--set", "ON_ERROR_STOP=1"],
            settings,
            env=pg_environment(settings),
            stdin=stream,
        )


def restore_images(settings: Settings, work: Path) -> None:
    """The API is stopped. Keep the volume mount itself and replace its contents."""
    media = Path(settings.media_dir)
    if media.is_symlink() or not media.is_dir():
        raise ArchiveError("unsafe_media_directory")
    for existing in media.iterdir():
        if existing.is_symlink() or not existing.is_file():
            raise ArchiveError("unsafe_media_file")
    for existing in media.iterdir():
        existing.unlink()
    for image in (work / "uploads").iterdir():
        shutil.copyfile(image, media / image.name)
