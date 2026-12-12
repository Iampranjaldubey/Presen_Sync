#!/bin/sh
set -e
# Apply migrations on every start; Alembic skips the ones already applied.
alembic upgrade head
if [ "$SEED_DEMO" = "true" ]; then
  python -m app.cli seed-demo
fi
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="${FORWARDED_ALLOW_IPS:-127.0.0.1}"
