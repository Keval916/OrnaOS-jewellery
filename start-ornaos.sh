#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "Starting OrnaOS on Linux..."
npx prisma migrate deploy || npx prisma db push
if [ ! -f ".next-prod/BUILD_ID" ]; then
  npm run build
fi

npm run worker &
WORKER_PID=$!
trap "kill $WORKER_PID 2>/dev/null || true" EXIT

npm run start
