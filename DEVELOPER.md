# Developer management

Developer management first shipped through PRs #23/#24. The current owner-approved
production release is PR #41, exact application commit `61e9764`, schema current/head
`0011_staff_controls` (D281). The existing helper protocol/service was retained;
no account/password/role/session change or secret regeneration occurred. Staff
daily counters preserve existing usage and only Admin/Super Admin/Developer may
configure/reset the operational policy; backup/S3/system operations remain
Developer-only. See [DEPLOYMENT.md](DEPLOYMENT.md) for the protected snapshot,
preservation evidence and explicit manual-check boundaries.

## Roles and routes

D266–D270 adds identity-only `PATCH /api/users/{id}` for Super Admin and Developer, targeting other Admin/Staff only. Self and protected roles are rejected; passwords/roles/sessions remain unchanged. The owner explicitly limited frontend Edit controls to Super Admin; Developer retains API access. Successful changes are audited; normalized username collisions return a clear conflict.

`developer` is a distinct highest-privilege account role with access to all Admin
pages plus `/developer`; separate Admin and Developer accounts are optional.
The deployed D241 feature release adds `super_admin`: it has all ordinary Admin
permissions plus Admin/Staff account management, while Developer is its superset.
Migration `0010_super_admin` promoted normalized username `admin` (display `amir`)
from Admin to Super Admin, preserving its password and intentionally revoking its
three old sessions. Sign in again with the same password; no further promotion
or account recreation is needed. The separate Developer is intact and is never
demoted by that migration. All developer and backup API requests
are checked against the current account and session before request parsing or
CSRF handling. Other roles, anonymous clients and revoked sessions receive 404;
denied attempts are recorded in the security log without bodies or credentials.
Requests rejected at the nginx rate limit remain in the nginx access/error logs.
API documentation endpoints are disabled to avoid publishing the concealed API.

