# store-inventory-web

A responsive, server-hosted store inventory management system with role-based access control, built with React and FastAPI.

> **Status:** P0 complete. Tech stack decided (batch 2). Next: Q&A batch 3 (deployment). No application code yet.
> This README is the **single source of truth** for the plan, decisions, and progress.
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
- **Currency:** all prices are integers in **Toman (تومان)**.
- **Core value:** fast, accurate product and price management with strict field-level confidentiality for sensitive data (Code, Supplier), dependable server-side backups, and a compact mobile experience.

## 2. Reference project notes

Reference: `C:\Project\store-inventory\miniProject` (local only; not part of this repository). It was inspected through its Graphify knowledge graph and key files.

| Area | Reference (miniProject V2) | This project |
|---|---|---|
| Delivery | Local FastAPI + browser, PyInstaller Windows installer | Server-hosted web app, no installer |
| Backend | FastAPI, Uvicorn | FastAPI (kept) |
| Database | SQLite | **PostgreSQL** |
| Frontend | React 19 + Vite, JSX, oxlint | React + Vite (kept) |
| Auth | Single local manager vault (Argon2id), recovery key, offline Ed25519 activation, guest read-only | **Standard web login (JWT)**, standard password recovery, Admin/Staff roles |
| Products | name; buy/retail/wholesale price, each with its own Jalali date; image | Same, plus **code** and **supplier** (Admin-only) |
| Import/export | Excel export, Excel/ZIP initial import, full ZIP backup/restore | **Excel export only** (ZIP removed) |
| Backups | Excel/ZIP, signed archives, safety snapshot, Bale delivery | **Automated server-side DB backups**, Admin dashboard; nothing sent to Bale |
| Bale | Notifications **and** backup/Excel delivery via outbox | **Notifications only** (product add/edit/delete) |
| UI | Persian RTL, Vazirmatn, tokens in `DESIGN.md` | Same identity, fully responsive and compact on mobile |

Reusable ideas from the reference:
- V2 product rules: integer, non-negative prices; changing one price updates only **that** price's Jalali date.
- Outbox pattern for reliable Bale delivery (retry without blocking the user request).
- Design tokens: canvas `#f3f6f5`, paper `#ffffff`, ink `#172d32`, secondary ink `#52676b`, emerald `#087e68`, divider `#dce5e2`, failure `#ad342e`, caution `#805414`; 8/12/20px corner radii; 44px minimum touch targets; visible focus; reduced-motion support.
- An extensive pytest suite that serves as a behavioural reference (API, auth, outbox, search, dates).

Explicitly **not** carried over: offline activation codes, local recovery keys and manager vault, process lock, ZIP import/export, sending backups/Excel to Bale, PyInstaller/installer scripts, exit-time backup lifecycle.

## 3. Requirements

### 3.1 Functional

