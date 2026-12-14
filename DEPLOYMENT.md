# Production deployment

Server: `94.184.19.38`; checkout: `/opt/store-inventory`.
Names: `aziin-shop.ir` and `www.aziin-shop.ir`.

Use **both explicit production files** for every server command below. Never load
the development override. Preserve the existing root-owned, mode-0600 `.env` and
the encryption keys; do not copy development credentials or regenerate keys.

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
docker compose -f docker-compose.yml -f compose.https.yml build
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
docker compose -f docker-compose.yml -f compose.https.yml config --quiet
docker compose -f docker-compose.yml -f compose.https.yml up -d --wait db
docker compose -f docker-compose.yml -f compose.https.yml run --rm --no-deps backend alembic upgrade head
docker compose -f docker-compose.yml -f compose.https.yml up -d --no-build --pull never
docker compose -f docker-compose.yml -f compose.https.yml exec -T nginx nginx -t
```

For subsequent migrations, stop the backend before migrating; preserve the
database, media volumes and backup directory. Never use `down -v` on production.
Follow the separate safety/restore procedure in `backend/BACKUPS.md` if recovery
is needed.

## First Admin and verification

The owner runs this interactive command on the server and chooses a display name
and password. The account must change that password at first login:

```sh
cd /opt/store-inventory
docker compose -f docker-compose.yml -f compose.https.yml exec backend python manage.py create-admin admin
```

```sh
curl --fail https://aziin-shop.ir/api/health
curl --fail https://www.aziin-shop.ir/api/health
curl -I http://aziin-shop.ir/
curl -I https://aziin-shop.ir/
docker compose -f docker-compose.yml -f compose.https.yml ps
```

Health and frontend availability do not close the README's remaining manual
checks (phone speech, S3, Bale, backup integration, accessibility). Keep those
open until verified. Complete SSH-key/sudo-user hardening and retain recoverable
copies of the encryption keys outside the backup storage before operational use.
