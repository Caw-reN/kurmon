#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

APP_DIR="${KURMON_APP_DIR:-/opt/kurmon}"
KEY_FILE="${KURMON_RECOVERY_KEY_FILE:-/root/kurmon-recovery.key}"
test "$(id -u)" -eq 0 || { echo 'Instalasi timer memerlukan root.' >&2; exit 1; }
test -f "$APP_DIR/scripts/full-backup.sh"

if [ ! -e "$KEY_FILE" ]; then
  openssl rand -hex 32 > "$KEY_FILE"
fi
chmod 600 "$KEY_FILE"
test -s "$KEY_FILE"

install -m 0644 "$APP_DIR/scripts/kurmon-full-backup.service" /etc/systemd/system/
install -m 0644 "$APP_DIR/scripts/kurmon-full-backup.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now kurmon-full-backup.timer
echo "Timer backup aktif. Simpan salinan kunci pemulihan $KEY_FILE di luar server."
