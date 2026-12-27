#!/bin/sh
# Remote deploy step for the web app, run on the VPS by .github/workflows/deploy-web.yml
# once it has loaded the image freemathcamp-web:<tag> (or by hand from /var/www/freemathcamp
# to go back to an earlier one: `sh deploy/vps-web.sh <tag>`; `docker images freemathcamp-web`
# lists what is kept). Points `latest` at that image and swaps the container once the new
# one is healthy.
set -eu

cd "$(dirname "$0")/.."

tag="${1:?usage: vps-web.sh <image tag>}"

if [ ! -f .env ]; then
  echo "Missing .env in $(pwd). Create it on the server before deploying." >&2
  exit 1
fi

if ! docker image inspect "freemathcamp-web:$tag" >/dev/null 2>&1; then
  echo "No image freemathcamp-web:$tag on this server. Load it first." >&2
  exit 1
fi

# The same lock as deploy/vps.sh, so an API deploy and a web deploy take turns.
lock="/tmp/freemathcamp-deploy.lock"
if command -v flock >/dev/null 2>&1; then
  exec 9>"$lock"
  flock 9
fi

compose="docker compose -f docker-compose.prod.yml --env-file .env"

docker tag "freemathcamp-web:$tag" freemathcamp-web:latest
$compose up -d --no-deps --no-build --wait web
$compose ps web

# Keep the three newest builds for going back; drop the rest.
docker images freemathcamp-web --format '{{.CreatedAt}}\t{{.Tag}}' |
  grep -v "$(printf '\t')latest$" | sort -r | tail -n +4 | cut -f2 |
  while read -r old; do docker rmi "freemathcamp-web:$old" >/dev/null || true; done
docker image prune -f >/dev/null
