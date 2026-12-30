#!/bin/bash
# Runs on the server as root, sent by .github/workflows/aws-deploy.yml. Installs one release:
# settings from Parameter Store, images, migrations, containers. If the new containers do not become
# healthy, the previous release is started again. The database is never rolled back.
#
#   deploy.sh <staging|prod> <region> <registry> <release>     (compose.yml in the same folder)
set -euo pipefail
umask 077

environment=$1 region=$2 registry=$3 release=$4
root=/opt/haat
source_dir=$(cd "$(dirname "$0")" && pwd)

exec 9> "$root/deploy.lock"
flock -n 9 || { echo "Another deploy is running."; exit 1; }

# One folder per deploy, so a rollback also gets the settings that release ran with.
dir="$root/releases/$(date -u +%Y%m%d%H%M%S)-$release"
mkdir -p "$dir"
cp "$source_dir/compose.yml" "$dir/compose.yml"

# Writes the /haat/<environment>/<group>/NAME parameters as NAME=value lines.
settings() {
  aws ssm get-parameters-by-path --region "$region" --path "/haat/$environment/$1" --with-decryption --output json |
    jq -r '.Parameters[] | if (.Value | test("\n")) then error("\(.Name) has a line break") else "\(.Name | split("/") | last)=\(.Value)" end'
}
settings api > "$dir/api.env"
settings web > "$dir/web.env"
settings compose > "$dir/compose.env"
for name in DATABASE_URL DIRECT_URL JWT_ACCESS_SECRET JWT_REFRESH_SECRET CRON_SECRET; do
  grep -q "^$name=." "$dir/api.env" || { echo "Missing parameter: /haat/$environment/api/$name"; exit 1; }
done
for name in TUNNEL_TOKEN REDIS_HTTP_TOKEN WEB_PROXY_SECRET; do
  # Compose expands these, so only characters it leaves alone are allowed.
  grep -qE "^$name=[A-Za-z0-9+/=_.-]+$" "$dir/compose.env" || { echo "Missing or unusable parameter: /haat/$environment/compose/$name"; exit 1; }
done
cat >> "$dir/compose.env" <<IMAGES
ENV_DIR=$dir
API_IMAGE=$registry/haat/$environment/api:$release
API_TOOLS_IMAGE=$registry/haat/$environment/api:$release-tools
WEB_IMAGE=$registry/haat/$environment/web:$release
PORTAL_IMAGE=$registry/haat/$environment/portal:$release
IMAGES

compose() { # <release folder> <arguments...>
  local folder=$1
  shift
  docker compose --env-file "$folder/compose.env" -f "$folder/compose.yml" "$@"
}
start() { compose "$1" up -d --wait --wait-timeout 240 --remove-orphans --quiet-pull; }

aws ecr get-login-password --region "$region" | docker login --username AWS --password-stdin "$registry" > /dev/null 2>&1
echo "Pulling images"
compose "$dir" --profile tools pull --quiet

echo "Applying migrations"
compose "$dir" run --rm migrate

previous=$(readlink "$root/current" || true)
echo "Starting $release"
if ! start "$dir"; then
  compose "$dir" ps -a --format 'table {{.Service}}\t{{.Status}}'
  if [ -n "$previous" ]; then
    echo "Not healthy. Starting the previous release again: $(basename "$previous")"
    start "$previous"
  fi
  echo "Deploy failed. Read the logs on the server: docker logs haat-api-1"
  exit 1
fi

ln -sfn "$dir" "$root/current"
echo "Running: $release"
