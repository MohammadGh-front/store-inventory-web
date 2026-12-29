# Production deployment

Server: `94.184.19.38`; checkout: `/opt/store-inventory`.
Names: `aziin-shop.ir` and `www.aziin-shop.ir`.

Use **all three explicit production files** for every server command below. Never load
the development override. Preserve the existing root-owned, mode-0600 `.env` and
the encryption keys; do not copy development credentials or regenerate keys.

## Current production release: PR #41 (D280–D281)

Exact merged main **61e9764e91c55b9fe315e482f5b62c408712590c** is deployed.
[PR CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52522871729)
and [merged-main CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52526816018)
pass 193 backend, 154 frontend and 159 browser/accessibility tests. The owner's
explicit D280 request superseded the preceding merge-only restriction for this
rollout; no additional production action is implied.

### Protected safety snapshot and exact-source activation

- Protected snapshot: `/root/store-inventory-rollbacks/20261229T131935Z-pr41`.
- Separate unchanged private key/environment copy: `/root/store-inventory-secrets/20261229T131935Z-pr41/production.env`.
- Database/media encrypted archive SHA-256: `c768439745becafd5dfe2a9494f2f7a6f44ba53c5edba87a1785ba4047c8f2d1`.
- All-existing-backups encrypted archive SHA-256: `355e0320426e15a0c63d5b3e8541768c6dd8f83b1381d9fe3cfdd7f9083b42e3`.
- Exact main bundle SHA-256: `5b779415c720adbc747e2091e91972d6327bd37231c6b00e9857b4adf7320575`.
- Image archive SHA-256: `4014f9d1bf48e80737668747c09d3ef2fe7b0639fad0c2f60bc66125fbbdb8ae`.

Control was stopped first, active/blocked jobs excluded, helper stopped and backend
gracefully drained. The standard runtime-directory/lock permissions were restored
after systemd removed its RuntimeDirectory. Request and filesystem-presence locks
guarded the encrypted snapshot. Both archives passed decryption, manifests and all
file hashes before code/image activation. The unchanged environment file kept its
inode, owner/group, mode0600 and content; no encryption/auth/provider key was
regenerated. Every older safety hold and rollback image remains retained.

Normal origin pull was attempted; private-origin access is still unavailable.
The checksum-verified complete-main bundle was imported and fast-forwarded to the
exact approved commit, with no GitHub credential/deploy key or global Docker mirror
installed. Loaded image config, ordered layers, architecture and revision matched
the local linux/amd64 build. All three production HTTPS/Developer Compose files
were used, with no development override. Nginx stayed stopped during the migration
and initial backend/control fingerprint check, then trusted public health was
checked before removing only this release's owned maintenance marker.

### Migration and preservation

**Applied 0011_staff_controls; current = head = 0011_staff_controls.** It only
relaxes retail nullability and creates daily Staff counters. The two new rows
correctly retain **52** already-spent changes for the Tehran day; no counter reset
or policy change was performed. All pre-existing table fingerprints match:

| Preserved baseline | Count |
| --- | ---: |
| Products (active / soft-deleted) | 662 (638 / 24) |
| Product history | 1258 |
| Users/passwords / refresh sessions | 9 / 10 |
| App settings / backup records | 5 / 16 |
| Bale outbox / Staff change events | 36 / 116 |
| Security events at freeze | 204 |
| Media files / existing backup files | 86 / 33 |

Only the intended Alembic version/new counter table differ from the old schema.
Before/start/public-health comparisons preserve all other tables, every media and
old-backup file, and both backend/control runtime-secret fingerprints. Later
deliberate Guest denial probes append normal security audit entries, not inventory
or account mutations. The unchanged helper is active; actual control UID10001
reads status at the new commit with no maintenance/block. No helper reinstall,
password/role change or session revocation occurred. Keep the fresh snapshot and
every previous protected archive/environment copy until explicit owner stability
confirmation; there is no automatic rollback or lossy downgrade.

### Verification and evidence boundaries

- Trusted apex/www HTTPS health200/database connected; redirects/HSTS/CSP/noncached
  HTML and all **40 web / 86 media files per domain** match expected SHA-256.
- Read-only real DB checks preserve display-name attribution (20 recent rows/four
  roles), both sort/cursor orders and Staff serialization/search privacy. Current
  policy remains purchase visible, Staff unlocked and daily30. Read-only simulated
  hidden policy also verifies list/detail/search predicates/Excel/history and
  rejection before any real product mutation. Public contacts retain the allowlist.
- The **deployed production image on the live host** passed real HTTP application
  checks against a uniquely named disposable database: optional prices, hidden
  purchase fields/Staff write denial/search/Excel/history/Bale, contacts, lock/
  quota/unlimited/reset, Tehran midnight rollover, privileged exemptions, audit
  events, Pillow WebP resizing and 5MB rejection. It used test-only signing/crypto
  keys and temporary files, no schedulers and no real providers. The disposable DB
  was dropped; existing production users/tokens/sessions/data/settings were not
  created, changed or used for writes.
- All **69 deployed Chromium browser cases pass**: **65 controlled-role/API
  fixtures** load actual trusted HTTPS HTML/JS/CSS, plus **four real public Catalog
  cases** use unmocked responses. Coverage includes 320/390px light/dark, compact
  header/toolbar/FAB/nav and Code adjacency, thumbnails/empty cards, no required
  retail/optional labels, true browser JPEG-to-WebP preparation for both camera
  and gallery controls, upload feedback, Staff hidden/locked form/detail/list,
  native44px setting controls, contact/policy forms and Axe.

