"""Root-owned, Unix-socket-only, allowlisted host operations. Never run via the web API.

Install using deploy/store-inventory-ops.service. No request can supply a command,
path, branch, environment variable, Docker option or executable.
"""

import argparse
import base64
import json
import os
import re
import shutil
import socket
import socketserver
import struct
import subprocess
import tempfile
import threading
import time
import urllib.request
from datetime import UTC, datetime
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

SERVICES = {"backend": "backend", "frontend": "nginx", "database": "db", "nginx": "nginx"}
CHECKS = {"Backend", "Frontend", "E2E and Accessibility"}
ACTIONS = {
    "restart",
    "migrate",
    "deploy",
    "rollback",
    "restore",
    "confirm-stable",
    "resolve-failure",
    "delete-backup",
}
REPO = Path("/opt/store-inventory")
STATE = Path("/var/lib/store-inventory-ops")
TOKEN_FILE: Path | None = None
ALLOW_DEPLOY = False
BUSY = threading.Lock()
JOB_CONTEXT = threading.local()
SHA = re.compile(r"^[0-9a-f]{40}$")


class Rejected(Exception):
    pass


class UncertainCompletion(Rejected):
    pass


SOCKET_DIRECTORY = Path("/run/store-inventory-ops")
CONTROL_SCHEMA = "0007_developer_role"


def write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    with temporary.open("w", encoding="utf-8") as stream:
        os.chmod(temporary, 0o600)
        json.dump(data, stream, ensure_ascii=False)
        stream.flush()
        os.fsync(stream.fileno())
    temporary.replace(path)


def run(
    args: list[str],
    *,
    cwd: Path = REPO,
    timeout: int = 120,
    environment: dict[str, str] | None = None,
    allow_nonzero: bool = False,
) -> str:
    # A private file bounds returned output even when a tool writes very large logs.
    with tempfile.TemporaryFile() as output:
        try:
            result = subprocess.run(
                args,
                cwd=cwd,
                env=environment,
                stdin=subprocess.DEVNULL,
                stdout=output,
                stderr=subprocess.STDOUT,
                timeout=timeout,
                shell=False,
                check=False,
            )
        except subprocess.TimeoutExpired:
            raise UncertainCompletion("maintenance_completion_uncertain") from None
        if result.returncode and not allow_nonzero:
            raise Rejected("host_command_failed")
        length = output.tell()
        output.seek(max(0, length - 65536))
        return output.read().decode("utf-8", errors="replace")


def current() -> dict[str, str]:
    path = STATE / "current.json"
    if path.exists():
        value: dict[str, str] = json.loads(path.read_text())
        return value
    return {"commit": run(["git", "rev-parse", "HEAD"]).strip(), "directory": str(REPO)}


def compose(
    directory: Path | None = None, commit: str | None = None
) -> tuple[list[str], dict[str, str]]:
    deployed = current()
    directory = directory or Path(deployed["directory"])
    commit = commit or deployed["commit"]
    env = os.environ.copy()
    # Release-specific tags keep a failed build from changing the running version's tags.
    if directory != REPO:
        env["INVENTORY_BACKEND_IMAGE"] = f"store-inventory-backend:{commit}"
        env["INVENTORY_NGINX_IMAGE"] = f"store-inventory-nginx:{commit}"
    command = [
        "docker",
        "compose",
        "--project-name",
        "store-inventory",
        "--env-file",
        str(REPO / ".env"),
        "-f",
        str(directory / "docker-compose.yml"),
        "-f",
        str(directory / "compose.https.yml"),
        "-f",
        str(directory / "compose.developer.yml"),
    ]
    return command, env


def dc(
    arguments: list[str],
    *,
    timeout: int = 120,
    directory: Path | None = None,
    commit: str | None = None,
    allow_nonzero: bool = False,
) -> str:
    command, env = compose(directory, commit)
    if arguments and arguments[0] == "run" and getattr(JOB_CONTEXT, "job_id", None):
        JOB_CONTEXT.count += 1
        arguments = [
            "run",
            "--name",
            f"inventory-ops-{JOB_CONTEXT.job_id}-{JOB_CONTEXT.count}",
            "--label",
            f"inventory.ops.job={JOB_CONTEXT.job_id}",
            *arguments[1:],
        ]
    return run(command + arguments, timeout=timeout, environment=env, allow_nonzero=allow_nonzero)