Owner CLI references (not pending account-setup tasks):

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml run --rm --no-deps backend alembic upgrade head
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml exec backend python manage.py create-developer owner
# Or, deliberately promote an existing account; this revokes its sessions:
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml exec backend python manage.py set-role USERNAME developer
```

The normal access/refresh cookie paths are unchanged. Only Developer login adds
an HttpOnly, SameSite, Secure-in-production `developer_session` cookie scoped to
`/developer`. The nginx gate validates its opaque session against the database on
every hard navigation. Role changes/deactivation revoke it immediately. This
enables actual HTTP 404 responses before the SPA loads for unauthorized visitors.

## Independent control service and root helper

The control API uses the same account/session and permission rules, but runs
separately from the inventory API. Nginx routes auth, developer and backup APIs
to it. It runs no inventory scheduler or API-presence lock. It has **no Docker
socket**, published port or raw command endpoint. Only its read-only Unix socket
directory mount reaches the separate root-owned helper.

The helper accepts a fixed set of actions and validated service IDs/UUIDs/SHA
values. It executes argument arrays with `shell=False`. Root controls its
executable, configuration, checkout and journals. Peer credentials limit the Unix
socket to UID 10001 and root. It stores queued/running/results and interruption
evidence outside PostgreSQL at `/var/lib/store-inventory-ops/jobs`.

Before a snapshot, migration, restart or deploy, the helper blocks new control
writes and waits for existing writes to drain through a file-lock interlock.
This includes auth/password/session writes in the control service. Restore also
reuses the existing PostgreSQL/filesystem presence locks and stops the inventory
API. It never restarts that API after a failed restore.

Installation requires explicit owner approval and root access:

```sh
getent group 10001 || groupadd --system --gid 10001 store-inventory-ops
install -d -m 0755 /usr/local/lib/store-inventory-ops
install -o root -g root -m 0644 backend/host_helper.py /usr/local/lib/store-inventory-ops/host_helper.py
install -o root -g root -m 0644 deploy/store-inventory-ops.service /etc/systemd/system/store-inventory-ops.service
systemctl daemon-reload
systemctl enable --now store-inventory-ops
# Build the new production image, preserving .env and all keys, before starting control.
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml up -d --no-build
```

Every subsequent production command must include **all three** explicit files.
Never include `docker-compose.override.yml`. Runtime socket directory permissions
are root:10001/0750, socket 0660, request lock 0640. The backend image and control
image must contain the reviewed Developer implementation before enabling nginx's
Developer configuration. Standalone development/tests can use the normal API
with an unconfigured helper; the UI reports host actions unavailable explicitly.

### Deploy and rollback prerequisites

Deploy is disabled by default. Root must separately configure read-only GitHub
repository/check access and enable the helper's `--allow-deploy` option with
`--github-token-file /etc/store-inventory-ops/github-token`. That token file must
be root-owned, mode 0600, outside the app checkout and containers. Do not copy a
personal token into `.env` or the database. The helper uses this token only for
GitHub check reads and a single noninteractive fetch of the fixed repository/main.
The repository-scoped HTTP header is passed only through that child process
environment, with tracing, credential storage, prompts and submodule recursion
disabled. It is never passed to builds/containers or written to Git configuration.
Network/registry access for production
builds must be available; the initial VPS had upstream 403 restrictions.

Only commits on fetched `origin/main` with successful GitHub Actions checks named
Backend, Frontend, and E2E and Accessibility are offered. They must carry
`deploy/ops-protocol.json` protocol 1. No branch or free-form git ref is accepted.
Versions predating the independent control protocol are not safe panel rollback
targets. The latest 20 main commits and protected previous deployment targets
from the last ten deployment/rollback journals are checked; unrelated restarts
do not hide the previous version. Current and target commits are displayed
before confirmation.

Images are built under release-specific SHA tags. The previous running version
is not overwritten by a failed build. Every actual deploy/rollback stops the API,
creates a protected database/media safety archive, then migrates/starts the
selected release and checks HTTPS health. The control image stays independent.
The deployed feature release supports control schema `0010_super_admin`; its
restricted helper and control image were upgraded together. The original helper
supported `0007_developer_role`. A release with
a different schema requires an explicit control-service upgrade by the operator.
Rollback to an incompatible DB schema is refused; use the confirmed restore flow
and its safety backup instead of automatically downgrading the database.

A failed health check is shown as failed, with previous/target commits and its
safety archive ID retained. A compatible previous approved version can be
selected for another confirmed rollback. Safety archives remain held until a
Developer explicitly confirms stability **and** the existing 30-day minimum has
expired; elapsed time alone never releases them.

### Interrupted or uncertain operations

A Docker CLI timeout does not prove its daemon-side operation stopped. Such
failures, unexpected exceptions, and helper interruptions leave a durable blocked
state. The panel remains read-only and shows that operator reconciliation is
required. Restarting the helper does not clear the block or resume a failed job.

Root must inspect the recorded job, named `inventory-ops-*` containers with label
`inventory.ops.job`, active Docker builds, and restore journals. Only after
confirming that no operation is still running and explicitly recovering any
failed restore may root remove the blocked markers in
`/var/lib/store-inventory-ops/blocked.json` and
`/run/store-inventory-ops/blocked.json`, then restart the helper. Do not remove
these markers merely because time has elapsed. No browser raw-shell escape hatch
or unsafe automatic restart/rollback is provided.

## Backups, deletion and offsite restore

Only Developer can read/change backup schedule/retention/S3 configuration, list,
trigger or download archives. S3 credentials stay encrypted at rest and masked.
Admin retains Catalog/Bale settings and the product-notification outbox only;
system/backup alerts are filtered into the Developer outbox.

Destructive maintenance, backup deletion, restore, product recovery, deploy and
rollback require a confirmation and current password. Failed re-authentication
uses the configured account lockout budget. Validation errors never echo request
input, and audit records never include passwords or S3 credentials.

Deletion refuses queued/running backups and pending/running uploads. Protected
safety archives are not ordinary deletable backup IDs. Both local and S3 copies
are deleted; offsite failure is recorded as a durable `delete_pending` job and
shown as partial failure. The scheduler retries it, and deletion can be retried
explicitly. Result logs contain actor, ID/filename, and local/S3 outcomes.

The offsite list is paginated and confined to the application's backup prefix.
S3 restore streams a bounded download to private staging, checks disk space,
length and checksum, then runs the same GnuPG/manifest/SQL/image validation as a
local archive. A fresh safety archive of the current database/media is always
created before restoring either source. Successful restore removes staging;
failed downloads remove partial files, while failed restores preserve encrypted
staging/evidence. Restoring an older account database may revoke sessions or
remove the Developer account; root must use the documented CLI to bootstrap an
authorized Developer again. Existing Admins are never silently elevated.

## Dashboard definitions

The inventory dashboard reads `/api/dashboard`; counts and recent events come
from PostgreSQL. Today uses Asia/Tehran day boundaries. Staff never receives
Code/Supplier history, incomplete-product counts or management queue data. The
Admin queue contains product notifications only, never system/backup alerts.
Host CPU/RAM/disk/uptime/certificate/container data is Developer-only and is
reported by the host helper; a frontend served by nginx is identified as such,
not invented as another container. An unavailable helper is reported explicitly.
