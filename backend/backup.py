"""Developer-only backup restore and stability confirmation. See README §8.1."""

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any

from app.core import backup_archive, backup_restore
from app.core.config import get_settings


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    restoring = commands.add_parser("restore")
    restoring.add_argument("archive", type=Path)
    restoring.add_argument("--confirm-database", required=True)
    for name in ("confirm-stable", "resolve-failure"):
        commands.add_parser(name).add_argument("restore_id")
    commands.add_parser("list-restores")
    args = parser.parse_args(argv)
    settings = get_settings()
    result: dict[str, Any] | list[dict[str, Any]]
    try:
        if args.command == "restore":
            if args.confirm_database != settings.postgres_db:
                raise ValueError("database_confirmation_mismatch")
            result = asyncio.run(backup_restore.restore(settings, args.archive))
        elif args.command == "list-restores":
            result = backup_restore.journals(settings)
        else:
            result = asyncio.run(
                backup_restore.confirm(
                    settings,
                    args.restore_id,
                    recovered=args.command == "resolve-failure",
                )
            )
        print(json.dumps(result, ensure_ascii=False))
    except Exception as error:
        # Only known codes are displayed; filesystem/JSON errors may contain paths
        # but never print raw database or subprocess error details.
        code = str(error) if isinstance(error, backup_archive.ArchiveError) else "backup_cli_failed"
        if isinstance(error, ValueError) and str(error) in {
            "database_confirmation_mismatch",
            "restore_not_failed",
            "restore_not_successful",
        }:
            code = str(error)
        print(code, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
