#!/bin/sh
# Install as /etc/letsencrypt/renewal-hooks/deploy/store-inventory-reload.
set -eu
cd /opt/store-inventory
docker compose -f docker-compose.yml -f compose.https.yml exec -T nginx nginx -t
docker compose -f docker-compose.yml -f compose.https.yml exec -T nginx nginx -s reload
