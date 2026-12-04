#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

APP_DIR="${KURMON_APP_DIR:-/opt/kurmon}"
BACKUP_DIR="$APP_DIR/server/full-backups"
KEY_FILE="${KURMON_RECOVERY_KEY_FILE:-/root/kurmon-recovery.key}"
mkdir -p "$BACKUP_DIR"

exec 9>"$BACKUP_DIR/.backup.lock"
flock -n 9 || { echo 'Backup lengkap lain sedang berjalan.' >&2; exit 1; }
test -s "$KEY_FILE" || { echo 'Kunci pemulihan belum tersedia.' >&2; exit 1; }
for binary in docker tar gpg sha256sum; do
  command -v "$binary" >/dev/null || { echo "Perintah $binary tidak ditemukan." >&2; exit 1; }
done

WORK_DIR="$(mktemp -d "$BACKUP_DIR/.work.XXXXXXXX")"
cleanup() {
  case "$WORK_DIR" in "$BACKUP_DIR"/.work.*) rm -rf -- "$WORK_DIR" ;; esac
}
trap cleanup EXIT

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FULL_COMMIT="$(git -C "$APP_DIR" rev-parse HEAD)"
COMMIT="${FULL_COMMIT:0:7}"
NAME="kurmon-full-$STAMP-$COMMIT.tar.gpg"

# pg_dump -Fc menghasilkan snapshot konsisten dan dapat dipulihkan dengan pg_restore.
docker exec kurmon_db sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-acl' > "$WORK_DIR/database.dump"
test -s "$WORK_DIR/database.dump"
docker exec -i kurmon_db pg_restore --list < "$WORK_DIR/database.dump" > /dev/null

# Simpan kode dan konfigurasi runtime, tetapi jangan menyertakan backup lama
# atau direktori hasil build yang bisa dibuat ulang dari kode sumber.
tar -C "$APP_DIR" \
  --exclude='./.git' --exclude='./node_modules' --exclude='./dist' \
  --exclude='./server/backups' --exclude='./server/full-backups' \
  --exclude='./tmp' --exclude='./temp' --exclude='./scratch' \
  -czf "$WORK_DIR/application.tar.gz" .
tar -tzf "$WORK_DIR/application.tar.gz" > /dev/null
test -s "$WORK_DIR/application.tar.gz"

printf '{"format":1,"created_at_utc":"%s","commit":"%s","contents":["database.dump","application.tar.gz"]}\n' \
  "$STAMP" "$COMMIT" > "$WORK_DIR/manifest.json"
tar -C "$WORK_DIR" -cf "$WORK_DIR/bundle.tar" manifest.json database.dump application.tar.gz

gpg --batch --yes --pinentry-mode loopback --passphrase-file "$KEY_FILE" \
  --cipher-algo AES256 --compress-algo none --symmetric \
  --output "$WORK_DIR/$NAME" "$WORK_DIR/bundle.tar"
gpg --batch --yes --pinentry-mode loopback --passphrase-file "$KEY_FILE" \
  --decrypt --output - "$WORK_DIR/$NAME" 2>/dev/null | tar -tf - > /dev/null

mv -- "$WORK_DIR/$NAME" "$BACKUP_DIR/$NAME"
sha256sum "$BACKUP_DIR/$NAME" > "$BACKUP_DIR/$NAME.sha256"
docker exec kurmon_backend node /app/scripts/upload-full-backup.mjs "/app/server/full-backups/$NAME"

# Retensi lokal hanya untuk arsip lengkap yang sudah diunggah. Versi di Drive
# tidak dihapus otomatis agar snapshot sebelum insiden tetap tersedia.
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'kurmon-full-*.tar.gpg' -mtime +7 -delete
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'kurmon-full-*.tar.gpg.sha256' -mtime +7 -delete
echo "Backup lengkap selesai: $NAME"