def cli(action: str, *arguments: str) -> dict[str, Any]:
    output = dc(
        ["run", "--rm", "--no-deps", "backend", "python", "developer_ops.py", action, *arguments],
        timeout=7500,
        allow_nonzero=True,
    )
    for line in reversed(output.splitlines()):
        if line.startswith("{"):
            value: dict[str, Any] = json.loads(line)
            if "error_code" in value:
                code = value["error_code"]
                allowed = {
                    "maintenance_action_failed",
                    "s3_unavailable",
                    "s3_not_configured",
                    "disk_low",
                    "invalid_s3_source",
                    "s3_checksum_missing",
                    "s3_checksum_mismatch",
                    "s3_size_mismatch",
                    "backup_not_available",
                    "backup_busy",
                    "backup_not_found",
                    "restore_failed",
                    "api_must_be_stopped",
                    "actor_not_authorized",
                }
                raise Rejected(code if code in allowed else "maintenance_action_failed")
            return value
    raise Rejected("operation_result_missing")


def redact(text: str) -> str:
    # Never return a line that appears to contain credentials, URLs with passwords,
    # SQL parameters, signed URLs, JWTs, or Bale bot tokens. Also replace known secrets.
    if (REPO / ".env").exists():
        for line in (REPO / ".env").read_text().splitlines():
            if "=" in line and not line.startswith("#"):
                key, value = line.split("=", 1)
                if (
                    any(word in key.upper() for word in ("SECRET", "PASSWORD", "TOKEN", "KEY"))
                    and len(value.strip()) >= 6
                ):
                    text = text.replace(value.strip().strip("\"'"), "[redacted]")
    forbidden = re.compile(
        r"password|secret|token|authorization|credential|parameters:|"
        r"[a-z]+://[^ /]+:[^ /]+@|eyJ[a-zA-Z0-9_-]+\.|bot\d+:|AKIA[A-Z0-9]{16}",
        re.I,
    )
    return "\n".join(
        "[credential-bearing line omitted]"
        if forbidden.search(line)
        else line.split("?", 1)[0]
        if " HTTP/" in line
        else line
        for line in text.splitlines()
    )[-20000:]


def certificate_expiry() -> str | None:
    try:
        value = (
            run(
                [
                    "openssl",
                    "x509",
                    "-in",
                    "/etc/letsencrypt/live/aziin-shop.ir/fullchain.pem",
                    "-noout",
                    "-enddate",
                ]
            )
            .strip()
            .split("=", 1)[1]
        )
        return datetime.strptime(value, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=UTC).isoformat()
    except (Rejected, OSError, ValueError, IndexError):
        return None


def status() -> dict[str, Any]:
    usage = shutil.disk_usage("/")
    memory: dict[str, int] = {}
    for line in Path("/proc/meminfo").read_text().splitlines():
        key, value = line.split(":", 1)
        memory[key] = int(value.strip().split()[0]) * 1024

    def cpu_sample() -> tuple[int, int]:
        values = [
            int(value) for value in Path("/proc/stat").read_text().splitlines()[0].split()[1:]
        ]
        return sum(values), values[3] + values[4]

    total, idle = cpu_sample()
    time.sleep(0.1)
    total2, idle2 = cpu_sample()
    raw = dc(["ps", "--all", "--format", "json"])
    try:
        containers = json.loads(raw)
        if isinstance(containers, dict):
            containers = [containers]
    except ValueError:
        containers = [json.loads(line) for line in raw.splitlines() if line.startswith("{")]
    safe_containers = [
        {
            "service": row.get("Service"),
            "state": row.get("State"),
            "health": row.get("Health"),
            "name": row.get("Name"),
        }
        for row in containers
    ]
    return {
        "available": True,
        "containers": safe_containers,
        "frontend_service": "nginx",
        "cpu_percent": round(100 * (1 - (idle2 - idle) / max(1, total2 - total)), 1),
        "memory_total": memory["MemTotal"],
        "memory_used": memory["MemTotal"] - memory["MemAvailable"],
        "disk_total": usage.total,
        "disk_used": usage.used,
        "uptime_seconds": float(Path("/proc/uptime").read_text().split()[0]),
        "ssl_expires": certificate_expiry(),
        "current_commit": current()["commit"],
        "deploy_available": ALLOW_DEPLOY and TOKEN_FILE is not None,
        "maintenance_blocked": (STATE / "blocked.json").exists(),
        "maintenance_active": BUSY.locked(),
    }


