# Threat model: Kurmon (KG2 School Academic & Attendance Platform)
<!-- threat-model-format: 1 -->

## System
Kurmon is a single-tenant school academic, biometric attendance (Hikvision), student discipline, and internship (PKL) web application operated by SMK Karya Guna 2 Bekasi (`school.smkkg2.sch.id`). Production runs behind Cloudflare and an edge Nginx container (`nginx.conf`, `Dockerfile.frontend`) proxying `/api` to a non-root Node.js HTTP backend (`server/auth-server.mjs`, `Dockerfile.backend`) with PostgreSQL 16 (`docker-compose.yml`). Directory `tests/`, `.agents/`, and `scripts/` do not ship in runtime containers.

## Principals
- P1 Unauthenticated internet client: public visitors, parents, industry partners (DUDI), and anonymous attackers. Controls: HTTP method, URL path/query, headers, JSON/GZIP bodies on public endpoints. Trusted for: nothing.
- P2 Authenticated student (`siswa`): enrolled student with HttpOnly session cookie. Controls: own PKL check-in/logbook/submissions, own sick/leave permit requests, own password changes. Trusted for: self-scoped student records only.
- P3 Authenticated school staff (`guru`, `karyawan`, `walas`, `piket`, `bk`, `tu`, `waka`, `hubin`, `kurikulum`, `kesiswaan`, `kepsek`, `custom_*`): role- and division-scoped school personnel. Controls: attendance logs, teaching materials, journals, BK letters, PKL supervision, and scoped master-data updates. Trusted for: actions within their assigned role/division.
- P4 Super Administrator (`admin`, `superadmin`): school IT administrator. Controls: global settings, role permissions, maintenance mode, user password resets, backups/restores, security/FIM panel, and session revocation. Trusted for: full administrative configuration.
- P5 Machine/integration caller: LAN Hikvision attendance relay (`server/attendance-relay.mjs`) and Telegram Bot webhook (`server/telegram-bot.mjs`). Controls: biometric tap payloads and bot commands authenticated by shared secrets. Trusted for: ingestion of relay taps and authorized admin Telegram chat commands.

## Assets
- A1 Student, teacher, and staff PII (`mst_students`, `mst_teachers`, `mst_staffs`, parent WhatsApp numbers, photos, attendance/discipline records): unauthorized disclosure violates privacy and enables social engineering or password-reset abuse.
- A2 Authentication credentials and active sessions (`app_sessions`, PBKDF2 password hashes, `CARD_SECRET_KEY`, `api_keys`): compromise grants account takeover or persistent privileged access.
- A3 Biometric attendance and academic integrity (`hikvision_logs`, `kedisiplinan_absensi`, `guru_attendance_records`, `pkl_*`): falsified taps, RFID card-sharing, or overwritten approved permits corrupt school attendance records.
- A4 Availability of web portal, database, and backup archives (`server/backups`, Google Drive, Telegram alerts): DoS via decompression bombs, unbounded dumps, or IP auto-ban spoofing disrupts daily school operations.

## Wanted
- W1 Privilege escalation or cross-role/cross-student data access (IDOR, missing `siswa` block, or non-admin modification of admin settings/credentials). Where: S1, S2, S3, S4, S5. Why: students or lower-privileged staff must not read or mutate restricted records.
- W2 Authentication, session lifecycle, or IP-trust bypass (spoofed `X-Forwarded-For`, unrevoked sessions after reset/deactivation, weak default-password fallback). Where: S1, S2, S6. Why: account takeover or mass lockout directly compromises school operations.
- W3 Stored XSS or malicious file execution via uploaded PDFs, images, BK letters, or `base64ToBlobUrl` previews. Where: S3, S4, S7. Why: script execution in an admin browser yields full SuperAdmin takeover.
- W4 Unauthenticated resource exhaustion (GZIP bombs, unbounded base64 queries, unthrottled alert/audit flooding). Where: S1, S2, S3. Why: a single remote caller must not crash Node.js or flood admin channels.
- W5 Sensitive credential leakage in backups, public APIs, or outbound SSRF/Google Drive abuse. Where: S2, S4, S5. Why: backups and public verification endpoints are exposed outside the internal staff boundary. (assumed)

## Not wanted
- N1 Missing hardening or denial of service that requires an already-authenticated SuperAdmin (`P4`). Reason: trusted principal. Source: operational policy (assumed).
- N2 Timing differences on non-secret public identifiers (class names, public holiday dates, weather data). Reason: non-secret data. Source: operational policy (assumed).
- N3 Code under `tests/`, `scripts/`, or `.agents/`. Reason: does not ship in production containers. Source: `Dockerfile.backend`, `Dockerfile.frontend`.

