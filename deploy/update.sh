#!/bin/sh
# Builds and starts the app from the code in this checkout. Run as root; safe to repeat.
# Never runs the seed: it creates accounts with published passwords.
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
DATA=/opt/feedback-board-data
COMPOSE="docker compose -f $ROOT/deploy/compose.yaml"

# The database password is made once, on the server, and reused after that.
mkdir -p "$DATA"
chmod 700 "$DATA"
if [ ! -f "$DATA/db.env" ]; then
  (
    umask 077
    PW=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
    {
      echo "POSTGRES_PASSWORD=$PW"
      echo "DATABASE_URL=postgres://feedback:$PW@db:5432/feedback"
    } > "$DATA/db.env.tmp"
    mv "$DATA/db.env.tmp" "$DATA/db.env"
  )
fi
chmod 600 "$DATA/db.env"

cd "$ROOT"
$COMPOSE build
$COMPOSE up -d --wait db
$COMPOSE run --rm api node dist/scripts/migrate.js
$COMPOSE up -d --remove-orphans api web
docker image prune -f >/dev/null
$COMPOSE ps
