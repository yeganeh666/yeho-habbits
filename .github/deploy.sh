#!/bin/bash
# Receive a verified Next.js standalone bundle from pull.sh.
set -euo pipefail
cd /opt/yeho-habbits
exec 9>deploy.lock
flock -w 180 9
release=$(mktemp -d "$PWD/release.XXXXXXXX")
chown 1000:1000 "$release"
docker run --rm -i --network none --user node -v "$release:/app" node:22-alpine tar xzf - -C /app
test -f "$release/server.js"
test -f "$release/.next/server/app/api/account/[action]/route.js"
test -f "$release/.next/server/app/api/store/[...path]/route.js"

cd /opt/yeganeh/yeho-independent
test -s app.env && test -s store.env
override=compose.override.yaml
if [[ -f $override ]]; then
  grep -qx '# Managed by yeho-habbits' "$override"
  cp "$override" "$release.previous"
fi
cat > "$override.new" <<YAML
# Managed by yeho-habbits
services:
  app:
    image: node:22-alpine
    user: node
    working_dir: /app
    command: ["node", "server.js"]
    volumes:
      - "$release:/app:ro"
    environment:
      HOSTNAME: 0.0.0.0
      PORT: "3000"
      NODE_ENV: production
    healthcheck:
      test: ["CMD", "wget", "-qO", "/dev/null", "http://127.0.0.1:3000/api/account/session"]
      interval: 5s
      timeout: 4s
      retries: 6
YAML
mv "$override.new" "$override"
apply_app() {
  docker compose up -d --no-deps --pull never --wait --wait-timeout 75 app
}
check_db() {
  docker compose exec -T app node -e '
    const client = new (require("pg").Client)({
      connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000,
      query_timeout: 5000
    });
    client.connect().then(() => client.query("SELECT id FROM auth.users LIMIT 0"))
      .then(() => client.end()).catch(() => process.exit(1));
  '
}
if apply_app && check_db && curl -fsS --max-time 10 -o /dev/null http://127.0.0.1:18312/login; then
  ln -sfn "$release" /opt/yeho-habbits/current
  echo "Healthy release ${release##*/}"
  find /opt/yeho-habbits -maxdepth 1 -type d -name 'release.????????' ! -samefile "$release" -mtime +3 -exec rm -rf -- {} +
  exit 0
fi
echo 'Deployment failed, restoring previous app' >&2
if [[ -f $release.previous ]]; then
  mv "$release.previous" "$override"
else
  rm "$override"
fi
apply_app
exit 1