## Validation
- V1 Every finding must name the principal (`P1`–`P5`), exact request or input path, file/line enforcement gap, and concrete security outcome against `A1`–`A4`.
- V2 Verify regression fixes locally with `npm test` (0 failed), `npm run lint -- --quiet` (0 errors), and `npm run build` (clean Vite build).

## Surfaces
### S1 Edge proxy, transport, and IP-trust boundary
- paths: `nginx.conf`, `docker-compose.yml`, `Dockerfile.backend`, `Dockerfile.frontend`, `server/utils/clientIp.mjs`, `server/cors.mjs`, `server/middlewares/rateLimiter.mjs`, `server/utils/securityAlertMonitor.mjs`
- reached by: P1, P2, P3, P4, P5
- input: HTTP headers (`Host`, `Origin`, `Cookie`, `X-Real-IP`, `X-Forwarded-For`, `Content-Encoding`), URL paths, static requests
- invariants:
  - I1 Client IP extraction ignores `X-Forwarded-For` unless `TRUST_PROXY=true` and the TCP socket is a private/loopback proxy, preferring `X-Real-IP` set by Nginx from `$remote_addr`. Enforced: `server/utils/clientIp.mjs` `getClientIp`, `nginx.conf` `location ^~ /api`.
  - I2 Dotfiles (except `/.well-known`) and script/backup extensions are denied with HTTP 403 at Nginx, and backend mounts `./server` read-only as non-root `node`. Enforced: `nginx.conf`, `docker-compose.yml`, `Dockerfile.backend`.
  - I3 GZIP/JSON request bodies enforce strict compressed and decompressed byte caps (`maxOutputLength`) and inspect for SQLi/webshell patterns. Enforced: `server/auth-server.mjs` `readJsonBody`, `server/utils/securityAlertMonitor.mjs` `inspectBodyThreats`.
- sinks: Nginx proxy headers, IP auto-ban store (`security_banned_ips`), rate limiter buckets, Node.js V8 heap.

### S2 Authentication, session lifecycle, and master data API
- paths: `server/auth-server.mjs`, `server/routes/auth.mjs`, `server/routes/data.mjs`, `server/routes/teachers.mjs`, `server/routes/staffs.mjs`, `server/routes/students.mjs`, `server/routes/settings.mjs`, `server/utils/authSessionCookie.mjs`, `server/utils/masterAccountAccess.mjs`, `server/utils/studentCardSecurity.mjs`
- reached by: P1, P2, P3, P4
- input: login credentials, session cookies, password change/reset bodies, master-data JSON payloads, card verification tokens
- invariants:
  - I4 Browser sessions use 256-bit CSPRNG tokens in `HttpOnly; SameSite=Strict` cookies with cross-origin write checks; revoked immediately on logout, password change/reset, expulsion, or deactivation. Enforced: `server/utils/authSessionCookie.mjs` `authCookieHeader`, `isCrossOriginCookieWrite`; `server/auth-server.mjs` `revokeSessionsByTarget`; `server/routes/auth.mjs`.
  - I5 Non-admin saves cannot alter `adminUser`, `rolePermissions`, `featureSettings`, `maintenance`, `broadcastAlert`, `forceChangeDefaultPassword`, or existing user password hashes. Enforced: `server/routes/data.mjs`, `server/routes/students.mjs`, `server/utils/masterAccountAccess.mjs` `preserveMasterAccountAccess`.
  - I6 `GET /api/student/card-token` isolates students to their own NIS, and `GET /api/student/verify` returns only an explicit public ID-card field allowlist for active students. Enforced: `server/auth-server.mjs`.
- sinks: `app_sessions`, `app_data`, `mst_students`, `mst_teachers`, `mst_staffs`, `audit_logs`.

