# P8 backup operations

Current access follows D218–D220: backup/S3 APIs and the `/developer/backups` and `/developer/settings` pages are Developer-only. Admin/Staff/Guest receive 404. Confirmed deletion, streamed S3 recovery and protected safety operations are documented in [DEVELOPER.md](../DEVELOPER.md).

## Configure and upgrade

1. Retain the existing `SETTINGS_ENCRYPTION_KEY`. Generate a separate long random `BACKUP_ENCRYPTION_KEY` (at least 32 characters, no newline) and save it in the server's ignored `.env`. Store recoverable copies of **both** keys separately from the backup disk. The backup key encrypts archives; the settings key decrypts the saved Bale and S3 credentials after recovery. An empty backup key disables backup creation without stopping the API.
2. Set `BACKUP_HOST_DIR` to a host directory outside the web root, for example `/srv/store-inventory-backups`. On the Linux server, create it with mode `0700` and ownership `10001:10001` before starting the non-root backend container. This host directory contains encrypted archives, private temporary working directories, and restore journals. It must not be served by nginx.
3. Build the backend image. GnuPG and **PostgreSQL 16** client tools are installed in both development and production targets. Apply `alembic upgrade head` through the normal owner-approved deployment process; migration `0006_backups` creates backup records and the S3 outbox; `0007_developer_role` adds the distinct role and audit details. Do not serve product writes from the new code against the old schema.
4. Restart the backend after changing environment variables. `BACKUP_COMMAND_TIMEOUT_SECONDS` defaults to 1800 per external command; `BACKUP_MAX_UNPACKED_BYTES` defaults to 20 GiB and bounds archive extraction and the inner SQL gzip separately.

The scheduler checks the configured local time every minute, including after process restarts. The default is 02:00 Asia/Tehran, once per local calendar day. The Developer may change the time, IANA timezone, retention days, and S3 configuration. Retention defaults to 30 days. Manual requests wake the worker and return a durable job immediately.

## Developer API contract

All routes require the centralized `backup:manage` permission (Developer only), cookie authentication, and the existing CSRF protection for writes. Responses and downloads use no secret keys or raw subprocess/SDK errors.

| Route | Behavior |
| --- | --- |
| `GET /api/backups?offset=0&limit=50` | Newest first; `items` and `next_offset`. Each item includes local status/stage, attempts, size/SHA-256, timestamps, safe error codes, and separate S3 status/attempts/errors. |
| `POST /api/backups` | `202` with the manual job. If a job is pending/running, returns that existing job and its progress. Missing/invalid backup key gives `503 backup_not_configured`. |
| `GET /api/backups/{id}` | Poll durable progress: queued, waiting for writes, dumping database, packing images, encrypting, complete, retry wait, or failed. No fabricated completion percentage. |
| `GET /api/backups/{id}/download` | Successful local encrypted archive only; `Cache-Control: no-store`. |
| `GET /api/backups/settings` | `{config, available}`. Time, timezone, retention, S3 enable/endpoint/bucket/region, and masked access/secret keys. |
| `PATCH /api/backups/settings` | Partial updates. `********` preserves each saved secret; blank values clear it while S3 is disabled. Saved configuration is Fernet-encrypted. Enabling S3 requires complete configuration. |
| `DELETE /api/backups/{id}` | Confirmation and current password required; queues the allowlisted host helper to delete local and S3 copies, preserving safety holds and durable partial-failure retry. |
| `POST /api/backups/{id}/retry-upload` | Failed S3 uploads only; reset the three-attempt upload budget. Refreshes credentials from the current settings when endpoint and bucket match the original destination. If the destination changed, returns `409 s3_destination_changed`; create a new backup for the new destination. |

Catalog/Bale settings remain in Admin Settings. Dedicated backup settings live at `/developer/settings`. Product/image changes still map `backup_in_progress` to a Persian retry message while browsing remains available.

## Creation, retries, alerts and retention

- PostgreSQL advisory locks serialize backup jobs across replicas. Product transactions take a shared lock; the backup takes an exclusive lock after already-running writes drain. Image requests retain a separate shared lock through post-commit file cleanup. New product/image changes return `503 backup_in_progress` with `retry_after_seconds` while the snapshot is being created.
- Each successful encrypted file is named `backup_YYYY-MM-DD_HH-mm-ss.tar.gz.gpg` (UTC) inside its UUID job directory. It contains a gzipped SQL dump, all stored product images, and a versioned checksum manifest. Files are written privately, then atomically published. Plaintext temporary directories are removed on normal exit; a later exclusive worker pass removes orphaned work directories after a hard crash.
- Below 10% free space, creation fails safely. Scheduled backups have **three attempts total**, 15 minutes apart. Manual backups have **one attempt**: the Developer sees the failure immediately and can fix the cause and start a new job. Failed or interrupted work never takes down the API.
- S3 upload is independent of local success. The SDK streams the archive, verifies its stored size/SHA-256 metadata, uses 10-second connect/read timeouts, and has no hidden SDK retries. The durable outbox permits three upload attempts, five minutes apart. Requests are processed by priority and creation time. A dead worker's processing row is recovered under the exclusive worker lock.
- Each S3 job retains an encrypted destination snapshot. Retention therefore deletes the original offsite object even if the Developer later changes the active bucket or credentials. Deletion failures remain durable and are retried; the dashboard reports the safe error code.
- Critical local failures/low disk and exhausted S3 retries use the existing priority-1 Bale outbox. S3 incident alerts occur at most once per seven days until a later successful upload; one recovery message is sent only if the Bale worker confirmed actual delivery of a failure alert. That acknowledgement survives outbox pruning. If S3 recovers before an alert was delivered, queued failures/reminders are ignored and no recovery message is sent. An in-flight Bale request finishes before recovery handling decides which notification is appropriate. Successful local backups send no Bale message. Alerts contain job IDs and safe reason codes, never inventory fields, keys, or backup files.