def github_token() -> str:
    if TOKEN_FILE is None or not TOKEN_FILE.is_file():
        raise Rejected("github_access_not_configured")
    info = TOKEN_FILE.stat()
    if info.st_uid != 0 or info.st_mode & 0o077:
        raise Rejected("unsafe_github_token_permissions")
    token = TOKEN_FILE.read_text().rstrip("\r\n")
    if not token or any(ord(character) < 33 or ord(character) > 126 for character in token):
        raise Rejected("invalid_github_token")
    return token


def fetch_main() -> None:
    # Private-repository auth exists only in this root-owned child environment.
    # Never place the credential in argv, the checkout, a URL, or credential storage.
    credential = base64.b64encode(f"x-access-token:{github_token()}".encode()).decode()
    environment = os.environ.copy()
    for key in list(environment):
        if key.startswith("GIT_TRACE") or key == "GIT_CURL_VERBOSE":
            environment.pop(key)
    environment.update(
        {
            "GIT_TERMINAL_PROMPT": "0",
            "GIT_ASKPASS": "/bin/false",
            "GIT_CONFIG_COUNT": "2",
            "GIT_CONFIG_KEY_0": "http.https://github.com/MohammadGh-front/store-inventory-web.git.extraheader",
            "GIT_CONFIG_VALUE_0": f"Authorization: Basic {credential}",
            "GIT_CONFIG_KEY_1": "credential.helper",
            "GIT_CONFIG_VALUE_1": "",
        }
    )
    run(
        [
            "git",
            "fetch",
            "--no-tags",
            "--recurse-submodules=no",
            "https://github.com/MohammadGh-front/store-inventory-web.git",
            "refs/heads/main:refs/remotes/origin/main",
        ],
        environment=environment,
    )


