# Production deployment

Server: `94.184.19.38`; checkout: `/opt/store-inventory`.
Names: `aziin-shop.ir` and `www.aziin-shop.ir`.

Use **all three explicit production files** for every server command below. Never load
the development override. Preserve the existing root-owned, mode-0600 `.env` and
the encryption keys; do not copy development credentials or regenerate keys.

## Current inventory release: PR #29 (2026-12-20)

PR #29 was approved and squash-merged after all checks passed, then exact application
commit `9f2bdbcb2c29d494e69a3c59d61dd37deb5ff9d3` was deployed with the existing three
production Compose files. Both the PR and merged-main CI passed 150 backend,
114 frontend and 67 browser tests. Local production images carry the exact commit
in their revision labels; backend, control and nginx all run those verified images.

Private-origin access on the server is still unavailable. The normal `git pull`
was attempted, then the checksum-verified complete main bundle was imported and
the server checkout fast-forwarded to the exact approved commit. No GitHub
credential or SSH authorization was installed. Source-bundle SHA-256:
`217c46b6f2e4dc30416544942398ff8b3384a86250e7d14403cbb876e1563488`.
Image-archive SHA-256:
`c89aa241f42a80776dfa54ba4de22e34e82fb693f475e483dc5d295f63f94e48`.
The ordered layer/runtime-config/platform/revision fingerprints match the local
build after loading on the server.

### Protected safety snapshot and preserved state

Before changing the checkout/images or migrating, control was stopped first,
maintenance guards rechecked, and backend writers drained with the documented
long graceful timeout. The fresh root-private snapshot is:

`/root/store-inventory-rollbacks/20261220T050434Z-pr29`

It contains `database-media.tar.gz.gpg` and `existing-backups.tar.gz.gpg`, encrypted
with the existing backup key. Decryption, archive manifests, database dump and all
file hashes were verified. All 6 media files and all 15 existing backup files,
including metadata/journals, are included. `PROTECTED` keeps the snapshot outside
automatic pruning; retain it and earlier snapshots until explicit stability
confirmation. Previous backend/control and nginx images retain rollback tags
ending `rollback-pr29-20261220`. No automatic rollback or archive release occurred.

The existing production environment file stayed byte-identical, root-owned mode
0600. Aggregate fingerprints of the runtime database/JWT/settings/backup secrets
match before and after; no key, credential or setting was regenerated or replaced.
Existing private environment/key copies remain retained.

### Migration and feature verification

`alembic upgrade head` applied only `0007_developer_role -> 0008_product_code_text`.
Current/head is `0008_product_code_text`; Code is nullable TEXT and the retained
retail/wholesale date columns are nullable. Existing date values are unchanged.
Before/after product fingerprints normalize the intentional integer-to-text Code
conversion; all 17 products (9 active), 43 history rows, 2 users, 5 settings,
7 backup records, upload records, media and existing backup files match.

Trusted apex/www health endpoints return 200 with the database connected. All
services are healthy, nginx configuration passes, and the restricted host helper
remains active. Public catalog responses retain exactly the five public fields;
guest Developer/backup endpoints still return 404. All 6 existing media files and
the deployed HTML/JS/CSS have the expected HTTPS content hashes.

Live shared API logic was exercised in a rolled-back database transaction: text
Code with leading zeros/Persian/symbols, authorized substring search and Staff
hiding, purchase-date defaults, ignored/unchanged legacy sale dates, and purchase-only
Excel date columns. Formula-like Code stays literal text. No history/outbox rows
were inserted and final fingerprints confirm no saved verification changes or
new Bale notifications. These are server-side functional checks, not signed-in
HTTP/UI checks.

The available production browser opens the login gate. Genuine authenticated
Add/Edit camera/gallery and actual production PNG/SVG download checks await an
owner Admin/Developer sign-in. The identical deployed source passed the camera,
QR PNG signature/CRC/MIME/quiet-zone/URL-decoding and SVG-download tests in all
three browser engines under production CSP. Physical phone capture/scanning and
every remaining P10 manual/provider/hardening check stay open in README §13.

## Historical combined UI release

The approved Stage 1 #26 (`6137fcf`), handoff #25 (`ff71ffd`) and reconciled
Stage 2 #27 (`8ad6ead`) were squash-merged in that order after latest green CI.
Production ran exact application commit
`8ad6ead31fdd62bfda49b55667d6161c6bae3084` (2026-12-18, README D229–D230).
Alembic current/head is `0007_developer_role`; no new migration or helper
installation was needed. See the dated verification record below.

Take a fresh verified stopped-writer encrypted snapshot of database, media and
the entire existing backup directory before deployment; preserve its metadata,
journals and protection marker. Stop/drain both backend and control writers,
retain prior running image IDs under rollback tags, and never replace `.env`.
Build/load both production images from the final merged source and restart with
all three explicit Compose files. Verify HTML's no-store policy and new hashed
JS/CSS, plus exact HTTPS SVG asset hashes, so the new catalog appears immediately.

