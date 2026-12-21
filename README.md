# store-inventory-web

> **Current production release (D247–D248):** docs PR #32 and mobile PR #33 were squash-merged in order after green CI. Exact application commit `cd21b1b9cb7c4979163ff26fe860f663ef6c97cd` is live; merged-main CI passes 169 backend, 129 frontend and 95 browser tests. A fresh encrypted database/media/all-existing-backups snapshot is verified and protected at `/root/store-inventory-rollbacks/20261221T064028Z-pr33`. Schema remains current/head `0010_super_admin`; no migration was needed. All tables, 17 products (9 active), 48 history rows, 2 users/passwords, the existing session, 5 settings, 8 media files, 17 existing backup files and all environment/runtime secrets were preserved. Both trusted HTTPS health endpoints and 34 web/eight media checksums per domain pass. Sixteen controlled-role probes against deployed HTTPS assets pass at 320/390px in both themes; genuine signed-in and physical-phone checks remain separate. See [DEPLOYMENT.md](DEPLOYMENT.md).

> **Previous application release (2026-12-20, D244–D245):** approved [PR #31](https://github.com/MohammadGh-front/store-inventory-web/pull/31) shipped as `edf08bd4a91be730c82e71f15f5d143840f2ac6f`. Alembic reached `0010_super_admin`; Admin `admin` (display `amir`) became Super Admin with its password preserved and three old sessions intentionally revoked. Its protected snapshot `/root/store-inventory-rollbacks/20261220T195023Z-pr31` remains held. The later D248 UI release changes no account/session or schema.
> **Feature batch (D235–D243):** Staff daily limits, text prices/private dollar price, public catalog voice/view modes, compact Settings and Super Admin account management are included in the live release. D242 confirms one count per form save including its image, and one per standalone image change.

A responsive, server-hosted store inventory management system with role-based access control, built with React and FastAPI.

> **Inventory follow-up history (D231–D234):** camera/gallery selection, prepared QR downloads, free-text Code and purchase-only price dates shipped through PR #29. The server already ran `9f2bdbc` with migration `0008` before D245; those features remain in the current release. Physical phone capture/scanning still requires manual verification.

> **Status:** P0–P9 implementation complete. Batches 1–27 are complete (D1–D198). P1 (scaffold) is on `main` as `7faa875` (PR #1). P2 (authentication and policies) is on `main` as `6da3257` (backend, PR #2) and `b74cfed` (frontend, PR #3), completed on 2026-11-30 (D138). P3 (products) is on `main` as `7854019` (backend, PR #4) and `b79db7d` (frontend, PR #5), completed on 2026-11-30 (D150). P4 (search) is on `main` as `5453dfe` (PR #6), completed on 2026-12-01 (D157). P5 (Admin and guest catalog) is on `main` as `6ba14de` (Incomplete Products page, PR #7) and `d455969` (guest catalog and Settings page, PR #8), completed on 2026-12-01 (D173). The QR code was scanned successfully with a phone on 2026-12-03 (D176); the catalog's local-network testing task is done. P6 (Excel export) is on `main` as `9bfbe32` (PR #10), completed on 2026-12-03 (D177). P7 (Bale notifications) is on `main` as `4df44b7` (PR #12), completed on 2026-12-03 (D178–D181), including an owner-required fix to encrypt the bot token before merge. P8 (server-side backups) is implemented in backend PR #15 (`2830c53`, green CI) and frontend PR #16 (D192–D195): encrypted archives, S3, alerts, restore CLI, and Admin Dashboard/Settings. All 116 backend and 89 frontend tests pass. Live setup and the Pending Manual Tests in §13 remain before production. P9 is merged as `800cec3` through PR #17 with all CI checks passing (D196–D199). Manual QA corrections (D200–D209; D208 restores one-word partial search and replaces D200; D209 ignores input shorter than two characters) are merged as `3d538d4` through PR #18 with all CI checks passing; 119 backend and 103 frontend tests pass. The owner verified text search on a phone on 2026-12-08; real voice search is deferred to P10 HTTPS (D210). The next requirements phase is P10; manual production checks remain open. Purchase Price is available to Admin and Staff; PWA installation is deferred until trusted domain HTTPS.
> **Initial deployment history (2026-12-14, D216–D217):** https://aziin-shop.ir and https://www.aziin-shop.ir first served the production frontend and health API over trusted HTTPS. Migrations through `0006_backups` completed. Both health endpoints returned 200 with the database connected; the Persian login screen rendered in a browser. HTTP redirects, HSTS on HTML/assets, Certbot webroot renewal and the reload hook were verified. First Admin password setup was then pending; the owner has since created active accounts recorded in D230. Remaining operations/manual checks stay open; P10 is not fully complete.
> **Developer release history (2026-12-17, D218–D222):** backend [PR #23](https://github.com/MohammadGh-front/store-inventory-web/pull/23) and frontend [PR #24](https://github.com/MohammadGh-front/store-inventory-web/pull/24) were squash-merged in order after green CI. Combined `main` commit `7af1bfe` was deployed with migration `0007_developer_role`, independent control service and restricted host helper. Existing secrets, products, images, settings and accounts were preserved; verified encrypted rollback snapshots remain protected. Public HTTPS/health/login and guest 404 concealment passed. The current running revision and account/verification status follow below. See [DEPLOYMENT.md](DEPLOYMENT.md) and [DEVELOPER.md](DEVELOPER.md).
> This README is the **single source of truth** for the plan, decisions, and progress.
> **Combined UI production release (2026-12-18, D229–D230):** Stage 1 [#26](https://github.com/MohammadGh-front/store-inventory-web/pull/26), handoff docs [#25](https://github.com/MohammadGh-front/store-inventory-web/pull/25), and Stage 2 [#27](https://github.com/MohammadGh-front/store-inventory-web/pull/27) were squash-merged in that order after latest green CI. Exact application commit `8ad6ead31fdd62bfda49b55667d6161c6bae3084` is live. A fresh encrypted database/media/existing-backup snapshot remains protected; `.env`, accounts, settings, product/history rows and images are unchanged. Trusted apex/www health, redirects/HSTS, designer SVG hashes, caching, guest 404 concealment and all five catalog widths in both themes passed. The always-visible hero contains the contacts/social pills; the single Toman notice is below search. Production had zero active and seven soft-deleted products before this release and still does. A Developer account already exists; authenticated production role/UI, real S3/Bale/recovery and phone checks remain open. See [DEPLOYMENT.md](DEPLOYMENT.md).
> Every agent or contributor must read it fully before working and update it after every major step.

---

## Table of contents

1. [Project overview](#1-project-overview)
2. [Reference project notes](#2-reference-project-notes)
3. [Requirements](#3-requirements)
4. [Architecture and tech stack](#4-architecture-and-tech-stack)
5. [Data model](#5-data-model)
6. [Responsive and mobile design approach](#6-responsive-and-mobile-design-approach)
7. [Security and access-control plan](#7-security-and-access-control-plan)
8. [Backup and versioning plan](#8-backup-and-versioning-plan)
9. [Bale messenger notifications](#9-bale-messenger-notifications)
10. [Search and voice search](#10-search-and-voice-search)
11. [Implementation phases and checklist](#11-implementation-phases-and-checklist)
12. [Completed tasks](#12-completed-tasks)
13. [Pending tasks](#13-pending-tasks)
14. [Open questions](#14-open-questions)
15. [Decisions log](#15-decisions-log)
16. [Instructions for the next agent](#16-instructions-for-the-next-agent)

---

## 1. Project overview

`store-inventory-web` is the web successor to a local, Windows-installable inventory app (see [§2](#2-reference-project-notes)).
It runs **on a server** and is used through a browser on desktop, tablet, and mobile devices. It is **not** a Windows desktop or installable program.

- **Users:** Persian-speaking retail staff and managers of a **single central store/warehouse** (no branches or multiple warehouses).
- **Language/locale:** Persian only (`fa`), right-to-left, Jalali calendar, Vazirmatn font.
- **Prices:** trimmed free text; numeric Toman values keep Persian grouping on display (D237). A separate private dollar-price text field is available to privileged roles.
- **Core value:** fast, accurate product and price management with strict field-level confidentiality for sensitive data (Code, Supplier), dependable server-side backups, and a compact mobile experience.

## 2. Reference project notes

Reference: `C:\Project\store-inventory\miniProject` (local only; not part of this repository). It was inspected through its Graphify knowledge graph and key files.

| Area | Reference (miniProject V2) | This project |
|---|---|---|
| Delivery | Local FastAPI + browser, PyInstaller Windows installer | Server-hosted web app, no installer |
| Backend | FastAPI, Uvicorn | FastAPI (kept) |
| Database | SQLite | **PostgreSQL** |
| Frontend | React 19 + Vite, JSX, oxlint | React + Vite (kept) |
| Auth | Single local manager vault (Argon2id), recovery key, offline Ed25519 activation, guest read-only | **JWT in secure httpOnly cookies**, Developer-managed accounts, Admin/Staff and public Guest catalog |
| Products | name; buy/retail/wholesale price, each with its own Jalali date; image | Same, plus **code** and **supplier** (Admin-only) |
| Import/export | Excel export, Excel/ZIP initial import, full ZIP backup/restore | **Excel export only** (ZIP removed) |
| Backups | Excel/ZIP, signed archives, safety snapshot, Bale delivery | **Automated encrypted server-side database + image backups**, Developer panel and optional S3 offsite |
| Bale | Notifications **and** backup/Excel delivery via outbox | Product add/edit/delete and critical failure/disk-space alerts; backup files are never sent |
| UI | Persian RTL, Vazirmatn, tokens in `DESIGN.md` | Same identity, fully responsive and compact on mobile |

Reusable ideas from the reference:
- V2 product rules: integer, non-negative prices; changing one price updates only **that** price's Jalali date.
- Outbox pattern for reliable Bale delivery (retry without blocking the user request).
- Design tokens: canvas `#f3f6f5`, paper `#ffffff`, ink `#172d32`, secondary ink `#52676b`, emerald `#087e68`, divider `#dce5e2`, failure `#ad342e`, caution `#805414`; 8/12/20px corner radii; 44px minimum touch targets; visible focus; reduced-motion support.
- An extensive pytest suite that serves as a behavioural reference (API, auth, outbox, search, dates).

Explicitly **not** carried over: offline activation codes, local recovery keys and manager vault, process lock, ZIP import/export, sending backups/Excel to Bale, PyInstaller/installer scripts, exit-time backup lifecycle.

## 3. Requirements

**Current feature policy (D235–D242, deployed D245):** Developer is highest privilege; Super Admin adds Admin/Staff account management to ordinary Admin permissions. Backups/S3/system operations and `/developer` remain Developer-only. Staff has a per-account 30/day change budget; privileged roles are unlimited. Prices are trimmed text, and private dollar prices follow Code/Supplier privacy. This supersedes historical numeric-price, CLI-only account management and text-only guest-search wording below.

### 3.1 Functional

1. **Authentication:** username/password login with JWT in secure httpOnly cookies; logout clears tokens. Developer-managed password reset; logged-in users can change their own password.
2. **Roles:**
   - **Super Admin:** Admin permissions plus confirmed/audited creation/deletion of Admin and Staff accounts. No Developer panel, backups/S3 or maintenance access.
   - **Developer:** highest distinct account role; includes Super Admin account management and full product access plus the concealed `/developer` panel, backups/S3, system operations, recovery and security events. Broader role/password lifecycle operations remain owner CLI operations.
   - **Admin (Manager):** full product access including Code and Supplier, Catalog/Bale settings, the real inventory dashboard and Incomplete Products. No backup/S3, system-maintenance or Developer-panel access.
   - **Staff:** view, add, edit, and delete products within the daily budget. **Never** sees or edits Code, Supplier or dollar price.
   - **Guest:** unauthenticated, read-only public catalog. No session or token. Code, Supplier and dollar price are never public.
3. **Products:** create/read/edit/soft-delete with an optional image and trimmed text purchase/retail/wholesale prices. Retail is required; optional blanks become NULL. Privileged roles also see/edit private dollar price in forms/detail, never product lists. Staff never receives that field. Numeric-looking text retains grouped display/exact normalized search; other text remains literal, including safe text Excel cells. Only Purchase Price has an active Jalali date: default today when changed, allow historical override, reject future dates and clear with empty Purchase Price. Legacy sale-date columns/history remain stored and inactive (D234, D236–D237).
4. **Field-level confidentiality (Code, Supplier):** hidden from Staff **everywhere** and never exposed to Guest:
   - API: fields are omitted from JSON responses for Staff/Guest (not just hidden in the UI) and a Staff request that sends them is rejected as a whole (D126).
   - UI: no columns, inputs, filters, or placeholders.
   - Excel export: columns are removed from the file generated for Staff; Guest has no export endpoint access.
   - Search: Staff queries never match Code or Supplier. Numeric queries match only visible numeric fields (e.g. prices).
   - Bale messages: never include Code or Supplier (Staff may be in the Bale group).
   - Change history: changes to Code or Supplier are filtered out of Staff's view.
5. **Incomplete Products (Admin page):** lists every product whose Code **or** Supplier is NULL/empty. Admin opens a product, fills in the missing fields, and saves. It then disappears from the list automatically (computed by query, no manual flag).
6. **Search:** one word or several. Each word is a partial (substring) match, so «عس» finds «عسلی»; with several words, every word must match, so «شیر کم» finds «شیر کم چرب». An empty query browses the list. The frontend ignores input shorter than two trimmed characters: no request, no message, and the full list stays (D209). Applies to product lists, catalog, and filtered Excel export (D208, superseding D200). Multi-word queries (e.g. «شیر کم چرب»). Every keyword must match. Persian/Arabic character and digit normalization.
7. **Voice search:** authenticated products and public catalog use browser Web Speech recognition (`fa-IR`) on supported secure origins; Persian permission/network errors, immediate recognized-text search and the minimum-two-character rule apply. Audio never goes to this application server (D238).
8. **Excel export:** role-aware columns (see item 4).
9. **Change history:** an audit trail of product changes (who, when, what), role-filtered. Admin and Staff can view price-change history, including Purchase Price; Code and Supplier history is Admin-only.
10. **Bale notifications:** on product add/edit/delete and critical alerts (scheduled backup failure, critically low backup disk, or exhausted S3 upload retries). Admin-only configuration. If not configured, skip delivery gracefully; never send successful-backup notifications.
11. **Server-side backups:** daily encrypted archives contain a compressed PostgreSQL dump and all product images. Only Developer can list, trigger, download, delete or restore backups and configure schedule, retention or S3. Confirmed/re-authenticated recovery supports local, offsite-only and safety sources; deletion keeps local/S3 outcomes visible and retryable. Protected pre-restore/pre-deploy archives require stability confirmation and minimum retention.
12. **Settings:** security configuration is Developer-only (environment variables/backend configuration). Admin UI settings are limited to Bale configuration and optional catalog visibility. Backup schedule/retention and S3-compatible offsite credentials are Developer-only. S3 credentials must be protected and never displayed in full after saving.
13. **User accounts:** Super Admin/Developer can create/delete Admin and Staff in `/users`, with temporary-password policy and audit-aware deactivation. Protected roles/self cannot be managed there. Developer root CLI retains broader lifecycle/role/password operations; CLI hard deletion also refuses accounts with audit history. Logged-in users can change their own password after entering the current password (D241).
14. **Product images:** accept JPEG/JPG, PNG, and WebP uploads up to 5 MB. Pillow resizes/compresses to a maximum 1080×1080 (WebP preferred). Use a generated UUID filename, never the client filename. One optional image per product; show a placeholder when absent.
15. **Guest catalog API:** `/api/public/products` returns exactly `id`, `name`, `image`, `retail_price`, and `wholesale_price`. Omit Code, Supplier, purchase price/date, retail/wholesale dates, history, and timestamps. Do not return additional fields.
16. **Audit history:** record actor, timestamp, field name, old value, and new value for product changes. Admin sees complete history; Staff sees name, all price, and other non-sensitive changes, with Code/Supplier entries omitted entirely. Guest has no history access. Keep history indefinitely and show it on the product detail page.
17. **Excel:** generate `.xlsx` with Persian headers, right-to-left worksheet, Jalali dates as strings, and Toman prices formatted with thousands separators. Admin/Developer and Staff exports include all three prices and only the purchase date; Staff export omits only Code and Supplier. Export the current search/filter results.
18. **Incomplete Products API:** provide an Admin-only endpoint to fetch products with NULL/empty Code or Supplier; Admin page uses this endpoint.
19. **Price display:** persist trimmed price text. Group normalized digit-only values in Persian without precision loss; show other strings verbatim. Export short safe numeric values as numbers and arbitrary/long/formula-like strings as literal text. Negative/sign/symbol input is text and is accepted (D237).

### 3.2 Non-functional (non-negotiable)

1. **Server-hosted web application**, not a Windows installable app.
2. **Fully responsive UI** from about 320px phones up to wide desktops.
3. **Compact mobile layout:** collapsible navigation, condensed tables shown as cards, touch-friendly 44px targets.
4. **Changeable policies:** security, access-control, and backup/versioning policies are configurable, modular, and documented. No hard-coded assumptions (see [§7](#7-security-and-access-control-plan), [§8](#8-backup-and-versioning-plan)).
5. **Concurrency-safe:** PostgreSQL with transactional updates for multiple simultaneous users.
6. **Accessibility:** keyboard navigation, visible focus, labelled dialogs, sufficient contrast, reduced-motion support.
7. **Privacy by default:** sensitive fields are filtered on the server. The client is never trusted to hide them.

## 4. Architecture and tech stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React + Vite + **TypeScript** (SPA), Persian RTL, local Vazirmatn font | pnpm; ESLint + Prettier |
| UI | **Tailwind CSS + shadcn/ui** (Radix) | Fallback: Headless UI. V2 tokens become the Tailwind theme |
| Routing / data | **React Router**, **TanStack Query**, **Axios** | Axios uses credentialed requests for httpOnly cookies; role-guarded routes |
| Jalali dates | **react-multi-date-picker** | Persian calendar, RTL |
| Backend | **FastAPI** on Python 3.12 | uv; ruff; mypy |
| ORM / migrations | **SQLAlchemy 2 + Alembic** | |
| Database | **PostgreSQL 16** | Single database, single store |
| Auth | JWT in secure httpOnly cookies | 15-minute access token, persistent 7-day refresh token |
| Background jobs | **APScheduler** (backups and Bale outbox) | No Redis or Celery |
| Testing | pytest + httpx · Vitest + RTL · Playwright | E2E includes RBAC and field-hiding checks |
| Tooling | pre-commit (ruff, mypy) | |
| Images | Local persistent volume | Served by nginx; included in backups (D59). See [§4.1](#41-deployment) |
| Deployment | **Docker Compose** on an Ubuntu LTS VPS in Iran; **Nginx** reverse proxy | See [§4.1](#41-deployment) |

### 4.1 Deployment

**Target:** one VPS from an Iranian cloud provider (e.g. ArvanCloud, Parspack, Iran Server). Ubuntu 22.04 or 24.04 LTS, about 2 vCPU and 4 GB RAM. Hosting in Iran gives reliable Bale API access, low latency, and local data residency.

**Services (`docker-compose.yml`):**

| Service | Image / build | Notes |
|---|---|---|
| `nginx` | Nginx (multi-stage build of the React app) | Serves the `dist/` static files at `/`, proxies `/api/` to `backend:8000`, adds security headers and gzip. Only public ports: 80 (and 443 later). |
| `backend` | FastAPI Dockerfile (uv) | Uvicorn (a single process in P1; revisit the worker count when deploying). Will run the APScheduler jobs (backups, Bale outbox). |
| `db` | Official `postgres:16-alpine` | **No published port.** Reachable only on the internal Compose network as `db:5432`. Data lives in the named volume `pgdata`. |

- **Persistence:** named volume `pgdata` for the database and named volume `media` for product images (mounted in the backend at `/data/media`, served by the API at `/api/media/<file>`). Encrypted backup archives go to a host directory outside the web root.
- **Configuration:** each environment copies the committed `.env.example` to a git-ignored `.env`. Development-only Compose settings live in `docker-compose.override.yml`. Commit only example files. The backend reads env vars through pydantic-settings:
  - **P1:** `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`. The asyncpg URL is built from these parts, so special characters in the password are safe.
  - **Guest catalog (P5):** `PUBLIC_APP_URL`, the address customers reach the app at; the QR code points to it (D169).
  - **Later phases:** `JWT_SECRET`, `ALLOWED_HOSTS`/`CORS_ORIGINS`, Bale defaults, and the backup path.

  In development, the Vite dev server proxies `/api` to the backend; in production, nginx does. The frontend therefore calls same-origin `/api` and needs no API URL variable.
- **Environments:** **development** runs the frontend, backend, and PostgreSQL in Docker Compose on Windows; no native Python, Node, or PostgreSQL installation is required. `docker-compose.override.yml`:
  - mounts `./backend:/app` and runs Uvicorn with `--reload`;
  - adds a Vite `frontend` service that mounts `./frontend:/app` and keeps `/app/node_modules` in an anonymous volume;
  - publishes the frontend, backend, and PostgreSQL ports on `127.0.0.1` only (5173, 8000, 5432).

  **Production** uses only the base `docker-compose.yml` (`docker compose -f docker-compose.yml ...`) on the VPS and publishes only nginx. No staging.
- **Production address (D212–D213):** `https://aziin-shop.ir` on `94.184.19.38`. The owner now has a domain and plans Certbot after DNS propagation, replacing the earlier initial self-signed-IP plan (D48). The app remains stopped until the subsequent approved deployment; authenticated traffic must not silently downgrade to HTTP.

**CI (GitHub Actions, D104):** runs on pull requests to `main` and on pushes to `main` (after a merge). The backend and frontend jobs run in parallel on native runners (not Docker). Target: under 2 minutes.
- **Backend job** (Python 3.12, uv): `ruff check`, `ruff format --check`, `mypy`, `pytest`. In P1, pytest only verifies `/api/health`, with the database check overridden, so CI needs no PostgreSQL service.
- **Frontend job** (Node 24, pnpm): `pnpm lint` (ESLint), `pnpm format:check` (Prettier), `pnpm typecheck` (`tsc --noEmit`), `pnpm test` (Vitest, D110), `pnpm build` (Vite).
- **Caching:** uv cache via `astral-sh/setup-uv`; pnpm store via `pnpm/action-setup` + `actions/setup-node` (`cache: pnpm`). Lockfiles (`uv.lock`, `pnpm-lock.yaml`) are committed and used as cache keys.
- **Deferred to later phases:** Docker image build checks and Playwright E2E. Add them once real business logic exists.

**CD (manual, script-based):** GitHub Actions may not reach an Iranian server, so the server runs a `deploy.sh` at the repo root. The script is planned for P10; its core is:

```bash
git pull origin main
docker compose -f docker-compose.yml up -d --build   # -f: never apply the dev override in production
docker compose -f docker-compose.yml exec backend alembic upgrade head
```

Future options: a self-hosted GitHub Actions runner on the VPS, or a self-hosted PaaS such as Coolify or Dokploy. If the server cannot reach GitHub, use SSH push-based deployment or an Iranian Git mirror. The server must be able to reach the Bale API (and GitHub, for pulls).

**Server hardening (to document step by step in P10):**
1. Create a sudo user with SSH key authentication. **Disable root SSH login** and password authentication.
2. **UFW firewall:** allow only SSH, 80, and 443. Deny everything else.
3. **Automatic security updates** (`unattended-upgrades`).
4. Keep PostgreSQL unexposed. Keep secrets only in server-side `.env` files with restricted permissions.

### 4.2 Adding a domain and HTTPS later

1. Buy a domain and create a DNS **A record** pointing to the server's public IP (if you use ArvanCloud CDN/DNS, add it there).
2. Update `.env`: set `ALLOWED_HOSTS`/`CORS_ORIGINS` and the public base URL to `https://your-domain`. The frontend calls same-origin `/api`, so no frontend rebuild is needed for the domain change.
3. Update the Nginx `server_name` from the IP to the domain.
4. Obtain a certificate with **Certbot** (Let's Encrypt), using the webroot or Nginx plugin, and mount the certificates into the Nginx container. Alternatively, use ArvanCloud's free SSL at the edge.
5. Enable the 443 listener, redirect HTTP to HTTPS, enable **HSTS**, and set auth cookies (if used) to `Secure`.
6. Make sure certificate auto-renewal (Certbot timer or cron) reloads Nginx.
7. Run `deploy.sh` and verify the site loads over HTTPS, the API works, and logins work.

Monorepo structure:

```
backend/              FastAPI app (api, services, policies, models), Alembic, pyproject (uv)
frontend/             React + Vite + TS app (pnpm)
docker-compose.yml    Local dev / deployment services
README.md             This plan
```

**Design principle:** cross-cutting policies (field visibility, permissions, password/session rules, backup schedule and retention) live in **one dedicated, configurable module each**. Developer-only security policy is configured through environment/backend settings; Admin operational settings are stored in the database. They are not scattered through endpoints.

### 4.3 Developer local machine setup (Windows)

Local development runs entirely in Docker Compose (D97, D103). Editor tooling runs in VS Code Dev Containers (D107). No Python, Node, pnpm, uv, or PostgreSQL install is needed on Windows. The repository lives on the Windows drive (D108), for example `C:\Project\new-store-inventory`.

- [ ] **1. Install Docker Desktop with the WSL 2 backend.**
  - In an administrator PowerShell, run `wsl --install`, then reboot. Hardware virtualization must be enabled in BIOS/UEFI.
  - Install Docker Desktop for Windows. Enable **Settings → General → Use the WSL 2 based engine**. **Reboot after installing**, so `docker` is on `PATH` in new terminals.
  - Verify: `docker version` and `docker compose version`.
- [ ] **2. Clone the repository** onto the Windows drive.
  ```powershell
  git clone https://github.com/MohammadGh-front/store-inventory-web.git C:\Project\new-store-inventory
  cd C:\Project\new-store-inventory
  ```
- [ ] **3. Create `.env` from `.env.example`.** Never commit `.env`.
  ```powershell
  Copy-Item .env.example .env
  ```
  Development may keep the local defaults. Production must use strong, unique secrets, including a freshly generated `JWT_SECRET` (the command is in `.env.example`). Compose stops with an error if `POSTGRES_PASSWORD` or `JWT_SECRET` is missing.
- [ ] **4. Build and start the stack.**
  ```powershell
  docker compose up -d --build
  docker compose ps
  ```
  Compose automatically merges `docker-compose.override.yml` in development. The override:
  - runs the `dev` image targets;
  - bind-mounts `./backend` and `./frontend` for hot reload, with polling (D108);
  - adds the Vite `frontend` service;
  - binds every port to `127.0.0.1` only.

  The production `nginx` service has the `prod` profile and does not start in development.
- [ ] **5. Run the Alembic migrations inside the backend container, then create the first Admin.** `0002_auth` adds the account, session, and security-event tables; `0003_products` adds the product and product-history tables.
  ```powershell
  docker compose exec backend alembic upgrade head
  docker compose exec backend python manage.py create-admin <username>
  ```
  `create-admin` asks for a display name and a password; the account must change that password at its first login (D125). The other account commands are listed in [§7](#7-security-and-access-control-plan).
- [ ] **6. Open the app.**
  - Frontend (Vite dev server): <http://localhost:5173>
  - API health: <http://localhost:8000/api/health>. It should return `{"status":"ok","version":"1.0.0","database":"connected"}`. The Vite dev server also proxies `/api` to the backend.
  - PostgreSQL for local database tools: `127.0.0.1:5432`, with the credentials from `.env`.
- [ ] **7. Attach VS Code (Dev Containers, D107).**
  - Install the **Dev Containers** extension (`ms-vscode-remote.remote-containers`). VS Code recommends it from `.vscode/extensions.json`.
  - Run **Dev Containers: Reopen in Container** and choose **Store Inventory - Backend** or **Store Inventory - Frontend**. Use a second VS Code window to work on both at once.
  - Inside the container, IntelliSense, Pylance/mypy, Ruff, ESLint, and Prettier see the real dependencies. Inside a container, format-on-save and fix-on-save come from the `customizations.vscode.settings` block of that container's `devcontainer.json`. `.vscode/settings.json` holds the same rules for when the repository is opened directly on Windows.
  - The container workspace is `/app` and has no `.git`. Run Git from a normal Windows VS Code window or terminal.

**Everyday commands:**

| Task | Command |
|---|---|
| Follow logs | `docker compose logs -f backend` |
| Backend tests | `docker compose exec backend pytest` (the auth tests create and use a separate `<POSTGRES_DB>_test` database, never the development data) |
| Backend lint/format/type check | `docker compose exec backend ruff check .`, `docker compose exec backend ruff format --check .`, `docker compose exec backend mypy` |
| Frontend lint | `docker compose exec frontend pnpm lint` |
| Frontend type check | `docker compose exec frontend pnpm typecheck` |
| Frontend tests | `docker compose exec frontend pnpm test` |
| Frontend build | `docker compose exec frontend pnpm build` |
| After changing `package.json` | `docker compose up -d --build -V frontend` (`-V` renews the anonymous `node_modules` volume) |
| After changing `pyproject.toml` | `docker compose up -d --build backend` (the venv lives in the image at `/opt/venv`, so no volume needs renewing) |
| Stop the stack, keep the database | `docker compose down` |
| Stop the stack and **delete the local database volume** (use with care) | `docker compose down -v` |
| Production stack (server only; never applies the dev override) | `docker compose -f docker-compose.yml up -d --build` |

**Adding dependencies:** run the package manager inside the container, for example `docker compose exec frontend pnpm add <pkg>` or `docker compose exec backend uv add <pkg>`. Then commit the updated `package.json`/`pnpm-lock.yaml` or `pyproject.toml`/`uv.lock` and rebuild that service as shown in the table above.

**Windows file-watching note (D108):** file-change events from a Windows drive do not reliably reach Linux containers, so hot reload uses polling:
- Vite: `server.watch.usePolling: true`, checking every 1000 ms.
- Uvicorn: `WATCHFILES_FORCE_POLLING=true`. To keep polling cheap, Uvicorn watches only `app/` and `alembic/` (`--reload-dir`).

Polling costs a little more CPU. `.gitattributes` enforces LF line endings so scripts work inside Linux containers.

### 4.4 Git Delivery Workflow

**Golden rule (D105, D111):** never push directly to `main`. Always create a feature branch (`feat/...`, `fix/...`), commit and push it, open a pull request with `gh`, wait for CI to pass, then squash-merge with `--squash --delete-branch`. This applies to every change, including the initial scaffold and README updates, and keeps `main` stable and deployable. [AGENTS.md](AGENTS.md) repeats this rule for AI agents.

```powershell
git checkout main
git pull origin main
git checkout -b feat/p2-auth                  # or fix/catalog-bug, docs/..., etc.
# ...work, run checks...
git add -A
git commit -m "feat: ..."                     # add the Copilot Co-authored-by trailer for agent commits
git push -u origin feat/p2-auth
gh pr create --base main --title "feat: P2 auth" --body "What changed and how it was verified"
gh pr checks --watch                          # wait for every GitHub Actions check
gh pr merge --squash --delete-branch          # only when every check passed
git checkout main
git pull origin main
```

- If a check fails, fix it on the same branch and push again. Never merge a red PR, and never bypass CI.
- Phase branches: `feat/p1-scaffold`, `feat/p2-auth`, and so on. Fixes: `fix/<short-topic>`.

**Repository settings (owner, on github.com):**
- Under **Settings → General → Pull Requests**, allow only squash merging and enable **Automatically delete head branches**.
- Branch protection and rulesets for **private** repositories need GitHub Pro, Team, or Enterprise. On GitHub Free, the "no direct push to `main`" rule is enforced by convention only, through this section and `AGENTS.md`.

### 4.5 P9 end-to-end and accessibility checks

Batch 27 (D196–D198) authorizes Playwright against the real API and a disposable PostgreSQL/media/archive environment. The standalone [compose.e2e.yml](compose.e2e.yml) does not load the inventory Compose files or `.env`, publishes no ports, and uses a separate network and a temporary PostgreSQL filesystem. Never combine it with the development/production Compose files. Its test-only backend entry point refuses any database name other than `store_inventory_e2e` and any media/archive directory outside `/tmp/inventory-e2e/`. It applies real migrations only to that database, seeds test Admin/Staff accounts and products, and substitutes the external Bale/S3 boundaries. Production imports `app.main`, which never loads these fakes.

```powershell
docker compose -f compose.e2e.yml up -d --build --wait backend frontend
docker compose -f compose.e2e.yml run --rm tests
docker compose -f compose.e2e.yml down -v
```

The final command removes only this disposable stack and its dependency volume. Recreate it for a clean run. Test media/archives use a bounded 512 MiB temporary filesystem, so real backup disk-space checks do not depend on the CI runner's Docker-image disk usage; the production 10% free-space guard is unchanged. Reports, failure screenshots, videos, and traces are written to ignored `frontend/playwright-report/` and `frontend/test-results/`. Test credentials are synthetic and not production secrets. The Playwright package and browser image are both pinned to `1.64.1`.

CI runs the same commands in an **E2E and Accessibility** job with a 20-minute ceiling, one browser worker, no automatic test retries, and a stop on the first failure. This extends the original two-minute unit-check target; the full browser matrix requires more time. Chromium runs the complete journeys and all six widths in both themes; Firefox and WebKit run critical smoke journeys. Axe scans fail on WCAG 2 A/AA and WCAG 2.1 A/AA violations, with no rule exclusions. Automated scans complement the manual accessibility checks in §13; they do not establish full conformance. Bale/S3 are fake only at their external boundaries, speech recognition is stubbed in browser tests, and archive creation still uses real GnuPG and PostgreSQL tools.

## 5. Data model

### Product

| Field | Type | Rules | Visible to |
|---|---|---|---|
| `id` | PK | System-generated; public catalog API includes it | All roles |
| `name` | text | **Required**, trimmed, non-empty | All |
| `code` | text | Optional (blank becomes NULL), letters/digits/symbols and leading zeros preserved, duplicates allowed | Admin, Developer |
| `supplier` | text | Optional (NULL allowed), free text | **Admin only** |
| `purchase_price` | text | Optional; trimmed input preserved, blank becomes NULL | Admin, Super Admin, Developer, Staff |
| `purchase_price_date` | Jalali date | NULL while the price is empty; updated only when `purchase_price` changes | Admin, Staff |
| `dollar_price` | text | Optional; no product-list or shared-message display | Admin, Super Admin, Developer only |
| `retail_price` | text | **Required**, trimmed non-empty input preserved | All |
| `retail_price_date` | nullable date (legacy) | Stored old values preserved, never updated or returned | Internal only |
| `wholesale_price` | text | Optional; trimmed input preserved, blank becomes NULL | All |
| `wholesale_price_date` | nullable date (legacy) | Stored old values preserved, never updated or returned | Internal only |
| `deleted_at` | timestamp | NULL for live products; set when a product is deleted (soft delete, D139) | Never returned |
| `image` | path/URL | Optional | All |
| `created_at`, `updated_at` | timestamp | System-managed; omitted from Guest API | Admin, Staff |

Rules:
- When Staff creates a product, `code` and `supplier` are stored as NULL with no validation errors.
- "Incomplete" = `code IS NULL OR trim(code) = '' OR supplier IS NULL OR trim(supplier) = ''`.
- Prices store trimmed text exactly. Numeric text is normalized only for search/display; long numeric text avoids JS/Excel precision loss. Non-numeric/formula-like Excel values remain literal strings. Price and role migrations preserve historical/soft-deleted rows and refuse lossy downgrades.
- Only the retail price is required. An empty purchase or wholesale price is stored as NULL with a NULL date and shown as «—» everywhere, including the public catalog; its date is set when the price is first entered (D140).
- Deleting a product is a soft delete: `deleted_at` is set, and the record, image, and history are kept. Every normal query (lists, detail, public catalog, search, export, incomplete products) excludes deleted products through one shared filter; only the Developer restore path reads them (D139).
- Product names need not be unique. On create and on rename, the form warns when another live product has the same name (compared in a normalized form) and lets the user save anyway (D141).
- The product list is ordered by most recently changed first (D142).
- Only the purchase date is active (D234), with Jalali UI/input and Gregorian storage. It defaults to today on a changed purchase price, allows historical override, rejects future dates and clears with a NULL purchase price. Old retail/wholesale dates remain stored without being used.
- Exactly one optional image per product. Accept `.jpg`, `.jpeg`, `.png`, `.webp` up to 5 MB; Pillow resizes/compresses to at most 1080×1080 and emits WebP (or optimized JPEG if needed). Store under a generated UUID filename, never the client filename; show a placeholder if absent.
- Product history records actor, timestamp, field, old value, and new value. Keep indefinitely and show on product detail. Admin and Staff can see purchase-price history; Staff receives no Code/Supplier history entries; Guest receives no history.

### Other entities (to be detailed)
- `User` (username in Persian or Latin letters, display name, password hash, role, active flag, must-change-password flag, timestamps; D118–D119)
- `RefreshSession` (one row per logged-in device: hashed refresh token, user, last-used time, expiry; at most 3 per user, D116; revoking a session deletes its row)
- `SecurityEvent` (event type, account, timestamp, source address; Developer-only, D129)
- `ProductHistory` (product, actor, action `created`/`updated`/`deleted`/`restored`, field, old value, new value, timestamp; one row per changed field; the actor is empty for the Developer CLI)
- `Setting` (key/value policy settings with audit)
- `NotificationOutbox` (Bale message queue)
- `BackupRecord` (file, size, checksum, status, trigger, timestamp)

## 6. Responsive and mobile design approach

- **Mobile-first CSS** with one layout threshold: Tailwind `lg` (`1024px`). Below 1024px (phones and tablets), hide the sidebar completely and use the top header plus touch-optimized bottom navigation. At 1024px and above (laptops and desktops), show the right-side sidebar and hide the bottom navigation.
- **Desktop:** retain a sidebar and full product table. On phones/tablets, optimize space for touch and use dedicated product details.
- **Authenticated mobile navigation (D246):** sticky top bar with Menu/Profile on the right, centered page title and theme toggle on the left. The right-side drawer contains Profile, Change Password and permission-filtered management links, including User Management for Super Admin/Developer. User Management remains accessible in desktop management navigation; it is excluded from the four core bottom tabs.
- **Bottom navigation:** fixed at the bottom, RTL order from right to left: Dashboard, Products, Admin-only Incomplete Products, Admin-only Settings. Each interactive target is at least 44×44px.
- **Quick add:** Admin and Staff get a floating `+` button at bottom-left above the bottom navigation.
- **Staff/Admin mobile product list:** no images. Each RTL row shows bold product name; purchase, retail, and wholesale prices with Persian labels and Toman formatting; an Admin-only Code badge if available; and a View Details eye/chevron on the far left. Do not make the entire row clickable.
- **Product details:** full page with image, name, and all three prices and only the purchase date for Admin/Developer and Staff. Code and Supplier are Admin-only. Users may edit only fields they are authorized to edit.
- **Guest catalog (`/catalog`):** public hero/search with no account navigation; secure-context voice search and persistent card/list view selection, responsive images/names/public prices. Catalog visibility, alphabetical order and pagination remain server-controlled. Admin can download the QR code for the configured public URL (D238–D239).
- **Add/edit on mobile:** full-screen modal/slide-up page, sticky header with close/back and Persian title, vertically stacked fields with at least 48px height, Jalali date picker in a touch-friendly overlay, native camera/gallery image selection, inline field errors, and a sticky Save button. Both roles see and edit Name, Purchase Price/date, Retail Price, Wholesale Price, and Image; only Admin sees Code and Supplier.
- **Keyboard handling:** account for safe-area insets, keep Save accessible when the keyboard opens, and scroll focused fields into view.
- **Loading and network:** use skeleton placeholders instead of blank/spinner-only states. On mobile product lists, pull-to-refresh refetches current data. Show a persistent Persian offline banner while disconnected and recover automatically when connectivity returns.
- **PWA (deferred):** do not ship a manifest or service worker in the initial release. Enable Add to Home Screen only after a domain with a trusted SSL certificate is configured. The initial release still has the fully responsive mobile web UI; when enabled later, cache static app assets only, never authenticated API responses or sensitive inventory data.
- **Touch:** minimum 44×44px targets for all interactive controls, including small detail icons.
- **RTL:** logical CSS properties (`margin-inline-start` etc.), isolation of mixed-direction text and numbers (`<bdi>`, `dir="ltr"` for numeric IDs), Persian digits in display, and keyboard focus order matching the visual right-to-left flow.
- **Visual identity:** the owner-approved tokens below supersede the reference V2 palette. Vazirmatn remains the global font.
- **Accessibility:** target WCAG 2.1 AA; visible focus, semantic labels and ARIA names for icon-only controls, at least 4.5:1 text contrast, focus trapped/restored for full-screen forms, reduced-motion support, and keyboard/screen-reader usability.

### 6.1 Design tokens and color modes

| Token | Hex | Use |
|---|---|---|
| `accent` | `#F59E0B` | Warm amber primary CTA backgrounds (e.g. Add Product, View/Edit) and icons on dark surfaces |
| `on-accent` | `#1F2937` | Required text/icon color on amber backgrounds (6.83:1). Never use white on amber (2.15:1). |
| `charcoal` | `#1F2937` | Desktop sidebar and dark surfaces/elements |
| `charcoal-deep` | `#18202C` | Dark mode app background on every screen size |
| `surface-light` | `#F9FAFB` | Light mode content/table background |
| `cream` | `#FEF3C7` | Light mode desktop header background |
| `success` | `#059669` | Success status; use as icon/border/accent with dark text, not white text on emerald (3.77:1) |
| `text-dark-mode` | `#D1D5DB` | Primary dark mode text (11.12:1 on `#18202C`) |

- **Tailwind:** use `tailwind.config.js` with `darkMode: 'class'`. The `.dark` class belongs on `<html>`.
- **Defaults:** without a saved preference, desktops/laptops (`>= 1024px`) start in light mode; phones/tablets (`< 1024px`) start in dark mode.
- **Toggle:** a Sun/Moon icon button sits in the top header beside the user profile on every screen size. The explicit choice is saved in `localStorage` for that browser/device and always overrides the viewport default, so a user can prefer dark on a phone and light on an office desktop.
- **Light mode:** content uses `#F9FAFB` with dark text. Desktop header uses cream `#FEF3C7`; the desktop sidebar remains charcoal `#1F2937`.
- **Dark mode:** all screen sizes use `#18202C` as the app background with light gray text such as `#D1D5DB`; surfaces may use `#1F2937`.
- **Contrast guardrails:** amber text/icons on light backgrounds fail contrast (2.06:1). On light surfaces, use amber only as a filled button/background with dark text, or use an accessible darker amber shade (e.g. `#B45309`, 4.81:1 on `#F9FAFB`) for text/icons. Validate any new color pair before use.

## 7. Security and access-control plan

**Developer control update:** all Developer/backup endpoints conceal access with 404 before parsing, use current DB roles, audit denials, and never rely on frontend hiding. See [DEVELOPER.md](DEVELOPER.md) for confirmation/re-authentication, root-owned helper, independent control API, and interrupted-operation safeguards.

> These policies **will change over time**. Keep them configurable, centralized, and documented here.

- **Authentication:** JWT-based login in secure httpOnly cookies. Access token lifetime is 15 minutes; persistent refresh token lifetime is 7 days. Closing the browser does not log the user out before refresh expiry; explicit logout clears both tokens. Passwords are hashed with Argon2id.
- **Authorization (RBAC):** roles `developer`, `super_admin`, `admin`, `staff`, and unauthenticated `guest`. Developer is distinct and highest privilege; other roles receive 404 for Developer/backup endpoints. Permissions are defined in a single extensible policy map (role → allowed actions), not inline `if role == ...` checks. Guest has public read-only catalog access, with no session or token. Keep the model extensible for a future Read-Only Viewer.
- **Field-level security:** one policy definition (role → hidden fields) drives:
  1. response serialization (fields omitted),
  2. input validation (a Staff write to a hidden field rejects the whole request, D126),
  3. search (hidden fields excluded from query construction),
  4. Excel export columns,
  5. history filtering,
  6. Bale message templates (Code and Supplier are never included; Purchase Price may be included).
- **Developer-only configuration:** password complexity, failed-login threshold and lockout duration, JWT secret, and database credentials are set through `.env`/backend configuration, never the App Admin UI.
- **Operational settings:** Admin manages Bale token/chat ID and catalog visibility. Developer alone manages backup schedule/retention and S3 endpoint/bucket/access credentials. These settings are persisted in the database. S3 credentials are encrypted with Fernet using a separate Developer-managed `SETTINGS_ENCRYPTION_KEY`; decrypt only in memory and mask saved secrets in the UI.
- **Transport:** use self-signed HTTPS by server IP until a domain is available; browsers will show a certificate warning. Never silently send authenticated traffic over plain HTTP. Once a domain exists, use a trusted certificate as described in [§4.2](#42-adding-a-domain-and-https-later); secure headers via Nginx; CORS restricted.
- **Cookie security:** use `Secure`, `HttpOnly`, and `SameSite=Lax` attributes. Because cookies authenticate requests automatically, protect state-changing endpoints against CSRF with an `Origin` check and a required custom request header (D124).
- **Secrets:** never committed. A `.env.example` documents the variables.
- **Auditing:** product changes and security-relevant admin actions are logged.

**Password defaults:** minimum 8 characters, at least one uppercase letter, one lowercase letter, and one number; special character optional. Lock out after 5 failed attempts for 15 minutes. A successful login resets the counter. Password rules and lockout values are configurable through Developer-only environment/backend settings.

**Account lifecycle:** only the Developer uses server-side CLI commands to create/deactivate accounts, change roles, and reset passwords. First Admin command: `docker compose exec backend python manage.py create-admin <username>`; it prompts for a password and stores only its hash. Reset command: `docker compose exec backend python manage.py reset-password <username>`. The Developer verifies identity and provides a temporary password securely; the account must change it at next login. No self-service reset, email/SMS reset, or App Admin password reset. Any logged-in user may change their own password after entering the current password.

**Developer CLI (D128, D129):** run as `docker compose exec backend python manage.py <command>`.

| Command | Effect |
|---|---|
| `create-admin <username>` | Create an Admin; asks for a display name and password |
| `create-user <username> --role staff\|admin` | Create an account (default role: staff) |
| `list-users` | Show every account with its role, state, and logged-in device count |
| `set-role <username> staff\|admin` | Change the role and sign the account out everywhere |
| `set-display-name <username>` | Change the display name |
| `deactivate <username>` / `activate <username>` | Block or restore login; deactivating signs the account out |
| `reset-password <username>` | Set a temporary password, clear any lockout, and sign the account out |
| `unlock <username>` | Clear a failed-login lockout |
| `delete-user <username>` | Delete a mistaken account; refused if it has change history |
| `security-events [--limit N]` | Show the most recent security events |
| `deleted-products` | List deleted products with their id and deletion time (D139) |
| `restore-product <id>` | Bring a deleted product back; recorded in its history |

**API error codes:** endpoints return `{"detail": {"code": ...}}` with a stable code. Auth: `invalid_credentials`, `account_locked` with `retry_after_minutes`, `not_authenticated`, `forbidden`, `password_change_required`, `weak_password` with `problems`, `invalid_current_password`, `csrf_failed`. Products: `product_not_found`, `hidden_field_write` with `fields`, `duplicate_name`, `version_conflict`, `retail_price_required`, `name_required`, `invalid_date` / `future_date` / `date_without_price` with `field`, `invalid_image`, `image_too_large`, `invalid_cursor`. The frontend maps codes to Persian messages; Staff quota errors also include an accurate Persian configured-limit message.

**MFA:** not in the initial release; keep the auth design extensible for TOTP later. Expected scale is 1–3 Admins and 5–10 Staff.

## 8. Backup and versioning plan

**Current access (D218–D219):** Developer alone manages backup/S3 settings and archives. Confirmed deletion covers local and S3 with durable partial-failure retry; restore supports verified local and S3 staging. Existing protected safety-backup and stopped-API restore rules remain mandatory.

> Backup policy **will change over time**. Schedule, retention, and destination are configurable.

- **What:** each archive contains `db.sql.gz` (PostgreSQL dump created with `pg_dump` and gzip) and the complete product `uploads/` image directory. Package as a timestamped tar.gz and encrypt before saving or upload; final name pattern: `backup_YYYY-MM-DD_HH-mm-ss.tar.gz.gpg`.
- **When:** daily at **02:00 Asia/Tehran** by default. Developer can change the time and timezone in Settings. Developer can also trigger a backup immediately.
- **Local storage:** encrypted archive in a configurable, secure host directory outside the web root. Record status, timestamp, size, and failure reason; show a paginated list in the Developer dashboard. Developer can view/list and download the encrypted file, but cannot manually delete or restore it.
- **Encryption:** GnuPG symmetric AES-256 encryption, keeping the planned `.tar.gz.gpg` format (D183). Key/passphrase comes from Developer-managed `BACKUP_ENCRYPTION_KEY` in server `.env`; never commit it or show it in the UI. Do not store the decryption key beside the backup archives.
- **Consistency and overlap:** temporarily pause product edits and image changes while creating a consistent database-and-image backup; browsing stays available and attempted changes receive a clear Persian retry message (D184). Only one backup runs at a time; overlapping manual or scheduled requests show the running job's progress instead of creating another archive (D185).
- **Offsite:** optionally upload the encrypted archive to an S3-compatible provider (e.g. ArvanCloud or Parspack). Developer configures endpoint, bucket, access key, and secret key. Encrypt those credentials before storing them in the database with Fernet and a separate Developer-managed `SETTINGS_ENCRYPTION_KEY`; decrypt only in memory for upload, never log or write plaintext, and show only a masked value in the UI. Skip upload gracefully if not configured. Apply the same retention window to offsite objects.
- **Async upload:** a local encrypted backup is marked successful without waiting for S3. Persist an upload job in a prioritized `backup_upload_outbox` and process it asynchronously; track local backup status separately from offsite-upload status and show the S3 state in the Developer dashboard. Retry S3 upload for **3 attempts total**, 5 minutes apart. Developer can manually retry a failed upload; local encrypted backup is never invalidated or deleted by S3 failure.
- **Retention:** keep backups for **30 days** by default, then automatically prune older local and S3 copies. Developer can change this value.
- **Failure handling:** record the failed status and specific reason; show a prominent Developer dashboard alert. Check available disk space on the backup destination before starting; if free space is below **10%**, fail safely and alert rather than starting the backup. **Scheduled backups:** 3 attempts total, first at schedule time, then two retries 15 minutes apart; if all fail, stop until the next scheduled run. **Developer-triggered manual backups:** one attempt only, with no automatic retry or 15-minute wait; show the error immediately and let the Developer fix the issue and trigger a new attempt immediately (D186). A backup failure must not stop the API service.
- **Failure alerts:** send a Bale critical-system alert to the configured Bale chat for backup failures and critically low disk space (e.g. “Scheduled backup failed at [date/time]. Reason: [error].”). Do not send Bale notifications for successful backups (avoid daily spam).
- **S3 failure alerts:** after all 3 upload attempts fail, show an Developer dashboard warning and send a Bale alert at most once every 7 days until recovery. If a failure alert was sent, send exactly one recovery notification on a later successful upload using the approved template below, then reset the failure-alert state so a future failure can alert immediately. Do not send a recovery notification if no failure alert was sent.
- **Restore:** **Developer only**, through the confirmed/re-authenticated panel or documented server-side CLI. The panel supports verified local, offsite S3 and protected safety sources; it uses the same restore pipeline. Completely stop the backend API and run the restore CLI in a separate temporary container while PostgreSQL stays running; the app remains unavailable until restore and verification finish (D187). Immediately before restore, create an encrypted safety backup of the live database and images with a `pre-restore_YYYY-MM-DD_HH-mm-ss.tar.gz.gpg` filename. Its independent 30-day retention timer starts when restore executes, but it is protected from automatic deletion indefinitely until the Developer explicitly confirms the restored system is stable through a CLI command. Only after that confirmation, a successful restore, and expiry of the original 30-day minimum may it become eligible for automatic deletion; elapsed time alone never releases the hold (D188). The CLI decrypts the archive, validates/extracts it safely, restores the database and image directory, and reports errors. If restore fails partway, keep the API stopped, perform **no automatic rollback**, and preserve both the safety backup and failure report for Developer investigation and manual recovery (D189). App Admin has no restore UI/action. The Developer panel includes restore and safety-stability confirmation.
- **S3 recovery message:**
  ```
  ✅ رفع مشکل S3
  آپلود بک‌آپ به فضای ابری (S3) پس از چند بار تلاش، با موفقیت انجام شد. اتصال برقرار است.
  ```
- **Data versioning:** product change history (audit trail) in the database.
- **Not done:** backup files are never sent through Bale. There is no user-facing ZIP import/export.

### 8.1 P8 backend operations and API

See [BACKUPS.md](backend/BACKUPS.md) for the Developer backup API contract, host-directory/key setup, retry and alert behavior, and the stopped-API restore, stability-confirmation, and failed-restore recovery commands. Migration `0006_backups` must be applied through the approved deployment process before the new backend serves writes. No migration or restore has been run against development inventory data during implementation. D218–D220 move the HTTP/UI access to Developer and add the confirmed host-helper operations in [DEVELOPER.md](DEVELOPER.md).

The backend is merged through [PR #15](https://github.com/MohammadGh-front/store-inventory-web/pull/15) as `2830c53`. The second P8 PR adds the Admin Dashboard, backup/S3 sections on Settings, and Persian product-write retry messages (D190, D193–D194). The dashboard polls live stages, separates local archive and cloud delivery status, streams encrypted downloads through the browser, and permits retrying failed cloud uploads. Settings save independently of Bale/catalog settings and keep saved S3 credentials masked. There are no Admin restore or delete actions.

## 9. Bale messenger notifications

- Triggered on product **add / edit / delete**, following V2 message rules, and on critical system events: scheduled-backup failure, critically low backup-destination disk space, or exhausted S3-upload retries (rate-limited to one alert per 7 days).
- Do not notify on backup success.
- Message content **never** includes Code or Supplier. Purchase Price may be included.
- Configuration (bot token, chat id, enable flag) is **Admin-only**.
- If Bale is not configured or is disabled, notifications are **skipped silently**: do not queue new messages, and product operations always succeed independently. If already-queued messages exist and Bale is later unconfigured, mark them `ignored` rather than retrying indefinitely.
- Delivered through a **PostgreSQL outbox** so that product saves never wait on Bale and delivery is durable/retried:
  - Table `bale_outbox`: UUID, JSONB payload, event type, priority (`1` critical / `2` normal), status (`pending` | `processing` | `sent` | `failed` | `ignored`), retry count, and timestamps. Include a stable short outbox ID in each user-visible notification (e.g. `[شناسه: 1234]`).
  - For product changes, insert the outbox row in the **same database transaction** as the product mutation, but only when Bale is configured.
  - One APScheduler worker runs every **60 seconds**. It marks a row `processing` before sending, then `sent` on success. A stale `processing` row older than **5 minutes** is reset to `pending`.
  - Use a single scheduler/worker instance (e.g. PostgreSQL advisory lock) to prevent two replicas processing the same queue concurrently. Bale HTTP timeout: **10 seconds**.
  - Critical system alerts (priority 1) are processed before product notifications (priority 2). Product messages follow the V2 template, excluding Code and Supplier.
  - Retry a failed row until `retry_count` reaches **5**, then mark it `failed` and stop automatic retries.
  - Admin has a **Bale Outbox** section to view pending/failed messages, manually retry a failed message (reset count and status), or delete a failed message.
  - Keep `sent` rows **7 days** and `failed` rows **30 days**, then clean them automatically.
  - Use **at-least-once delivery** because Bale does not support idempotency keys; a crash after a successful send but before persisting `sent` can cause a rare duplicate. Append a stable short outbox message ID (e.g. `[شناسه: 1234]`) so recipients can recognize duplicates.
  - During graceful application shutdown, let the current message finish before stopping the worker.
  - Emit structured logs for each worker action (message/job ID, operation, status, attempt, error); never log tokens, credentials, or sensitive payload fields.
  - Use a dedicated database session/connection pool for scheduled jobs. A transient DB connection failure is logged and retried on the next scheduled run; it must not crash FastAPI.

- The S3 upload worker also uses a **10-second HTTP timeout**, prioritized persistent queue, and processing/stale-reset protection. S3 retries occur 3 attempts total, 5 minutes apart; Admin may manually retry after fixing settings.

## 10. Search and voice search

- **Partial and multi-word search (D208):** a single partial word is a valid search (`عس` finds `عسلی`). A single character such as `ع` is ignored: no request, no message, and the full list stays (D209). Blank searches browse all role-visible products. Queries are split into keywords, and a product matches only if **every** keyword matches a visible field (AND semantics). Example: «شیر کم چرب». Guest search is text-only and searches only the public catalog fields.
- **Normalization:** Arabic and Persian characters (ي→ی, ك→ک), Persian, Arabic, and Latin digits, ZWNJ, and extra whitespace.
- **Role-aware:** Admin search may include Code and Supplier. Staff search uses only visible fields. Numeric keywords match visible numeric fields when equal (prices for everyone, Code text is searched separately for Admin/Developer only; D233 supersedes D152 for Code). Guest search uses only the public catalog fields, never Code, Supplier, purchase price, history, or internal metadata.
- **Voice search:** show the Admin/Staff microphone only when the browser reports a secure context and supports recognition (D207). HTTP LAN/IP origins hide it; HTTPS and trustworthy loopback contexts can use it. It uses the browser's Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, `lang = "fa-IR"`). Hide the button when the API is unsupported. If microphone permission is denied, show: «⚠️ دسترسی به میکروفون داده نشد. لطفاً از جستجوی متنی استفاده کنید.» and keep text search available.
- **Privacy:** use browser-native speech-to-text; do not upload/store audio in this application. Send only recognized text through the normal role-aware products or public catalog search API.

## 11. Implementation phases and checklist

- [x] **Mobile Products D246 local verification:** Staff-safe placeholder, 320/390px layout, accessibility, single-line tabs and final-row/FAB clearance pass in both themes for all four signed-in roles.
- [x] **Mobile Products D246–D248 delivery:** owner approved green-CI dependency-order #32/#33 squash merges and deployment of exact main `cd21b1b`; protected snapshot, unchanged schema/data/secrets, both HTTPS health checks and deployed-asset viewport probes pass. Retain the snapshot and genuine-session/manual follow-ups.

- [x] **D235–D242 implementation:** Staff operation budgets with atomic image/form saves, text prices/private dollar field, catalog speech and persistent modes, Settings cleanup and Super Admin management on `feat/staff-limits-text-prices-user-management` from latest main `9f2bdbc`.
- [x] **D235–D243 review:** PR #31 approved and squash-merged as `edf08bd`; latest PR and combined-main CI are green (D244).
- [x] **D244–D245 rollout:** protected snapshot, migration/helper upgrade, preservation checks and live verification completed for `edf08bd`. Retain snapshot; genuine-session/phone/provider manual checks remain open.

- [x] **Inventory follow-up D231–D234 implementation:** explicit camera capture, reliable downloadable PNG/SVG QR, free-text Code with safe migration, and purchase-only dates. Deliver a reviewed PR with green checks; await separate approval before production changes.

- [x] **Combined UI production release (D229–D230):** #26 → #25 → reconciled #27 merged with green latest CI; exact `8ad6ead` deployed after a verified protected stopped-writer snapshot. Public HTTPS/catalog/data/guest checks passed; authenticated/manual checks remain separately open.

- [x] **Catalog Design Stage 2 implementation (D223):** resume the saved design; retain public API/search behavior and verify mobile/desktop accessibility.
- [x] **Catalog designer assets (D224):** use the supplied SVGs directly, keep search inside the banner, and add five-width/two-theme asset and layout browser coverage.
- [x] **Catalog contact clarification (D225):** matching white social pills, corrected address, expandable store bio and three Persian-labelled telephone links; both disclosure states verified across all five widths/themes.
- [x] **Merged hero/contact revision (D226):** move the unboxed contact disclosure inside the hero; remove the below-hero card and duplicate standalone address, retaining visible social pills and bottom search.
- [x] **Always-visible hero revision (D227):** remove disclosure/toggle behavior entirely, give the store title a separate heading, show every contact by default, and put the single Toman notice directly below search.
- [x] **Instagram pill label (D228):** show «صفحه اینستاگرام» with the existing icon, exact original URL and matching Bale pill styling/accessibility.
- [x] **Catalog Design Stage 2 review:** owner approved and verified both stages; [PR #27](https://github.com/MohammadGh-front/store-inventory-web/pull/27) was reconciled onto main, passed fresh CI and merged/deployed under D229–D230.

- [x] **P0: Planning and repository:** private repo, README plan, decisions log
- [x] **P1: Scaffold** (merged as `7faa875` through PR #1, D115). Includes:
  - containerized FastAPI/Vite/PostgreSQL development with hot reload;
  - `/api/health` and the Alembic/ORM baseline;
  - the Persian RTL app shell with responsive placeholder cards and routes, fonts, tokens, and light/dark mode;
  - lint, format, typecheck, Vitest, and build CI (D104, D110);
  - VS Code Dev Containers and workspace settings (D107);
  - the local setup guide ([§4.3](#43-developer-local-machine-setup-windows)).

  No authentication, API connection, real data, forms, or product features.
- [x] **P2: Auth and policies** (backend merged as `6da3257`, D136; frontend merged as `b74cfed`, D137–D138)**:** Developer CLI account lifecycle, Admin/Staff/Guest roles, cookie JWT, password change/reset, centralized RBAC and field-visibility policy module
- [x] **P3: Products** (backend merged as `7854019`, D147–D148; frontend merged as `b79db7d`, D149–D150)**:** CRUD, per-price Jalali dates, images, change history (role-filtered)
- [x] **P4: Search** (merged as `5453dfe`, D156–D157)**:** multi-word search with normalization, voice search
- [x] **P5: Admin and guest catalog** (merged as `6ba14de`, D166–D167, and `d455969`, D172–D173)**:** Incomplete Products page (first pull request); public guest catalog with its Admin visibility switch and QR code on the Settings page (second pull request). Each Admin setting is built with the feature that uses it (D158), so the Settings page starts with the catalog section only (D168). No user management.
- [x] **P6: Excel export** (merged as `9bfbe32`, PR #10, D175, D177): role-aware columns on the Products list and Incomplete Products page exports
- [x] **P7: Bale notifications** (merged as `4df44b7`, PR #12, D178–D181): outbox, Admin settings with an encrypted bot token, graceful skip, no Code or Supplier
- [x] **P8: Server-side backups:** implementation complete through [backend PR #15](https://github.com/MohammadGh-front/store-inventory-web/pull/15) (`2830c53`) and [frontend PR #16](https://github.com/MohammadGh-front/store-inventory-web/pull/16) (D192–D195). Includes encrypted archives, S3/alerts, Developer restore CLI, Admin Dashboard/Settings, and Persian write-pause messages. 116 backend and 89 frontend tests pass. Live setup and the real S3/integration checks remain explicit pre-production tasks in §13.
- [x] **P9: Responsive polish and QA:** implementation delivered in [PR #17](https://github.com/MohammadGh-front/store-inventory-web/pull/17) (D196–D199): mobile offline banner/pull-to-refresh, responsive and keyboard/calendar fixes, a separate signed-in bundle, and isolated Playwright E2E/accessibility checks. 116 backend and 92 frontend unit tests pass. Browser CI must pass before merge; manual accessibility and real-device/provider checks remain in §13 before production.
- [ ] **P10: Production deployment:** reverse proxy, TLS, monitoring, operations documentation
  - [x] Deploy combined Developer release, migration/control/helper, preserve secrets and verify protected rollback snapshots and public checks (D221–D222).
  - [x] Owner has active Super Admin `admin` and separate Developer `developer` accounts; D245 promoted Admin without changing its password.
  - [ ] Authenticated production Admin/Staff/Developer UI checks; S3/provider/recovery and remaining operations checks.
  - [x] Prepare the fresh server: system updates, Docker Engine/Compose/Buildx, UFW for TCP 22/80/443, verified `main` clone at `/opt/store-inventory`, private production `.env`, and private backup directory (D212–D214).
  - [x] Issue the apex/www certificate, configure HTTPS, build/start production images, apply migrations, and verify public health/frontend and renewal (D216–D217).
  - [ ] Remaining hardening, monitoring and manual production checks; existing accounts do not require recreation.

- [ ] **P11: Developer management (D218–D220):**
  - [x] Backend role/CLI, concealed authorization, control API, allowlisted host operations and protected local/S3 recovery.
  - [x] Developer panel, Admin cleanup, real dashboard, branding/sidebar/search and indexing/rate-limit hardening.
  - [x] Finish PR CI/review and owner-authorized production migration/helper activation (D221–D222).
  - [ ] Complete actual authenticated production panel/provider/recovery checks.

Each phase starts with a numbered question batch to the project owner (see [§16](#16-instructions-for-the-next-agent)).

## 12. Completed tasks

- D248 mobile production deployment: PR #32 (`e1527fe`) then reconciled #33 (`cd21b1b`) were squash-merged after green CI; exact merged-main CI also passed 169 backend, 129 frontend and 95 browser tests. Backend/control/nginx images were built from the merged source, transferred with verified archive/bundle hashes and checked against configuration, layers, platform and revision labels. Both writers and the helper were stopped/drained before the verified encrypted snapshot at `/root/store-inventory-rollbacks/20261221T064028Z-pr33`; retain it and the separate private unchanged environment/key copy. No migration was needed: current=head `0010_super_admin`. Before/after/post-health comparisons preserve all table hashes, products/history/accounts/session/settings, eight media files, 17 old backup files and runtime secrets. Both domains return trusted health 200 and match all 34 web/eight media hashes. Actual control UID 10001 can read helper status; maintenance markers are clear. All 16 deployed-HTTPS controlled-fixture mobile layout/WCAG checks pass; no production login/session/account or inventory record was created for these probes.

- D246 implementation: mobile header placement, four core bottom tabs, User Management in drawer/desktop management links, compact wrapping price pills and preserved free-text Code/missing-price display. Local validation passes 169 backend tests, 129 frontend tests, lint/format/types/build and 16 controlled-fixture Chromium geometry/WCAG cases (four roles, 320/390px, both themes). A deliberate wrong account-management permission fails the new unit regression; restoring the correct permission passes. Backend tests use the normal three-session limit rather than the isolated browser stack's 1000-session override. Full real-service browser coverage remains required in latest PR CI; physical-phone and existing production/provider checks remain separate.
- D245 production deployment: verified encrypted database/media and all 15 existing backup files at `/root/store-inventory-rollbacks/20261220T195023Z-pr31`; retain until explicit stability confirmation. Applied `0009` and `0010` with both writers stopped; updated helper/control together. Normalized before/after and post-start hashes preserve 17 products (9 active/8 soft-deleted), 48 product-history rows, 2 users/passwords, 5 encrypted settings, 8 media files and 15 backup files. Admin/amir is Super Admin; only its three old sessions were revoked. Environment/runtime-secret fingerprints match. Trusted apex/www health, redirects/HSTS/CSP, all 34 image web files and eight media hashes, public catalog allowlist and guest Developer/backup 404 passed. Read-only deployed feature/policy/schema checks pass; genuine authenticated HTTP/UI and real phone/provider checks remain separate.

- D235–D243 implementation and local verification: the operation log uses a per-Staff transaction lock and Tehran day windows; JSON/atomic multipart saves and standalone image edits share the budget. Rejected/rolled-back work does not count; uncertain commit keeps its image, and post-commit cleanup failure does not invalidate a committed save. Price/role migrations preserve soft-deleted products, text history, password hashes and settings and refuse lossy downgrades. All 169 backend and 125 frontend tests plus lint/format/types/build pass. All 79 browser cases pass across local runs, including five widths/both themes, both modes, long text prices, unchanged assets, keyboard focus/Axe, voice, Super Admin boundaries and Chromium/Firefox/WebKit regressions. Temporary-password requests/errors are not retained in the account form's query/mutation cache. Latest PR and combined-main CI passed; production migration/preservation verification is recorded in D245. Actual phone/provider and genuine-session checks remain open.

- D235–D241 requirements received with explicit implementation/PR authorization. Updated local main through PR #29, preserving its camera/QR/free-text-Code/purchase-only-date changes. Advisor review requires explicit ordinary-Admin permissions so account management cannot be inherited accidentally; audit-aware deletion must inspect security events as well as product history. D242 resolves image counting; atomic combined saves and standalone image operations are implemented for verification.

- Inventory follow-up requirements are explicitly approved by the owner (D231–D234). Implementation and regression coverage are complete on `fix/product-camera-qr-fields`: 150 backend and 114 frontend tests pass with lint/format/types/build. Browser-suite results and PR CI gate delivery; deployment is withheld.

- Combined UI production release (2026-12-18, D229–D230): #26 → #25 → reconciled #27 squash-merged as `6137fcf`, `ff71ffd`, `8ad6ead`; combined-main CI passed 147 backend, 112 frontend and 61 browser tests. Verified bundle and exact-source production images deployed using all three production Compose files. Fresh stopped-writer snapshot `/root/store-inventory-rollbacks/20261218T195543Z-ui-release` verified database/media decryption/manifests and all 11 existing backup files, retained protected alongside the separate mode-0600 environment/key copy. All core fingerprints and `.env` bytes match; 7 soft-deleted product rows, 20 history rows, 5 settings, 2 users and 5 media files are intact. Schema current/head remains `0007_developer_role`; no migration/helper reinstall was needed. Backend/control/db healthy, nginx config valid, helper status/logs/jobs readable from actual control UID. Apex/www health 200, trusted TLS, HTTP redirects/HSTS, exact SVG hashes and no-store HTML/hashed immutable assets passed. Real HTTPS catalog screenshots at 320/390/768/1024/1280px in both themes have no overflow/runtime errors/Axe violations. Branded login and guest Products auth gate passed; guest Developer/backup URLs return audited 404. Read-only live Admin data returns exactly 5 recent changes and no backup/database status. Actual signed-in production UI and Admin/Staff denial checks remain pending a genuine owner session; no account/token/password was created or changed.

- D229 preparation: Stage 1 #26 squash-merged as `6137fcf` and production documentation #25 as `ff71ffd` after latest green CI; Stage 2 #27 marked ready and retargeted to main. Its README merge preserves both Developer production history (D221–D222) and UI requirements (D223–D228). Production remains on `7af1bfe` until the separately verified release step below. Initial inspection: four containers running, backend/control/db healthy, helper active with no blocked markers or active maintenance jobs; existing root environment hash unchanged. The owner has since created an active Developer username `developer`; no account changes are made by this release.

- D228 Instagram label: replaced the visible handle with «صفحه اینستاگرام» and aligned its labelled-new-tab accessible name with Bale. The destination remains `https://www.instagram.com/kharazi.azzin`; both pills retain identical classes, icon sizing, padding, rounding and touch height. Updated the existing unit and five-width/two-theme browser assertions for the new label; no new behavior or production change.

- D227 local validation: all 112 frontend unit tests and lint/format/types/build pass. All 13 targeted HTTPS Nginx browser cases pass: five widths × both themes with always-visible contacts, exact notice placement, no disclosure markup, source-asset rendering/CSP, link destinations, keyboard focus, grid columns, no overflow and Axe; plus existing search/price/180px zoom regressions. The 320px case uses a 568px-high viewport and verifies both the notice and the product grid are initially reachable. Screenshots were updated for the always-visible layout. Latest PR CI remains required independently of local checks.

- D227 always-visible hero: removed `details`, `summary` and the inline «درباره و تماس» label entirely. The store title is a distinct h2, followed by the exact bio, one address, three Persian-labelled telephone links and visible social pills. Reduced logo size and compact typography preserve space without hiding content or lowering 44px touch targets. The former subtitle is now one price-unit note immediately below the search input, linked through `aria-describedby`. Unit/browser regressions require all content visible before any click, no accordion markup, notice geometry below input and the product grid starting within the initial viewport, including 320×568. D226 commit `925bd7c` passed CI; the newer D227 revision requires its own CI result.

- D226 local validation: frontend lint/format/types/build and all 112 unit tests pass; all 13 real-HTTPS browser cases pass (five widths × both themes with contact closed/expanded, plus existing search/price/180px zoom regressions). Latest full PR CI is still required on the D226 commit.

- D226 merged hero/contact revision: the brand/bio, single address and three phone links now live together in a transparent native disclosure inside the hero. The standalone address row and separate white card below the banner are removed. Social pills stay visible while the disclosure is closed; search remains the hero's final field and the product grid follows immediately. Tests explicitly verify the hero contains the contact section, main has none, map/phone links are hidden before expansion, keyboard expansion reveals their correct destinations, and the address occurs exactly once. Pink-banner text/focus/phone hover colors remain readable in both themes. D225 commit `b19a92a` passed all CI; D226 requires its own latest CI result.

- D225 contact clarification: exact updated «بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم» address, matching white Instagram/Bale pills in the requested RTL order, and a native expandable card directly below the hero. Its visible brand and «درباره و تماس» summary keep the initial view compact; opening reveals the exact supplied bio and three Persian-labelled `tel:` links. Unit coverage verifies expansion and all allowed contact destinations. All 10 real-Nginx design cases pass with the disclosure closed/expanded, plus 3 existing search/price/180px-zoom browser regressions (13 total). Telephone links were inspected without initiating calls. Asset-update commit `63b8616` passed all CI; the newer contact revision requires its own CI result.

- Catalog designer assets (D224): copied `Azin.svg` and `Brand and search.svg` byte-for-byte from the owner's Desktop as `catalog-logo.svg` and `catalog-banner-bg.svg`; hashes match the originals. Removed the hand-drawn logo/waves. The decorative banner uses centered cover sizing; the transparent logo has meaningful alt text and intrinsic dimensions. Hero text/search remain readable over the original artwork in both themes, with scoped keyboard focus contrast. Added a safe literal-address map search link; Instagram/Bale retain the exact owner-provided destinations. Search, pagination, sorting and public API/field restrictions are unchanged. Existing unit regressions now verify the real logo and all three safe external links; 10 new real-Nginx browser cases cover asset color/transparency, all requested widths/themes, responsive columns, focus, overflow and Axe. Local fixture screenshots were reviewed; real-phone checks remain separate.
- D224 validation: all 10 asset/design browser cases passed locally through the production HTTPS Nginx configuration without changing CSP. Backend lint/format/mypy and 147 tests, plus frontend lint/format/types/build and 111 unit tests, pass. Latest full PR CI is required independently of these local results.

- Catalog Stage 2 (D223): recovered the saved pink header, custom inline SVG wordmark/rose, address and external Instagram/Bale links, sticky search and revised cards. Updated the existing public-catalog regression to allow only the two safe contact destinations while retaining no session lookup/internal navigation. Frontend lint/format/types/build and 111 tests pass (one worker locally). Chromium review uses synthetic products at 320/390/1280px in light/dark: no horizontal overflow, zero Axe WCAG A/AA violations, visible first-link keyboard focus and no runtime errors. No production or real-provider action was performed.
- Backend checks for the stacked Stage 2 checkout: Ruff/format/mypy and 147 tests pass. Advisor review added top safe-area padding to the sticky search bar; actual notched-phone testing remains a manual review item.

- Developer production rollout (2026-12-17, D221–D222): PR #23 (`a6c0710`) then PR #24 (`7af1bfe`) merged with green latest-commit Backend, Frontend, and E2E and Accessibility checks; combined main CI also passed (146 backend, 109 frontend, 51 browser cases). SHA-verified bundle/images deployed without server GitHub credentials. Verified stopped-writer database/media and existing-backup snapshots, unchanged environment/data fingerprints, migration `0007_developer_role`, three healthy application/database containers plus running nginx, active restricted helper, real helper status/log reads, trusted HTTPS and guest concealment. Accounts were not altered. Authenticated Admin/Staff/Developer production UI checks and real S3/recovery exercises remain open. Details and owner CLI commands are in [DEPLOYMENT.md](DEPLOYMENT.md).
- Deployment-report local validation: backend lint/format/mypy and 146 tests pass; frontend lint/format/types/build pass. Default-worker frontend runs twice timed out waiting for the first backup-screen row (108/109 passed); the unchanged backup file passes in isolation (13/13), and the unchanged complete suite passes with `--maxWorkers=1` (109/109). No test, timeout or application code was changed. The default-worker local timing issue remains recorded; release CI was green before merge.

- Developer backend preparation: added role/CLI/migration, early concealed access/auditing, independent control API, real role-filtered dashboard, restricted helper protocol and protected backup workflows. Backend validation: Ruff and mypy (including both maintenance scripts) pass; 146 backend tests (including 27 Developer regressions) pass in backend PR CI; existing frontend checks and 46 Chromium/Firefox/WebKit E2E/accessibility checks pass. Reviews: [backend draft PR #23](https://github.com/MohammadGh-front/store-inventory-web/pull/23) and [frontend draft PR #24](https://github.com/MohammadGh-front/store-inventory-web/pull/24), stacked on the backend branch for separate review. Frontend delivery includes 109 passing unit tests, strict types/lint/format and a production build; browser verification covers real TLS 404 concealment, recovery confirmations and responsive accessibility. Latest CI status belongs to each PR. No production migration/helper installation was performed.

- P10 server preparation (2026-12-14, D212–D214): Ubuntu 24.04 LTS, 2 CPUs, 3.8 GiB RAM, approximately 55 GiB initially free; system updates completed; Ubuntu-packaged Docker 29.1.3, Compose 2.40.3, and Buildx 0.30.1 installed. Docker is active and enabled. UFW permits TCP 22/80/443 on IPv4 and IPv6; a fresh SSH connection was verified after enabling it. The private repository was cloned with full `main` history through a verified Git bundle at `e01bdbe`, with the GitHub origin URL restored and no personal GitHub credentials stored on the server. Production `.env` is root-owned, mode `0600`, git-ignored, and contains fresh independent secrets, `COOKIE_SECURE=true`, and `PUBLIC_APP_URL=https://aziin-shop.ir`. The external backup directory is `/var/lib/store-inventory/backups`, mode `0700`, owned by `10001:10001`. Production Compose configuration validation passed; no reboot is required. This is server preparation, not application deployment.
- P10 pause and handoff (2026-12-14, D215): the owner requested committing/pushing the README record and opening a PR while DNS propagates. This documentation delivery uses `feat/p10-server-preparation`; application deployment remains paused for the next session.
- Pre-push validation for the documentation handoff (2026-12-14): local Docker backend lint/format/mypy and all 119 tests pass; frontend lint/format/typecheck/build and all 103 tests pass. The first frontend run had one timeout in the backup-screen test; an unchanged full-suite rerun passed. These checks do not complete any production/manual-test item.

- Inspected the reference project (miniProject) and summarized it ([§2](#2-reference-project-notes)).
- Q&A batch 1 (scope, roles, field rules, data model, repo settings) answered and recorded ([§15](#15-decisions-log)).
- Wrote the initial README with the full plan.
- Created the private GitHub repo `MohammadGh-front/store-inventory-web` (MIT license) and pushed the README and `.gitignore` to `main`. The Git author is set for this repository only (not globally).

- Q&A batch 2 (tech stack) answered and recorded (D29–D37).
- Q&A batch 3 (deployment and Bale reliability) answered and recorded (D38–D47), including a deployment section and a guide for adding a domain later.
- Q&A batch 4 (authentication and access control) answered and recorded (D48–D57).
- Q&A batch 5 (backup policy) answered and recorded (D58–D65), including clarification of Bale critical alerts and S3 credential protection.
- Q&A batch 6 (product dates, images, Guest catalog, history, and Excel export) answered and recorded (D67–D73).
- Q&A batch 7 (Bale/S3 queues, retries, Admin actions, and worker reliability) answered and recorded (D74–D84).
- Q&A batch 8 (mobile navigation, product layouts, forms, Guest catalog/QR, accessibility, PWA, and offline behavior) recorded (D85–D92). Follow-ups resolved: Purchase Price is available to Staff and Admin; PWA installation is deferred until trusted domain HTTPS.
- Q&A batch 9 (pre-restore safety-backup retention and S3 recovery notifications) answered and recorded (D95–D96).
- Q&A batch 10 recorded (D97–D111):
  - Compose development workflow, localhost-only database access, P1 UI scope, design tokens, color modes, and the 1024px layout breakpoint (D97–D102).
  - Docker Desktop local setup, P1 CI checks, the feature-branch/PR workflow, and the P1 health/Alembic baseline (D103–D106).
  - Dev Containers, Windows-drive polling, the health endpoint contract, Vitest in P1, and the `gh` delivery workflow (D107–D111).
  - Added the local setup guide ([§4.3](#43-developer-local-machine-setup-windows)), the Git Delivery Workflow ([§4.4](#44-git-delivery-workflow)), and `AGENTS.md`.
- P1 scaffold implemented and committed as `a7bb1c0` on `feat/p1-scaffold`:
  - backend: FastAPI `/api/health`, settings, async DB, Alembic baseline, and pytest;
  - frontend: Vite/React/TS RTL app shell with tokens, light/dark mode, and Vitest;
  - infra: Dockerfiles, Compose base and override, nginx, Dev Containers, `.vscode`, and CI.

  Native lint/type/test/build checks pass: backend 9 tests, frontend 24 tests. An independent code review found no critical or major issues, and its minor findings were fixed and re-tested. Visual QA covered 320px, 390px, 1023px, and 1280px widths, both color modes, drawer focus and keyboard behaviour, and theme persistence.
- P1 delivery steps completed on 2026-11-29 (D114):
  - PR #1 opened from `feat/p1-scaffold` to `main`;
  - repository settings applied: squash-only merging, automatic head-branch deletion, description, and topics;
  - CI fixed and green: `astral-sh/setup-uv@v10` does not exist, so the action is pinned to `@v10.4.0` (`a73f028`);
  - Docker verified locally, development and production:
    - dev: all services healthy, `alembic upgrade head` applies `0001_baseline`, `/api/health` returns 200 directly and through the Vite proxy, and 503 while `db` is stopped;
    - dev: hot reload works on backend and frontend within about 2 seconds;
    - prod (`-f docker-compose.yml`): nginx serves the RTL app with security headers and gzip, proxies `/api/health`, and falls back to `index.html` for client routes; backend and database ports are not reachable from the host.
- P1 merged on 2026-11-29 (D115): the owner confirmed that both Dev Containers attach, CI passed on the final commit, and PR #1 was squash-merged into `main` as `7faa875`. The `feat/p1-scaffold` branch is deleted.
- Q&A batch 11 (P2 accounts and sessions) answered and recorded (D116–D119): 3-device limit, password change signs out other devices, display names, and Persian or Latin usernames.
- Q&A batch 12 (P2 usernames and session rules) answered and recorded (D120–D123): look-alike usernames are one account, Developer CLI actions cut sessions off immediately, sessions renew on use, and lockout covers the whole account.
- Q&A batch 13 (P2 request protection and login rules) answered and recorded (D124–D127): Lax cookies with an Origin and custom-header check for CSRF, forced password change at first login, Staff writes to Code or Supplier are rejected, and the lockout message shows the remaining time.
- Q&A batch 14 (P2 CLI, event log, and screens) answered and recorded (D128–D131): the CLI command set including a guarded `delete-user`, a Developer-only security event log in the database, the login page at `/`, and no device-management UI.
- Q&A batch 15 (P2 screen behaviour and delivery) answered and recorded (D132–D135): a Persian no-access page, return to the requested page after login, Developer-only display names, and delivery as two pull requests. The P2 question phase is complete (D116–D135).
- P2 backend built on `feat/p2-auth` (2026-11-29, D136):
  - accounts, device sessions, and security events (`0002_auth` migration);
  - `/api/auth` login, refresh, logout, me, and change-password, with lockout, the 3-device limit, and forced password change;
  - CSRF guard, the `manage.py` Developer CLI, and the central policy module `app/core/policy.py`;
  - 33 backend tests pass (24 new), including Staff/Guest never receiving Code or Supplier from the policy layer;
  - verified against the running stacks: login, password change, refresh, and CLI commands in development (directly and through the Vite proxy) and through nginx in production, where a foreign origin or a missing header is refused.
  - Fixed along the way: the Vite dev proxy rewrote `Host`, which made the CSRF check refuse every login in development; it now passes `Host` through, and nginx passes the full `$http_host`.
- P2 backend merged on 2026-11-29: PR #2 was squash-merged into `main` as `6da3257` with both CI checks passing. The owner created the first Admin with `create-admin`.
- P2 frontend built on `feat/p2-auth-frontend` (2026-11-30, D137):
  - login page, forced and voluntary password change, read-only Profile, and working logout;
  - route guards: visitors who are not signed in see the login page at every address and return to the page they asked for after login; a temporary password must be changed before anything else opens;
  - navigation shows only what the role may use, and a typed address the role cannot use shows the no-access page;
  - the HTTP client sends the CSRF header and silently renews an expired access token once;
  - 41 frontend tests pass (17 new); lint, format, type check, and build pass;
  - checked in a real browser against the running development stack with temporary Staff and Admin accounts (deleted afterwards): wrong password, forced change with the server's rejection reasons in Persian, return to the requested page, Staff and Admin navigation, the no-access page, and logout.
- P2 completed on 2026-11-30 (D138): PR #3 was squash-merged into `main` as `b74cfed` with both CI checks passing, and both P2 branches are deleted.
- Q&A batch 16 (P3 product rules) answered and recorded (D139–D142): soft delete, only the retail price required, duplicate names allowed with a warning, and the list ordered by most recent change.
- Q&A batch 17 (P3 editing, list, and delivery) answered and recorded (D143–D146): conflicting saves are refused with a message, the list loads 50 at a time, price dates cannot be in the future, and delivery is two pull requests. The P3 question phase is complete (D139–D146).
- P3 backend built on `feat/p3-products` (2026-11-30, D147):
  - `products` and `product_history` tables (`0003_products` migration), with a global soft-delete filter;
  - `/api/products` list (50 at a time, most recently changed first), detail, create, edit, and delete; image upload and removal; role-filtered change history; public `/api/media/<file>`;
  - Developer CLI commands `deleted-products` and `restore-product`;
  - 44 backend tests pass (11 new), including Staff never receiving or writing Code or Supplier and the soft-delete filter hiding deleted products from ordinary queries;
  - verified by hand on the development stack and through nginx on the production stack: Persian names, role-filtered responses and history, the duplicate-name warning, a stale save, image upload limits, delete and restore.
  - Fixed along the way: the image volume must be owned by the non-root production user whichever image creates it first, so both Dockerfile targets now create `/data/media` with that owner.
- P3 backend merged on 2026-11-30 (D148): PR #4 was squash-merged into `main` as `7854019` with both CI checks passing.
- P3 frontend built on `feat/p3-products-frontend` (2026-11-30, D149):
  - product list with a «نمایش بیشتر» button, loading skeleton, empty and error states, and the Admin-only Code badge;
  - product detail with image, prices and their Jalali dates, Code and Supplier for Admin only, change history, and delete with a confirmation step;
  - full-screen add/edit form with the Jalali date picker, image choice from camera or gallery, the duplicate-name warning, and the conflict message for a stale save;
  - the account response now lists `hidden_fields`, so forms leave out fields the role may not send;
  - 55 frontend tests pass (14 new) and 44 backend tests pass; lint, format, type check, and build pass;
  - checked in a real browser on the **production build** through nginx: create with a picked date, edit with an image upload, history, list, duplicate-name warning, and delete.
  - Fixed along the way, both found only on the production build: the date picker crashed React because the production bundler wraps CommonJS default exports, and its injected stylesheets needed hashes in the CSP.
- P3 completed on 2026-11-30 (D150): PR #5 was squash-merged into `main` as `b79db7d` with both CI checks passing, and both P3 branches are deleted.
- Q&A batch 18 (P4 search) answered and recorded (D151–D155): words match anywhere in a name, numbers match exact prices, search while typing, voice search runs at once, and delivery is one pull request. The P4 question phase is complete.
- P4 (search) built on `feat/p4-search` (2026-12-01, D156):
  - `GET /api/products?q=…` narrows the list: every word must match, words match anywhere in the name, look-alike spellings match, and a number matches an equal price;
  - Admin searches also match Supplier and an equal Code; Staff searches never reach either, with tests;
  - the product list has a search box that searches while typing and keeps the search in the page address, a separate "nothing found" message, and a microphone button for voice search;
  - a review of the pull request found and fixed three faults, each with a test: a NUL character in a search, product name, or username gave a server error (now `invalid_text`, 422); stepping back after clearing a search did not restore it; a spoken search over 100 characters was refused;
  - 60 frontend tests pass (5 new) and 48 backend tests pass (4 new); lint, format, type check, and build pass;
  - checked in a real browser on the development stack: typing, Arabic-letter spellings, a Staff search for a hidden Code, back from a product page, the «کالاها» link, and the microphone-denied message. Recognising real speech could not be checked there, because that browser has no microphone.
- P4 completed on 2026-12-01 (D157): PR #6 was squash-merged into `main` as `5453dfe` with both CI checks passing, and `feat/p4-search` is deleted. The back-button fix is unverified in a real browser; it is only covered by automated tests.
- P5 first pull request built on `feat/p5-admin` (2026-12-01, D166):
  - `GET /api/products/incomplete` (Admin only) lists products with no Code or no Supplier, recently changed first, 50 per page, with the total count;
  - the Incomplete Products page shows the count, what each product is missing, and a «تکمیل» button that opens the edit form; saving or closing the form returns to the list;
  - the «تنظیمات» navigation item and its placeholder page are removed until P7 (D162);
  - 59 frontend tests pass (2 new; 3 placeholder-page tests went with their pages) and 49 backend tests pass (1 new); lint, format, type check, and build pass;
  - checked in a real browser on the development stack as an Admin: the list and count, completing a product through the edit form, and the return to the list. A Staff request to the API is refused with 403.
- P5 completed on 2026-12-01 (D173): PR #8 was squash-merged into `main` as `d455969` with both CI checks passing, and `feat/p5-catalog` is deleted.
- The development site can be opened to the local network with `DEV_FRONTEND_BIND=0.0.0.0` (D174), so a phone can scan the catalog's QR code.
- The QR code was scanned successfully with a phone (D176), after correcting `PUBLIC_APP_URL` to the machine's real LAN address (not the WSL virtual adapter's) and opening Windows Firewall for TCP 5173.
- Q&A batch 22 (P6, Excel export) answered and recorded (D175): export buttons on the Products list and Incomplete Products pages, scoped to every matching product across all pages; the column order, Persian headers, and `openpyxl` as the library.
- P6 built on `feat/p6-export` and merged (2026-12-03, D177): `GET /api/products/export` and `GET /api/products/incomplete/export`, role-aware columns via the existing policy module, `openpyxl` for the `.xlsx` file. 62 backend tests pass (3 new) and 68 frontend tests pass (2 new); lint, format, type check, and build pass. PR #10 was squash-merged into `main` as `9bfbe32` with both CI checks passing, and `feat/p6-export` is deleted. Checked in a real spreadsheet app by the owner: headers, RTL layout, Jalali dates, and thousands separators.
- Q&A batch 23 (P7, Bale notifications) answered and recorded (D178): the owner's exact message templates, the Bale Bot API shape, mocked HTTP in tests, a new Settings section, and an always-on scheduler with a graceful skip inside the job.
- P7 built on `feat/p7-bale` (2026-12-03, D179): migration `0005_bale_outbox`; `app/core/bale.py` (templates, enqueueing, the worker tick, a session-level advisory lock); APScheduler now starts with every backend process (`app/core/scheduler.py`); `GET`/`PATCH /api/settings` extended with `bale_enabled`/`bale_bot_token`/`bale_chat_id` as independent optional fields; `GET /api/bale-outbox`, `POST /api/bale-outbox/{id}/retry`, `DELETE /api/bale-outbox/{id}` (Admin only); a «پیام‌رسان بله» section on the Settings page and a new `/bale-outbox` page.
- The owner required the bot token to be encrypted before merge; fixed on `feat/p7-bale` (2026-12-03, D180): a new `SETTINGS_ENCRYPTION_KEY`, `app/core/crypto.py` (Fernet), the token masked as `********` on `GET /api/settings` and kept unchanged when that placeholder is sent back on `PATCH`. 84 backend tests pass (4 more) and 77 frontend tests pass (1 more); lint, format, type check, and build pass on both sides.
- P7 completed on 2026-12-03 (D181): PR #12 was squash-merged into `main` as `4df44b7` with both CI checks passing, and `feat/p7-bale` is deleted.
- P8 preparation (2026-12-05, D182): corrected the next-step instruction to P8, collected the remaining manual checks under **Pending Manual Tests**, and opened the first P8 requirements batch in §14. Answers are pending; no P8 code is authorized yet.
- P8 requirements batch 24 answered (2026-12-05, D183–D186): GnuPG AES-256; a temporary pause on product edits/image changes while browsing remains available; one running backup whose progress is shown to overlapping requests; scheduled backups get three attempts 15 minutes apart, while manual backups get one attempt and an immediate error for the Admin to resolve. Batch 25 on restore safety is now open; no P8 implementation has started.
- P8 requirements batch 25 answered (2026-12-05, D187–D189): stop the backend API throughout restore and verification; retain the pre-restore safety backup indefinitely until an explicit Developer stability-confirmation CLI command, subject also to the 30-day minimum; on restore failure, keep the API stopped and retain the safety backup and failure report with no automatic rollback. Batch 26 on delivery and validation is open; no P8 implementation has started.
- P5 second pull request built on `feat/p5-catalog` (2026-12-01, D172):
  - `GET /api/public/products` serves the guest catalog without a login: exactly `id`, `name`, `image`, `retail_price`, `wholesale_price`, in Persian alphabetical order, 50 per page, with a search that never reaches Code, Supplier, or the purchase price. It answers 404 while the catalog is switched off;
  - `GET` and `PATCH /api/settings` (Admin only) read and change the catalog switch, stored in the new `app_settings` table (migration `0004_app_settings`); each change is written to the Developer's security log;
  - the «تنظیمات» page is back with the «کاتالوگ مشتریان» section: the switch, the catalog address, and the QR code with PNG and SVG downloads. Without `PUBLIC_APP_URL` it shows a note instead of a QR code;
  - the public `/catalog` page: sticky search, two-column cards with image or placeholder, retail price, and wholesale price when there is one; a short message while the catalog is off;
  - one new frontend library, `uqr` (MIT, no dependencies), draws the QR code;
  - 66 frontend tests pass (6 new, 1 restored) and 54 backend tests pass (5 new); lint, format, type check, and build pass. Eight deliberate breaks of the new rules each made a test fail;
  - checked in a real browser on the development stack: the "not available" message while off, the Settings page and switch as an Admin, both downloads (a 1036×1036 PNG and an SVG), and the catalog as a visitor with its order, cards, and searches. **Not checked:** scanning the QR code with a phone, and the production build behind nginx.
- Q&A batch 21 (guest catalog) answered and recorded (D168–D171): the Settings page returns now with a catalog section; the QR code uses an address the Developer sets; one switch covers the whole catalog; a product without a wholesale price shows its retail price only.
- P5 first pull request merged on 2026-12-01 (D167): PR #7 was squash-merged into `main` as `6ba14de` with both CI checks passing, and `feat/p5-admin` is deleted.
- Q&A batch 20 (Settings item and catalog behaviour) answered and recorded (D162–D165): the «تنظیمات» item is hidden until P7; the catalog starts hidden, shows a short message while off, and lists products by name.
- Q&A batch 19 (P5 scope) answered and recorded (D158–D161): no settings panel in P5, since each setting is built with its feature; the guest catalog is built in P5 as a second pull request; the Incomplete Products page opens the existing edit form; the count of incomplete products is shown on that page only.

- P8 requirements batch 26 answered (2026-12-05, D190–D191): deliver backend and frontend as separate PRs; test real encrypted backup/restore round trips with isolated data, mock S3/Bale in CI, and verify a real S3 upload/download manually before production.

- P8 backend built (2026-12-05, D192): archive/restore core, durable backup/S3 workers, Admin APIs, migration, security/concurrency/retry/retention tests, and [operating instructions](backend/BACKUPS.md). 116 backend tests and 77 frontend tests pass; lint/format/type/build checks and the production image build pass.
- P8 backend merged (2026-12-05, D193): [PR #15](https://github.com/MohammadGh-front/store-inventory-web/pull/15), squash commit `2830c53`, with both CI checks passing. Backend CI uses PostgreSQL 16 tooling on Ubuntu 24.04; health tests isolate startup resources and real lifecycle behavior is covered separately.
- P8 frontend built (2026-12-05, D194): Admin backup history with pagination, live stages, one-click manual backup, streamed encrypted downloads, independent S3 status and upload retry; daily schedule/timezone/retention and masked S3 settings; Persian retry messages on product and image changes. All 89 frontend tests pass (13 new tests, one obsolete placeholder test removed), along with lint, formatting, type checks, and production build. Browser preview with controlled API fixtures confirms the active-job strip, archive history, and cloud-failure display; this does not replace real provider or authenticated integration testing. No inventory migration or deployment was performed.
- P8 implementation complete (2026-12-05, D195): delivered in [backend PR #15](https://github.com/MohammadGh-front/store-inventory-web/pull/15) and [frontend PR #16](https://github.com/MohammadGh-front/store-inventory-web/pull/16). CI must pass before each squash merge. Live setup, provider verification, and the remaining manual tests stay open for pre-production; the next requirements phase is P9.

- P9 Batch 27 approved (D196–D198): browser/viewport/theme matrix, CI accessibility checks, and real-API isolated E2E journeys. Implemented on `feat/p9-qa` and delivered through PR #17 (D199); browser CI must pass before merge.

- Manual QA follow-up (2026-12-06 to 2026-12-08, D200–D209): the owner-authorized fixes, including the search corrections D208 and D209, are merged as `3d538d4` through PR #18 after Backend, Frontend, and E2E and Accessibility CI passed. 119 backend and 103 frontend tests pass. The owner verified phone text search over the local HTTP address: one character is ignored and the full list stays, two or more characters search, and `عس` finds `عسلی` (D210).

## 13. Pending tasks

- **Mobile Products D248:** the owner-approved release is live as `cd21b1b`. Keep `/root/store-inventory-rollbacks/20261221T064028Z-pr33` and all earlier protected snapshots/private environment copies until explicit stability confirmation. Complete genuine signed-in and real-phone confirmation; synthetic role probes do not mark those manual checks complete.

- **D245 remaining checks:** rollout and preservation verification are complete. Retain the protected snapshot and private environment copy until explicit owner stability confirmation. Complete genuine signed-in Super Admin/Staff/Developer UI and HTTP checks, physical phone camera/QR/voice and provider/recovery checks; do not fabricate sessions or seed inventory for QA.

- **Inventory follow-up:** PR #29 was already live as `9f2bdbc`, migration `0008`, before the D245 rollout. Its camera/QR/free-text-Code/purchase-only-date features are retained. Current schema is `0010`; incompatible recovery requires the protected-backup flow rather than a lossy downgrade. Physical device checks remain open.
- **Protected release history:** retain D230 and all later protected snapshots until explicit owner stability confirmation. Current D245 inventory is 9 active and 8 soft-deleted products, unchanged across this deployment; do not seed or restore inventory for QA. Actual filled-grid/search/catalog-switch UI checks remain owner-session actions.


- Developer rollout: deployed under D221–D222 and upgraded under D245. Active Developer username `developer` exists alongside Super Admin username `admin` (display `amir`); complete actual authenticated role/UI checks with genuine owner sessions. D245 promoted only the existing Admin and created/reset no account.

- **Account setup:** active Super Admin username `admin` (display `amir`) and separate Developer username `developer` exist. Do not recreate/reset them. Developer includes Super Admin plus `/developer`; genuine signed-in account management, Products/Dashboard, panel and non-Developer concealment checks remain owner-session items. Automated RBAC tests and deployed policy/serialization checks passed; no production Staff account exists.
- **P10 remaining operations:** production is live, but server hardening, monitoring and all unchecked manual tests still need completion. Nginx public catalog/auth/developer rate limiting is already configured.
- **P10 private-repository updates:** the server clone has its normal GitHub origin, but no persistent GitHub credential/deploy key. Agree on a credential mechanism or continue verified bundle transfers before later updates.
- **P10 operations:** production environment/key copies and all protected rollback snapshots, including D230's new UI snapshot, are retained outside the checkout (see deployment report). Keep them until explicitly confirmed stable; complete SSH-key/sudo-user hardening and monitoring separately. Panel deploy is disabled until a root-only restricted GitHub credential and build-network prerequisites are configured.
- **P10 delivery:** PR #22 is merged on `main` as `395c5eb`, including HTTPS deployment and live verification; PR #21 was superseded.

- **P8 live setup:** keys, backup directory and migrations through `0007_developer_role` are active in production. Follow [backend operating instructions](backend/BACKUPS.md) and retain the verified D222 safety snapshots. Real S3/provider and destructive recovery tests remain open; do not infer their completion from the production encrypted snapshot verification.
- **On every other installation (the owner's development machine is done):** run `docker compose exec backend alembic upgrade head` (migration `0004_app_settings`), set `PUBLIC_APP_URL` in `.env`, and restart the backend.
- The P9 catalog bundle split is complete (D199); the manual QA corrections (D200–D209) are merged through PR #18.
- **For P10:** `PUBLIC_APP_URL=https://aziin-shop.ir` is prepared in the server `.env`; after HTTPS and application deployment, download/print and scan a fresh production catalog QR code.
- **P9 delivery verification:** verify PR #17's merge state and green **E2E and Accessibility** check before continuing from another checkout. The visible refresh button remains available alongside pull-to-refresh; offline notices do not queue writes or persist inventory.
- **For P10:** production keeps `COOKIE_SECURE=true`; configure trusted HTTPS on `aziin-shop.ir` before testing login from another device (D213). For plain-HTTP phone testing on the development LAN only, `COOKIE_SECURE=false` remains a development setting.
- Future enhancement: enable the PWA manifest and service worker only after a domain with a trusted SSL certificate is configured. Keep the initial release as a responsive mobile web app without service worker/PWA installation.
- Complete P10 and preserve all outstanding P9/P10 manual checks below.

### Pending Manual Tests

- [ ] **Camera capture (D231):** on a real HTTPS phone, capture from Add/Edit, preview, replace/remove, cancel, reject oversized/unsupported images and verify the stored resized WebP. Automated capture-input/upload tests cannot operate physical camera hardware.

Review this checklist before P10. Complete HTTPS-dependent phone testing during P10 before production release. Automated coverage does not mark a manual check complete.

- [ ] **Real S3 upload/download (P8, before P10 production):** configure a provider, upload an encrypted archive, download it, and verify it decrypts and restores in an isolated environment (D191).
- [ ] **Backup integration screens:** as Developer, verify manual backup, live progress, encrypted download, settings saves and S3 failure/retry against the running API; confirm Admin/Staff direct access is concealed. Controlled browser fixtures and automated tests do not complete this check (D194, superseded role policy D218–D219).
- [ ] **Real Bale delivery:** the owner configures a real bot token/chat ID and verifies product add/edit/delete notifications arrive without Code or Supplier (D178–D181).
- [ ] **Bale screens:** check the new Settings section and `/bale-outbox` page in a real browser as Admin; verify Staff cannot access either (D181).
- [ ] **Staff access screens:** open Settings and Incomplete Products as Staff; verify navigation links are hidden and direct addresses show the no-access page (D167, D173).
- [ ] **Staff Excel export:** download and open a Staff export; verify Code and Supplier columns are absent while all three prices and only the purchase date remain (D177, updated by D234).
- [ ] **Search back button:** search, press «کالاها», then press Back; confirm the search returns to both the box and the results (D157).
- [ ] **Phone voice search:** once HTTPS is available, speak a search on a phone and verify the recognized text and results; check microphone-denial handling (P10). Deferred on 2026-12-08: the browser blocks speech over the local HTTP address, as expected, and the fallback behaves correctly (D210).
- [ ] **Production guest catalog:** check the built catalog through nginx, including its enabled/disabled states, search, images, and price display (D173). The phone QR scan is already complete (D176).
- [ ] **Production QR destination:** after configuring the final public address, download/print a fresh QR code and scan it on a phone to verify the production catalog address (the earlier LAN scan remains complete).
- [ ] **Manual accessibility and phone polish (P9/P10):** keyboard-only navigation, visible focus and restoration, screen-reader announcements in Persian, 200% zoom/reflow, reduced motion, and real phone keyboard/safe-area behavior. Check login, product forms/Jalali calendar, drawer, catalog, and Admin settings. Keep this open until assessed; automated Axe scans are complementary.

- [ ] **Actual-phone QA follow-up:** sign in again after the local HTTP cookie setting is applied; verify repeated actions and token expiry on the reported phone. Browser-engine regression tests supplement this check. HTTP IP voice controls should be hidden; actual speech still requires the P10 HTTPS check.

## 14. Open questions

The owner supplied the D246 mobile requirements and explicitly approved #32/#33 merges and production deployment in D247. Execution is verified in D248; no release approval question remains. Stability confirmation and genuine-session/phone/provider checks remain separate.
D244 authorized PR #31 merge/deployment and superseded the PR-only hold. Deployment is verified in D245. Snapshot stability confirmation and genuine-session/phone/provider manual checks remain; no further implementation permission is needed for this completed release.

D242 resolves the image quota question: one form save including its image counts once; each standalone image change counts once. No feature-scope question remains open for this batch.

The owner supplied the complete D231–D234 scope and authorized implementation, safe migration authoring/testing, tests and a PR. No additional requirements questions are needed. Production migration/deployment and merge remain withheld pending owner review/confirmation.

D229 explicitly approves both UI stages, pending documentation integration, safety backup, production deployment and verification. No merge/deployment approval question remains for this release. Existing manual/provider and authenticated-session limitations remain separate verification items.

D230 records the completed combined release and preserved data. The owner has already created a separate active Developer account. No account-setup decision remains; actual authenticated production sign-in/UI checks, S3 configuration/provider tests and restricted GitHub access for panel deploy remain open.

D228 specifies the Instagram pill's visible text exactly: «صفحه اینستاگرام». Its URL and common pill styling remain unchanged. No content question remains for this revision.

Catalog Stage 2 resume is approved (D223); D224 supplies actual designer assets, and D225 supersedes the earlier address with «بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم» and supplies the exact bio/phone numbers. The requested assets and contact destinations are live; owner approval, latest CI and deployment are recorded in D229–D230.

D227 resolves visibility and notice placement: all contact content is always visible inside the hero, with no accordion, toggle label or separate white card. Keep the address once, use a distinct store heading and display the single Toman notice directly under search. This supersedes the earlier native-expansion interpretation in D225–D226.


The Developer backup-delete scope, local/S3 restore and approved-main rollback questions are answered in D219.

D221 explicitly authorized the Developer rollout; installation and deployment completed in D222. The later separate Developer account is confirmed in D230. Restricted GitHub access for panel deploy and real S3 configuration/provider verification remain open; they were not inferred from permission to deploy this release.

1. **Docker Hub access (P10):** direct Docker Hub and Docker's upstream apt repository return HTTP 403 from the VPS. Ubuntu's signed Docker packages are installed. An explicit pull/run of ArvanCloud's HTTPS mirror image `docker.arvancloud.ir/library/hello-world:latest` succeeded. All four exact base images (`postgres:16-alpine`, `python:3.12-slim`, `node:24-alpine`, `nginx:stable-alpine`) were pulled explicitly from that mirror and tagged under their normal local names. Their source digests and the preparation handoff are recorded privately on the server in `/root/store-inventory-preparation.txt`; no secrets are in that report. Automatic approval review rejected a persistent global mirror setting because it redirects all image pulls through a third party; that setting was not applied. These cached images do not verify upstream provenance or a successful application build. Validate build-time registry access before deployment; any global mirror choice remains an owner decision.
2. **Remaining operations:** settle persistent private-repository access, SSH-key/sudo-user hardening, monitoring, recovery-key retention and the pending manual checks. DNS, certificate issuance, production startup and Nginx public API/auth/developer rate limits are complete.

The five final Batch 10 questions (IDE tooling, clone location, health endpoint, Vitest, pull requests) were answered as D107–D111.

The P2 (authentication and policies) question batches 11–15 are answered (D116–D135). No P2 questions are open.

The P3 (products) question batches 16–17 are answered (D139–D146). No P3 questions are open.

The P4 (search) question batch 18 is answered (D151–D155). No P4 questions are open.

The P5 question batches 19–21 are answered (D158–D165, D168–D171). No P5 questions are open.

The P6 (Excel export) question batch 22 is answered (D175). No P6 questions are open.

The P7 (Bale notifications) question batch 23 is answered (D178). No P7 questions are open.

The P8 requirements batch 24 (creating consistent encrypted backups) is answered in D183–D186. Existing decisions also cover the daily 02:00 Asia/Tehran default, 30-day retention, encrypted database-plus-image archives, optional S3, and Developer-only restore.

The P8 requirements batch 25 (restore safety) is answered in D187–D189: the API is stopped throughout restore and verification; the safety archive remains protected indefinitely until explicit Developer stability confirmation; a failed restore never triggers automatic rollback.

The P8 requirements batch 26 (delivery and validation) is answered in D190–D191. All P8 question batches and implementation are complete (D192–D195). P9 Batch 27 is answered (D196–D198); implementation is delivered through PR #17 (D199), subject to green CI and merge. The next requirements phase is P10.

The owner directly authorized the manual QA corrections (D200–D209), which are merged through PR #18. Currency uses one Toman note per view; repeated price units are removed. No QA questions remain open.

## 15. Decisions log

| # | Decision |
|---|---|
| D1 | Scope: port miniProject V2 core features and add new web features. |
| D2 | Keep product management (prices, Jalali dates, images), search, **Excel export only**, Persian RTL UI with Vazirmatn. |
| D3 | Remove ZIP import/export, offline activation, recovery keys, Bale backup/Excel delivery, and the Windows installer. |
| D4 | Roles: **Admin** (full product access) and **Staff** (product CRUD; no Code or Supplier); see D56 for Guest. |
| D5 | New product fields **Code** and **Supplier**, Admin-only. |
| D6 | Standard web authentication; password reset is Developer CLI only (D51). |
| D7 | PostgreSQL replaces SQLite. |
| D8 | Automated server-side backups contain the PostgreSQL database and all product images, encrypted and managed through the limited Admin dashboard actions in D59–D63. |
| D9 | Bale sends product add/edit/delete notifications and critical system alerts for local backup failures, critically low backup-destination space, or exhausted S3 retries (D78). It does not send backup-success notifications or backup files. Admin-only config; skip gracefully if unconfigured. |
| D10 | Single central store/warehouse; no branches. |
| D11 | Initially, security policies and backup schedule were described as configurable through the settings panel and/or environment variables. Batch 4 refines this: security is Developer-only configuration; Admin settings are operational only (see D54). |
| D12 | Persian-only UI (RTL, Jalali). |
| D13 | Local working folder: `C:\Project\new-store-inventory`. |
| D14 | Repo: `MohammadGh-front/store-inventory-web`, private, MIT, topics: inventory-management, fastapi, react, postgresql, rtl, persian. |
| D15 | Stack: React (Vite), FastAPI, PostgreSQL, JWT. |
| D16 | Code: integers only, duplicates allowed, Admin-only view, search, and edit. |
| D17 | Supplier: free-text field on the product, Admin-only. |
| D18 | Code and Supplier are hidden from Staff everywhere: API, UI, Excel, search, history. |
| D19 | Bale messages never include Code or Supplier. |
| D20 | All prices are integers in Toman. |
| D21 | Multi-word search (all keywords must match). |
| D22 | Voice search via the Web Speech API (`fa-IR`). |
| D23 | Product change history (audit trail) is in scope. |
| D24 | Each price has its own Jalali date, updated only when that price changes (V2 behaviour). |
| D25 | Code is **optional** (nullable). Staff-created products store NULL Code and Supplier with no validation errors. |
| D26 | Admin **Incomplete Products** page: products with NULL/empty Code or Supplier. They leave the list automatically once completed. |
| D27 | Staff may delete products. |
| D28 | Authentication uses JWT in secure httpOnly cookies; see D49 for lifetimes. |
| D29 | Backend: Python 3.12, SQLAlchemy 2 + Alembic. Package manager **uv** (fallback: pip + requirements.txt). Lint/format with **ruff**. Type-check with **mypy**. |
| D30 | Runtime versions: Python 3.12, Node 22 LTS, PostgreSQL 16. |
| D31 | Frontend: **TypeScript**, React + Vite. Package manager **pnpm**. **ESLint + Prettier**. |
| D32 | Styling: **Tailwind CSS** + **shadcn/ui** (Radix). Fallback: Headless UI + Tailwind. No heavy component libraries (no MUI or Ant Design). Vazirmatn and V2 design tokens are mapped to the Tailwind theme. |
| D33 | Routing: **React Router** (latest stable), with public login/catalog and protected routes guarded by role. Data: **TanStack Query** + **Axios** with credentialed requests for httpOnly cookies and cache invalidation after mutations. |
| D34 | Jalali date picker: **react-multi-date-picker** (Persian calendar, RTL, styled with Tailwind). |
| D35 | Background jobs: **APScheduler** inside the FastAPI process for scheduled backups and the Bale outbox. No Redis or Celery. |
| D36 | Testing: **pytest + httpx** (backend), **Vitest + React Testing Library** (frontend), **Playwright** E2E, including RBAC checks that Staff and Guest never receive Code or Supplier in UI or network responses. |
| D37 | Monorepo: `backend/` (FastAPI, Alembic), `frontend/` (React, Vite, package.json), root `docker-compose.yml` and `README.md`. **pre-commit** hooks run ruff and mypy. |
| D38 | Bale delivery uses a **PostgreSQL outbox** (`bale_outbox`: UUID, JSONB payload, priority, status, retry_count, timestamps). When configured, product event rows are written in the same transaction as product changes. An APScheduler job every 60 s sends rows; terminal failures are visible and manageable in the Admin dashboard. |
| D39 | Hosting: a VPS **inside Iran** (ArvanCloud, Parspack, Iran Server, or similar), about 2 vCPU / 4 GB RAM. |
| D40 | Server OS: **Ubuntu 22.04 or 24.04 LTS**. Hardening is documented: no root SSH, UFW (SSH, 80, 443 only), automatic security updates. |
| D41 | **Docker Compose** for development and production: `nginx` (serves the built React app and proxies `/api/`), `backend` (FastAPI via uv, Uvicorn/Gunicorn), `db` (official Postgres). |
| D42 | PostgreSQL runs in a container on the same VPS. No published port (internal `db:5432`). Named volume `pgdata`. Encrypted `pg_dump` plus image archives are stored outside the web root and optionally copied to S3-compatible storage. |
| D43 | **Nginx** reverse proxy and static server with security headers and gzip. Let's Encrypt/Certbot once a domain exists (or ArvanCloud edge SSL). |
| D44 | No domain yet: initial access by server IP. Interim HTTPS is specified by D48. The README documents how to add a domain and trusted HTTPS later ([§4.2](#42-adding-a-domain-and-https-later)). |
| D45 | CI: **GitHub Actions** on push and pull request to `main` (ruff, mypy, pytest; eslint, tsc, vitest). CD: manual `deploy.sh` on the server. A self-hosted runner, Coolify, or Dokploy are possible later. P1 CI checks are refined by D104/D110; the production command form is `docker compose -f docker-compose.yml ...` ([§4.1](#41-deployment)). |
| D46 | Environments: **development** (Windows, Docker Compose + `docker-compose.override.yml`) and **production** (VPS). No staging. |
| D47 | Config via `.env` (git-ignored). *Refined in P1:* a single root `.env.example` is copied to `.env` (D103). The backend builds its database URL from the `POSTGRES_*` variables instead of `DATABASE_URL`. The frontend uses same-origin `/api`, so it needs no `VITE_API_URL`. Later secrets (`JWT_SECRET`, etc.) are added to `.env.example` in the phase that introduces them. |
| D48 | Until a domain is purchased, protect access by **self-signed HTTPS on the server IP**. Browsers show a certificate warning that users must explicitly accept. Do not silently downgrade authenticated traffic to plain HTTP. |
| D49 | JWTs use secure **httpOnly cookies**: access token 15 minutes; persistent refresh token 7 days. Closing the browser does not log the user out before refresh expiry. Explicit logout clears both tokens. Cookie-authenticated state-changing requests require CSRF protection. |
| D50 | Only the **Developer** creates/deactivates accounts and changes roles, using server-side CLI commands. App Admin has no user-management UI. First Admin is created by `docker compose exec backend python manage.py create-admin <username>`; CLI prompts for the password and stores only its hash. |
| D51 | Password reset is Developer-only via `docker compose exec backend python manage.py reset-password <username>`. The Developer verifies identity and gives a temporary password securely; the user must change it at next login. No self-service reset, email, SMS, or App Admin reset. Logged-in users may change their own password after entering the current password. |
| D52 | Password defaults: minimum 8 characters; require uppercase, lowercase, and number; special character optional. Lock out after 5 failed attempts for 15 minutes; successful login resets the counter. Values are configurable through Developer-only environment/backend settings. |
| D53 | No MFA for the initial release; keep the auth design extensible for a later TOTP addition. |
| D54 | Unified settings: Developer-only security settings and secrets (password rules, lockout, JWT secret, DB credentials) use `.env`/backend configuration, never the Admin UI. App Admin operational settings are Bale configuration, backup schedule/retention, optional S3 credentials, and optional catalog visibility toggles. |
| D55 | Expected user base is small: about 1–3 Admins and 5–10 Staff. RBAC is extensible for a future Read-Only Viewer role. |
| D56 | Initial roles are Admin, Staff, and Guest. Guest is an unauthenticated public catalog reader with no session/token and no write access. Code and Supplier are never exposed to Guest. |
| D57 | User accounts are Developer-managed. CLI supports first-Admin creation, subsequent account creation/deactivation/role changes, and password reset; exact command syntax beyond `create-admin` and `reset-password` is finalized during implementation. |
| D58 | Backup schedule defaults to daily at 02:00 Asia/Tehran; Admin can change the time and timezone. Admin can also trigger a manual backup. |
| D59 | Each backup includes a gzipped PostgreSQL dump and the full product image directory, packaged as a timestamped `.tar.gz` archive and encrypted with AES-256 before local storage or offsite upload. File pattern: `backup_YYYY-MM-DD_HH-mm-ss.tar.gz.gpg`. |
| D60 | Backup encryption key is Developer-managed in server `.env` (`BACKUP_ENCRYPTION_KEY`), never committed or shown in the Admin UI; keep it separate from backup files. |
| D61 | Optional S3-compatible offsite storage (e.g. ArvanCloud/Parspack). Admin configures endpoint, bucket, access key, and secret key; if unconfigured, skip upload gracefully. Encrypt credentials at rest with Fernet and a separate Developer-managed `SETTINGS_ENCRYPTION_KEY`; decrypt only in memory and mask saved values in the UI. |
| D62 | Admin may view a paginated backup list (date/time, size, status), trigger a backup, download the encrypted archive, and configure schedule/retention/S3. Admin cannot manually delete or restore. Restore is Developer-only CLI and restores both database and images after decrypting and safely validating/extracting the archive. Take an encrypted pre-restore safety backup and run restore in maintenance mode or stop the API. |
| D63 | Default retention: 30 days, then automatically delete older local and S3 archives. Admin can change retention. Check destination free space before backup; below 10% free, fail safely and alert. Retry **3 attempts total** (initial + two retries 15 minutes apart). After final failure, alert Admin and wait until next schedule. |
| D64 | Bale also sends critical alerts for backup failure and critically low backup-destination disk space. Never notify on backup success. No backup file is sent through Bale. |
| D65 | Local encrypted backup success is recorded without waiting for S3; offsite upload runs asynchronously from a persisted queue. Local and S3 statuses are distinct. S3 retry policy is specified in D77. |
| D66 | Before Developer CLI restore, create a fresh encrypted safety backup of live DB and images. Restore in maintenance mode or stop the API to prevent concurrent access. Retention and naming are defined in D95. |
| D67 | Each price date defaults to today's Jalali date on create. When a price changes, only its own date defaults to today; user may override it for historical entry. Backend accepts Jalali strings and stores normalized Gregorian `YYYY-MM-DD`. |
| D68 | Product images: optional, exactly one per product; accept JPEG/JPG, PNG, WebP up to 5 MB. Pillow resizes/compresses to max 1080×1080 and outputs WebP (optimized JPEG if needed). Use a UUID filename, never the source filename; display a placeholder when absent. |
| D69 | Earlier Guest API proposal: name, image, retail/wholesale prices and dates, with no IDs. Superseded by D88. |
| D70 | Product history records actor, timestamp, field, old value, and new value. Admin sees full history; Staff sees authorized changes with Code/Supplier entries omitted entirely; Guest has no history. Keep indefinitely and show on product detail. |
| D71 | Excel export is `.xlsx`, RTL worksheet, Persian headers, Jalali dates as strings, and Toman prices with thousands separators. Admin gets all product fields; Staff export omits Code/Supplier. Export respects current search/filter results. |
| D72 | UI and Excel show prices with thousands separators; database stores integers and rejects negative prices. |
| D73 | Admin-only incomplete-products API endpoint returns records where Code or Supplier is NULL/empty; dedicated Admin page uses it. |
| D74 | Product-change Bale messages reuse the V2 template, excluding Code and Supplier. |
| D75 | If Bale is unconfigured, do not enqueue new messages. If queued messages exist and Bale is later unconfigured, mark them `ignored`. Product operations never depend on Bale. |
| D76 | Bale worker runs every 60 s and retries until count 5, then marks `failed`; Admin can view, retry, or delete failed rows. Delete `sent` rows after 7 days and `failed` rows after 30 days. |
| D77 | S3 upload has **3 attempts total**, 5 minutes apart. Local backup remains successful regardless; Admin can manually retry a failed upload. |
| D78 | After S3 retries are exhausted, show an Admin warning and send a Bale alert at most once per 7 days until recovery. Recovery notification behavior is defined in D96. |
| D79 | Outbox workers use priority 1 for critical alerts and 2 for normal product events; external Bale/S3 requests time out after 10 seconds. Use one APScheduler worker instance, mark rows `processing`, and reset rows stuck over 5 minutes to pending. |
| D80 | Bale delivery is **at-least-once** because Bale does not support idempotency keys; rare duplicates are accepted instead of dropping messages. Append a stable short outbox ID (e.g. `[شناسه: 1234]`) so duplicates are recognizable. |
| D81 | Failed Bale outbox rows are retained 30 days; sent rows 7 days. Admin can manually retry or delete failed rows. |
| D82 | APScheduler shutdown is graceful: allow active message processing to complete before terminating the app/worker. |
| D83 | Background workers emit structured action logs (job/message ID, operation, status, attempt, error) and never log secrets or sensitive payload fields. |
| D84 | Workers use a dedicated database session/connection pool. Transient DB connection failures are logged and retried on a later scheduler run without crashing FastAPI. |
| D85 | Authenticated mobile navigation: RTL bottom bar, right-to-left order Dashboard, Products, Admin-only Incomplete Products, Admin-only Settings. RTL top bar has title right/hamburger left; drawer slides from right with Profile, Change Password, Admin Bale Outbox/Backup, and Logout. Admin/Staff get a bottom-left add FAB. |
| D86 | Staff/Admin mobile list is image-free and minimal: name, all three prices, Admin-only Code badge, and a left-side View Details action; row itself is not clickable. Detail page includes image, name, all three prices and dates for both roles; only Code and Supplier are Admin-only. |
| D87 | Mobile add/edit uses a full-screen modal/slide-up page, sticky close/title header and Save action, vertical fields ≥48px, accessible Jalali picker, native camera/gallery image picker, inline validation, keyboard avoidance and safe-area handling. Both roles can view/edit all three prices and dates; only Admin sees Code and Supplier. |
| D88 | Public catalog is `/catalog`, no auth/token/navigation/admin links. Two-column image/name/retail/wholesale cards and sticky text search. `/api/public/products` returns exactly `id`, `name`, `image`, `retail_price`, `wholesale_price` (no dates or sensitive fields). Admin can download a high-resolution PNG/SVG QR code for `http://<server-ip>/catalog`. This supersedes the earlier D69 API shape. |
| D89 | Mobile accessibility targets WCAG 2.1 AA: semantic labels/ARIA, ≥4.5:1 text contrast, ≥44×44px targets, RTL focus order, modal focus trapping/restoration, visible focus, and reduced motion. |
| D90 | Use skeleton loading, pull-to-refresh on authenticated mobile product list, and a persistent Persian offline banner that clears/reconnects automatically. |
| D91 | Initial release is a fully responsive mobile web app without PWA manifest/service worker. Enable Add to Home Screen only after a domain with trusted SSL is configured; then cache static assets only, never authenticated API data. |
| D92 | Voice search hides mic when unsupported, handles permission denial with Persian toast, uses only browser speech-to-text, and never sends audio to backend. |
| D93 | Purchase Price and its Jalali date are available to Admin and Staff in API responses, forms, list/detail UI, search, Excel, and change history. Only Code and Supplier remain Admin-only. Purchase Price may be included in Bale messages; it is never public to Guest. |
| D94 | Defer PWA manifest/service worker and Add to Home Screen until a real domain with a trusted SSL certificate is configured. Build the responsive mobile web UI for initial deployment without PWA installation. |
| D95 | Before Developer restore, create an encrypted `pre-restore_YYYY-MM-DD_HH-mm-ss.tar.gz.gpg` backup. Exempt it from scheduled-backup pruning; its own 30-day timer begins at restore execution. Delete after 30 days only after successful restore and stable operation; retain for Developer review if unsuccessful or unstable. |
| D96 | If an S3 failure alert was sent, send exactly one Bale recovery notification on the next successful upload, using the approved Persian template in §8, then reset alert state so a future failure can alert immediately. Do not send recovery if no failure alert was sent. |
| D97 | Local development runs frontend, backend, and PostgreSQL in Docker Compose; Windows needs no native Python, Node, or PostgreSQL. Mount backend/frontend source for hot reload and use an anonymous `/app/node_modules` volume for frontend dependencies. |
| D98 | Publish PostgreSQL to Windows tools only in the development override, bound to localhost (`127.0.0.1:5432`). Production PostgreSQL has no published host port and is reachable only inside the Compose network. |
| D99 | P1 UI is a responsive Persian RTL shell: `dir="rtl"`, Vazirmatn globally, right-side desktop sidebar/top header, mobile top header/bottom navigation, Dashboard with dummy Tailwind cards, and React Router links to Persian under-construction placeholders. No auth, API, real data, forms, or product tables. Includes the light/dark toggle from D101. |
| D100 | Owner-approved design tokens supersede the V2 palette: amber `#F59E0B`, charcoal `#1F2937`, deep charcoal `#18202C`, light surface `#F9FAFB`, cream header `#FEF3C7`, success `#059669`, and dark-mode text `#D1D5DB`. Amber buttons use dark `#1F2937` text/icons. See §6.1 contrast guardrails. |
| D101 | Tailwind uses `darkMode: 'class'` with `.dark` on `<html>`. Without a saved preference, desktop starts light and phones/tablets start dark. The Sun/Moon header toggle works on all sizes, persists per browser/device in `localStorage`, and always overrides the viewport default. |
| D102 | Layout breakpoint is Tailwind `lg` (`1024px`): below it, hide the sidebar and use top header plus bottom navigation; at or above it, show the right-side sidebar and hide bottom navigation. |
| D103 | The owner installs Docker Desktop with the WSL 2 backend. Local development stays 100% Docker Compose (reaffirms D97). Setup flow: install Docker Desktop, clone the repo, copy `.env.example` to `.env`, run `docker compose up -d --build`, then run Alembic migrations inside the backend container ([§4.3](#43-developer-local-machine-setup-windows)). Native pnpm/uv are not needed to run the stack; the editor-tooling choice is open. |
| D104 | P1 CI (GitHub Actions) runs on PRs and pushes to `main`. Backend: `ruff check`, `ruff format --check`, `mypy`, `pytest` (`/api/health`). Frontend: `pnpm lint`, `pnpm format:check`, `tsc --noEmit`, `pnpm build`. uv and pnpm caching; target under 2 minutes. Docker image builds and Playwright E2E are deferred to later phases. |
| D105 | Git workflow: never push directly to `main`, including the scaffold and README updates. Use one branch per phase or change (`feat/p1-scaffold`, `feat/p2-auth`, `fix/catalog-bug`), push it, open a PR to `main`, let CI run, **Squash and merge** only when all checks pass, then delete the branch ([§4.4](#44-git-delivery-workflow)). |
| D106 | The P1 backend includes `/api/health`, covered by pytest, and an Alembic setup whose baseline migration runs inside the backend container with no business tables. D109 defines the health endpoint's behaviour. |
| D107 | **VS Code Dev Containers** provide editor tooling, so no pnpm, uv, or project dependencies are installed natively on Windows. `.devcontainer/backend/devcontainer.json` and `.devcontainer/frontend/devcontainer.json` attach VS Code to the running Compose services; one `devcontainer.json` cannot attach to two services. Pylance, mypy, Ruff, ESLint, Prettier, and TypeScript run inside the containers. Workspace settings: `editor.formatOnSave`, Ruff as the Python formatter, Prettier as the TS/React formatter, and on-save `source.fixAll.eslint` plus `source.organizeImports` for Python (Ruff) and TS. |
| D108 | The repository stays on the Windows drive at `C:\Project\new-store-inventory`, not in the WSL filesystem, so VS Code and agents avoid `\\wsl$` paths. Hot reload uses polling: Vite `server.watch.usePolling: true` (interval 1000 ms) and Uvicorn `WATCHFILES_FORCE_POLLING=true` in the dev override. This accepts slightly higher CPU use. |
| D109 | A single unauthenticated `GET /api/health` performs both liveness and readiness. It runs `SELECT 1` through the SQLAlchemy async engine. Success returns `200 {"status":"ok","version":"1.0.0","database":"connected"}`; a database failure returns `503 {"status":"error","version":"1.0.0","database":"disconnected"}`. Used by `deploy.sh`, load balancers, and Compose healthchecks. |
| D110 | Vitest is set up in P1 for consistency with D36/D45: `vitest`, `@testing-library/react`, `jsdom`, Vitest config in `vite.config.ts`, and a basic `App.test.tsx` that renders the shell and finds «داشبورد». Frontend CI adds `pnpm test` (refines D104). |
| D111 | The owner installed and authenticated the GitHub CLI. Agents deliver every change with `gh pr create`, `gh pr checks --watch`, and `gh pr merge --squash --delete-branch`, merging only when every check passes ([§4.4](#44-git-delivery-workflow)). The golden rule is also recorded in `AGENTS.md`. |
| D112 | P1 delivery order: commit P1 locally on `feat/p1-scaffold` before the owner restarts Windows, with no push, `gh`, or Docker before the restart. After the owner confirms the restart:<br>1. `git push -u origin feat/p1-scaffold`;<br>2. `gh pr create`;<br>3. apply the repository settings from [§13](#13-pending-tasks) with `gh repo edit`: squash-only merging, automatic head-branch deletion, description, and topics;<br>4. verify the Docker build locally with `docker compose up -d --build`.<br>Merge only when CI passes **and** the containers run locally. |
| D113 | The owner authorized pushing P1 commit `a7bb1c0` on `feat/p1-scaffold` before Docker verification; the branch and progress update have been pushed. Next create the PR, apply the approved repository settings, verify Docker locally, and wait for CI. Merge only if both Docker and CI pass. This updates D112's pause-on-restart gate for the current delivery; do not infer permission for unrelated external actions. |
| D114 | P1 delivery record (2026-11-29). The owner approved opening PR #1 and applying the repository settings; both are done. The description is the README's opening sentence, since no wording was recorded earlier. CI failed once because `astral-sh/setup-uv` publishes no `v10` tag; the action is pinned to `@v10.4.0`. Pin third-party actions to a tag that exists and verify it before pushing. Docker verification passed for development and production from a clone at `F:\Projects\store-inventory-web` (still a Windows drive, as D108 requires). Dev Containers attach is left for the owner to confirm before the merge. |
| D115 | P1 is complete (2026-11-29). The owner confirmed that both Dev Containers attach in VS Code and approved the merge. PR #1 was squash-merged into `main` as `7faa875` with both CI checks passing on the final commit, and `feat/p1-scaffold` was deleted. P2 starts on `feat/p2-auth` with a question batch; no P2 code is written before the answers are recorded. |
| D116 | An account may be logged in on **up to 3 devices** at once. Each device has its own refresh session; when a fourth device logs in, the oldest session is revoked. |
| D117 | When a user changes their own password, the device used for the change stays logged in and every other session of that account is revoked immediately. |
| D118 | Each account has a **display name** (typically Persian, e.g. «علی رضایی») in addition to its login username. The Developer CLI asks for it at account creation. Change history and the app header show the display name. |
| D119 | Login usernames may use **Persian or Latin** letters. D120 defines how look-alike spellings are matched. |
| D120 | Usernames are compared in a normalized form, so look-alike spellings are the same account: Arabic ي and ك equal Persian ی and ک, Persian/Arabic and Latin digits are equal, Latin letters are case-insensitive, and spaces and the zero-width non-joiner are ignored. The normalized form is unique in the database; the username as typed at creation is kept for display. |
| D121 | A Developer CLI password reset, deactivation, or role change takes effect **immediately**: all of that account's sessions are revoked and its next request is refused. The server checks the account's state on every authenticated request instead of trusting the access token until it expires. |
| D122 | The 7-day refresh session **renews on use** (sliding): each refresh extends it by 7 days, so only 7 days of inactivity logs a device out. There is no absolute cap (refines D49). |
| D123 | The lockout in D52 applies to the **whole account**: 5 wrong passwords lock it for 15 minutes from every device and address. The Developer can unlock an account from the CLI. |
| D124 | CSRF protection (selects the mechanism left open in D49): auth cookies are `SameSite=Strict`, the server checks the `Origin` of every state-changing request, and such requests must carry a custom header that only the app's own frontend sends. No CSRF token is issued. |
| D125 | An account created from the Developer CLI must change its password at first login, the same rule as after a reset (D51). This includes the first Admin. |
| D126 | A Staff request that includes Code or Supplier is **rejected** as a whole and nothing is saved; the fields are not silently dropped. This resolves the "ignored or rejected" wording in §3.1 and §7. |
| D127 | Login errors: a wrong username or password always shows the same generic message. A locked account (D123) shows that it is locked and how many minutes remain. |
| D128 | Developer CLI account commands for P2 (finalizes D57), all run as `docker compose exec backend python manage.py <command>`: `create-admin <username>`, `create-user <username> --role staff\|admin`, `list-users`, `set-role <username> staff\|admin`, `set-display-name <username>`, `deactivate <username>`, `activate <username>`, `reset-password <username>`, `unlock <username>`, and `delete-user <username>`. `delete-user` exists to fix mistakes such as a typo in a new username; it **refuses** to delete an account that has any change history, so audit records never lose their author. Accounts with history are deactivated instead. |
| D129 | Security events (logins, failed logins, lockouts, password changes, and CLI account actions) are stored in a database table. Only the Developer reads them, through a CLI command. There is no security log in the Admin UI, consistent with D54. |
| D130 | The site's main address (`/`) shows the **login page** to anyone who is not logged in. The public catalog is reached only through `/catalog` or its QR code (D88). |
| D131 | No device-management UI in the initial release. The Profile page does not list logged-in devices; the 3-device limit (D116) and sign-out on password change (D117) cover it. |
| D132 | Pages a role cannot use: their navigation links are hidden, and opening such an address directly shows a short Persian no-access page («شما به این بخش دسترسی ندارید») with a button back to the dashboard. The server refuses the data with `403 Forbidden` regardless of what the frontend shows. |
| D133 | After login, a user who was sent to the login page from a specific page returns to that page; otherwise they land on the dashboard. An expired 15-minute access token is renewed silently from the refresh session and does not interrupt the user; the login page appears only when the refresh session has expired or been revoked. |
| D134 | Only the Developer changes a display name, with `set-display-name` (D128). The Profile page is read-only apart from the password change, so names in change history cannot be altered by their owners. |
| D135 | P2 is delivered as **two pull requests**. First the backend on `feat/p2-auth`: accounts, login/refresh/logout API, CLI, security events, the RBAC and field-visibility policy module, and tests. After it merges, the frontend on `feat/p2-auth-frontend`: login, forced and voluntary password change, Profile, no-access page, and route guards. |
| D136 | P2 backend implementation choices (2026-11-29). **Libraries:** `argon2-cffi` (Argon2id) and `PyJWT` (HS256). **Sessions:** the access JWT carries only the user id and the device-session id; every authenticated request re-reads the session row and the account, which is what makes D121 immediate. Revoking a session deletes its row. The refresh token is an opaque random value stored only as a SHA-256 hash; it is **not rotated** on refresh, so two browser tabs refreshing at once cannot sign each other out. **Cookies:** `access_token` on path `/api`, `refresh_token` on path `/api/auth`, both `HttpOnly`, `Secure`, `SameSite=Lax`. **CSRF (D124):** a state-changing request must have an `Origin` whose host equals the `Host` header and must send `X-Requested-With: XMLHttpRequest`, so every proxy in front of the API must pass the browser's `Host` through unchanged (nginx uses `$http_host`; the Vite dev proxy sets `changeOrigin: false`). **Policy:** `app/core/policy.py` is the only place that maps roles to actions and hidden fields; endpoints use `Depends(require(Action.X))`. **`delete-user` guard (D128):** enforced by the database; any table that references an account as an actor (for example `ProductHistory` in P3) must use a restricting foreign key, never `CASCADE` or `SET NULL`. **Tests:** the auth tests run against a real PostgreSQL in a separate `<POSTGRES_DB>_test` database; CI starts a PostgreSQL service for them. |
| D137 | P2 frontend implementation choices (2026-11-30). **HTTP client:** one Axios instance in `src/api.ts` with base URL `/api` and the `X-Requested-With` header on every request. When a request returns `not_authenticated`, it calls `/api/auth/refresh` once (shared by requests that fail together) and repeats the request; only a failed refresh sends the user to the login page (D133). **Auth state:** a React context (`AuthProvider`, `useAuth`) loaded from `/api/auth/me` at startup. TanStack Query (D33) is not added yet; it arrives with the first data pages in P3. **Access rules:** each entry in `src/navigation.ts` names the policy action it needs, and the frontend compares it with the `permissions` list the API returns for the account, so role rules are defined once, in the backend policy module. Hiding links and the no-access page are for usability; the API's `403` is the enforcement (D132). **Messages:** the frontend maps API error codes to Persian text. **Screens:** `/login` and the forced password change render without the app shell; a forced change offers only the form and logout. After an explicit logout, the next login opens the dashboard instead of the previous user's page. |
| D138 | P2 is complete (2026-11-30). The owner approved both merges: PR #2 (backend) as `6da3257` and PR #3 (frontend) as `b74cfed`, each with both CI checks passing; both branches were deleted. The owner created the first Admin account with `create-admin`. P3 starts on `feat/p3-products` with a question batch; no P3 code is written before the answers are recorded. |
| D139 | Deleting a product is a **soft delete**: the product gets a `deleted_at` timestamp and disappears at once from lists, detail, the public catalog, search, exports, and the incomplete-products list, while its record, image file, and change history are kept. The backend applies this through one shared filter so no standard query can return a deleted product unless it asks explicitly. Restoring a mistaken delete is a Developer action (CLI), not an app feature. |
| D140 | Only the **retail price is required**. Purchase and wholesale prices may be left empty (stored as NULL, with a NULL date) and are shown as «—» until entered, including in the public catalog and Excel. A price's date is set when that price is first entered. This refines the "three non-negative integer prices" wording in §3.1 and the data model. |
| D141 | Two products **may share a name**. When a new or renamed product matches the name of another live product (compared with Persian/Arabic look-alikes, digits, case, and spacing normalized), the form shows a warning and the user may save anyway. There is no database uniqueness constraint on the name. |
| D142 | The product list is ordered by **most recently changed first** by default. |
| D143 | Concurrent edits: a save carries the version of the product the user opened. If the product changed in the meantime, the save is refused with a conflict message and the user must reload before saving again; nobody's change is overwritten silently. |
| D144 | The product list loads 50 products at a time, with a «نمایش بیشتر» button that loads the next 50. Same behaviour on phone and desktop. |
| D145 | A price date must be **today or earlier**; future dates are rejected by the server and the form. |
| D146 | P3 is delivered as **two pull requests**, like P2. First the backend on `feat/p3-products`: product API, images, change history, soft delete with the Developer restore command, and tests. After it merges, the frontend on `feat/p3-products-frontend`: list, detail, and the add/edit form. |
| D147 | P3 backend implementation choices (2026-11-30). **Libraries:** `Pillow` (images) and `jdatetime` (Jalali conversion). **Soft-delete filter (D139):** a session-level hook in `app/models.py` adds `deleted_at IS NULL` to every ORM SELECT that touches `Product`, including joins and counts; a query sees deleted products only with `.execution_options(include_deleted=True)`, which only the CLI uses. Always load products with `select(Product)`, not `session.get`. **Dates:** the API takes and returns Jalali strings (`1405/09/09`; Persian or Latin digits and `/` or `-` accepted on input) and stores Gregorian dates. "Today" is computed at a fixed +03:30 offset. **Editing:** `PATCH` applies only the fields that are sent and must carry `version`; a stale version returns `version_conflict` (D143). An image change does not bump `version`, so it never blocks an open edit form. **Duplicate names (D141):** create or rename returns `duplicate_name` unless the request sets `confirm_duplicate_name`. **List:** `GET /api/products?cursor=…&limit=…` returns `items` and `next_cursor`; paging is by `(updated_at, id)`, so loading more never repeats a product. **Images (D68):** the upload is the raw request body (`PUT /api/products/{id}/image`), at most 5 MB (nginx allows 6 MB to the API), re-encoded to WebP at most 1080×1080, which also strips EXIF data. Files are served publicly by the API at `/api/media/<32-hex>.webp` with a one-year immutable cache, since the guest catalog shows them. Replacing or removing an image deletes the old file; deleting a product keeps its file. **History:** one `created` row per new product and one row per changed field after that; entries for fields a role cannot see are filtered in the query. The newest 200 entries are returned. **Restore (D139):** `manage.py deleted-products` and `restore-product <id>`. |
| D148 | The P3 backend is merged (2026-11-30). The owner approved the merge; PR #4 was squash-merged into `main` as `7854019` with both CI checks passing, and `feat/p3-products` was deleted. The P3 frontend is built on `feat/p3-products-frontend`. |
| D149 | P3 frontend implementation choices (2026-11-30). **Data:** TanStack Query (D33) loads the list (`useInfiniteQuery` on the API cursor), a product, and its history. All cached data is cleared on login, logout, and session loss, so the next person on a browser never sees the previous account's data. **Field visibility:** `/api/auth/login`, `/refresh`, and `/me` now return `hidden_fields`; the form and detail page use it (`sees('code')`), so the rule still lives only in the backend policy module. **Form:** add and edit are full-screen pages without the navigation shell (D87). An edit sends only the changed fields plus `version`. A changed price shows today's date until the user picks one, and only a picked date is sent. The form keeps the copy of the product it opened with, and waits for a fresh copy before opening, so a background refresh cannot hide a conflict (D143). The image is sent after the fields are saved; if only the image fails, the product page says so. **Date picker (D34):** `react-multi-date-picker` in its mobile overlay layout, pick-only (no typing), future days disabled. Two production-only requirements: (1) its packages are CommonJS and the production bundler wraps their default exports, so `src/jalali.ts` unwraps them; (2) it injects its stylesheets with `<style>` tags, so the nginx CSP allows exactly those by `sha256` hash instead of `'unsafe-inline'`. `src/csp.test.ts` fails with the new values if the library changes. **Always verify date-picker changes on the production build**, since the dev server and tests do not reproduce either issue. **Delete:** an inline confirmation step, not a browser dialog. **Labels:** «قیمت خرید», «قیمت خرده‌فروشی», «قیمت عمده‌فروشی»; the owner may change the wording. **Deferred to P9:** pull-to-refresh and the offline banner (D90). |
| D150 | P3 is complete (2026-11-30). The owner approved both merges: PR #4 (backend) as `7854019` and PR #5 (frontend) as `b79db7d`, each with both CI checks passing; both branches were deleted. After a product is deleted, its page no longer re-requests it. One unreferenced test image may remain in the development `media` volume. P4 starts on `feat/p4-search` with a question batch; no P4 code is written before the answers are recorded. |
| D151 | A search word matches **anywhere inside** a product name, compared in the normalized form (D120-style folding), so «شیر» finds «شیر کم چرب» and «شیرینی», and «کم‌چرب» matches whether or not it is written with a space or half-space. Every word of the query must match (D21). |
| D152 | A number in the query matches a price only when it **equals** that price exactly («52000» finds a 52,000 price; «52» does not). It also matches the number inside a product name. For Admin it also matches a Code that equals it. Staff and Guest searches never match Code or Supplier (D18). |
| D153 | The product list **searches while typing**: results update a short moment after the user stops typing, with no button to press. |
| D154 | Voice search fills the search box with the recognised words and **runs the search at once**; the user can correct the text afterwards. |
| D155 | P4 is delivered as **one pull request** on `feat/p4-search`, with backend and frontend together. |
| D156 | P4 implementation choices (2026-12-01). **API:** search is the `q` option of the existing list, `GET /api/products?q=…` (at most 100 characters, the first 10 words), so paging and the role rules are shared with the list. No new endpoint, library, or migration. **Matching (D151, D152):** the query is folded like product names (D120) and split into words; each word must be found in the name with spaces ignored, or (Admin only) in the Supplier, or equal a visible price or (Admin only) the Code. Thousands separators in a typed number are ignored. The fields a role cannot see are left out of the query itself (`hidden_fields`), so a Staff search cannot be used to test for a Code or Supplier value. Search text is matched literally; `%` and `_` are not wildcards. **Speed:** the search is a plain scan with no index, which is enough for one store's catalog; add a `pg_trgm` index if the catalog reaches tens of thousands of products. **Search box (D153):** it searches 300 ms after typing stops and keeps the previous results on screen while loading. The search is kept in the page address (`/products?q=…`), so going back from a product page returns to the same results; the «کالاها» link clears it. **Voice (D154, D92):** `src/components/VoiceButton.tsx` uses the browser's speech recognition with `fa-IR`; the button is not shown where the browser has none. Recognised text fills the box and searches without the typing delay. A refused microphone shows the D92 message; another failure shows «⚠️ جستجوی صوتی انجام نشد. لطفاً از جستجوی متنی استفاده کنید.»; silence shows nothing. No audio reaches this app's server. **Unstorable text:** PostgreSQL text cannot hold a NUL character; `app/main.py` turns that database error into `422 invalid_text` for every endpoint, which also fixes product names and login usernames from P2 and P3. **Not done here:** the guest catalog search belongs to the catalog's own phase. |
| D157 | P4 is complete (2026-12-01). The owner approved the merge; PR #6 was squash-merged into `main` as `5453dfe` with both CI checks passing, and `feat/p4-search` was deleted. Before the merge, a code review of the pull request (the `code-review-and-quality` skill from `addyosmani/agent-skills`) found three faults, which were fixed with tests (see D156 and §12). Back-button fix is unverified in a real browser; it is only covered by automated tests. The owner has not tested it (an earlier wording of this entry wrongly said so). Also untested: recognising real speech (needs a microphone and HTTPS, P10). P5 starts on `feat/p5-admin` with a question batch; no P5 code is written before the answers are recorded. |
| D158 | **No settings panel in P5.** Each Admin setting (D54) is built in the phase of the feature that uses it, so nothing is built before it can be used: Bale settings in P7, backup schedule, retention, and S3 settings in P8, and catalog visibility with the catalog (D159). This changes only the timing of D54, not its content. |
| D159 | The **guest catalog** (D88) was not assigned to any phase. It is built in P5 as a **second pull request**: the public `/catalog` page, `/api/public/products`, the Admin switch that shows or hides the catalog, and the QR code download. |
| D160 | On the Incomplete Products page, each row **opens the existing product edit form**. After saving, the Admin returns to the incomplete list. There is no second form on the list itself. |
| D161 | The number of incomplete products is shown **on the Incomplete Products page only**. The navigation shows no count badge. |
| D162 | The Admin's «تنظیمات» navigation item is **hidden until P7** adds the first real setting, so the app has no empty page (follows D158). This changes the bottom navigation of D85 until then: Dashboard, Products, and the Admin-only Incomplete Products. |
| D163 | The guest catalog is **hidden when the app is first installed**. Nobody without a login sees product prices until the Admin switches the catalog on. |
| D164 | While the catalog is switched off, `/catalog` shows a **short Persian message** that the catalog is not available. It shows no login form and no link into the app, and the public API returns no products. |
| D165 | The guest catalog lists products **alphabetically by name**. |
| D166 | P5 first pull request, implementation choices (2026-12-01). The owner approved the plan: 50 per page, recently changed first, and each row shows what is missing. **API (D73):** `GET /api/products/incomplete`, allowed only by the `product:incomplete` action (Admin). A product is incomplete when its Code is empty, or its Supplier is empty or only spaces. The response has the same shape and paging as the product list, plus `total`, the count of all incomplete products (D161). Deleted products are left out by the shared filter (D139). The route is declared before `/api/products/{id}`. **Page:** `/incomplete-products` shows the count, and per product the badges «بدون کد» and «بدون تأمین‌کننده» and a «تکمیل» link to the existing edit form (D160). The link marks the visit in the browser's history state; the form then returns to this list after saving and from its close button. If only the image upload failed, the form goes to the product page instead, where that is reported. **Settings (D162):** the «تنظیمات» item and its placeholder page are removed from `src/navigation.ts`; `/settings` shows the not-found page until P7 adds it back. No migration and no new library. |
| D167 | The first P5 pull request is merged (2026-12-01). The owner approved the merge; PR #7 was squash-merged into `main` as `6ba14de` with both CI checks passing, and `feat/p5-admin` was deleted. It was checked in a real browser as an Admin only; the Staff view is covered by automated tests only. The guest catalog starts on `feat/p5-catalog` with its open questions; no catalog code is written before the answers are recorded. |
| D168 | The **«تنظیمات» page returns now**, with one section, «کاتالوگ مشتریان»: the catalog on/off switch, the catalog link, and the QR code download. P7 and P8 add their sections to the same page. This **replaces D162**: the catalog switch is the first real setting, so the item is no longer hidden until P7, and the bottom navigation is again as in D85. |
| D169 | The QR code contains an **address the Developer sets** in the server's `.env` file, plus `/catalog`. The owner's reason: the address in the Admin's browser can be wrong for customers (for example `localhost`), while a configured address is the same from every device. It is set to the server's local network address for now and to the real address in P10. This refines D88, which named `http://<server-ip>/catalog`. |
| D170 | **One switch** shows or hides the whole guest catalog. Single products cannot be hidden; every product that is not deleted appears in the catalog. This settles the "toggles" wording of D54. |
| D171 | In the guest catalog, a product with **no wholesale price shows its retail price only**; no empty placeholder is shown to customers. |
| D172 | P5 second pull request, implementation choices (2026-12-01). The owner approved these defaults: a note instead of a QR code when no address is set, PNG and SVG downloads, 50 products per page with a placeholder picture, the staff search rules, and a migration for the switch. **Address (D169):** the backend reads `PUBLIC_APP_URL` from `.env` and hands `<address>/catalog` to the Settings page, so changing it needs a backend restart and no rebuild; the owner agreed to this instead of a `VITE_` variable. The value must be an `http` or `https` address; a wrong one stops the backend at start with a clear error. **Settings storage (D54):** table `app_settings` (`key`, `value`), read and written through `app/core/app_settings.py`; a missing row means the default, so a fresh install has the catalog off (D163) with no seed data. **Settings API:** `GET` and `PATCH /api/settings`, allowed only by `settings:manage` (Admin). Switching the catalog on or off writes `catalog_enabled` or `catalog_disabled` to the security log (D129), because it opens prices to the public. **Public API (D88):** `GET /api/public/products?q=…&cursor=…&limit=…` needs no login. It returns exactly `id`, `name`, `image`, `retail_price`, `wholesale_price` through an allow-list on top of the Guest role's hidden fields, searches with the Guest role (name and the two public prices only), and answers `404 catalog_unavailable` while the switch is off (D164). **Order (D165):** by name with PostgreSQL's Persian collation `fa-x-icu`, because the database's default order puts «پ», «چ», «ژ», and «گ» after «ی»; paging is by `(name, id)`. **Catalog page:** `/catalog` is rendered outside the signed-in app (`src/Root.tsx`), so a visitor's browser makes no session request, and the page has no link into the app. Search runs 300 ms after typing stops; there is no voice search (D22). **QR code:** drawn in the browser by `uqr`, with a four-module white margin; the PNG is about 1024 pixels wide and the SVG scales to any print size. **Not done here:** rate limiting of the public API (P10) and a separate script bundle for the catalog (P9). |
| D173 | P5 is complete (2026-12-01). The owner approved both merges: PR #7 as `6ba14de` and PR #8 as `d455969`, each with both CI checks passing; both branches were deleted. The owner confirmed two choices from D172: the security-log line for the catalog switch stays, and the public API's rate limit (P10) and the catalog's own script bundle (P9) are deferred. Still unverified: scanning the QR code with a phone, the production build of the catalog behind nginx, and the Staff view of the Settings and Incomplete Products pages in a real browser. |
| D174 | Development over the local network (2026-12-01). The owner asked for the dev site to be reachable from a phone on the same Wi-Fi, to scan the QR code. The Vite dev server already listened on every address; the limit was the Compose port, published to `127.0.0.1` only. `DEV_FRONTEND_BIND` in `.env` now chooses that address: unset keeps `127.0.0.1`, and `0.0.0.0` opens port 5173 to the local network. The API and database ports stay on `127.0.0.1`. The project has one `.env`, in the repository root (D103); there is no `backend/.env`, and the backend would not read one. From another device the catalog works as is, but logging in also needs `COOKIE_SECURE=false`, because browsers keep `Secure` cookies only over HTTPS or on `localhost`. |
| D175 | Q&A batch 22 (P6, Excel export) answered and recorded (2026-12-03). **Trigger:** an export button on both the Products list page and the Incomplete Products page, exporting the current search/filter results. **Scope:** the export covers every matching product across all pages, not only the 50 rows loaded in the browser — the backend re-runs the query without a page limit. **Columns and headers**, in this order: `id`→«شناسه», `name`→«نام», `code`→«کد», `supplier`→«تأمین‌کننده», `purchase_price`→«قیمت خرید», `purchase_price_date`→«تاریخ خرید», `retail_price`→«قیمت فروش (خرد)», `retail_price_date`→«تاریخ فروش (خرد)», `wholesale_price`→«قیمت فروش (عمده)», `wholesale_price_date`→«تاریخ فروش (عمده)». Staff export omits the `code` and `supplier` columns entirely (D126); Guest has no export endpoint (unchanged from §3.1 item 4). **File name:** `products-YYYY-MM-DD.xlsx` using today's Jalali date, Latin digits, chosen over a Persian name to avoid browser/OS filename issues. **Library:** `openpyxl` (new backend dependency; handles RTL worksheets and Persian text with no extra infrastructure). |
| D176 | QR code scanned successfully with a phone (2026-12-03), closing the last open item from D172/D173. Two environment issues surfaced and were fixed along the way, worth recording for future setups on this machine: (1) `ipconfig` lists more than one adapter with an IPv4 address; the WSL virtual adapter (`vEthernet (WSL)`, typically `172.18.x.x`) is not reachable from another device, only the real Ethernet/Wi-Fi adapter's address is — check `ipconfig` for the adapter actually connected to the LAN, not just the first IPv4 line. `PUBLIC_APP_URL` was corrected from the WSL address to the real LAN address and the backend restarted. (2) `DEV_FRONTEND_BIND=0.0.0.0` (D174) opens the port on the container/Vite side, but Windows Firewall still blocked it; an inbound rule for TCP 5173 on the Private profile was required (`New-NetFirewallRule -DisplayName 'Store Inventory Dev (5173)' -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private`, run elevated). Also recorded: on a fresh container, `alembic upgrade head` must be run once before any accounts exist, and the first Admin account is then created with `docker compose exec backend python manage.py create-admin <username>` (§7, D50) — neither step is automatic. |
| D177 | P6 is complete (2026-12-03). The owner downloaded the Excel file from the Admin dashboard and opened it in a real spreadsheet app: Persian headers, right-to-left layout, Jalali dates, and Toman thousands separators all render correctly. The owner approved the merge; PR #10 was squash-merged into `main` as `9bfbe32` with both CI checks passing, and `feat/p6-export` was deleted. Still unverified: the Staff export (omitted Code/Supplier columns) in a real browser session. This machine's git identity (`MohammadGh-front <hemmat3576@gmail.com>`, matching every existing commit) is confirmed for all future commits here. |
| D178 | Q&A batch 23 (P7, Bale notifications) answered and recorded (2026-12-03). **Message templates:** the owner's exact Persian text for product add/edit/delete (emoji-led lines: user, product name, price or change description, Jalali timestamp), reused as given rather than the reference project's V2 template. **Bale API:** `POST https://tapi.bale.ai/bot<TOKEN>/sendMessage` with JSON `{"chat_id", "text"}`, called with `httpx`; this is Telegram-Bot-API-compatible and needs no separate client library. **Testing:** the actual HTTP call is mocked/stubbed in automated tests; no real token is hardcoded anywhere, and the owner will configure a real bot and test delivery manually after merge. **Settings UI:** a new «پیام‌رسان بله» section on the existing `/settings` page (bot token, chat ID, enable toggle), per D158; the outbox viewer stays its own page at `/bale-outbox` (already reserved in the navigation), reachable from the drawer and from a link in the new section. **Scheduler:** APScheduler always starts with the backend (not only when Bale is configured), so it is ready for P8's backup jobs too; the 60-second outbox job itself returns at once, doing nothing, whenever the bot token or chat ID is missing. |
| D179 | P7 implementation choices (2026-12-03), built on `feat/p7-bale`. **Storage:** the bot token and chat ID are plain `app_settings` rows, the same mechanism as `catalog_enabled` (D158) — the owner's description of the new section named no masking or encryption, unlike the Fernet-encrypted S3 credentials the plan calls for in P8, so this is intentionally simpler than those. **Settings API:** `PATCH /api/settings` now takes every field as optional, so the catalog section and the Bale section each save independently without resending the other's fields; an empty body is a no-op 200 instead of the previous 422 (no caller relied on that failing). **Outbox table:** `bale_outbox` (UUID, JSONB `{"text"}`, priority, status, retry_count, timestamps), matching README §9's shape; the short id appended to a sent message (`[شناسه: …]`) is the first 8 hex characters of the row's UUID, not a separate sequence, since the spec's `1234` was an example and one id column is simpler. **Worker concurrency:** a session-level `pg_try_advisory_lock`/`pg_advisory_unlock` pair around the whole tick (not the transaction-scoped lock the README wording suggests), because the tick needs several commits — marking a row `processing` must be durable before the HTTP call, for crash safety. **What counts as "edit" for a notification:** every product mutation that already writes a `ProductHistory` row also enqueues a Bale message, including an image-only change (labelled «تصویر» with no before/after shown); an edit that only changes Code or Supplier enqueues nothing, because the message would otherwise be empty once those two fields are dropped (item 4) — even for an Admin's own edit. **Outbox viewer:** `GET /api/bale-outbox` lists every status (not only pending/failed as the README wording says), since `sent` and `ignored` rows are pruned by their own retention timers anyway and seeing them is only useful; retry and delete are refused with 409 on anything but a `failed` row. **Not done:** no security-log entry for a Bale settings change (unlike the catalog switch, D452), since nothing in the Q&A batch asked for one and it is not a public-facing exposure. 77 backend tests pass (20 new) and 76 frontend tests pass (9 new); lint, format, type check, and build pass on both sides. Not yet checked: real delivery to an actual Bale bot, and the new Settings section and outbox page in a real browser. |
| D180 | The owner required the D179 plain-text token storage to be encrypted before merge (2026-12-03), since a Bale bot token is a secret exactly like the S3 credentials README §8 already calls for encrypting. **Fixed on `feat/p7-bale`:** a new `SETTINGS_ENCRYPTION_KEY` (`.env`, at least 32 characters, same rule as `JWT_SECRET`) and `app/core/crypto.py` (Fernet, with a key derived from `SETTINGS_ENCRYPTION_KEY` via SHA-256 so any sufficiently long string works, matching how `JWT_SECRET` needs no particular format either). The bot token is encrypted before it reaches `app_settings` and decrypted only in memory, right before the worker calls the Bale API; a wrong key or a hand-edited row decrypts to `""` instead of crashing. `GET /api/settings` now returns `bale_bot_token` as `"********"` whenever a token is saved, never the real value; `PATCH` treats that exact placeholder as "leave it unchanged" and keeps the existing (encrypted) token, so the Admin never has to retype it just to change the chat ID. The frontend's token field is `type="password"` and is pre-filled with the masked placeholder on load. `docker-compose.yml` passes `SETTINGS_ENCRYPTION_KEY` through to the backend the same way it already does `JWT_SECRET`; this was missed in the first pass and caught by testing the container, not by review. Decisions 2–4 of D179 (the short id, image-edit notifications, and listing every outbox status) are unchanged — the owner approved them as built. 84 backend tests pass (4 new, covering the encrypt/decrypt round trip, a wrong key, a tampered value, encryption at rest, the masked placeholder keeping the old token, and clearing the token with an empty string) and 77 frontend tests pass (1 new). Still not yet checked: real delivery to an actual Bale bot, and the new Settings section and outbox page in a real browser. |
| D181 | P7 is complete (2026-12-03). The owner approved the merge, including the D180 encryption fix; PR #12 was squash-merged into `main` as `4df44b7` with both CI checks passing, and `feat/p7-bale` was deleted. Still unverified: real delivery to an actual Bale bot (the owner will configure a token and chat ID in the Settings page and test it), and the new Settings section and `/bale-outbox` page in a real browser. |
| D182 | P8 preparation authorized (2026-12-05). The owner requested correcting the next-step instruction from P7 to P8, keeping the outstanding checks explicitly documented under **Pending Manual Tests** in §13, and starting the P8 requirements questions. Batch 24 is open in §14; its proposed choices are awaiting answers. This authorizes documentation and requirements work, not P8 implementation. |
| D183 | P8 batch 24, encryption (2026-12-05): use GnuPG symmetric AES-256 encryption and the planned `.tar.gz.gpg` archive format, with the Developer-managed `BACKUP_ENCRYPTION_KEY`. |
| D184 | P8 batch 24, consistency (2026-12-05): temporarily pause product edits and image changes during backup creation while keeping browsing available. Attempted changes receive a clear Persian retry message. |
| D185 | P8 batch 24, overlapping requests (2026-12-05): only one backup runs at a time. If another manual or scheduled request arrives while it is running, show that backup's progress instead of starting another archive. |
| D186 | P8 batch 24, retry policy (2026-12-05): scheduled backups retain three attempts total, 15 minutes apart. Admin-triggered manual backups make exactly one attempt with no automatic retry; report failure immediately so the Admin can fix the cause and trigger another attempt immediately. The owner's reason is to avoid making an actively waiting Admin wait 15 minutes. This refines D63's retry wording; the S3-upload retry policy in D77 is unchanged. |
| D187 | P8 batch 25, restore downtime (2026-12-05): completely stop the backend API during Developer-only restore to prevent corruption and race conditions. Use a separate temporary CLI container with PostgreSQL still running; keep the app unavailable until restore and verification finish. This selects the stopped-API option in D62/D66. |
| D188 | P8 batch 25, safety-backup retention (2026-12-05): protect the pre-restore safety backup from automatic deletion indefinitely, including beyond 30 days, until the Developer explicitly confirms the restored system is stable through a CLI command. Confirmation releases the hold; automatic deletion still requires a successful restore and expiry of the original 30-day minimum from restore execution. This makes the stability condition in D95 explicit; elapsed time alone is insufficient. |
| D189 | P8 batch 25, failed restore (2026-12-05): keep the API stopped and perform no automatic rollback. Preserve both the pre-restore safety backup and the failure report so the Developer can investigate the root cause and take manual recovery action. |
| D190 | P8 batch 26, delivery (2026-12-05): deliver two PRs. First the backend (backups, S3, alerts, Admin APIs, restore CLI, tests, and operating instructions), then the Admin Dashboard and Settings UI. Separate reviews keep this complex work manageable. |
| D191 | P8 batch 26, validation (2026-12-05): automated tests must perform real GnuPG-encrypted backup/restore round trips with an isolated test database and temporary media/archive directories. Mock S3 and Bale requests in CI. Complete a manual real S3 upload/download test before production (P10). |
| D192 | P8 backend implementation (2026-12-05), on `feat/p8-backups`. Added durable backup records and S3 outbox (`0006_backups`), Admin-only `/api/backups` job/download/settings/retry-upload endpoints, GnuPG AES-256 archives with bounded safe extraction and manifest hashes, PostgreSQL locks for consistent snapshots, scheduled/manual retry budgets, independent S3 delivery and retention, critical Bale alerts and single recovery notifications, and the Developer-only `backup.py` CLI. A shared/exclusive filesystem interlock also prevents API/restore overlap if a PostgreSQL connection drops. Restore safety journals and encrypted-credential metadata sidecars live outside the database; an older database restore cannot erase retention holds, and the local catalog can be reconciled with valid archives. Existing writes drain for up to 30 seconds; a stalled write fails that backup attempt safely. Workers use dedicated pinned connections and finish active work at shutdown. New backup environment variables are documented in `.env.example`; production tooling includes GnuPG and PostgreSQL 16 clients. Backend CI is pinned to Ubuntu 24.04 because `ubuntu-latest` moved to 26.04, whose default apt repositories lack PostgreSQL 16 clients. Local validation: 116 backend tests and 77 frontend tests pass; CI-equivalent lint/format/type/build checks pass; the production image builds, and non-root UID 10001 can run GnuPG and the filesystem interlock. PR review and CI are pending. No development/production inventory migration, live restore, real S3 call, or real Bale message was performed. The frontend and Persian retry message remain the second P8 PR (D190). |

| D193 | P8 backend delivery (2026-12-05): PR #15 was squash-merged as `2830c53` with Backend and Frontend CI passing; `feat/p8-backups` was deleted and local `main` updated. CI pins the backend to Ubuntu 24.04 with PostgreSQL 16 binaries first on PATH. Health unit tests mock startup resources so they do not depend on an undeployed inventory database; dedicated lifecycle tests still exercise the real startup and shutdown paths. No inventory migration or deployment was performed. |
| D194 | P8 frontend implementation (2026-12-05), on `feat/p8-backups-ui`: Admin-only backup history, offset pagination with duplicate suppression, live stage polling, a manual backup action, browser-streamed encrypted downloads after session renewal, separate local/S3 status and failed-upload retry, and independent schedule/timezone/retention/S3 settings with masked password fields. Product and image write pauses now show Persian retry messages and retain unsaved form data when the product write is refused. Admin has no delete/restore controls. All 89 frontend tests pass (13 new, one obsolete placeholder removed); lint/format/type/build checks pass. Browser checks use controlled API fixtures for active progress, history, and cloud errors, not live S3 or inventory writes. Required real-provider and authenticated integration checks remain in §13. Frontend PR CI and merge are pending. |

| D195 | P8 implementation scope is complete (2026-12-05), delivered as backend PR #15 and frontend PR #16 per D190. Required local checks pass: 116 backend tests, 89 frontend tests, lint/format/type/build, and real encrypted round trips in isolation. Every PR must have green CI before squash merge (§4.4). Deployment, inventory migration, and real S3/Bale calls were not performed; live setup and all unchecked §13 manual tests remain before production. Next: ask the owner the P9 requirements questions before building that phase. |

| D196 | P9 Batch 27 approved (2026-12-05): full E2E in Chromium, critical smoke tests in Firefox and WebKit; responsive checks at 320, 390, 768, 1023, 1024, and 1280px in both themes, including the sidebar breakpoint. |
| D197 | P9 Batch 27 approved (2026-12-05): maintain the WCAG 2.1 AA target and fail CI on automated accessibility violations. Supplement automation with documented manual keyboard, focus, screen-reader, zoom/reflow, and reduced-motion checks; automated scans cannot certify full conformance. |
| D198 | P9 Batch 27 approved (2026-12-05): real API with disposable PostgreSQL/media data for E2E; mock Bale, S3, and browser speech recognition. Cover Admin/Staff/Guest authentication, product CRUD, search, Excel, sensitive-field protection, public catalog, and backup controls. The owner explicitly authorized proceeding with P9 implementation. Pending real-provider/phone/production catalog and QR checks remain before P10 release. |
| D199 | P9 implementation (2026-12-05), PR #17: Persian offline notices on authenticated, form, login, and catalog screens; guarded mobile pull-to-refresh with a visible refresh alternative; route focus management; native modal Jalali calendar with labelled buttons, RTL arrows, cancellation, and restored focus; narrow-width/reduced-motion fixes; and a lazy signed-in bundle reducing initial catalog JavaScript from about 172 to 119 kB gzip. Added a standalone disposable E2E stack and 31 configured browser cases: Chromium full journeys and six viewport widths in both themes, login accessibility, and Firefox/WebKit smoke tests. Axe scans WCAG 2 A/AA and 2.1 A/AA without exclusions. CI stops at the first browser failure and must pass before merge. Local backend checks and 116 tests pass; frontend checks/build and 92 tests pass. Browser verification is recorded by the PR's CI check; local browser-image downloads are slow. No inventory migration/deployment or real Bale/S3 call was performed. Manual keyboard/screen-reader/phone/provider/production QR checks remain open in §13. |

| D200 | Manual QA correction (2026-12-06): non-empty searches require at least two normalized whitespace-separated words. A single word yields no results on authenticated/public APIs and filtered Excel exports. The frontend suppresses requests and stale results, displays a Persian minimum-word hint, and disables export/refresh for incomplete searches. Empty searches retain normal browsing. This supersedes prior single-word examples. **Superseded by D208.** |
| D201 | Manual QA correction: long supplier text must wrap within its flex/grid container, with explicit zero minimum width and overflow-wrap anywhere, without revealing Supplier to Staff or Guest. |
| D202 | Manual QA correction: investigate phone logouts while preserving stable PC sessions. Use host-only HttpOnly SameSite=Lax cookies by default (Strict remains configurable), retain CSRF Origin/header checks, and keep COOKIE_SECURE=true for production. Local HTTP IP testing explicitly uses COOKIE_SECURE=false in the git-ignored root .env. Refresh tokens remain stable across renewals. Network/5xx/CSRF failures during refresh must not clear a valid session or unsaved form; only a confirmed unauthenticated response ends it. Failed initial session checks show a retry screen instead of demanding credentials. This supersedes the earlier Strict default. |
| D203 | Manual QA correction: public catalog columns automatically collapse to one on narrow effective/zoom widths using a bounded minimum track size; cards and long price values must not produce horizontal scrolling. |
| D204 | Manual QA correction: remove repeated Toman units from individual UI price values/inputs and use one Persian unit note per product list, detail/history, form, or catalog. Excel retains numeric values and identifies Toman once in the worksheet title. Self-contained Bale price messages retain their unit. |
| D205 | Manual QA correction: use «تک» for retail and «عمده» for wholesale in UI labels, history labels, generated Bale text, and Excel headers. Internal API/database field names remain stable. |
| D206 | Manual QA correction: application-generated Persian copy uses «محصول» and «محصولات» throughout navigation, forms, errors, empty states, catalog, and future Bale messages. Stored inventory names, audit values, and previously generated notification payloads are not rewritten. |
| D207 | Manual QA correction: hide the microphone whenever window.isSecureContext is false, even if a recognition constructor exists, preventing misleading permission errors on HTTP IPs. Unsupported browsers also hide it. Real phone speech remains a P10 HTTPS manual check. The owner requested a new fix/qa-feedback branch, all tests, and an open PR for review; do not merge it automatically. |
| D208 | Owner correction (2026-12-08), replacing D200: «at least two words» meant multi-word search must work, not that one-word searches are blocked. One-word partial searches match as a substring after Persian normalization (`عس` finds `عسلی`); several words must all match (`شیر کم` finds `شیر کم چرب`). The API gate, the frontend hint, and the disabled export/refresh for one word are removed. Regression tests cover both cases on the products API, public catalog, filtered Excel export, unit tests, and E2E. |
| D209 | Owner clarification (2026-12-08): the minimum is two characters, not two words. The frontend checks `query.trim().length`: fewer than two characters are ignored, with no API request and no message, and the full default list stays visible (deleting back to one character restores it); two or more characters (`عس`, `شیر`) search normally; empty text still browses everything. Applies to the Products page and the public catalog. The API is unchanged and still accepts one-character queries. Unit tests cover the rule and confirm that one character sends no request, keeps the list and shows no message. |
| D210 | Owner phone verification (2026-12-08) over the local HTTP address `http://192.168.100.29`: text search works as D208 and D209 specify. One character is ignored and the full list stays with no message, two or more characters search, and `عس` finds `عسلی`. PR #18 is squash-merged as `3d538d4` after Backend, Frontend, and E2E and Accessibility CI passed. Real voice search is deferred to P10: browsers allow the Web Speech API only on secure origins, so it stays blocked over HTTP, and the hidden-microphone fallback (D207) behaves correctly. |

| D212 | P10 hosting details (2026-12-14): the owner supplied server `94.184.19.38` and domain `aziin-shop.ir`, and confirmed this is a fresh, dedicated server. Inspection identified Ubuntu 24.04 LTS, 2 CPUs, 3.8 GiB RAM, approximately 55 GiB free disk, and SSH on port 22. Credentials stay outside repository files and documentation. |
| D213 | P10 preparation explicitly authorized (2026-12-14): SSH as root, run `apt update` and `apt upgrade -y`, install Docker and Docker Compose, configure UFW for ports 22/80/443, clone to `/opt/store-inventory`, and create the production `.env`. The owner reports an IRNIC NS change pending propagation with ArvanCloud managing DNS; pause DNS troubleshooting and defer Certbot until the next session after propagation. Use the domain with trusted HTTPS rather than the earlier self-signed-IP plan. This preparation does not start the inventory app, apply migrations, or create production accounts. |
| D214 | P10 preparation execution (2026-12-14): updates succeeded; Docker 29.1.3, Compose 2.40.3, and Buildx 0.30.1 were installed from signed Ubuntu packages after Docker's upstream apt repository returned 403. Docker is active/enabled, UFW permits TCP 22/80/443 for IPv4/IPv6, and a fresh SSH connection succeeds. A full-history verified `main` bundle was cloned at `e01bdbe` with the official GitHub origin and no persistent personal GitHub credential. Production `.env` is git-ignored, root-owned mode `0600`, with independent random database/JWT/settings/backup secrets, secure cookies, and the HTTPS domain URL. Backup storage is private, outside the web root, at `/var/lib/store-inventory/backups`, owned by UID/GID 10001. `docker compose -f docker-compose.yml config --quiet` passed. A mirror-sourced Docker test container ran successfully; direct Docker Hub remains blocked. No persistent global registry mirror was applied following automatic approval rejection. No inventory app container, database migration, Certbot run, or reboot was performed. Remaining production/manual checks remain open. |
| D215 | Owner-requested pause and documentation delivery (2026-12-14): DNS is still propagating; the owner reports that Google DNS returns a nonexistent-domain response. Pause deployment and save the README updates by committing/pushing the feature branch and opening a PR. Resume in the next session after propagation for Certbot and application startup. No DNS troubleshooting, Certbot, production startup, or production migrations are part of this documentation delivery. Keep all pending manual checks open. |

| D216 | Final deployment explicitly authorized (2026-12-14): obtain a certificate for apex and www using Certbot without email; configure HTTPS redirects, start production containers, apply Alembic migrations, prepare Admin username `admin` (the owner may run the interactive CLI), verify public health/frontend, and merge the documentation/deployment PR after CI passes. This supersedes the D215 pause. Use a production-only HTTPS Compose override and preserve all existing secrets. |

| D217 | Live deployment verified (2026-12-14): Certbot issued the apex/www certificate without email, expiring 2027-03-14. Production images were built locally and transferred over SSH with SHA-256 verification; no global Docker mirror or existing secret was changed. PostgreSQL was started first, Alembic applied through `0006_backups`, then the production backend/nginx started using the explicit HTTPS override. Public apex/www health and frontend requests returned 200, HTTP redirected to HTTPS, HSTS was checked on HTML and a JS asset, and the Persian login screen rendered in a real browser. Certbot was reconfigured from standalone to webroot; its timer is enabled and a renewal dry-run with the nginx test/reload hook succeeded. Local checks passed: 119 backend tests, 103 frontend tests, lint/format/types/build. The owner may run the documented interactive Admin command; no Admin password was chosen by the agent. Remaining hardening/monitoring/public API rate-limit and unchecked manual tests remain open. |

| D218 | Owner requested Developer management and UI changes: new highest-privilege developer role, concealed developer-only panel/APIs and backup/S3 access, audited allowlisted host maintenance, safe backup delete/restore, deleted-product recovery, security/user overview, system outbox, real dashboard data, branding/sidebar/search corrections, robots/noindex/rate limits, and backend/frontend PRs. Implementation is authorized; production deployment and inventory migration require separate approval. Backup deletion scope, restore sources and deploy rollback selection were clarified in D219. |

| D219 | Owner clarified Developer operations: deletion covers local and S3, forbids active creation/upload or held safety backups, audits results and supports visible partial-failure retry. Restore supports local and S3-only archives with bounded streamed staging, disk checks, the existing verified restore/safety pipeline and cleanup. Deploy/rollback selects only CI-approved main versions, displays current/target, creates a protected pre-deploy safety backup, avoids blind DB downgrade, audits versions and verifies health. |

| D220 | D218–D219 implementation delivered through separate backend/frontend draft PRs: current-role concealment before parsing, independent control service, root-owned fixed-action helper and durable journals, protected local/S3 recovery and deletion retry, CI-approved main deploy/rollback, confirmed password re-authentication, read-only account overview, real dashboard and role-safe UI. No production migration, helper installation, role promotion or deployment occurred. Local/provider/production manual checks remain open; the latest PR CI must pass before any merge. |

| D221 | Owner explicitly authorized marking PRs #23/#24 ready, latest-commit green CI and dependency-order squash merges, local main update, combined production deployment/migrations/helper installation, preserving the existing environment and all encryption keys, secure external key copy, verified pre-deploy database/media/existing-backup snapshots, and post-deploy verification. Provide account CLI and explain Developer/Admin access so the owner can choose one or separate accounts; do not silently promote. |
| D222 | Production execution (2026-12-17): backend #23 merged as `a6c0710`, frontend #24 rebased without changing the combined tree and merged as `7af1bfe`; latest PR checks and combined-main CI passed. Verified bundle and locally built images transferred over existing SSH; no server GitHub credential or SSH authorization change. Root `.env` remained byte-identical with a mode-0600 external copy. Stopped-writer encrypted snapshots verified by decrypt/manifest checks, including all 9 existing backup files; final snapshot `/root/store-inventory-rollbacks/20261217T132416Z-final` remains protected. Migration `0007_developer_role` succeeded; product/settings/media/account fingerprints were preserved (6 products, 5 settings, 4 images). Backend/control/db are healthy, nginx runs and its config test passes; restricted helper active with prerequisite GID 10001, control UID 10001 status/log/jobs reads pass. Public apex/www HTTPS health 200, HTTP redirect/HSTS, branded login rendering and guest developer/backup 404/audit checks passed. Direct read-only database-backed Admin settings/dashboard checks passed, but authenticated production UI/role tests remain pending owner sign-in. Existing account is username `admin`, display `amir`, still Admin; no promotion/creation occurred. S3 unconfigured; panel deploy disabled pending restricted GitHub access. Both safety snapshots and separate environment/key copy retained without automatic pruning. |

| D223 | Catalog Design Stage 2 (2026-12-18): after an interrupted provider-capacity/quota run, the owner explicitly chose “Resume the saved catalog redesign” (pink header, custom Azin logo, address/social links and revised cards). Preserve the saved direction, search/public API and security behavior; complete tests/visual review and deliver a stacked draft PR against Stage 1 #26. Keep saved business details for owner review rather than inventing replacements. No production merge/deployment is inferred. D221–D222 are reserved by the separate production-report PR #25 and must be preserved when integrating it. |

| D224 | Owner supplied actual Stage 2 assets and authorized only `/catalog` updates, tests and PR delivery, with no production deployment. Copy Desktop `Azin.svg` and `Brand and search.svg` unchanged to public catalog assets; use the logo directly with preserved transparency, and the banner as a centered cover background. Keep the original pink art readable in both themes. Put the white search field at the bottom of the hero (supersedes the previous separate sticky strip), with existing multi-word/minimum-character search. Use the specified address, exact Instagram `kharazi.azzin` and Bale `kharazi_azin` URLs without tracking parameters; address opens a map search using its literal text. Preserve guest fields, sorting, pagination, catalog switch and RBAC. Add real asset/color/transparency/CSP, link, layout and accessibility coverage at 320/390/768/1024/1280px in light/dark, retaining the narrow-zoom regression. Build on Stage 1 and update draft PR #27; wait for green CI, do not merge or deploy. |

| D225 | Owner clarified `/catalog`: matching white rounded social pills, Instagram first/right in RTL and Bale left, equal height/padding/icons, accessible new-tab links and narrow-width wrapping. Replace the old address with «بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم». Include «فروشگاه آنلاین خرازی آذین», the exact supplied bio, and Persian display numbers ۰۲۱-۵۵۵۹۴۷۲۱ / ۰۹۳۵۸۰۹۲۶۰۹ / ۰۹۱۲۳۰۴۲۶۱۷ with `tel:+982155594721`, `tel:+989358092609`, `tel:+989123042617`. A compact native expandable contact card immediately below the hero keeps the mobile initial view short; retain a visible contact-purpose summary and keyboard operation. Test both disclosure states, telephone destinations without initiating calls, RTL pill order and responsive accessibility. Continue the same Stage 1-based draft PR and wait for its newest CI; no production deployment or merge. |

| D226 | Owner revised `/catalog` header/hero: remove the separate white brand/about-contact card below the hero and move its store title, exact bio, address and three phone links inside the banner alongside the logo, catalog title/subtitle, social pills and search. Remove the old standalone address row to avoid duplication. Keep a clean compact layout at 320/390/768/1024/1280px+ in both themes; natural wrapping and the previously allowed native disclosure keep mobile search/products reachable. Contact details now form one unboxed hero disclosure; social pills remain visible, address occurs once inside, and search stays at the hero bottom. Update tests/screenshots and the same Stage 2 PR; require latest CI, no deployment or merge. |

| D227 | Owner explicitly corrected the hero behavior: remove accordion/collapsible/toggle behavior and the inline «درباره و تماس» label completely. Store title, exact description, single address, phone links, social pills and search are always visible without a click. Render «فروشگاه آنلاین خرازی آذین» as a distinct heading. Move «قیمت محصولات به تومان می‌باشد» from the former subtitle position to exactly one compact readable notice immediately below the search input. Keep all content inside the hero, no separate white card or duplicated standalone address, preserve compact responsive layout at all five widths/themes and short mobile heights. Update screenshots/tests and Stage 2 PR #27; wait for its newest green CI, do not deploy or merge. This supersedes prior collapsible decisions/interpretations in D225–D226. |

| D228 | Owner requested a small `/catalog` social-pill revision: replace visible `@kharazi.azzin` with «صفحه اینستاگرام» and the existing Instagram icon. Keep `https://www.instagram.com/kharazi.azzin`, match Bale styling/height/padding/shape and labelled new-tab behavior, and preserve responsive wrapping. Update the existing Stage 2 PR #27, require latest green CI, do not deploy or merge. |


| D229 | Owner approved and verified Design Stages 1/2 and explicitly authorized dependency-order ready/green-CI squash merges, local main update, pending docs handoff integration, and deployment of the combined release to `/opt/store-inventory` on the existing VPS. Before deployment take a fresh verified encrypted database/media/existing-backup safety snapshot and retain it protected until stability confirmation. Never overwrite/regenerate `.env`, keys or credentials; preserve products, images, users, settings and backup history. Use existing HTTPS/Developer Compose configuration, apply migrations only if needed, verify trusted apex/www health/redirects/HSTS, designer assets/cache behavior, catalog contact/social/search/price-unit UI, authenticated branding, five dashboard entries and RBAC/404 concealment. Report exact deployed commit, backup/data verification and remaining account/S3/Bale/manual checks. No account mutation or credential transfer is implied. |

| D230 | Combined UI production execution (2026-12-18): #26 → #25 → reconciled #27 squash-merged after latest green CI; combined main `8ad6ead31fdd62bfda49b55667d6161c6bae3084` passed 147 backend, 112 frontend and 61 browser tests and is live. Exact-source images/bundle transferred with SHA-256 verification; archive manifest IDs and full runtime-config/layer/OS/architecture fingerprint verified across Docker stores. Control stopped first, maintenance guards rechecked, backend drained with the documented long timeout. Encrypted database/media and all 11 existing-backup files verified at `/root/store-inventory-rollbacks/20261218T195543Z-ui-release`, retained protected; private environment copy `/root/store-inventory-secrets/20261218T192435Z/production.env` retained. Existing `.env`, 7 product rows (all soft-deleted), 20 history rows, 5 encrypted settings, 2 users, 5 media files and existing backup hashes unchanged. Schema current=head `0007_developer_role`; no migration/helper reinstall/account mutation. Actual control UID helper status/logs/jobs pass; apex/www HTTPS health 200, TLS/redirects/HSTS, asset hashes/caching, ten live catalog viewport/theme screenshots/Axe, branded login/guest Products gate and audited guest Developer/backup 404 pass. Read-only live dashboard recent count is 5; inspection of Admin settings/dashboard returned no backup or system fields. No genuine signed-in session was available: authenticated production branding, Admin/Staff/Developer UI/denial checks and destructive/provider tests remain open. Active separate Developer already exists; S3 unconfigured, Bale enabled/decryptable (16 sent entries), panel deploy disabled pending restricted GitHub access. |

| D231 | Owner-requested inventory follow-up: start a new branch from latest main, implement all four changes with backend/frontend/E2E regression tests and open a PR. Keep production unchanged and await review/explicit deployment confirmation. Add a separate native camera file input (`accept="image/*"`, `capture="environment"`) beside gallery selection on Add/Edit, sharing validation, preview and upload. Preserve the 5 MiB limit, server image validation, 1080×1080 resize and WebP output. Real HTTPS phone capture remains manual. |
| D232 | QR investigation/delivery: keep the existing black/white encoder, four-module quiet zone and integer-pixel rasterization at least 1024px. Prepare PNG/SVG blobs before the user clicks and use attached download anchors; do not start a PNG download from an asynchronous canvas callback or revoke URLs after an arbitrary one second. Report encoding failure visibly with SVG fallback and clean URLs up on QR change/unmount. Validate downloaded PNG signature/CRC/MIME/size and independently decode its exact configured catalog URL in Chromium, Firefox and WebKit under production CSP; keep physical phone scanning open. |
| D233 | Code is optional free text for Admin/Developer only, with duplicates allowed and leading zeros/symbols preserved. Numeric JSON integers from old clients are accepted as text. Blank means NULL/incomplete. Migration `0008_product_code_text` drops the numeric constraint and casts BIGINT to TEXT, including soft-deleted products, without changing history or other data. Only authorized search includes normalized Code substrings; Staff/Guest never receive, search, write or export it, and Bale never includes it. Formula-like Excel strings remain literal cells. Downgrade refuses values that the old schema cannot preserve. This supersedes D16's numeric-only rule. |
| D234 | Only Purchase Price retains an active Jalali date: default today when entered/changed, allow historical override, reject future dates and clear with empty Purchase Price. Remove retail/wholesale dates from forms, detail, visible history, responses, exports and new Bale templates. Accept and ignore old date inputs; preserve old date columns and audit rows, allowing NULL retail dates for new products. No destructive data cleanup. All three prices and existing field confidentiality remain. This supersedes D24/D67 and per-price date wording in earlier decisions. |

| D235 | Owner authorized seven feature requests on a new branch from latest main, safe migrations/tests, README/DEPLOYMENT updates and a green review PR. Do not merge or deploy until approval. Staff alone has a configurable default 30 combined successful create/edit/delete saves per Tehran calendar day, enforced atomically with a durable per-user operation log in the product transaction; failures roll back the count. D242 resolves image counting with one atomic combined save or one standalone image operation. |
| D236 | Add nullable trimmed free-text dollar_price for Admin/Super Admin/Developer forms and detail, positioned immediately after Purchase Price date in forms. Never display it in product lists; Staff/Guest must not receive/read/write/search/export it or see history, catalog or Bale disclosure. Use centralized hidden-field filtering and explicit public/message allowlists. |
| D237 | All three existing price columns become TEXT with lossless numeric-to-string migration including soft-deleted products; audit history is already text and must remain intact. Accept trimmed free text without numeric stripping; optional blank amounts remain NULL, retail stays required. Preserve normalized-numeric grouping/search and literal free-text display/Excel values; formula-like values are exported as literal text. Only Purchase Price retains an active date. |
| D238 | Add public catalog voice search using the existing secure-context/browser-support pattern, fa-IR recognition, immediate eligible-result search, clear Persian permission/network errors, accessible labels and mocks. No audio is uploaded to this application. Keep multi-word and minimum-two-character search without a one-character error. |
| D239 | Catalog gains accessible card/list view buttons with localStorage persistence, compact responsive rows and preserved search/alphabetical pagination/on-off/guest restrictions at 320–1280px in both themes. |
| D240 | Remove explanatory Settings paragraphs while retaining section titles, form labels/controls/actions and necessary loading, validation and error text. Preserve functional QR download/status behavior. |
| D241 | Add distinct super_admin role. Developer is its permission superset, but /developer and backup/system operations remain Developer-only. Only Super Admin/Developer may create/delete Admin or Staff through User Management; never create/delete Developer, Super Admin or self. Enforce existing normalized-username/password policy, confirmation and forced first password change, secret-free audit events, session revocation and audit-preserving deactivation for accounts with product/security history. Preserve CLI lifecycle commands. A future approved migration/CLI safely promotes existing username admin (display amir) from Admin to Super Admin without changing its password or data; never demote an existing Developer. No production promotion occurs during this PR-only task. |

| D242 | Owner confirmed image accounting: one form save including its image change counts once; a standalone image replacement/removal counts once. Use an atomic multipart save route for combined field/image saves, with one product/quota/history/outbox transaction, bounded staged image validation and rollback cleanup. Keep legacy JSON saves and standalone image routes with the same per-operation budget. No client-supplied skip-quota token or unmetered image path. |

| D243 | Implementation follows D235–D242 on a feature branch based on merged PR #29. Shared audit checks protect both web and CLI deletion; existing CLI audit attribution is preserved, and audited CLI accounts must be deactivated rather than hard-deleted. Fault-injection tests cover pre-commit rollback, uncertain-commit image preservation and successful saves despite old-image cleanup failure. Numeric text search adds grouped-price matching while preserving AND-per-word name semantics. Local verification covers 169 backend, 125 frontend and 79 browser cases. Two unrestricted-worker frontend reruns each timed out on three initial-page assertions; the unchanged suite passed with two workers. Cap jsdom workers at two for resource-sensitive Docker/CI scheduling, keeping isolation/assertions/timeouts/retries unchanged; latest PR CI remains required independently. Deliver a review PR only; no merge, production access, migration, promotion or deployment occurs in this task. |

| D244 | Owner approved PR #31 ready/latest-green-CI squash merge and production deployment with the previous verified bundle/image protocol. Before migration stop control/helper writers, drain backend, take and decrypt/manifest/checksum-verify a fresh encrypted database/media/all-existing-backup snapshot under a new protected root rollback path, and retain a separate private unchanged environment/key copy. Record migration-aware data/media/backup/runtime-secret fingerprints. Apply through 0010, preserve numeric strings/history/passwords/ciphertext, promote only eligible admin to Super Admin and disclose its intentional session revocation. Upgrade helper/control together, verify trusted apex/www HTTPS, asset hashes, RBAC/privacy and read-only new-feature checks, retaining genuine-session/phone/provider manual checks. This supersedes the earlier PR-only deployment hold; retain snapshots until explicit stability confirmation. |

| D245 | Production execution (2026-12-20): PR #31 ready/latest-green-CI squash-merged as edf08bd4a91be730c82e71f15f5d143840f2ac6f; combined-main CI passed 169 backend, 125 frontend and 79 browser cases. Exact source/images transferred with verified checksums/config/layers. Stopped control/helper/backend, verified protected encrypted database/media and all 15 existing backup files at /root/store-inventory-rollbacks/20261220T195023Z-pr31, and retained private unchanged environment copy. Applied 0009/0010; current=head=0010_super_admin; helper/control upgraded together. Normalized before/after and post-start hashes preserve 17 products (9 active/8 soft-deleted), 48 history rows, 2 users/passwords, 5 settings, 8 media and 15 backup files. Admin/amir is Super Admin; three old Admin sessions intentionally revoked, other accounts/sessions unchanged. Environment/runtime-secret fingerprints match. Trusted apex/www health/redirects/HSTS/CSP, all 34 web-file/eight media hashes, catalog allowlist and Guest Developer/backup 404 pass. Read-only deployed text/schema/privacy/role/settings checks and actual control-UID helper status/logs/jobs pass. Removed only this operator maintenance marker; no blocked job cleared. Genuine authenticated HTTP/UI, physical phone and provider/recovery checks remain pending. S3 unconfigured, Bale enabled/decryptable, panel deploy disabled. Retain all protected snapshots until explicit stability confirmation. |

| D246 | Owner requested mobile Products review/PR delivery: Menu and Profile on the right, centered title and theme on the left, four core bottom tabs with User Management moved to permission-filtered drawer/desktop management links, compact purchase/retail/wholesale pills, free-text Code badges and a clean dash for missing wholesale. Preserve Staff's name/price-only search placeholder and the reserved bottom space above the FAB. Require role/privacy regressions, 320/390px geometry and WCAG checks in both themes and all latest-head CI checks green. Deliver for owner approval; the initial merge/deployment hold is superseded by D247. |
| D247 | Owner explicitly approved dependency-order squash merges of green docs PR #32 followed by mobile UI PR #33, local main update and production deployment at the existing VPS/checkout. Before activation, take and decrypt/checksum-verify a fresh protected encrypted database/media/all-existing-backups snapshot; retain it and earlier snapshots until explicit stability confirmation. Preserve the existing environment, all secrets/keys, settings, users/passwords/sessions, products/history, media and old backups. Use all three existing production HTTPS/Developer Compose files, apply migrations only if needed and verify schema current/head, both public health endpoints, 320/390px mobile header/tabs/FAB geometry and role-safe placeholders. Record exact deployed commit, snapshot path, migration and preservation evidence; do not infer genuine authenticated UI verification from fixtures or fabricate sessions. |
| D248 | Owner-approved mobile production execution: green docs #32 was squash-merged as `e1527fe`, then main was merged into #33 to reconcile documentation without rebasing/force-pushing. Fresh #33 CI passed before squash merge as `cd21b1b9cb7c4979163ff26fe860f663ef6c97cd`; combined-main CI also passed 169 backend, 129 frontend and 95 browser tests. Verified exact-source bundle/images were loaded with matching image configuration, ordered layers, platform and revision labels. Control/helper/backend were drained/stopped and a fresh encrypted database/media/all-existing-backups snapshot at `/root/store-inventory-rollbacks/20261221T064028Z-pr33` passed decryption, manifests and checksums; it remains protected with all earlier snapshots and a separate unchanged private environment copy. No migration was needed; current=head `0010_super_admin`. All table, media, old-backup and environment/runtime-secret fingerprints match before/start/public-health; 17 products (9 active), 48 history rows, 2 users/passwords, 1 existing session, 5 settings, 8 media and 17 backup files are preserved. Both HTTPS health endpoints return 200 and all 34 web/eight media files per domain match hashes. Sixteen actual-HTTPS asset probes with controlled role/product fixtures pass at 320/390px in both themes, covering header placement, aligned core tabs, FAB clearance, placeholders and Axe. No production session/token/account was fabricated; genuine signed-in/phone/provider checks remain open. Helper status works from actual control UID 10001 and only the owned maintenance marker was removed. |

## 16. Instructions for the next agent

Follow this process exactly. The project owner (@MohammadGh-front) requires it.

1. **Read this README fully** before doing anything. It is the source of truth.
2. **Ask before you build.** Every implementation step must be framed as **numbered questions** to the owner. Ask in focused batches (one topic at a time unless the owner asks for a full questionnaire), then **wait for answers**. Never assume missing requirements; record assumptions as open questions instead.
3. After each batch of answers:
   - add the decisions to [§15](#15-decisions-log) (next `D#` number),
   - update [§14](#14-open-questions), [§12](#12-completed-tasks), [§13](#13-pending-tasks), and the phase checklist in [§11](#11-implementation-phases-and-checklist),
   - commit on the current feature branch and push it. Never push directly to `main`; changes reach `main` only through a squash-merged PR ([§4.4](#44-git-delivery-workflow), `AGENTS.md`).
4. **Keep README.md updated after every major step** (phase start or finish, architectural change, policy change).
5. **Respect the non-negotiables** in [§3.2](#32-non-functional-non-negotiable): server-hosted web app, fully responsive, compact mobile UI, configurable security/access/backup policies.
6. **Never expose Code or Supplier to Staff or Guest.** Enforce this on the server, and add tests for every surface listed in [§3.1](#31-functional), item 4.
7. Confirm with the owner before destructive or externally visible actions (repo settings, force pushes, data migrations, deployments).
8. Never commit secrets. Use `.env` (git-ignored) and keep `.env.example` documented.
9. The reference project lives only on the owner's machine (`C:\Project\store-inventory\miniProject`). If you cannot access it, ask the owner for files. Use it for behaviour and design reference, not as code to copy blindly.
10. **Run the same checks CI runs before pushing.**
    - Backend, in `backend/`: `ruff check .`, `ruff format --check .`, `mypy`, `pytest`.
    - Frontend, in `frontend/`: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

    Run them inside the containers ([§4.3](#43-developer-local-machine-setup-windows)), or natively with uv and pnpm if Docker is unavailable to the agent. pnpm is pinned via `packageManager` in `frontend/package.json`; natively, use `corepack pnpm@<pinned version>`.



**Current next step:** mobile PR #33 is live at exact application commit `cd21b1b9cb7c4979163ff26fe860f663ef6c97cd` (D248), with green PR/main CI. Retain the fresh `/root/store-inventory-rollbacks/20261221T064028Z-pr33` snapshot, all earlier protected snapshots and private environment/key copies until explicit owner stability confirmation. Complete genuine signed-in mobile/role UI and physical-phone camera/QR/voice confirmation, plus real S3/Bale/recovery and remaining operations checks. No account/session/password/key reset, inventory seeding or incompatible image-only rollback is needed. Documentation-only commits do not change the recorded running application revision.

**Mobile release handoff (D248):** #32/#33 are merged and production is verified. Genuine signed-in and physical-phone/provider checklists stay open until separately confirmed; keep the safety snapshot held.

## License

MIT. See [LICENSE](LICENSE).
