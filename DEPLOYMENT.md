# Production deployment

Server: `94.184.19.38`; checkout: `/opt/store-inventory`.
Names: `aziin-shop.ir` and `www.aziin-shop.ir`.

Use **all three explicit production files** for every server command below. Never load
the development override. Preserve the existing root-owned, mode-0600 `.env` and
the encryption keys; do not copy development credentials or regenerate keys.

## Certificate and renewal

For the approved combined UI release (README D229), Stage 1 #26 is merged as
`6137fcf` and the production handoff #25 as `ff71ffd`. Stage 2 #27 is reconciled
onto that main and must pass fresh CI before merge/deployment. It adds no
migrations beyond `0007_developer_role`; compare Alembic current/head before
running any migration. The existing restricted helper code is unchanged.

Take a fresh verified stopped-writer encrypted snapshot of database, media and
the entire existing backup directory before deployment; preserve its metadata,
journals and protection marker. Stop/drain both backend and control writers,
retain prior running image IDs under rollback tags, and never replace `.env`.
Build/load both production images from the final merged source and restart with
all three explicit Compose files. Verify HTML's no-store policy and new hashed
JS/CSS, plus exact HTTPS SVG asset hashes, so the new catalog appears immediately.

On a fresh server with port 80 free:

```sh
apt install -y certbot
certbot certonly --standalone --non-interactive --agree-tos \
  --register-unsafely-without-email --cert-name aziin-shop.ir \
  -d aziin-shop.ir -d www.aziin-shop.ir
mkdir -p /var/lib/letsencrypt
```

The HTTPS override mounts all of `/etc/letsencrypt` read-only, including the
certificate archive symlink targets. After nginx is running, switch renewal to
webroot so it can renew without competing for port 80:

```sh
cd /opt/store-inventory
install -m 0755 deploy/certbot-reload.sh /etc/letsencrypt/renewal-hooks/deploy/store-inventory-reload
certbot reconfigure --cert-name aziin-shop.ir --webroot \
  --webroot-path /var/lib/letsencrypt --non-interactive
systemctl enable --now certbot.timer
certbot renew --dry-run --run-deploy-hooks
```

## Build, migrate, start

Build the production targets on a machine that can reach the dependency sources:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml build
```

`NGINX_IMAGE` optionally selects an explicit nginx image source for restricted
networks, for example `docker.arvancloud.ir/library/nginx:stable-alpine`. It does
not configure a global Docker mirror. Record the image source and digests.
If the server cannot build, export the two production images with `docker save`,
transfer them over SSH, verify the archive checksum, and `docker load` them there.
This deployment builds locally and transfers images because direct upstream
access from the server is blocked.

On the server, after images are built or loaded:

```sh
cd /opt/store-inventory
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml config --quiet
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml up -d --wait db
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml run --rm --no-deps backend alembic upgrade head
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml up -d --no-build --pull never
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml exec -T nginx nginx -t
```

For subsequent migrations, stop the backend before migrating; preserve the
database, media volumes and backup directory. Never use `down -v` on production.
Follow the separate safety/restore procedure in `backend/BACKUPS.md` if recovery
is needed.

## Owner account setup and verification

Production already has username **`admin`**, display name **`amir`**, role `admin`.
There is no username `amir`, and no Developer or Staff account existed at this
verification. No account/password was changed by the deployment. Developer has
all Admin pages and privileges plus `/developer`; separate accounts are optional.
To promote this existing account (revokes its sessions; sign in again):

```sh
cd /opt/store-inventory
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml exec backend python manage.py set-role admin developer
```

Or keep the Admin account and create a separate Developer. This prompts for a
display name/password and requires a password change on first login:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml exec backend python manage.py create-developer owner
```

```sh
curl --fail https://aziin-shop.ir/api/health
curl --fail https://www.aziin-shop.ir/api/health
curl -I http://aziin-shop.ir/
curl -I https://aziin-shop.ir/
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml ps
```

Health and frontend availability do not close the README's remaining manual
checks (phone speech, S3, Bale, backup integration, accessibility). Keep those
open until verified. Complete SSH-key/sudo-user hardening and retain recoverable
copies of the encryption keys outside the backup storage before operational use.

## Production release verification: 2026-12-17

Backend PR #23 (`a6c0710`) and frontend PR #24 (`7af1bfe`) were marked ready and
squash-merged in that order after their latest CI passed. Combined main CI also
passed: 146 backend, 109 frontend, 51 browser cases. Production runs exact main
commit `7af1bfe9071437d9497258a8c986a1969909565c`, migration `0007_developer_role`.
Verified bundle/image transfer was used because the VPS cannot reliably reach
upstream dependency sources. The GitHub origin remains unchanged; no persistent
GitHub credential or new SSH authorization was installed.

The actual production environment is `/opt/store-inventory/.env`, root-owned
0600; no separate `backend/.env` exists. Its pre/post SHA-256 is identical and no
key was regenerated. The private environment/key copy is
`/root/store-inventory-secrets/20261217T094422Z/production.env` outside the repo.
Do not expose its contents or replace it with an example/development file.

Stopped-writer encrypted rollback snapshots are retained at:

- `/root/store-inventory-rollbacks/20261217T095433Z`
- `/root/store-inventory-rollbacks/20261217T132416Z-final` (immediately before migration)

Each contains verified database/media and existing-backup archives, manifests
and a protection marker. Decrypt/unpack/manifest verification passed, including
all 9 existing backup files. Those original files remained unchanged after
deployment. Keep both snapshots and the separate environment copy until the
owner explicitly confirms stability; no automatic cleanup was configured.
Before/after JSON fingerprints are in the final snapshot. Products (6 rows),
encrypted app settings (5 rows), images (4 files) and user roles were unchanged.

The backend, control and db containers are healthy; nginx runs and `nginx -t`
passes. The root-owned allowlisted helper is active. Its host GID 10001 group
prerequisite is documented in [DEVELOPER.md](DEVELOPER.md). Actual control UID
10001 can read helper status, backend logs and jobs; status reports the four
services, host resources, uptime and certificate expiry (2027-03-14).

Observed public checks: trusted apex/www HTTPS health 200 with database
connected, HTTP 301 redirect, HSTS, rendered branded login, and actual guest 404
on `/developer`, nested panel URLs and developer/backup APIs. Unauthorized
requests generated security events. Read-only calls against the live database
confirmed Admin settings contain Catalog/Bale fields only and the dashboard
returns real counts/recent changes without backup/database status. Bale settings
decrypt successfully. These reads do not constitute authenticated HTTP/UI tests.

Authenticated Admin/Staff/Developer UI and endpoint checks remain pending owner
account setup/sign-in. No production restore/delete/restart/deploy action was
triggered just to test the UI; recovery flows and role denial are covered in
isolated CI. There are no soft-deleted products to recover at verification.
S3 is unconfigured, so real upload/download/offsite-restore tests remain open.
Panel deploy remains disabled pending a root-only restricted GitHub credential
and build-network prerequisites; personal local credentials were not copied.
