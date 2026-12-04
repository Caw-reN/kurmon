#!/usr/bin/env bash
set -e

echo "==> 1. Mengambil pembaruan dari GitHub (origin main)..."
git pull --ff-only origin main

export DEPLOY_COMMIT="$(git rev-parse HEAD)"
export DEPLOY_COMMIT_DATE="$(git log -1 --format=%cI)"

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1 && \
  { [ -n "$(docker compose ps -q backend 2>/dev/null)" ] || ! command -v pm2 >/dev/null 2>&1; }; then
  echo "==> 2. Build dan jalankan Docker dengan commit ${DEPLOY_COMMIT:0:12}..."
  docker compose up -d --build
elif command -v pm2 >/dev/null 2>&1; then
  echo "==> 2. Sinkronisasi dependensi dan build produksi..."
  npm ci
  npm run build
  echo "==> 3. Restart service PM2..."
  pm2 restart all --update-env
else
  echo "Tidak ditemukan Docker Compose atau PM2 untuk deploy." >&2
  exit 1
fi

echo "Selesai! Commit terpasang: ${DEPLOY_COMMIT:0:12}"