def ci_approved(commit: str) -> bool:
    token = github_token()
    request = urllib.request.Request(
        f"https://api.github.com/repos/MohammadGh-front/store-inventory-web/commits/{commit}/check-runs?per_page=100",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"},
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        data = json.load(response)
    latest: dict[str, dict[str, Any]] = {}
    for check in data["check_runs"]:
        if check.get("app", {}).get("slug") == "github-actions" and check["name"] not in latest:
            latest[check["name"]] = check
    return all(
        name in latest
        and latest[name].get("head_sha") == commit
        and latest[name].get("conclusion") == "success"
        for name in CHECKS
    )


def versions() -> dict[str, Any]:
    if not ALLOW_DEPLOY or TOKEN_FILE is None:
        return {
            "available": False,
            "reason": "deployment_access_not_configured",
            "items": [],
            "current_commit": current()["commit"],
        }
    fetch_main()
    candidates = {}
    for line in run(["git", "log", "-20", "--format=%H%x09%s", "origin/main"]).splitlines():
        commit, title = line.split("\t", 1)
        candidates[commit] = title
    # Preserve the last deployment's rollback target even after more than twenty
    # main commits. Durable journals supply candidates, never unvalidated refs.
    paths = sorted(
        (STATE / "jobs").glob("*.json"), key=lambda path: path.stat().st_mtime, reverse=True
    )
    retained = 0
    for path in paths:
        journal = json.loads(path.read_text())
        request = journal.get("request", {})
        if not isinstance(request, dict) or request.get("action") not in {"deploy", "rollback"}:
            continue
        commit = journal.get("previous_commit", "")
        if not isinstance(commit, str) or not SHA.fullmatch(commit) or commit in candidates:
            continue
        retained += 1
        try:
            run(["git", "merge-base", "--is-ancestor", commit, "origin/main"])
            candidates[commit] = run(["git", "show", "-s", "--format=%s", commit]).strip()
        except Rejected:
            continue
        if retained >= 10:
            break
    items = []
    for commit, title in candidates.items():
        try:
            protocol = json.loads(run(["git", "show", f"{commit}:deploy/ops-protocol.json"]))
            if protocol.get("protocol") == 1 and ci_approved(commit):
                items.append({"commit": commit, "title": title[:200]})
        except (Rejected, ValueError):
            continue
    return {"available": True, "items": items, "current_commit": current()["commit"]}


def validate(payload: dict[str, Any]) -> dict[str, Any]:
    allowed = {
        "action",
        "service",
        "backup_id",
        "source",
        "object_key",
        "version",
        "safety_id",
        "actor",
    }
    if set(payload) - allowed or payload.get("action") not in ACTIONS:
        raise Rejected("action_not_allowed")
    for key in ("backup_id", "safety_id"):
        if payload.get(key) is not None:
            payload[key] = str(UUID(payload[key]))
    if payload.get("version") is not None and not SHA.fullmatch(payload["version"]):
        raise Rejected("invalid_version")
    if payload.get("service") is not None and payload["service"] not in SERVICES:
        raise Rejected("invalid_service")
    if payload.get("source", "local") not in {"local", "s3", "safety"}:
        raise Rejected("invalid_source")
    if payload.get("object_key") is not None and not re.fullmatch(
        r"backups/[0-9a-f-]{36}/backup_[0-9_-]+\.tar\.gz\.gpg", payload["object_key"]
    ):
        raise Rejected("invalid_object_key")
    if not isinstance(payload.get("actor"), str) or not 1 <= len(payload["actor"]) <= 64:
        raise Rejected("invalid_actor")
    action = payload["action"]
    if action == "restart" and payload.get("service") not in SERVICES:
        raise Rejected("service_required")
    if action in {"confirm-stable", "resolve-failure"} and not payload.get("safety_id"):
        raise Rejected("safety_id_required")
    if action == "delete-backup" and not payload.get("backup_id"):
        raise Rejected("backup_id_required")
    if action == "rollback" and not payload.get("version"):
        raise Rejected("rollback_target_required")
    if action == "restore" and not payload.get(
        "object_key" if payload.get("source") == "s3" else "backup_id"
    ):
        raise Rejected("restore_source_required")
    return payload


def health() -> bool:
    for _ in range(30):
        try:
            with urllib.request.urlopen("https://aziin-shop.ir/api/health", timeout=5) as response:
                if json.load(response).get("database") == "connected":
                    return True
        except Exception:
            pass
        time.sleep(2)
    return False


def perform(payload: dict[str, Any], journal: dict[str, Any], path: Path) -> dict[str, Any]:
    action = payload["action"]

    def stage(value: str) -> None:
        journal["stage"] = value
        write_json(path, journal)

    if action == "restart":
        service = SERVICES[payload["service"]]
        stage("restarting")
        # A DB restart also stops/drains the API first; control remains independent.
        if service == "db":
            dc(["stop", "--timeout", "7200", "backend"], timeout=7300)
        dc(["restart", "--timeout", "7200", service], timeout=7300)
        if service == "db":
            dc(["up", "-d", "--no-build", "--pull", "never", "backend"])
        return {"service": payload["service"], "healthy": health()}
    if action == "migrate":
        if cli("schema")["head"] != CONTROL_SCHEMA:
            raise Rejected("control_upgrade_required")
        stage("stopping_api")
        dc(["stop", "--timeout", "7200", "backend"], timeout=7300)
        dc(["run", "--rm", "--no-deps", "backend", "alembic", "upgrade", "head"], timeout=1800)
        dc(["up", "-d", "--no-build", "--pull", "never", "backend"])
        return {"healthy": health()}
    if action in {"confirm-stable", "resolve-failure"}:
        return cli(action, payload["safety_id"])
    if action == "delete-backup":
        return cli("delete-backup", payload["backup_id"], payload["actor"])
    if action == "restore":
        stage("validating_source")
        identifier = (
            payload.get("object_key") if payload.get("source") == "s3" else payload.get("backup_id")
        )
        if not isinstance(identifier, str):
            raise Rejected("restore_source_required")
        staged = cli("stage-restore", payload.get("source", "local"), identifier)
        stage("stopping_api")
        dc(["stop", "--timeout", "7200", "backend"], timeout=7300)
        stage("restoring")
        # The existing restore CLI creates a protected safety backup and leaves the
        # API stopped on any failure. Do not put an automatic restart in a finally.
        restored = cli("restore-staged", staged["staging_id"])
        dc(["run", "--rm", "--no-deps", "backend", "alembic", "upgrade", "head"], timeout=1800)
        dc(["up", "-d", "--no-build", "--pull", "never", "backend"])
        return {"restore": restored, "source": payload.get("source", "local"), "healthy": health()}
    if action in {"deploy", "rollback"}:
        approved = versions()
        candidates = [item["commit"] for item in approved["items"]]
        target = payload.get("version") or (candidates[0] if candidates else None)
        if not isinstance(target, str) or target not in candidates:
            raise Rejected("version_not_approved")
        previous = current()
        if target == previous["commit"]:
            raise Rejected("version_already_current")
        release = STATE / "releases" / target
        if not release.exists():
            run(["git", "worktree", "add", "--detach", str(release), target])
        stage("building_release")
        dc(["build", "backend", "nginx"], directory=release, commit=target, timeout=3600)
        old_schema = cli("schema")
        target_schema = json.loads(
            dc(
                ["run", "--rm", "--no-deps", "backend", "python", "developer_ops.py", "schema"],
                directory=release,
                commit=target,
            )
            .strip()
            .splitlines()[-1]
        )
        if target_schema["head"] != CONTROL_SCHEMA:
            raise Rejected("control_upgrade_required")
        if action == "rollback" and target_schema["head"] != old_schema["current"]:
            raise Rejected("database_restore_required")
        stage("safety_backup")
        dc(["stop", "--timeout", "7200", "backend"], timeout=7300)
        safety = cli("deploy-safety")
        journal["safety_id"] = safety["id"]
        journal["previous_commit"] = previous["commit"]
        journal["target_commit"] = target
        write_json(path, journal)
        stage("migrating")
        dc(
            ["run", "--rm", "--no-deps", "backend", "alembic", "upgrade", "head"],
            directory=release,
            commit=target,
            timeout=1800,
        )
        write_json(STATE / "current.json", {"commit": target, "directory": str(release)})
        stage("starting_release")
        # Keep the independent control service running, enabling recovery if the
        # inventory API is unhealthy. Only compatible protocol releases are listed.
        dc(
            ["up", "-d", "--no-build", "--pull", "never", "backend", "nginx"],
            directory=release,
            commit=target,
        )
        return {
            "commit": target,
            "previous_commit": previous["commit"],
            "safety_id": safety["id"],
            "healthy": health(),
        }
    raise Rejected("action_not_allowed")


def worker(payload: dict[str, Any], journal: dict[str, Any]) -> None:
    path = STATE / "jobs" / f"{journal['id']}.json"
    try:
        JOB_CONTEXT.job_id = journal["id"]
        JOB_CONTEXT.count = 0
        journal["status"] = "running"
        write_json(path, journal)
        import fcntl

        with (SOCKET_DIRECTORY / "request.lock").open("rb") as barrier:
            fcntl.flock(barrier, fcntl.LOCK_EX)
            result = perform(payload, journal, path)
        journal["result"] = result
        journal["status"] = (
            "failed"
            if result.get("local") == "failed"
            else "partial"
            if result.get("s3") == "failed_retry_pending"
            else "failed"
            if result.get("healthy") is False
            else "succeeded"
        )
        journal["stage"] = "complete"
    except Exception as error:
        journal["status"] = "failed"
        uncertain = (
            isinstance(error, UncertainCompletion)
            or not isinstance(error, Rejected)
            or str(error) == "operation_result_missing"
        )
        if isinstance(error, Rejected) and str(error) == "host_command_failed":
            try:
                active = run(
                    [
                        "docker",
                        "ps",
                        "--filter",
                        f"label=inventory.ops.job={journal['id']}",
                        "--format",
                        "{{.ID}}",
                    ]
                )
                uncertain = bool(active.strip()) or payload["action"] not in {
                    "restore",
                    "migrate",
                    "delete-backup",
                    "confirm-stable",
                    "resolve-failure",
                }
            except Exception:
                uncertain = True
        if uncertain:
            write_json(
                STATE / "blocked.json",
                {"job_id": journal["id"], "reason": "operator_reconciliation_required"},
            )
            write_json(SOCKET_DIRECTORY / "blocked.json", {"job_id": journal["id"]})
        # Never persist raw tool/SDK/OS errors, which may contain secrets.
        journal["error_code"] = (
            str(error) if isinstance(error, Rejected) else "host_operation_failed"
        )
    finally:
        journal["completed_at"] = datetime.now(UTC).isoformat()
        write_json(path, journal)
        (SOCKET_DIRECTORY / "maintenance.json").unlink(missing_ok=True)
        BUSY.release()


def submit(payload: dict[str, Any]) -> dict[str, Any]:
    validate(payload)
    if (STATE / "blocked.json").exists():
        raise Rejected("operator_reconciliation_required")
    if not BUSY.acquire(blocking=False):
        raise Rejected("maintenance_in_progress")
    journal = {
        "id": str(uuid4()),
        "status": "queued",
        "stage": "queued",
        "created_at": datetime.now(UTC).isoformat(),
        "request": payload,
    }
    try:
        write_json(SOCKET_DIRECTORY / "maintenance.json", {"job_id": journal["id"]})
        write_json(STATE / "jobs" / f"{journal['id']}.json", journal)
        threading.Thread(target=worker, args=(payload, journal), daemon=False).start()
    except Exception:
        BUSY.release()
        raise
    return journal


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_: Any) -> None:
        pass  # No request bodies, tokens, query strings, or arbitrary values in logs.

    def handle_request(self) -> None:
        try:
            credentials = self.connection.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12)
            _, uid, _ = struct.unpack("3i", credentials)
            if uid not in {0, 10001}:
                raise Rejected("peer_not_allowed")
            if self.command == "GET" and self.path == "/status":
                result = status()
            elif self.command == "GET" and self.path == "/versions":
                result = versions()
            elif self.command == "GET" and self.path == "/jobs":
                paths = sorted(
                    (STATE / "jobs").glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True
                )[:100]
                result = {"items": [json.loads(p.read_text()) for p in paths]}
            elif self.command == "GET" and self.path.startswith("/logs/"):
                service = self.path.removeprefix("/logs/")
                if service not in SERVICES:
                    raise Rejected("invalid_service")
                result = {
                    "text": redact(dc(["logs", "--no-color", "--tail", "100", SERVICES[service]]))
                }
            elif self.command == "POST" and self.path == "/jobs":
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 8192:
                    raise Rejected("invalid_request_size")
                result = submit(json.loads(self.rfile.read(length)))
            else:
                raise Rejected("route_not_allowed")
            self.send_response(200)
        except Exception:
            self.send_response(409)
            result = {"error": "host_operation_rejected"}
        data = json.dumps(result, ensure_ascii=False).encode()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    do_GET = handle_request
    do_POST = handle_request


