# Production deployment

Server: `94.184.19.38`; checkout: `/opt/store-inventory`.
Names: `aziin-shop.ir` and `www.aziin-shop.ir`.

Use **all three explicit production files** for every server command below. Never load
the development override. Preserve the existing root-owned, mode-0600 `.env` and
the encryption keys; do not copy development credentials or regenerate keys.

## Pending feature release — review only (D235–D243)

The Staff limit, text prices/dollar price, catalog voice/view modes, Settings
cleanup and Super Admin management are implemented on a feature branch for PR
review. **No production migration, role promotion, merge or deployment is
authorized by this feature request.** The current production record below remains
historical evidence, not a claim that the pending feature batch is live.

After the owner separately approves deployment, retain a fresh verified encrypted
database/media/existing-backup safety archive and a private copy of the unchanged
production environment/keys. Upgrade through `0008_product_code_text`,
`0009_text_prices_staff_events` and `0010_super_admin`. Price casts preserve all
rows, including soft-deleted products; old audit values and legacy sale-date
columns stay intact. Textual values, dollar prices and Staff events must never be
discarded to force a downgrade. Use the protected-backup recovery procedure for
an incompatible rollback with explicit approval.

The future `0010` migration promotes only normalized username `admin` currently
holding `admin` to `super_admin`, without modifying its password/display name or
inventory. It audits the change and revokes that account's sessions. Existing
Developer/Super Admin accounts are untouched. The production account `admin`
(display `amir`) is therefore **pending** promotion, not already promoted by this
PR. A deliberate CLI alternative after approval is:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml exec backend python manage.py set-role admin super_admin
```

`create-super-admin USERNAME` is also available interactively. Developer includes
all Super Admin and Admin permissions; Super Admin manages Admin/Staff accounts
at `/users` but cannot use `/developer`, backups, S3 or maintenance. Ordinary Admin
retains inventory/Catalog/Bale access and cannot manage accounts. Web creation
forces a password change at first login. Web deletion deactivates accounts with
owned product/security/quota history and revokes sessions; unused accounts may
be hard-deleted with confirmation. CLI deletion refuses audited accounts and
offers `deactivate`; existing audit attribution is preserved.

`STAFF_DAILY_PRODUCT_CHANGE_LIMIT=30` is a non-secret optional configuration,
passed to the backend by production Compose. It applies per Staff account, using
Tehran midnight windows and a transaction-scoped lock. A combined field/image
form save uses `/api/products/save` multipart and commits one event; standalone
image replacements/removals each count once. Invalid/rejected/rolled-back saves
do not consume quota. Numeric legacy JSON prices are accepted as strings for
rolling-client compatibility; new forms send trimmed text. Numeric display and
search are preserved, while free text remains literal in views and Excel.
Staff/Guest never receive dollar price, Code or Supplier.

Upgrade the root-owned helper and control image together per [DEVELOPER.md](DEVELOPER.md):
the pending helper's supported schema is `0010_super_admin`, and its old-schema
rollback guard remains fail-closed. Preserve the existing `.env`, JWT/database
credentials, backup/settings encryption keys and encrypted Bale/S3 values.

Before a future rollout, require green CI and separately verify owner account
access, Staff quota at Tehran day boundaries, real phone speech support and
permission handling, both catalog modes and existing provider/manual checks.

## Deployed UI release record

The approved Stage 1 #26 (`6137fcf`), handoff #25 (`ff71ffd`) and reconciled
Stage 2 #27 (`8ad6ead`) were squash-merged in that order after latest green CI.
Production runs exact application commit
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
