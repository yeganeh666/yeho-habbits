#!/bin/bash
# Receives a verified standalone archive on stdin.
set -euo pipefail
cd /opt/yeho-habbits
exec 9>deploy.lock
flock -w 180 9
release=$(mktemp -d "$PWD/release.XXXXXXXX")
chown 1000:1000 "$release"
docker run --rm -i --network none --user node -v "$release:/app" node:22-alpine tar xzf - -C /app
test -f "$release/server.js"
start() {
  docker run -d --name habitly-fa --restart unless-stopped --user node \
    --env-file .env -e HOSTNAME=0.0.0.0 -e PORT=3000 -e NODE_ENV=production \
    -v "$1:/app:ro" -w /app -p 127.0.0.1:3000:3000 \
    --health-cmd='wget -qO /dev/null http://127.0.0.1:3000/login' \
    --health-interval=10s --health-timeout=4s node:22-alpine node server.js
}
if [ -L current ]; then docker rm -f habitly-fa; fi
if start "$release"; then
  for i in {1..30}; do
    if [ "$(docker inspect -f '{{.State.Health.Status}}' habitly-fa)" = healthy ]; then
      ln -sfn "$release" current
      find . -maxdepth 1 -type d -name "release.????????" ! -samefile "$release" -mtime +3 -exec rm -rf -- {} +
      echo "Healthy release ${release##*/}"
      exit 0
    fi
    sleep 2
  done
  docker rm -f habitly-fa
fi
if [ -L current ]; then start "$(readlink -f current)"; fi
exit 1