class Server(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    pass


def main() -> None:
    global REPO, STATE, TOKEN_FILE, ALLOW_DEPLOY, SOCKET_DIRECTORY
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--socket", default="/run/store-inventory-ops/control.sock")
    parser.add_argument("--repo", default=str(REPO))
    parser.add_argument("--state", default=str(STATE))
    parser.add_argument("--github-token-file")
    parser.add_argument("--allow-deploy", action="store_true")
    args = parser.parse_args()
    REPO, STATE = Path(args.repo).resolve(), Path(args.state).resolve()
    TOKEN_FILE = Path(args.github_token_file) if args.github_token_file else None
    ALLOW_DEPLOY = args.allow_deploy
    if (
        os.getuid() != 0
        or REPO.stat().st_uid != 0
        or REPO.stat().st_mode & 0o022
        or Path(__file__).stat().st_uid != 0
        or Path(__file__).stat().st_mode & 0o022
    ):
        raise SystemExit("Helper and checkout must be root controlled")
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    (STATE / "jobs").mkdir(mode=0o700, exist_ok=True)
    for path in (STATE / "jobs").glob("*.json"):
        job = json.loads(path.read_text())
        if job["status"] in {"queued", "running"}:
            job.update(status="failed", error_code="helper_interrupted")
            write_json(
                STATE / "blocked.json",
                {"job_id": job["id"], "reason": "operator_reconciliation_required"},
            )
            write_json(path, job)
    socket_path = Path(args.socket)
    SOCKET_DIRECTORY = socket_path.parent
    SOCKET_DIRECTORY.mkdir(mode=0o750, parents=True, exist_ok=True)
    lock_path = SOCKET_DIRECTORY / "request.lock"
    lock_path.touch(mode=0o640, exist_ok=True)
    os.chown(lock_path, 0, 10001)
    lock_path.chmod(0o640)
    SOCKET_DIRECTORY.chmod(0o750)
    os.chown(SOCKET_DIRECTORY, 0, 10001)
    if (STATE / "blocked.json").exists():
        write_json(
            SOCKET_DIRECTORY / "blocked.json", {"reason": "operator_reconciliation_required"}
        )
    socket_path.unlink(missing_ok=True)
    with Server(str(socket_path), Handler) as server:
        socket_path.chmod(0o660)
        os.chown(socket_path, 0, 10001)
        server.serve_forever()


if __name__ == "__main__":
    main()