### S3 Attendance, discipline, PKL, and teaching-document APIs
- paths: `server/routes/hikvision.mjs`, `server/routes/kedisiplinan.mjs`, `server/routes/jurnal.mjs`, `server/routes/bk.mjs`, `server/routes/pkl.mjs`, `server/routes/administrasi.mjs`
- reached by: P1, P2, P3, P4, P5
- input: attendance matrices, permit submissions, uploaded PDFs/images, BK letters, PKL check-ins/logbooks/letter numbers, Hikvision relay batches
- invariants:
  - I7 Students (`siswa`) are rejected (HTTP 403) from school-wide teacher/staff/device/attendance read endpoints and teacher document uploads. Enforced: `server/routes/hikvision.mjs`, `server/routes/teachers.mjs`, `server/routes/staffs.mjs`, `server/routes/jurnal.mjs`, `server/routes/administrasi.mjs`.
  - I8 Uploaded PDFs (`modul_ajar_guru`, `rules.pdf`) and permit images validate strict MIME allowlists, decoded magic bytes (`%PDF-` or JPEG/PNG/WebP), and size limits; `gdrive_url` allows only official Google Drive HTTPS origins. Enforced: `server/auth-server.mjs`, `server/routes/administrasi.mjs`, `server/routes/kedisiplinan.mjs`, `server/routes/hikvision.mjs`.
  - I9 Student biometric attendance accepts only Face ID (`minor: 75, 104`) and Fingerprint (`minor: 38`), rejecting RFID (`minor: 1`), and preserves approved leave/sick permits over raw taps. Enforced: `server/routes/hikvision.mjs`, `server/utils/studentAttendanceSource.mjs`.
- sinks: PostgreSQL attendance/PKL tables, Google Drive uploads, `rules.pdf` HTTP response, HTML print templates.

### S4 Backups, push notifications, and Telegram/relay integrations
- paths: `server/auto-backup.mjs`, `server/routes/backup.mjs`, `server/routes/push.mjs`, `server/telegram-bot.mjs`, `server/attendance-relay.mjs`, `server/utils/backupRedaction.mjs`, `server/utils/gdriveBackup.mjs`, `server/utils/telegramBackup.mjs`
- reached by: P2, P3, P4, P5
- input: backup/restore requests, Web Push subscription endpoints, Telegram webhook updates, Hikvision relay payloads
- invariants:
  - I10 Automated `.json.gz` backups exclude sensitive tables (`sessions`, `api_keys`, `push_subscriptions`), redact secrets, and pass SHA-256 + gunzip JSON dry-run verification before pruning older backups. Enforced: `server/auto-backup.mjs` `verifyBackupArchive`, `server/utils/backupRedaction.mjs`.
  - I11 Web Push subscriptions restrict endpoints to HTTPS on port 443 at official browser push provider hosts with a per-user cap of 10. Enforced: `server/routes/push.mjs`.
  - I12 Telegram webhook and Hikvision relay authenticate requests with `crypto.timingSafeEqual` against configured secrets. Enforced: `server/telegram-bot.mjs`, `server/routes/hikvision.mjs`.
- sinks: local/R2/Telegram backup archives, outbound HTTPS push/Telegram requests, PostgreSQL restore queries.

### S5 Client UI, HTML sanitization, file previews, and CSV exports
- paths: `src/utils/auth.js`, `src/utils/fileHelper.js`, `src/utils/sanitizeHtml.js`, `src/pages/kedisiplinan/DashboardBPBK.jsx`, `src/pages/admin/tabs/TabLogPassword.jsx`, `src/pages/ValidasiSiswa.jsx`, `src/pages/LandingPage.jsx`, `src/pages/Login.jsx`
- reached by: P1, P2, P3, P4
- input: API responses, stored PDFs/images, user-authored strings rendered into HTML/print/CSV sinks
- invariants:
  - I13 `base64ToBlobUrl` enforces an explicit safe MIME allowlist (blocking HTML/XML/SVG blobs), honors `forcedType`, and rejects unsafe URL schemes before download/open. Enforced: `src/utils/fileHelper.js` `base64ToBlobUrl`, `downloadFile`.
  - I14 Dynamic strings written to `document.write` print windows or CSV exports are HTML-escaped or formula-neutralized (`^[=+\-@\t\r]`). Enforced: `src/pages/kedisiplinan/DashboardBPBK.jsx`, `src/pages/admin/tabs/TabLogPassword.jsx`, `src/utils/sanitizeHtml.js`.
- sinks: `blob:` iframes, `window.open` / `document.write`, `dangerouslySetInnerHTML`, downloaded `.csv` files.

## Global invariants
- G1 All SQL queries parameterize user values (`$1..$N`) and allowlist dynamic table/column identifiers. Enforced: `server/auth-server.mjs`, `server/routes/*.mjs`.
- G2 Client-submitted audit logs (`POST /api/audit-logs`) are restricted to non-privileged UI actions so security/backup alert streams cannot be forged. Enforced: `server/auth-server.mjs`.