These are not genuine authenticated production-user UI writes or physical-phone
hardware tests. Keep camera/QR/voice/compression quality/safe-area, genuine sessions
and real Bale/S3/recovery checks open in README §13. All private archives/keys stay
on the server; only nonsecret verification evidence is reported. Draft PR #36
is a separate documentation handoff: do not merge it or redeploy docs without review.

## Historical merge-only checkpoint: PR #41 (D278–D279; superseded by D280–D281)

PR #41 was marked ready and squash-merged as
`61e9764e91c55b9fe315e482f5b62c408712590c`, after confirming its latest head
`5cf0900d83fc0cf092a4cb7a1ed28571f2c67faa` had green Backend, Frontend, and
E2E/Accessibility [CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52522871729)
(193/154/159 tests). Local main is updated, the feature branch is deleted, and the
merged tree is byte-for-byte identical to the tested PR tree.

| Target | Status |
| --- | --- |
| Repository main | `61e9764e91c55b9fe315e482f5b62c408712590c` (PR #41) |
| Last recorded production release | PR #40, `b58e5ad14381e6845dfc6f1a48baa110a9b4fe4a` |
| Last verified production schema | `0010_super_admin` (prior D273 release report) |
| Production migration `0011_staff_controls` | **UNAPPLIED / pending separate rollout approval** |

**Merge-only boundary:** production was not contacted or modified in this task.
No SSH, HTTP health probe, migration, container operation, backup operation,
environment/key, inventory/history/media/session or settings change occurred.
The production facts above are the retained deployment record, not a new server
inspection. The owner explicitly forbids touching the server until a separately
approved deployment. Do not run any server commands in this document now; the
runbook describes future authorized operations only. Keep all existing protected
snapshots/environment copies and manual checks held/open. Documentation PR #36
remains separate, draft and unmerged; do not redeploy a docs-only revision.

## PR #41 implementation reference (merged only; not deployed)

The code is merged on main; this does not authorize or perform a production deployment. The existing release/safety-backup history is
retained separately in draft [PR #36](https://github.com/MohammadGh-front/store-inventory-web/pull/36).
Older rollout sections below are historical, not instructions to redeploy them.

Future approved rollout requires the existing fresh protected encrypted snapshot
and environment/key/data/media/settings/session-preservation protocol, using all
three production Compose files. Apply `alembic upgrade head` only after that
separate approval: new head `0011_staff_controls` makes retail nullable and adds
per-Staff daily counters, preserving today's usage from existing event records.
It does not replace settings, accounts/passwords, sessions, media or encryption
keys. Downgrade refuses NULL retail values or spent daily counters rather than
silently discarding data. New operational settings use DB defaults: purchase
visible to Staff, Staff unlocked, existing configured daily limit (normally 30),
and the current catalog contacts. No new environment variable or key is needed.

Admin/Super Admin Settings can change daily N/unlimited, independently lock Staff
writes and reset one active Staff counter. Reset affects today only and is
audited; midnight rollover uses Asia/Tehran in the mutation transaction. Privileged
roles are exempt. Existing operations and backup access remain Developer-only.
Shared notifications omit purchase details while hidden, including queued edits;
legacy queued edits without a safe redacted variant are ignored under that policy.

Keep actual-phone compression/camera/QR/voice, real sessions, Bale/S3 and recovery
checks open. No production data was generated or modified for this feature's QA.

## Last recorded production release: PR #40 (D271–D273)

Owner-approved [PR #40](https://github.com/MohammadGh-front/store-inventory-web/pull/40)
was marked ready after its latest green checks and squash-merged as
`b58e5ad14381e6845dfc6f1a48baa110a9b4fe4a`. Local main was updated.
[PR CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52454289519)
and [merged-main CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52478953601)
pass 184 backend, 145 frontend and 154 browser/accessibility tests.

Exact-source linux/amd64 production images were built locally. The server's
normal pull was attempted; private-origin access remains unavailable, so the
verified complete-main bundle was imported and the checkout fast-forwarded to
the exact approved commit. No repository credential, SSH authorization or global
Docker mirror was installed. Source/archive SHA-256 values:

- Git bundle: `3a9f9c2303c836516164b45313f98a411fa8c778566a9be3378ce1a191558d3f`.
- Image archive: `db25eaa322e472aca4b6606db8364333bde489157c6d061c45660e82dfad2b33`.

Loaded image configuration, ordered layers, architecture and revision matched
the local build before production aliases changed. All three existing
HTTPS/Developer Compose files were used; backend/control/nginx carry the exact
merged revision. No development override was loaded.

### Protected snapshot and preservation

Fresh snapshot: `/root/store-inventory-rollbacks/20261229T081125Z-pr40`.
Separate unchanged key/environment copy:
`/root/store-inventory-secrets/20261229T081125Z-pr40/production.env`.
Both root-private locations, this release's rollback images and all previous
protection holds remain retained until explicit owner stability confirmation.

Control was stopped first; active/blocked operations were excluded, helper
stopped and backend gracefully drained. The helper's standard root/group-10001
runtime directory and lock permissions were recreated after its systemd stop.
Request and filesystem-presence locks guarded the snapshot. Before checkout or
image activation, both encrypted archives passed decryption, manifests and all
file checks, using the existing encryption key:

- `database-and-media.tar.gz.gpg`: `cad97ffc7bcd34b7b127f08eaf708a72e9d264dbb9540ca799e40961aa74f499`.
- `existing-backups.tar.gz.gpg`: `fd475ee068ab7368dd9e76174dde6a38ef3d89b63bb215dddb35570cde791517`.

All public-table fingerprints match before activation, before startup, after
startup and after public health checks: 609 products (585 active/24 deleted),
1174 history rows, 9 users/passwords, 10 sessions, 5 settings, 16 backup records,
36 Bale outbox rows, 85 Staff change events and 195 security events at the freeze.
All 88 media files and 33 existing backup files keep their hashes. The root-owned
mode-0600 environment file's inode, ownership, permissions and bytes are unchanged;
both backend/control runtime-secret fingerprints match. No key was regenerated.
Later deliberate unauthorized verification requests append expected security
audit events; they are not inventory/account mutations.

Schema remains **current = head = `0010_super_admin`**. No migration, helper
upgrade, account/password change or session revocation was needed. Backend,
control and DB are healthy, nginx configuration passes, and the unchanged helper
is active. Actual control UID 10001 reads helper status at the new commit with no
maintenance/block. Only this release's owned maintenance marker was removed.
The private `deployment-verified.json` report remains beside the protected
archives; production DB/media/backup archives and environment copies were not
downloaded locally.

### Live verification and boundaries

- Trusted apex/www health endpoints return 200/database connected. HTTPS
  redirects, HSTS, CSP and noncached HTML pass; all 40 public web files and
  88 media files match expected SHA-256 on each domain.
- Real DB read-only route checks verify 20 recent rows across all four signed-in
  roles: attribution uses account display names rather than usernames. Recent
  and Persian-name sorting/cursor paging match independent SQL in every role.
  Fifty real products pass Staff serialization privacy; Staff search predicates
  exclude Code, Supplier and dollar price. Guest catalog fields retain their
  exact allowlist and privileged routes remain concealed with noncached 404.
- All **69 deployed Chromium browser cases pass**: **65 controlled-role/API
  probes** load the actual HTTPS HTML/JS/CSS, plus **four real public Catalog
  cases** use unmocked API responses. Coverage includes 320/390px light/dark,
  empty and populated Products, no direct mobile Profile (drawer preserved),
  matching 44px header targets, attached voice/divider search with «جستجو»,
  keyboard recent/name Sort, same-row Excel/Refresh, currency-only notice,
  action-free empty card and one unobscured FAB. Existing Dashboard, Incomplete,
  Detail, desktop Profile/add behavior, role-filtered navigation, Code adjacency,
  typography, no horizontal overflow and Axe checks also pass.

The supplied [320 light](docs/screenshots/products-reference/320-light.png),
[320 dark](docs/screenshots/products-reference/320-dark.png),
[390 light](docs/screenshots/products-reference/390-light.png) and
[390 dark](docs/screenshots/products-reference/390-dark.png) reference screenshots
remain in the release. Controlled probes are not genuine authenticated production
session checks. No test account/session/token/product/image was fabricated or
changed on production. Owner-session verification, physical camera/QR/voice/safe
areas and real S3/Bale/recovery exercises remain manual in README §13.
Documentation PR #36 stays separate, draft and unmerged; do not redeploy a
docs-only revision.

## Historical production release: PR #39 (D266–D270)

Owner-approved PR #39 was marked ready after latest-head CI and squash-merged as
`9d48d2a6eae58fdc7557bdcf0bdb8a114d2f22b0`. Local main was updated. [PR CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52379511847)
and [merged-main CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52430636245)
pass 183 backend, 144 frontend and 137 browser/accessibility tests.

Exact-source linux/amd64 production images and bundle were transferred over SSH.
Archive checksums, image configuration, ordered layers, platform and revision
were verified before downtime. SHA-256 values:

- Git bundle: `85764109ae0701aa84929772164669594f15c5af45eaa41a5e978a60bb65db4e`.
- Image archive: `21770c7dfaa24bd376b22e76843ef0005245099db88b15714ad2d236a587aa43`.

### Protected snapshot and preservation

Snapshot: `/root/store-inventory-rollbacks/20261229T022600Z-pr39`.
Control/helper were stopped, active/blocked jobs excluded, backend gracefully
drained and presence/request locks held. Encrypted database/media and all
existing backup-file archives passed decryption, manifests and checksums before
checkout/image activation. Rollback image references/helper, protection marker
and before/start/post-health fingerprint reports are retained alongside them.

- Database/media SHA-256: `a2c1cce8b9fae58f0c454026dd0ab939f09fbbfe7f4cb27b947fafa74b8c2d7f`.
- Existing-backups archive SHA-256: `41c55c6878d82255bc26064d54dd8f085e59e49e7348b2f840c8076b4c730803`.
- Private unchanged environment/key copy: `/root/store-inventory-secrets/20261229T022600Z-pr39/production.env`.

All table fingerprints matched before activation, after startup and after public
health: 489 products (465 active/24 deleted), 1029 history rows, 9 users/passwords, 10 sessions, 5 settings, 68 media and 33 existing backup files. There are 16 backup records,
36 Bale outbox rows and 64 Staff change events.
The root-owned mode-0600 `.env` preserves inode, ownership, permissions and bytes;
both backend/control runtime-secret fingerprints match. No key was regenerated.
Later deliberate unauthorized verification requests append expected security
audit events; they are not inventory/account mutations.

All three existing HTTPS/Developer Compose files were used with verified
prebuilt images. Current=head=`0010_super_admin`; no migration, helper upgrade,
role/password change or session revocation was needed. Backend/control/db are
healthy, nginx config passes and the unchanged helper is active. Only this
release's maintenance marker was removed. Retain this snapshot and every earlier
hold/environment copy until explicit owner stability confirmation. Only
nonsecret verification reports were downloaded; production DB/media/backup
archives and environment copies remain on the server.

### Live verification and boundaries

- Trusted apex/www health: 200, database connected. HTTP redirects, HSTS, CSP,
  noncached HTML and Guest catalog/Developer concealment checks pass.
- All 40 public web files and 68 media files match SHA-256 on each domain.
- Real DB read-only route checks match independent SQL/pagination for recent and
  Persian-name sorting across 465 active products. Search returns the same IDs
  in both modes. Incomplete counts: price/default/KPI 411, Code 413,
  Supplier 418, missing-image 405. Existing display-name activity,
  Staff hidden fields and the single original dollar column remain intact.
- All 54 controlled probes load the actual deployed HTTPS assets with synthetic
  API replies: role-aware compact layouts at 320/390px and complete workflows at
  320/390/1280px, both themes. They verify exact form labels/order, existing dollar
  field, native keyboard sort/focus, fourth image filter/empty state/upload return,
  badge-free rows, Super Admin-only identity controls, conflict/success feedback,
  grouped trailing actions, accessibility and unchanged nav/FAB clearance.

No production account, password, session, product or image was created/changed
for QA. Account edit/collision/403 protection and session survival are validated
by real isolated API tests plus controlled browser cases; they are not genuine
signed-in production writes. Owner-session checks, physical QR/camera/voice/safe
areas and real S3/Bale/recovery exercises remain manual. Documentation PR #36
is a separate draft handoff; do not redeploy a docs-only revision.

## Historical production release: PR #38 (D263–D265)

Owner-approved PR #38 had all latest-head checks green, then was squash-merged
as exact application commit `98f21f7f7868e31d712012b6a3e5bfd57deac51e`.
Local main was updated. PR CI and merged-main run
[52287691158](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52287691158)
pass 177 backend, 136 frontend and 130 browser/accessibility tests.

The exact-source linux/amd64 production images were built locally and transferred
with the complete approved main bundle because the private origin remains
unavailable to the server. Normal pull was attempted before the verified bundle
was imported and the checkout fast-forwarded. No GitHub credential, SSH
authorization, environment or encryption key was installed/replaced. SHA-256:

- Source bundle: `e13c92538bdcb2f698838ecdd4f6b320cf83a7e8df36bab0800d68abd78be443`.
- Image archive: `0dae2af25474de8c6aa4ee1a7b87d78a4d06d5f089fd1823ac9e0859c93e180a`.

Loaded image runtime configuration, ordered layers, architecture and revision
fingerprints match the local build. Backend, control and nginx all carry the exact
application revision label and run with the existing three production Compose
files. No development override or helper upgrade was used.

### Protected safety snapshot and preservation

Fresh snapshot: `/root/store-inventory-rollbacks/20261228T114614Z-pr38`.
Separate unchanged key/environment copy:
`/root/store-inventory-secrets/20261228T114614Z-pr38/production.env`.
Both root-private locations and every earlier safety hold remain retained until
explicit owner stability confirmation. Rollback image tags end in
`rollback-pr38-20261228T114614Z`; no older tag/archive was pruned.

Control was stopped first, active/blocked operations excluded, helper stopped,
and backend writers gracefully drained. The helper unit removes its runtime
directory on stop; the standard root/group-10001 directory and request-lock
permissions were recreated for this release's owned maintenance marker. Request
and filesystem-presence locks guarded the snapshot. Before checkout/image alias
changes, both encrypted archives passed decryption, manifests and all file checks:

- Database/media: `67adf7e745ca17f491d6592d21c08704b9974eb7ea02b4c1db42b467347ae42d`.
- Existing backups: `54535e2627f62dbd7aaa91a7a5caab9e1c83107209520aba21a47ab758d6acab`.

All public database table fingerprints match before activation, after startup
and after public health checks: 455 products (431 active/24 deleted), 968 history
rows, 8 users/passwords, 9 existing sessions, 5 settings, 15 backup records,
36 Bale outbox rows and 46 Staff change events. All 50 media files and all 31
existing backup files keep their hashes. The environment file's inode, ownership,
mode and bytes are unchanged, as are both backend/control secret fingerprints.
No production test inventory/account/session was created or revoked.

Schema remains **current = head = `0010_super_admin`**. There were no new
migrations, so no upgrade/downgrade was run. Backend/control/db are healthy, nginx
configuration passes and the unchanged helper is active. Actual control UID 10001
can read helper status at the new commit. Only this release's maintenance marker
was removed; no pre-existing block or protection hold was cleared.

### Post-deploy verification

- Trusted apex/www health endpoints return 200/database connected independently
  from the server and development machine. HTTPS redirects, HSTS, CSP and
  noncached HTML remain in place. All 40 public web files and 50 media files
  match expected content hashes on both domains.
- Independent read-only SQL verifies 20 recent rows across Developer, Super
  Admin, Admin and Staff: each actor is the account display name, not username.
  Staff serialization/search exclude Code, Supplier and dollar price; Guest
  catalog fields keep the exact allowlist and privileged routes remain 404.
  Denial probes append expected security audit entries after preservation checks.
- All 52 deployed browser cases pass: 48 controlled role/layout probes use the
  actual HTTPS HTML/JS/CSS with synthetic API responses local to the browser,
  and four public Catalog cases use real public responses. At 320/390px in both
  themes they verify smaller names across Dashboard/Products/Incomplete/Catalog/
  Detail, the same-row search/voice/Excel/refresh toolbar with currency note below,
  adjacent Code badges, role-safe views, touch/overflow/FAB geometry and Axe checks.

Controlled probes are not genuine authenticated production-session checks.
Those, physical-phone camera/QR/voice/safe-area behavior and real S3/Bale/recovery
checks remain documented manual work. No secrets, private database content or
encrypted production archives were downloaded locally. This record extends the
existing draft PR #36 separately; do not merge it or redeploy docs without review.

## Historical production release: PR #37 (D257–D262)

Owner-approved PR #37 was marked ready after latest-head CI, then squash-merged
as `4ea06868066644436c89c3ca766559ef6e3b798c`. Local main was updated. Both
[PR CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52207857162)
and [merged-main CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52209228428)
pass 177 backend, 136 frontend and 130 browser/accessibility tests. A fresh local
full 130-case browser run passes too.

The exact-source linux/amd64 production images and bundle were transferred over
SSH and checked before downtime. Image configuration, ordered layers, platform
and revision match the local build. Archive SHA-256 values:

- Git bundle: `33d5eacb1fe4cb84149fa70102adc0d8185d47c4c6ae9ea15f9dff52c5de56b3`.
- Image archive: `39a9894b6c76a6dee6ad9d3f9bb6a3ea67f151c22f93b93a43d4815fab3aa404`.

### Protected snapshot and preservation

Snapshot: `/root/store-inventory-rollbacks/20261228T024105Z-pr37`.
It contains encrypted database/media and all 31 existing backup files, manifests,
verification reports, before/start/post-health fingerprints, rollback image
references/helper and `PROTECTED-until-owner-confirms-stability`. Control/helper
were stopped, active/blocked operations excluded, backend gracefully drained and
the presence lock held. Both encrypted archives passed decryption, manifest and
checksum checks before checkout/image aliases changed.

- Database/media SHA-256: `914b6bae10f42908f3003d771224ccfc7de9298f880f6ac2083bcaeee7590b85`.
- Existing-backups archive SHA-256: `8c777abe02c69908fe30e5c270c580377fc8aa4910af553713c11a1db0fa899e`.
- Private unchanged environment/key copy: `/root/store-inventory-secrets/20261228T024105Z-pr37/production.env`.

All table fingerprints match before activation, after startup and after public
health checks: 385 products (361 active/24 soft-deleted), 882 history rows, eight
users/passwords, seven sessions, five encrypted settings, 15 backup records,
36 Bale outbox rows and 34 Staff change events. All 38 media and 31 original
backup files preserve their hashes. The root-owned mode-0600 `.env` and all
backend/control runtime-secret fingerprints remain identical; no key was
regenerated. Later unauthorized verification requests append expected security
audit events; they are not inventory/account mutations.

All three existing production HTTPS/Developer Compose files were used with
verified prebuilt images. Alembic current=head=`0010_super_admin`; no migration,
helper upgrade, role/password change or session revocation was needed. Backend,
control and DB are healthy, nginx config passes and the unchanged helper is
active. Only this release's owned maintenance marker was removed.

Retain this snapshot, its private environment copy and every earlier held
snapshot until explicit owner stability confirmation. No snapshot was unlocked
or pruned, and no production environment or private archive was downloaded.

### Live verification and remaining manual checks

- Trusted apex/www health: 200, database connected. HTTP redirects, HSTS, CSP
  and noncached HTML pass independently from the development machine.
- All 40 public web files and 38 media files match SHA-256 on each domain.
- Guest catalog responses keep the exact public allowlist. Guest `/developer`,
  valid developer system/users and backup-settings APIs return 404/no-store;
  unauthenticated Incomplete API remains 401.
- Read-only deployed route functions against the real DB match independent SQL:
  price/default/Dashboard KPI 307; Code 309; Supplier 315, with correct ordering
  and pagination. Recent activity has five rows and each actor equals its
  account username. Staff serialization excludes Code/Supplier/dollar price.
  These are not signed-in HTTP tests.
- All 32 controlled browser probes using actual deployed HTTPS assets pass at
  320/390px in both themes: complete/clear KPI labels/digits, username BiDi,
  nonoverlapping four-digit queue counts, compact title-only Incomplete rows,
  price/code/supplier pills and empty states, no Excel button on mobile/desktop,
  generic compact search, exclusive Users role toggles, 50px AppBar, fixed
  24×4px tab indicators, unchanged bottom-right 44px FAB and final-row clearance.
  Simulated safe insets, touch targets, overflow and Axe checks pass.

No production session/token/account or test inventory was fabricated. Genuine
signed-in UI/role checks and physical-phone QR, camera, voice and real safe-area
checks remain manual, as do real S3/Bale/recovery exercises. This documentation
handoff is saved in draft PR #36, separate from the deployed application commit.

## Historical production release: PR #35 (D255–D256)

PR #35 was marked ready and squash-merged only after the approved `a727fd5`
head had green CI. Exact application commit
`6cfcaaf69e3ec52c4cc2d3f2189acc2189dd054e` was deployed; PR #37 now supersedes it. Its
[merged-main CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/52133033240)
passed 176 backend, 135 frontend and 126 browser/accessibility cases.

The exact-source linux/amd64 production images and Git bundle were transferred
and verified before activation. Image configuration, ordered layers, platform
and revision match the local build. Archive SHA-256 values:

- Git bundle: `3d0ba57fd57cecaf288f538d2cbde33e93d553f89acdd1cd95a7261e8ba34f42`.
- Image archive: `6f0ac7390398634879ed84b94f6801815f4a32960e6987b92b5128cf937ad49d`.

### Protected snapshot and preservation

Snapshot: `/root/store-inventory-rollbacks/20261227T160621Z-pr35`.
It contains encrypted database/media and all existing local backup files,
verification manifests/reports, before/start/post-health fingerprints, previous
image references/helper and a protection marker. Both archives passed decryption,
manifest and checksum checks before checkout/image activation. Control stopped
first, active/blocked helper jobs were excluded, the helper stopped and backend
drained with the existing long graceful timeout. Filesystem presence and control
locks guarded the stopped-writer snapshot.

- Database/media archive SHA-256: `37c7c4dd29840e300417c4ea7b637e7b17f319e5ac7efc85486d03acd21e04b7`.
- Existing-backups archive SHA-256: `666a7cb76142be036ba7bdc85715fd1eff5567e98945372de053e7cadaa951bb8`.
- Private unchanged environment copy: `/root/store-inventory-secrets/20261227T160621Z-pr35/production.env`.

**Retain this snapshot and every earlier protected snapshot until explicit owner
stability confirmation.** No old archive, key or rollback image was pruned.
Production `.env` remains root-owned mode 0600 and byte-identical; encryption/JWT
and database secrets match their runtime fingerprints. No secrets were regenerated.

All table hashes and file manifests matched before activation, after startup
and after public health checks: 262 products (238 active, 24 soft-deleted),
514 history rows, eight users/passwords, six sessions, five settings, 14 backup
records, 38 media files and 29 existing backup files. Schema is
**current = head = `0010_super_admin`**. No migration, helper reinstall or account
mutation was needed. All three existing production Compose files were retained;
the helper is active and only this release's owned maintenance marker was removed.

### Live verification and remaining checks

Both trusted HTTPS health endpoints return 200/database connected. HTTP redirects,
HSTS/CSP, all 34 public web files and all 38 media checksums per domain pass.
Anonymous Developer frontend, valid Developer APIs and backup-settings probes
return 404/no-store; unauthenticated Incomplete API access returns 401.
Those denial probes may append expected security-audit events after the
stopped-writer preservation comparison; they do not modify inventory/accounts.

Read-only deployed route functions against the real production database match
independent SQL for all paginated results: missing price 216, code 218, supplier
218. Default Incomplete and Dashboard KPI both equal 216; recent changes are
limited to five. Staff serialization omits Code/Supplier/dollar price.

All 28 controlled browser probes passed against actual deployed HTTPS assets with local API
fixtures to verify all four tabs, 320/390px light/dark, identical 24×4px centered
indicators, compact 44px bottom-right FABs, safe-inset/final-row clearance, all
three empty messages, desktop dropdown and no Incomplete Excel button. These are
asset/layout checks, not genuine signed-in production sessions; no production
token/account or test inventory was fabricated. Owner signed-in UI confirmation,
**physical-phone QR and safe-area checks**, camera/voice and real S3/Bale/recovery
checks remain manual. Encrypted backup/settings preservation is verified, but
provider delivery and destructive recovery were not exercised in this rollout.

## Historical mobile UI production release: PR #33

The owner approved dependency-order squash merges of docs PR #32 (`e1527fe`)
and mobile PR #33. After #32, main was merged into the mobile branch to resolve
README conflicts, without a rebase or force push. Fresh PR CI passed before
#33 was squash-merged as exact application commit
`cd21b1b9cb7c4979163ff26fe860f663ef6c97cd`. Local main was fast-forwarded.
[Combined-main CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/50743441764)
also passed Backend (169 tests), Frontend (129 tests/build), and E2E and
Accessibility (95 browser cases) before activation.

Production runs this exact commit with all three existing production Compose
files. No development override, environment regeneration or account change was
used. Source and linux/amd64 production images were built locally and transferred
over SSH. Received bundle/archive checksums, image configuration, ordered layers,
platform and revision labels matched before activation. SHA-256 values:

- Source bundle: `850bf59b504f9cb7c9f3e9af1dd27858498ccb78d316d7607c00d1c7d9eb09f6`.
- Compressed image archive: `9cec0e4720786430c92c771235cabe1431b3320949314c35664192423e9a88ce`.

Actual running image IDs:

- Backend/control: `sha256:2890922b27e12d188a1c07e580a3cb2b99e633d4bbea3aefcfc9a39af502aa19`.
- Nginx/frontend: `sha256:5fb1380b51ac89bb2ec66a981d8f9acf0f516a1891a98a03ee940e8e0caad081`.

### Protected safety snapshot and preservation

Fresh snapshot: `/root/store-inventory-rollbacks/20261221T064028Z-pr33`.
It contains `database-and-media.tar.gz.gpg`, `existing-backups.tar.gz.gpg`,
verification manifests/reports, before/start/post-health fingerprints, previous
image references/helper and `PROTECTED-until-owner-confirms-stability`.
Keep it and every earlier protected snapshot until explicit owner stability
confirmation; no hold was released or old snapshot pruned.

Control was stopped first, active/blocked helper operations were excluded, the
helper stopped and backend gracefully drained. The snapshot was created only
after both writers stopped, with the filesystem API-presence lock held. Both
encrypted archives passed decryption and manifest/checksum verification before
the checkout or production image aliases changed. Archive SHA-256 values:

- Database/media: `48a8021ef00e518e94074a468fdbdb60bd829c6fe0ce69a157c2ee94af7e8cf2`.
- All existing backup files: `ebf03c73effec8a318adbd00ebb6855fde4e37b0999dcf40f24cb21ccc9c8fd64`.

Unchanged private environment/key copy:
`/root/store-inventory-secrets/20261221T064028Z-pr33/production.env`.
The original `.env` remains root-owned mode 0600 and byte-identical. Backend
and control runtime-secret fingerprints match before/after; database/JWT and
settings/backup encryption keys were not regenerated. No private production
scripts, original inventory or environment/key material were downloaded locally.

All database table hashes matched before activation, after startup and after
public health checks. Preservation results:

| Data | Before and after |
|---|---:|
| Products | 17: 9 active, 8 soft-deleted |
| Product-history rows | 48 |
| Users/passwords | 2, unchanged |
| Existing refresh sessions | 1, unchanged |
| Encrypted settings | 5 |
| Media files | 8, identical hashes |
| Backup records | 8 |
| Existing backup files | 17, identical hashes |

Alembic reports **current = head = `0010_super_admin`**. This UI release adds
no migration, so no migration, role promotion or session revocation was run.
The existing host-helper source matches the repository; no helper upgrade or
configuration/credential change was needed. Actual control UID 10001 can read
helper status. Backend/control/db are healthy, nginx config passes and only
this release's own maintenance marker was removed after verified activation.

### HTTPS and mobile verification

- Both apex and www `/api/health` return 200 with database connected, verified
  from the server and independently from the owner's development machine.
- All 34 public web files and eight media files match expected hashes over each
  trusted HTTPS domain; HSTS is present. Running image revision/configuration
  checks match the exact application release.
- Sixteen read-only Chromium probes load the actual deployed HTTPS HTML/JS/CSS
  and substitute synthetic role/product API responses locally in the browser.
  All pass at 320/390px in both themes for Admin, Super Admin, Developer and
  Staff: Menu/Profile right, centered title/theme left, four core privileged tabs
  (two for Staff), aligned single-line labels, no overflow, 44px header controls,
  final-row/FAB clearance, missing-price dash, Code privacy, role-safe placeholders,
  drawer/focus and zero Axe WCAG A/AA violations. Screenshots are retained locally.

The production browser-session automation connection was unavailable. These
controlled probes verify deployed assets/layout and do **not** establish genuine
signed-in production role behavior or physical-phone operation. No production
session/token/account or test product was created to complete them. Owner
signed-in confirmation, physical camera/QR/voice, real S3/Bale/recovery and the
remaining operational checks stay open in README §13.

## Historical PR #31 production release: 2026-12-20

Owner-approved PR #31 was marked ready and squash-merged as
`edf08bd4a91be730c82e71f15f5d143840f2ac6f`, then local main was updated.
Latest PR CI and [combined-main CI](https://github.com/MohammadGh-front/store-inventory-web/actions/runs/50671386795)
passed Backend (169 tests), Frontend (125 tests/build), and E2E and Accessibility
(79 cases). This exact application commit is live; later documentation-only
commits did not change that release's running image/source revision. The later
mobile release above supersedes its application revision.

The live pre-release revision was `9f2bdbc`, schema `0008_product_code_text`.
Production GitHub credentials were not added. The exact merged Git bundle and
locally built linux/amd64 production images were transferred privately over SSH.
Image archive SHA-256 is
`f3cb7df53cb346d6fcf2f5bb69d36b21426cb170fd9bfd6640b5ba91164a8ce9`;
bundle SHA-256 is
`21ae0856fffe0921d7df82e19b0499f5bf94b5e570f6b8e51ab10ca280e7b87a`.
Checksums, ordered layers, complete relevant runtime configuration, platform and
revision labels matched before activation. Actual running backend **and control**
use verified server image ID
`sha256:a373fc7a2f59c373167e49f23519aa56fdfcc6bb4001eb9e801aa3f1548720a8`;
nginx/frontend uses
`sha256:e5753d6a1699bd15352d5dbe40711aa5e5f7e77d7e3563c0e9324815dfd5efd3`.

### Protected recovery material

Fresh stopped-writer snapshot:
`/root/store-inventory-rollbacks/20261220T195023Z-pr31`.
Control was stopped first, active/blocked helper operations were excluded, the
helper was stopped, and backend drained with the long graceful timeout. The
encrypted database/media archive and encrypted archive of **all 15 existing
backup files** passed decryption, archive-manifest and checksum verification.
The first fingerprint invocation lacked its Python import path; it failed before
backup/migration. The corrected invocation resumed only after rechecking stopped
writers and inactive helper. No migration or data recovery was used for that fix.

The snapshot contains before/after fingerprints, archive checksums, comparison
and public-verification JSON, previous image references, the previous helper and
`PROTECTED-until-owner-confirms-stability`. Retain it and every prior protected
snapshot until explicit owner stability confirmation; no pruning/unlock occurred.
Unchanged root-owned mode-0600 environment/key copy:
`/root/store-inventory-secrets/20261220T195023Z-pr31/production.env`.
The original `/opt/store-inventory/.env` was never rewritten. Environment-file
and backend/control runtime-secret fingerprints match before, after and live.
JWT, database, backup/settings encryption keys and settings ciphertext are intact.

### Migration and preservation results

Applied `0009_text_prices_staff_events` and `0010_super_admin` with both writers
stopped and the helper inactive. Alembic reports
**current = head = `0010_super_admin`**. All three existing numeric prices became
equivalent strings; nullable `dollar_price`, the Staff event table and its index
are present. The root-owned helper and control image were upgraded together;
installed helper SHA-256 matches the approved source and supports schema `0010`.

Normalized before/after and post-start comparisons preserve:

| Data | Before and after |
|---|---:|
| Products | 17: 9 active, 8 soft-deleted |
| Product-history rows | 48 |
| Users/passwords | 2 |
| Encrypted settings | 5 |
| Media files | 8, identical hashes |
| Existing backup files | 15, identical hashes |

Username `admin`, display name `amir`, is now **Super Admin**. Its password and
other account data are unchanged; exactly **three old Admin sessions** were
intentionally revoked and the role change audited. Sign in again with the same
password. The separate Developer account and other sessions remain intact.
Developer includes all Super Admin permissions; Super Admin can manage only
Admin/Staff through `/users` and cannot enter `/developer`, backups/S3 or
maintenance. No account creation/reset or inventory test write was performed.
CLI references remain `create-super-admin USERNAME` and
`set-role USERNAME super_admin`; no further promotion is needed for `admin`.

`STAFF_DAILY_PRODUCT_CHANGE_LIMIT=30` is supplied by Compose's default without
changing `.env`. One combined field/image form save counts once; standalone image
changes count once. Text prices retain normalized numeric display/search, while
other text remains literal. Do not force a lossy schema downgrade or restart an
old image alone after these migrations. Incompatible recovery requires the
protected-backup procedure and explicit approval.

### Live verification and remaining checks

Backend/control/db are healthy, nginx config passes, and the helper is active
with the expected root:10001 socket permissions. Actual control UID 10001 can
read helper status, backend logs and jobs. Only this release's owned maintenance
marker was removed after successful verification; no unrelated block was cleared.

Both apex and www passed trusted HTTPS health 200, HTTP 301 redirect, HSTS and
CSP. `/catalog` returns 200 with nine products and the exact five public fields;
Guest Developer/nested panel/developer API/backup routes return 404, and account
management requires authentication. HTML is no-store; all **34 web files** and
all **eight media files** match their expected hashes over each domain. Hashed
bundles are `index-DDdDtCaO.js`, `AuthenticatedApp-gLRg8E1A.js` and
`index-h1d0b99R.css`; they include catalog voice/persistent modes, text/dollar
prices, account management and Settings cleanup from the approved source.

Read-only checks against deployed code/database verify free-text validation and
database roundtrip, TEXT columns, default Staff limit/event index, privileged
dollar detail visibility, omission from all lists/Staff serialization, role
permissions and Catalog/Bale-only settings. These are **not genuine signed-in
HTTP/UI tests**: no session or token was fabricated. Owner should verify Super
Admin/Staff/Developer UI and authenticated endpoint boundaries after sign-in.
Physical phone camera/QR/voice, real S3/offsite recovery and Bale delivery remain
manual. S3 is unconfigured; existing Bale settings decrypt and are enabled, but
validation sent no notification. Panel deploy remains disabled pending restricted
GitHub access/build prerequisites. Retain the protected snapshot until confirmed
stable and complete remaining hardening/monitoring separately.


## Historical UI release record: 2026-12-18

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

On a fresh or fully drained server, after images are built or loaded. For live
upgrades, first follow the protected-snapshot procedure above: stop control,
exclude active/uncertain helper jobs, stop the helper and drain backend. Do not
apply this abbreviated startup sequence to running writers:

```sh
cd /opt/store-inventory
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml config --quiet
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml up -d --wait db
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml run --rm --no-deps backend alembic upgrade head
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml up -d --no-build --pull never
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml exec -T nginx nginx -t
```

For subsequent migrations, stop control first, verify/drain helper operations,
stop the helper, and drain backend before migrating. Preserve the
database, media volumes and backup directory. Never use `down -v` on production.
Follow the separate safety/restore procedure in `backend/BACKUPS.md` if recovery
is needed.

## Historical owner account setup: 2026-12-18

The following dated account record is superseded by PR #31 above: `admin` is now
Super Admin and must sign in again with its unchanged password.

At that release, username **`admin`**, display name **`amir`**, had role `admin`.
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