## Certificate and renewal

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
As of 2026-12-18, a separate active username **`developer`**, role `developer`,
also exists. There is no username `amir` and no Staff account. Neither account
requires recreation; this deployment changed no account/password/session.
Developer has all Admin pages and privileges plus `/developer`; separate
accounts are supported. The following commands are reference options, not
pending setup steps. Promotion revokes existing sessions; sign in again:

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

## Combined UI release verification: 2026-12-18

PRs #26, #25 and #27 are merged and local main was updated. The reconciled #27
head and combined main each passed Backend, Frontend, and E2E and Accessibility
CI. Combined-main run [50373209035](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/50373209035)
passed 147 backend, 112 frontend and 61 browser tests. Local lint, format, types,
unit tests and build also passed before delivery. This report changes docs only;
its later main commit does not change the running application revision above.

The final source bundle and locally built `linux/amd64` production images were
transferred over the existing SSH connection because the private origin has no
server credential and upstream builds are restricted. No credential, SSH key or
authorization was added. Verified image archive SHA-256:
`39fa94aab4699ae64f1722a8f8b634cc1f469aa37c50efe55c89bdd417a41a2e`.
Both image revision labels are the exact application commit. Docker stores
reported configuration versus manifest IDs; startup paused until archive
manifest IDs and the complete ordered layer/runtime-config/OS/architecture
fingerprint matched the local build. The running image manifest IDs are:

- backend/control: `sha256:cc4fd19838d01bab3a452a015cdca0412bc73f28646e5de1f52f1bbc6ff7790d`
- nginx/frontend: `sha256:711de1c8f68f189436d706f6893d6ac1c72a6654be2f2446b046e93a0fb1c7cc`

The production `.env` stayed byte-identical and mode 0600. A fresh private copy
including existing encryption keys is retained outside the checkout at
`/root/store-inventory-secrets/20261218T192435Z/production.env` (root-private
parent). No setting, key or database credential was regenerated.

The final stopped-writer snapshot is
`/root/store-inventory-rollbacks/20261218T195543Z-ui-release`.
Control was stopped first, maintenance guards were checked again, then backend
drained cleanly with the documented long graceful timeout. The snapshot contains
encrypted database/media and encrypted copies of **all 11 existing backup
files**, including their metadata/journals. Decrypt/unpack/manifests passed.
Prior images retain rollback tags recorded in `previous-images`; before/after
JSON fingerprints and protection marker are retained. Keep this snapshot, both
earlier snapshots and environment/key copies until explicit owner stability
confirmation; no automatic cleanup/unlock was performed.

Products (7 rows, **zero active / seven soft-deleted**), product history (20),
encrypted app settings (5), users (2), and media (5 files) have identical
before/after fingerprints. All 11 original backup files still match their
checksums. All five existing media files are served over trusted HTTPS with
matching content hashes. No product was seeded, restored or deleted by this
release. The public empty state reflects the pre-existing inventory state.

All three production Compose files were used. Backend/control/db are healthy,
nginx serves HTTPS and its config test passes. Alembic reports
`current == head == 0007_developer_role`; no migration was run. The unchanged
restricted host helper remains active; actual control UID 10001 can read
status, backend logs and jobs. No maintenance block or active job was cleared.

Observed live checks:

- Apex and www `/api/health`: 200, database connected, trusted TLS 1.3; certificate
  expiry 2027-03-14. HTTP 301 redirects to HTTPS, HSTS and CSP remain present;
  Certbot timer remains enabled.
- Catalog HTML uses `no-cache, no-store, must-revalidate`; new hashed assets
  `index-Dzkyv2Zq.js` / `index-DTpWCKh2.css` are served with immutable caching.
  Both designer SVGs return 200 over HTTPS with exact repository checksums.
- Real Chromium screenshots at 320/390/768/1024/1280px in light/dark: logo/wavy
  hero, always-visible description/address/three phone links, matching Bale and
  «صفحه اینستاگرام» pills and correct destinations, no accordion, single Toman
  notice below search, no overflow/runtime errors and zero Axe violations.
- Login renders «آذین شاپ»; guest `/products` still shows the login gate.
  Guest `/developer`, nested panel URL, developer system and backup settings
  APIs return 404; denial security events are present.
- Read-only functions against the live database return exactly five dashboard
  recent changes, real counts, no backup/database status, and Catalog/Bale-only
  Admin settings. These are not signed-in HTTP/UI tests.

Remaining checks: genuine authenticated Products/Dashboard branding and
Admin/Staff/Developer panel/endpoint access must be checked with owner sessions;
no password was requested/reset and no session/token was fabricated. The active
Developer account already exists. Production filled-product grid/search and
catalog on/off checks remain owner actions; filled-grid/RBAC cases passed CI.
S3 is unconfigured; real offsite upload/download/restore remain pending. Bale
is enabled and its encrypted configuration decrypts (16 previously sent outbox
entries), but no new real delivery was triggered. Panel deploy is disabled
pending restricted GitHub access/build prerequisites. Real recovery exercises,
phone/QR/voice/accessibility QA, SSH-key/sudo-user hardening and monitoring remain
open in README §13. No destructive operation was performed just to test a panel.

## Historical production release verification: 2026-12-17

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