1. **Authentication:** username/password login over HTTPS using JWT; logout; standard password recovery (channel TBD, see [§14](#14-open-questions)).
2. **Roles:**
   - **Admin (Manager):** full access, including the Code and Supplier fields, user management, backup dashboard, Bale settings, security/backup policy settings, and the Incomplete Products page.
   - **Staff:** view, add, edit, and delete products. **Never** sees or edits Code or Supplier.
3. **Products:** create, read, update, and delete; optional image; three prices (purchase, retail, wholesale) in Toman, each with its own Jalali date.
4. **Field-level confidentiality (Code, Supplier):** hidden from Staff **everywhere**:
   - API: fields are omitted from JSON responses for Staff (not just hidden in the UI) and ignored or rejected if Staff sends them.
   - UI: no columns, inputs, filters, or placeholders.
   - Excel export: columns are removed from the file generated for Staff.
   - Search: Staff queries never match Code or Supplier. Numeric queries match only visible numeric fields (e.g. prices).
   - Bale messages: never include Code or Supplier (Staff may be in the Bale group).
   - Change history: changes to Code or Supplier are filtered out of Staff's view.
5. **Incomplete Products (Admin page):** lists every product whose Code **or** Supplier is NULL/empty. Admin opens a product, fills in the missing fields, and saves. It then disappears from the list automatically (computed by query, no manual flag).
6. **Search:** multi-word queries (e.g. «شیر کم چرب»). Every keyword must match. Persian/Arabic character and digit normalization.
7. **Voice search:** a microphone button uses the Web Speech API (`fa-IR`) to transcribe speech into the search box and run the search.
8. **Excel export:** role-aware columns (see item 4).
9. **Change history:** an audit trail of product changes (who, when, what), role-filtered.
10. **Bale notifications:** on product add/edit/delete only, following the V2 rules. Admin-only configuration. If not configured, the app **skips silently** (no errors shown to users, no failed requests).
11. **Server-side backups:** automated PostgreSQL backups to a secure server directory, with an Admin dashboard to view, trigger, download, and manage them. Schedule and retention are configurable.
12. **Settings panel (Admin):** security policies and backup schedule are configurable at runtime and/or through environment variables.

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
| Routing / data | **React Router**, **TanStack Query**, **Axios** | Axios interceptor attaches the JWT; role-guarded routes |
| Jalali dates | **react-multi-date-picker** | Persian calendar, RTL |
| Backend | **FastAPI** on Python 3.12 | uv; ruff; mypy |
| ORM / migrations | **SQLAlchemy 2 + Alembic** | |
| Database | **PostgreSQL 16** | Single database, single store |
| Auth | JWT | Storage and refresh strategy TBD |
| Background jobs | **APScheduler** (backups), FastAPI **BackgroundTasks** (Bale) | No Redis or Celery |
| Testing | pytest + httpx · Vitest + RTL · Playwright | E2E includes RBAC and field-hiding checks |
| Tooling | pre-commit (ruff, mypy) | |
| Images | TBD | Local volume or object storage |
| Deployment | TBD | Docker Compose planned |

Monorepo structure:

```
backend/              FastAPI app (api, services, policies, models), Alembic, pyproject (uv)
frontend/             React + Vite + TS app (pnpm)
docker-compose.yml    Local dev / deployment services
README.md             This plan
```

**Design principle:** cross-cutting policies (field visibility, permissions, password/session rules, backup schedule and retention) live in **one dedicated, configurable module each**. They are not scattered through endpoints, so they can change without rewriting business logic.

## 5. Data model

### Product

| Field | Type | Rules | Visible to |
|---|---|---|---|
| `id` | PK | System-generated | All |
| `name` | text | **Required**, trimmed, non-empty | All |
| `code` | integer | Optional (NULL allowed), **digits only**, **duplicates allowed** | **Admin only** |
| `supplier` | text | Optional (NULL allowed), free text | **Admin only** |
| `purchase_price` | integer (Toman) | ≥ 0 | All |
| `purchase_price_date` | Jalali date | Updated only when `purchase_price` changes | All |
| `retail_price` | integer (Toman) | ≥ 0 | All |
| `retail_price_date` | Jalali date | Updated only when `retail_price` changes | All |
| `wholesale_price` | integer (Toman) | ≥ 0 | All |
| `wholesale_price_date` | Jalali date | Updated only when `wholesale_price` changes | All |
| `image` | path/URL | Optional | All |
| `created_at`, `updated_at` | timestamp | System-managed | All |

Rules:
- When Staff creates a product, `code` and `supplier` are stored as NULL with no validation errors.
- "Incomplete" = `code IS NULL OR supplier IS NULL OR trim(supplier) = ''`.

### Other entities (to be detailed)
- `User` (username, password hash, role, active flag, timestamps)
- `ProductHistory` (product, actor, action, field-level diff, timestamp)
- `Setting` (key/value policy settings with audit)
- `NotificationOutbox` (Bale message queue)
- `BackupRecord` (file, size, checksum, status, trigger, timestamp)

## 6. Responsive and mobile design approach

- **Mobile-first CSS** with breakpoints (exact values TBD; e.g. ≤ 600px phone, ≤ 1024px tablet, wider is desktop).
- **Navigation:** sidebar on desktop; collapsible drawer or compact top/bottom bar on mobile.
- **Product list:** full table on desktop; **condensed cards** on mobile, showing name, retail price, and a menu of secondary fields.
- **Forms:** single column on mobile, sticky primary action, correct input modes (`inputmode="numeric"` for prices and code).
- **Touch:** 44px minimum targets, spacing that prevents accidental taps.
- **RTL:** logical CSS properties (`margin-inline-start` etc.), isolation of mixed-direction text and numbers (`<bdi>`, `dir="ltr"` for numeric IDs), Persian digits in display.
- **Visual identity:** tokens from the reference (see [§2](#2-reference-project-notes)).
- **Accessibility:** visible focus, labelled controls, focus-trapped dialogs, `prefers-reduced-motion`.

## 7. Security and access-control plan

> These policies **will change over time**. Keep them configurable, centralized, and documented here.

- **Authentication:** JWT-based login. Passwords hashed with a modern algorithm (Argon2id planned). Rate limiting and lockout are configurable.
- **Authorization (RBAC):** roles `admin` and `staff`. Permissions are defined in a single policy map (role → allowed actions), not inline `if role == ...` checks.
- **Field-level security:** one policy definition (role → hidden fields) drives:
  1. response serialization (fields omitted),
  2. input validation (Staff writes to hidden fields are ignored or rejected),
  3. search (hidden fields excluded from query construction),
  4. Excel export columns,
  5. history filtering,
  6. Bale message templates (Code and Supplier are never included).
- **Configuration sources:** environment variables for secrets and deployment-level defaults; an Admin settings panel for runtime policy (precedence rules TBD).
- **Transport:** HTTPS only in production; secure headers; CORS restricted.
- **Secrets:** never committed. A `.env.example` documents the variables.
- **Auditing:** product changes and security-relevant admin actions are logged.

Details TBD: token lifetimes and refresh, storage (httpOnly cookie vs Authorization header), password policy, recovery channel, MFA, session revocation.

## 8. Backup and versioning plan

> Backup policy **will change over time**. Schedule, retention, and destination are configurable.

- **What:** PostgreSQL database (format TBD, likely `pg_dump` custom format); product images (TBD).
- **Where:** a secure server directory outside the web root (path configurable). Offsite copy TBD.
- **When:** automated schedule (configurable) plus on-demand from the Admin dashboard.
- **Retention:** configurable (e.g. keep N daily, M weekly), with automatic pruning.
- **Integrity:** checksum recorded per backup; status and size visible in the dashboard.
- **Restore:** procedure and permissions TBD (dashboard vs operator-only CLI).
- **Data versioning:** product change history (audit trail) in the database.
- **Not done:** backups are **never** sent to Bale. There is no user-facing ZIP import/export.

## 9. Bale messenger notifications

- Triggered **only** on product **add / edit / delete**, following V2 message rules.
- Message content **never** includes Code or Supplier.
- Configuration (bot token, chat id, enable flag) is **Admin-only**.
- If Bale is not configured or is disabled, notifications are **skipped silently**: no user-visible error and no failed product operation.
- Delivered through an outbox with retry so that product saves never wait on Bale.

## 10. Search and voice search

- **Multi-word search:** the query is split into keywords, and a product matches only if **every** keyword matches a visible field (AND semantics). Example: «شیر کم چرب».
- **Normalization:** Arabic and Persian characters (ي→ی, ك→ک), Persian, Arabic, and Latin digits, ZWNJ, and extra whitespace.
- **Role-aware:** Admin search may include Code and Supplier. Staff search uses only visible fields. Numeric keywords match visible numeric fields (prices), never Code.
- **Voice search:** microphone button using the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, `lang = "fa-IR"`). The transcribed text fills the search box and triggers the search. The button is hidden or disabled with a hint in unsupported browsers.

## 11. Implementation phases and checklist

- [x] **P0: Planning and repository:** private repo, README plan, decisions log
- [ ] **P1: Scaffold:** backend (FastAPI, ORM, migrations), frontend (Vite, RTL shell, fonts, tokens), Docker Compose dev environment, lint/test/CI
- [ ] **P2: Auth and policies:** users, roles, JWT, password recovery, centralized RBAC and field-visibility policy module
- [ ] **P3: Products:** CRUD, per-price Jalali dates, images, change history (role-filtered)
- [ ] **P4: Search:** multi-word search with normalization, voice search
- [ ] **P5: Admin:** Incomplete Products page, user management, settings panel
- [ ] **P6: Excel export:** role-aware columns
- [ ] **P7: Bale notifications:** outbox, Admin settings, graceful skip, no Code or Supplier
- [ ] **P8: Server-side backups:** scheduler, retention, Admin dashboard, restore procedure
- [ ] **P9: Responsive polish and QA:** compact mobile UI, accessibility, end-to-end tests
- [ ] **P10: Production deployment:** reverse proxy, TLS, monitoring, operations documentation

Each phase starts with a numbered question batch to the project owner (see [§16](#16-instructions-for-the-next-agent)).

## 12. Completed tasks

- Inspected the reference project (miniProject) and summarized it ([§2](#2-reference-project-notes)).
- Q&A batch 1 (scope, roles, field rules, data model, repo settings) answered and recorded ([§15](#15-decisions-log)).
- Wrote the initial README with the full plan.
- Created the private GitHub repo `MohammadGh-front/store-inventory-web` (MIT license) and pushed the README and `.gitignore` to `main`. The Git author is set for this repository only (not globally).

- Q&A batch 2 (tech stack) answered and recorded (D29–D37).

## 13. Pending tasks

- Add repository topics on GitHub (inventory-management, fastapi, react, postgresql, rtl, persian) and the description. The owner does this on github.com because the `gh` CLI is not installed.
- Q&A batch 3: deployment (server OS, Docker, reverse proxy, domain/TLS, CI/CD).
- Q&A batch 4: authentication details (JWT storage and lifetimes, password policy, recovery channel, MFA).
- Q&A batch 5: backups (format, schedule, retention, offsite, restore flow).
- Then phases P1–P10.

## 14. Open questions

1. Price dates: automatically set to today when a price changes, or editable with a Jalali date picker (default today)?
2. JWT: httpOnly cookie or Authorization header; access/refresh lifetimes; revocation.
3. Password recovery channel: email, SMS, Bale, or Admin-initiated reset?
4. Who creates users: Admin only? Is there a first-Admin bootstrap procedure?
5. Backups: schedule, retention counts, encryption, offsite copy, whether images are included, and who can restore.
6. Images: storage location, maximum size, allowed formats, resizing or thumbnails.
7. Change history: retention period and where it appears in the UI.
8. Excel export: exact columns, order, Jalali/Persian digit formatting, and whether it respects current filters.
9. Deployment: server OS, domain, TLS, Docker, CI/CD, monitoring.
10. Bale message format: should the exact V2 template be reused?
11. Precedence between environment variables and the Admin settings panel.
12. Voice search fallback for unsupported browsers (e.g. Firefox).
13. Bale retry: plain BackgroundTasks loses a message if Bale is down or the server restarts (V2 used an outbox with retries). Should we add a small PostgreSQL outbox table processed by APScheduler, which retries without Redis?

## 15. Decisions log

| # | Decision |
|---|---|
| D1 | Scope: port miniProject V2 core features and add new web features. |
| D2 | Keep product management (prices, Jalali dates, images), search, **Excel export only**, Persian RTL UI with Vazirmatn. |
| D3 | Remove ZIP import/export, offline activation, recovery keys, Bale backup/Excel delivery, and the Windows installer. |
| D4 | Roles: **Admin** (full access) and **Staff** (product CRUD; no Code or Supplier). |
| D5 | New product fields **Code** and **Supplier**, Admin-only. |
| D6 | Standard web authentication with standard password recovery. |
| D7 | PostgreSQL replaces SQLite. |
| D8 | Automated server-side DB backups to a secure server directory, managed from an Admin dashboard. |
| D9 | Bale is used only for product add/edit/delete notifications. Admin-only config. Silently skipped if unconfigured. |
| D10 | Single central store/warehouse; no branches. |
| D11 | Security policies and backup schedule are configurable through a settings panel and/or environment variables. |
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
| D28 | Authentication uses JWT (details pending). |
| D29 | Backend: Python 3.12, SQLAlchemy 2 + Alembic. Package manager **uv** (fallback: pip + requirements.txt). Lint/format with **ruff**. Type-check with **mypy**. |
| D30 | Runtime versions: Python 3.12, Node 22 LTS, PostgreSQL 16. |
| D31 | Frontend: **TypeScript**, React + Vite. Package manager **pnpm**. **ESLint + Prettier**. |
| D32 | Styling: **Tailwind CSS** + **shadcn/ui** (Radix). Fallback: Headless UI + Tailwind. No heavy component libraries (no MUI or Ant Design). Vazirmatn and V2 design tokens are mapped to the Tailwind theme. |
| D33 | Routing: **React Router** (latest stable), with public (login) and protected routes guarded by role. Data: **TanStack Query** + **Axios** (interceptors attach the JWT; cache invalidation after mutations). |
| D34 | Jalali date picker: **react-multi-date-picker** (Persian calendar, RTL, styled with Tailwind). |
| D35 | Background jobs: **APScheduler** inside the FastAPI process for scheduled backups. Bale notifications are sent with FastAPI **BackgroundTasks** (no Redis). Retry approach pending (see open question 13). |
| D36 | Testing: **pytest + httpx** (backend), **Vitest + React Testing Library** (frontend), **Playwright** E2E, including RBAC checks that Staff never receives Code or Supplier in the UI or network responses. |
| D37 | Monorepo: `backend/` (FastAPI, Alembic), `frontend/` (React, Vite, package.json), root `docker-compose.yml` and `README.md`. **pre-commit** hooks run ruff and mypy. |

## 16. Instructions for the next agent

Follow this process exactly. The project owner (@MohammadGh-front) requires it.

1. **Read this README fully** before doing anything. It is the source of truth.
2. **Ask before you build.** Every implementation step must be framed as **numbered questions** to the owner. Ask in focused batches (one topic at a time unless the owner asks for a full questionnaire), then **wait for answers**. Never assume missing requirements; record assumptions as open questions instead.
3. After each batch of answers:
   - add the decisions to [§15](#15-decisions-log) (next `D#` number),
   - update [§14](#14-open-questions), [§12](#12-completed-tasks), [§13](#13-pending-tasks), and the phase checklist in [§11](#11-implementation-phases-and-checklist),
   - commit and push the README.
4. **Keep README.md updated after every major step** (phase start or finish, architectural change, policy change).
5. **Respect the non-negotiables** in [§3.2](#32-non-functional-non-negotiable): server-hosted web app, fully responsive, compact mobile UI, configurable security/access/backup policies.
6. **Never expose Code or Supplier to Staff.** Enforce this on the server, and add tests for every surface listed in [§3.1](#31-functional), item 4.
7. Confirm with the owner before destructive or externally visible actions (repo settings, force pushes, data migrations, deployments).
8. Never commit secrets. Use `.env` (git-ignored) and keep `.env.example` documented.
9. The reference project lives only on the owner's machine (`C:\Project\store-inventory\miniProject`). If you cannot access it, ask the owner for files. Use it for behaviour and design reference, not as code to copy blindly.

**Current next step:** ask Q&A batch 3 (deployment). See [§13](#13-pending-tasks).

## License

MIT. See [LICENSE](LICENSE).