## Restore: stop the API first

Use only a trusted archive created by this application. A PostgreSQL SQL dump executes SQL during restore. Test a downloaded archive in an isolated database/media environment before using it for production recovery. Restore with the application version/schema that created the archive; handle any later upgrade as a separate Developer deployment.

On the server, use the active production composition and release images; never include the development override. After host-helper deployment, use its recorded active release directory, the original private `.env` and matching SHA image overrides (see [DEVELOPER.md](../DEVELOPER.md)). The commands below show the initial three-file production composition. Stop **every** backend replica and allow running background work to finish. Do not stop PostgreSQL. For the standard single backend:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml stop --timeout 7200 backend
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml run --rm --no-deps backend \
  python backup.py restore /data/backups/JOB_UUID/backup_YYYY-MM-DD_HH-mm-ss.tar.gz.gpg \
  --confirm-database store_inventory
```

Replace the archive path and database name with the intended target. `--confirm-database` must match `POSTGRES_DB`. The CLI also refuses to restore while a live API process holds its database presence lock or a backup worker is active. The app remains unavailable throughout restore and verification.

Before changing data, the CLI creates an encrypted `pre-restore_YYYY-MM-DD_HH-mm-ss.tar.gz.gpg` safety archive in `restores/RESTORE_UUID/`. It validates archive members, manifest hashes, and extraction limits before running SQL. It restores the database in a single transaction with errors stopping execution, replaces images, then checks the database and referenced image files. The archive is not allowed to contain links, traversal paths, devices, duplicate members, or unexpected filenames.

The CLI returns a restore ID. Its private journal is outside the database at `restores/RESTORE_UUID.json`, so restoring an older database cannot erase the safety hold or failure report. A separate `metadata.json` beside each encrypted local archive lets restore reconcile the backup catalog with actual files, including jobs completed after the restored database snapshot. These sidecars contain no plaintext credentials. If only a downloaded archive is available on a fresh server, the CLI reconstructs its own completed job from the verified snapshot. Keep the whole host backup directory when migrating servers.

API and restore processes also hold a shared/exclusive filesystem presence lock in this directory, independent of PostgreSQL connectivity. Every replica must mount the **same** backup directory. Do not remove the presence-lock file while any process is running. After successful verification, restart the backend:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml up -d backend
```

Once the Developer has verified stable operation, explicitly release the safety hold:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml run --rm --no-deps backend \
  python backup.py confirm-stable RESTORE_UUID
```

The safety archive is eligible for automatic deletion only when the restore succeeded, the Developer confirmed stability, **and** 30 days have passed since restore started. It remains protected indefinitely until confirmation, even beyond 30 days. The Developer's ordinary retention setting never shortens this minimum or releases the hold.

## Failed or interrupted restore

There is **no automatic rollback**. Keep the API stopped. Preserve the encrypted safety archive and JSON journal (including the failed stage and safe error code). A failed/running unresolved journal prevents API startup even after the failed CLI process exits. List incidents with:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml run --rm --no-deps backend python backup.py list-restores
```

Investigate and take explicit manual recovery action, potentially restoring the retained safety archive with the same stopped-API procedure. After recovery is complete, the Developer can verify the database/images and acknowledge the original failed incident:

```sh
docker compose -f docker-compose.yml -f compose.https.yml -f compose.developer.yml run --rm --no-deps backend \
  python backup.py resolve-failure FAILED_RESTORE_UUID
```

This permits API startup after recovery. It **does not** make a failed restore's safety archive eligible for automatic deletion. Retain it for Developer review. Do not restart the API merely because the CLI process exited.

## Verification

Automated tests use a separate test database and temporary media/archive directories. They run actual PostgreSQL dumps, actual GnuPG encryption/decryption, and database/image restores; exercise wrong keys, unsafe archives, interrupted/failed operations, retention holds, concurrency, retries, alerts and graceful shutdown; and apply/downgrade/reapply migrations in a separate disposable database. S3 HTTP is stubbed, and Bale calls are mocked.

Before production (P10), configure a real S3 provider, upload an encrypted backup, download it, and perform an isolated recovery check. This manual test remains on the README checklist; CI never uses production credentials or sends real Bale messages.

Tool references: [PostgreSQL pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html), [GnuPG batch passphrase options](https://www.gnupg.org/documentation/manuals/gnupg/GPG-Esoteric-Options.html), [Boto3 retry configuration](https://docs.aws.amazon.com/boto3/latest/guide/retries.html).
