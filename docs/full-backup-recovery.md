# Pemulihan backup lengkap Kurmon

Backup lengkap berjalan tiap hari pukul 03.00 WIB melalui `kurmon-full-backup.timer`.
Arsip `kurmon-full-*.tar.gpg` berisi:

- `database.dump`: seluruh database PostgreSQL dalam format `pg_dump -Fc`.
- `application.tar.gz`: kode aplikasi, `docker-compose.yml`, `.env`, dan direktori `data`.
- `manifest.json`: waktu dan commit aplikasi.

Arsip dienkripsi dengan GPG AES-256 sebelum diunggah ke Shared Drive. Kunci
pemulihan disimpan di `/root/kurmon-recovery.key` pada server, bukan dalam
arsip atau Git. **Simpan salinan kunci ini di tempat aman di luar server.**
Tanpa kunci itu, arsip tidak bisa dipulihkan jika server hilang.

## Uji pemulihan di server terpisah

1. Unduh satu arsip dari folder backup Shared Drive dan siapkan salinan kunci
   pemulihan di komputer/server pemulihan. Jangan unggah kunci ke folder yang
   sama dengan arsip.
2. Dekripsi dan periksa isi:

   ```bash
   mkdir -m 700 restore-work
   gpg --batch --pinentry-mode loopback --passphrase-file ./kurmon-recovery.key \
     --decrypt --output restore-work/bundle.tar kurmon-full-YYYYMMDDTHHMMSSZ-COMMIT.tar.gpg
   tar -tf restore-work/bundle.tar
   tar -xf restore-work/bundle.tar -C restore-work
   docker run --rm -i postgres:16-alpine pg_restore --list < restore-work/database.dump > /dev/null
   ```

3. Pada server **baru yang kosong**, ekstrak aplikasi ke `/opt/kurmon`:

   ```bash
   mkdir -p /opt/kurmon
   tar -xzf restore-work/application.tar.gz -C /opt/kurmon
   cd /opt/kurmon
   docker compose up -d db
   docker compose exec -T db sh -c 'exec pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-acl' \
     < /path/to/restore-work/database.dump
   docker compose up -d --build
   ```

4. Periksa kesehatan aplikasi, login admin, data siswa, absensi, dan jumlah
   tabel sebelum mengalihkan domain ke server baru. Sertifikat TLS dan
   pengaturan reverse proxy di luar `/opt/kurmon` perlu dipasang terpisah.

Jangan jalankan `pg_restore --clean` pada server produksi yang masih berisi
data tanpa rencana pemulihan yang jelas; perintah itu mengganti isi database.

## Operasional

```bash
systemctl status kurmon-full-backup.timer
systemctl status kurmon-full-backup.service
journalctl -u kurmon-full-backup.service -n 100 --no-pager
```

Arsip terenkripsi lokal yang berumur lebih dari tujuh hari dibersihkan hanya
setelah unggahan sukses. Arsip di Shared Drive disimpan sebagai versi terpisah
dan tidak dihapus otomatis. Untuk membatasi dampak akun server yang disusupi,
beri service account peran **Contributor** pada Shared Drive: peran ini dapat
mengunggah tetapi tidak dapat memindahkan atau menghapus file.
