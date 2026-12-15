#!/usr/bin/env bash
set -Eeuo pipefail

REPO_DIR=/opt/kurmon
STATE_DIR=/var/lib/kurmon-auto-deploy
STATE_FILE="$STATE_DIR/last-commit"
SERVICE_FILE=/etc/systemd/system/kurmon-auto-deploy.service
TIMER_FILE=/etc/systemd/system/kurmon-auto-deploy.timer

log() { printf '[kurmon-deploy] %s\n' "$*"; }
die() { printf '[kurmon-deploy] ERROR: %s\n' "$*" >&2; exit 1; }

check_prerequisites() {
  [[ $EUID -eq 0 ]] || die 'Jalankan sebagai root.'
  [[ -d "$REPO_DIR/.git" ]] || die "Repo tidak ditemukan di $REPO_DIR."
  [[ -f "$REPO_DIR/.env" ]] || die "File $REPO_DIR/.env tidak ditemukan."
  command -v git >/dev/null || die 'git tidak tersedia.'
  command -v flock >/dev/null || die 'flock tidak tersedia.'
  command -v curl >/dev/null || die 'curl tidak tersedia.'
  command -v docker >/dev/null || die 'Docker tidak tersedia.'
  docker compose version >/dev/null 2>&1 || die 'Docker Compose tidak tersedia.'
  [[ $(git -C "$REPO_DIR" branch --show-current) == main ]] || die 'Repo VPS harus berada di branch main.'
}

check_clean_tree() {
  git -C "$REPO_DIR" diff --quiet || die 'Ada perubahan lokal di VPS. Deploy dihentikan agar data tidak tertimpa.'
  git -C "$REPO_DIR" diff --cached --quiet || die 'Ada perubahan staged di VPS. Deploy dihentikan.'
}

deploy() {
  check_prerequisites
  exec 9> /run/kurmon-auto-deploy.lock
  flock -n 9 || { log 'Deploy lain masih berjalan; lewati.'; exit 0; }
  check_clean_tree
  cd "$REPO_DIR"
  git fetch --quiet origin main
  local current target previous
  current=$(git rev-parse HEAD)
  target=$(git rev-parse FETCH_HEAD)
  previous=$(cat "$STATE_FILE" 2>/dev/null || true)
  if [[ "$current" == "$target" && "$previous" == "$target" && ${1:-} != --force ]]; then
    log "Tidak ada commit baru (${current:0:12}); build dilewati."
    return
  fi
  git merge-base --is-ancestor HEAD FETCH_HEAD || die 'Branch VPS dan origin/main berbeda; perlu pemeriksaan manual.'
  if [[ "$current" != "$target" ]]; then
    git merge --ff-only FETCH_HEAD
  fi
  export DEPLOY_COMMIT DEPLOY_COMMIT_DATE
  DEPLOY_COMMIT=$(git rev-parse HEAD)
  DEPLOY_COMMIT_DATE=$(git log -1 --format=%cI)
  log "Build dan jalankan backend/frontend pada commit ${DEPLOY_COMMIT:0:12}..."
  docker compose up -d --build backend frontend
  local ready=0
  for _ in {1..15}; do
    if curl -fsS --max-time 3 http://127.0.0.1:4174/api/version >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 2
  done
  [[ $ready -eq 1 ]] || die 'Backend belum merespons /api/version. Cek: docker compose logs backend'
  mkdir -p "$STATE_DIR"
  printf '%s\n' "$DEPLOY_COMMIT" > "$STATE_FILE"
  log "Selesai. Commit aktif: ${DEPLOY_COMMIT:0:12}"
}

install_timer() {
  check_prerequisites
  command -v systemctl >/dev/null || die 'systemd tidak tersedia.'
  check_clean_tree
  log 'Memasang versi terbaru dari origin/main...'
  git -C "$REPO_DIR" fetch --quiet origin main
  git -C "$REPO_DIR" merge-base --is-ancestor HEAD FETCH_HEAD || die 'Branch VPS dan origin/main berbeda; perlu pemeriksaan manual.'
  git -C "$REPO_DIR" merge --ff-only FETCH_HEAD
  cat > "$SERVICE_FILE" <<'EOF'
[Unit]
Description=Kurmon automatic deployment after new Git commit
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
WorkingDirectory=/opt/kurmon
ExecStart=/bin/bash /opt/kurmon/scripts/auto-deploy.sh
TimeoutStartSec=15min
EOF
  cat > "$TIMER_FILE" <<'EOF'
[Unit]
Description=Check Kurmon updates every 2 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=2min
AccuracySec=30s
Unit=kurmon-auto-deploy.service

[Install]
WantedBy=timers.target
EOF
  systemctl daemon-reload
  log 'Menjalankan deploy pertama...'
  bash "$REPO_DIR/scripts/auto-deploy.sh" --force
  systemctl enable --now kurmon-auto-deploy.timer
  log 'Timer aktif. Periksa dengan: systemctl status kurmon-auto-deploy.timer'
}

case ${1:-} in
  --install) install_timer ;;
  --force|'') deploy "${1:-}" ;;
  *) die 'Gunakan --install untuk pemasangan atau tanpa argumen untuk cek pembaruan.' ;;
esac
