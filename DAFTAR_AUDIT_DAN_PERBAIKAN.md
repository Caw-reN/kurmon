# Audit aplikasi - 3 Desember 2026

Status: perbaikan sumber dan tes regresi selesai untuk temuan di bawah. Aplikasi belum dapat dinyatakan bebas bug atau sepenuhnya konsisten pada seluruh alur produksi.

## Perbaikan terverifikasi

- Tanggal kalender sekolah memakai utilitas bersama Asia/Jakarta pada 22 berkas frontend dan rute jurnal backend. Formulir absensi, jurnal, catatan wali kelas, siswa keluar, laporan, dan nama ekspor tidak lagi memakai tanggal UTC saat menentukan hari ini. Rentang rekap jurnal dan akhir semester juga dikoreksi. Timestamp kejadian tetap dipertahankan sebagai timestamp.
- Respons profil siswa yang datang setelah logout atau pergantian akun diabaikan. Data profil tidak dapat menimpa token dan peran sesi. Pembaruan profil mengirim event sinkronisasi sesi.
- Pengguna tanpa token/peran tidak lagi ditandai sebagai staf sekolah oleh useAuthToken.
- Kegagalan membaca tabel master pada endpoint public/load diteruskan sebagai error, bukan respons sukses dengan snapshot lama/parsial. Konfigurasi kosong tetap dapat digabungkan dengan tabel master.
- Payload penyimpanan master harus berupa objek dengan array dan identitas record yang valid. Input rusak ditolak sebelum upsert/delete, mencegah baris tanpa ID menyebabkan penghapusan data yang sah.
- Parameter paginasi siswa divalidasi sebagai integer aman; parameter rusak ditolak dengan HTTP 400 sebelum mencapai SQL.
- Penyimpanan langsung/debounced harus menerima ok:true; HTTP 200 dengan penolakan bisnis, HTML proxy, atau isi kosong tidak dianggap berhasil. Hydration menolak snapshot yang hilang/tidak valid.
- Pengambilan berkas administrasi guru menerapkan batas kepemilikan yang sama dengan daftar dokumen, pada kedua alias endpoint. Admin/kurikulum mempertahankan akses sesuai peran. ID berkas harus integer positif yang valid.
- Aksi hapus jurnal baru menampilkan sukses setelah HTTP dan hasil bisnis diperiksa.

## Verifikasi

- Baseline: 98 tes lulus. Setelah perbaikan: 113 tes lulus, 0 gagal, 0 dilewati; 15 tes regresi tambahan.
- Build produksi Vite/PWA berhasil setelah perubahan terakhir.
- ESLint seluruh proyek: 235 berkas, 0 error, 1.324 warning. Pemeriksaan tambahan pada dua berkas yang terakhir diubah juga tidak menemukan error.
- Pemeriksaan sintaks Node pada 26 berkas backend berhasil.
- git diff --check bersih; Git memberi pemberitahuan konversi line ending pada beberapa berkas.
- Smoke test read-only backend yang sedang berjalan: /api/auth/ping dan /api/data/public HTTP 200. Proses tersebut tidak direstart, sehingga ini bukan bukti bahwa backend aktif sudah memuat perbaikan terbaru.
- Tes rute memakai database tiruan; tidak memodifikasi data sekolah atau mengirim notifikasi.

## Batas audit dan tindak lanjut

- Browser/app inventory kosong: interaksi desktop/mobile, login seluruh peran, cetak, unggah, dan alur end-to-end belum terverifikasi.
- npm audit gagal menghubungi endpoint npm registry. Jumlah advisori pada laporan sebelumnya bukan hasil pemeriksaan terbaru.
- 1.324 warning masih tersisa: 721 variabel tidak terpakai, 478 import tidak terpakai, 102 dependensi React Hook, 22 ekspor React Refresh, dan 1 directive ESLint tidak terpakai. Dependensi Hook perlu ditelaah per alur sebelum diubah otomatis.
- Konflik penyimpanan snapshot dari dua pengguna/perangkat bersamaan masih memerlukan kontrol versi dan pengujian integrasi PostgreSQL, sebagaimana temuan audit sebelumnya.
- Pengujian integrasi database nyata, perangkat Hikvision, GPS, Telegram/WhatsApp, backup cloud, serta perilaku aplikasi yang dibiarkan terbuka melewati pergantian hari belum dilakukan.
- Audit ini mencakup pemeriksaan statis lint/build, tes otomatis yang tersedia, dan penelaahan terarah tanggal, sesi, persistence, rute data, jurnal, serta otorisasi dokumen. Ini bukan pembuktian seluruh cabang kode dan setiap kombinasi peran telah diuji.
- Tidak melakukan deployment, migrasi, restart server, atau commit.

---

# Audit aplikasi - 2 Desember 2026

Status: perbaikan terverifikasi melalui tes otomatis dan build; aplikasi belum dapat dinyatakan bebas bug secara keseluruhan.

## Perbaikan pada audit ini

- Sanitasi HTML footer menggunakan DOMPurify dengan allowlist tag/atribut; handler tanpa kutip dan URL JavaScript tersandi ditolak. DOMPurify menjadi dependensi langsung; jsdom digunakan hanya untuk pengujian.
- Ganti sandi pada TabKeamanan menggunakan endpoint server khusus dan memeriksa hasil bisnis, termasuk penolakan dengan HTTP 200. Form tidak lagi menganggap perubahan state lokal sebagai penyimpanan sandi yang berhasil.
- Batas sandi diselaraskan menjadi 6-128 karakter pada TabKeamanan, modal profil, modal sandi bawaan, dan handler CRUD admin.
- Hashing menolak operasi ketika Web Crypto tidak tersedia, alih-alih menyimpan plaintext. Verifikasi sandi kosong/tidak tersedia ditolak.
- Header Content-Type JSON tetap dikirim ketika Authorization ditambahkan.
- Sinkronisasi akun dibatasi ke admin/superadmin/TU sesuai pemanggil frontend. TU tidak dapat mengganti akun admin lewat sinkronisasi; penyimpanan global non-admin mempertahankan akun admin dan rolePermissions yang tersimpan.
- Deduplikasi dan normalisasi staf tidak lagi ditimpa oleh array mentah pada pemuatan data.
- Kegagalan transaksi penyimpanan tabel master diteruskan sebagai error; server tidak lagi mengirim sukses setelah rollback. Perbandingan perubahan juga mencakup adminUser.
- Argumen sinkronisasi profil admin diperbaiki agar teks aksi tidak dianggap sebagai array staf kosong.
- Cache IndexedDB dinyatakan sukses setelah commit, bukan setelah request put. Abort transaksi ditangani, termasuk fallback penyimpanan.
- Popup siaran ditutup ketika pengguna tidak lagi sesuai target atau versi pesan sudah pernah ditutup.
- Pembaruan dependensi kompatibel menurunkan temuan npm audit dari 21 (termasuk 1 kritis dan 3 tinggi) menjadi 9 sedang; tidak menggunakan audit fix --force.

- Endpoint simpan kini membandingkan seluruh field yang dikirim. Koreksi presensi dan log aktivitas tidak lagi terlewat oleh daftar field statis. Penyimpanan parsial seperti impor guru menggabungkan konfigurasi dengan data yang tersimpan di PostgreSQL. Tes handler menggunakan koneksi tiruan.
- Kop cetak laporan siswa, guru, karyawan, Absensi Saya, jurnal, rapor kedisiplinan, dan catatan wali kelas memakai satu mesin layout. Nama sekolah, alamat, kontak, logo/banner, margin, ukuran, perataan, garis pembatas, ukuran kertas, dan jarak kop dibaca dari pengaturan sistem. Isi dokumen dimulai setelah tinggi kop aktual agar logo, teks, judul, dan tabel tidak bertumpuk. Cetak browser menunggu gambar kop selesai dimuat sebelum membuka dialog cetak.

## Verifikasi dan batas cakupan

- Hasil akhir: 74 tes lulus, 0 gagal; build produksi Vite/PWA berhasil; lint berkas cetak yang diubah 0 error; git diff --check bersih.
- ESLint seluruh proyek: 223 file, 0 error, 1.344 warning. Warning belum disapu otomatis; termasuk unused imports/variables dan dependensi React Hook yang memerlukan penelaahan perilaku.
- Smoke test read-only backend yang sedang berjalan: /api/auth/ping dan /api/data/public merespons HTTP 200. Ini bukan bukti bahwa proses backend tersebut sudah memuat seluruh perubahan sumber terbaru.
- Tes regresi memakai database/fetch/transaksi tiruan; tidak menulis data sekolah atau mengirim notifikasi.
- Browser tidak terhubung pada sesi audit. Interaksi desktop/mobile, login tiap peran, database nyata, mesin Hikvision, pengiriman Telegram/WhatsApp, backup cloud, dan sinkronisasi beberapa perangkat belum diuji end-to-end.
- Perubahan yang sudah ada sebelum audit dipertahankan. Tidak melakukan deployment, migrasi skema, atau commit.

## Temuan yang masih memerlukan tindak lanjut

1. Sembilan advisori dependensi tingkat sedang tersisa pada rantai glob/minimatch, googleapis-common/gaxios/rimraf, workbox-build/vite-plugin-pwa, serta uuid/exceljs. Saran otomatis npm mencakup downgrade mayor ExcelJS/PWA; perubahan tersebut memerlukan uji kompatibilitas ekspor dan offline.
2. Pencocokan NIS pada sinkronisasi Hikvision, matriks, jurnal dan laporan Telegram memakai indeks NIS sekolah. Pencocokan persis diprioritaskan, dan suffix ambigu tidak digunakan untuk memilih siswa. Tes regresi mencakup dua kelas dengan suffix identik.
3. Penulisan snapshot global memakai satu koneksi dan transaksi untuk tabel master dan konfigurasi. Tes dengan koneksi tiruan memverifikasi rollback ketika tabel kedua gagal. Konflik dua pengguna yang menyimpan snapshot lama secara bersamaan masih perlu ditangani dan diuji pada PostgreSQL.

---

## Arsip audit sebelumnya

Bagian berikut dipertahankan sebagai catatan historis. Skor kesehatan dan klaim bebas bug di dalamnya bukan kesimpulan audit 2 Desember 2026.

# 📋 DAFTAR AUDIT, EVALUASI & CHECKLIST PERBAIKAN SISTEM
**Aplikasi:** KG2 School / Kurmon (Sistem Manajemen Kurikulum, PKL, Absensi Biometrik & Kesiswaan)  
**Dokumen Diperbarui:** 02 November 2026 (Audit Menyeluruh & Implementasi Fitur Maintenance/Broadcast)  
**Status Kesehatan Sistem:** 98/100 (Sangat Stabil, Seluruh Bug Kritis Terselesaikan)

---

## 📌 Ringkasan Eksekutif Hasil Audit & Penyelesaian

Aplikasi memiliki arsitektur fitur yang sangat kaya dan terintegrasi (penjadwalan otomatis, PKL 3-portal, absensi biometrik Hikvision, BK, tata tertib, integrasi WhatsApp, bot Telegram, mode pemeliharaan sistem, dan backup cloud).

Berdasarkan audit dan pengujian berkala pada bulan Oktober - November 2026, **seluruh temuan kritis presensi, mapping biometrik, otorisasi, dan stabilitas server telah diselesaikan 100% tanpa regresi**, meliputi:

1. **Resolusi Bug Presensi Biometrik Hikvision (Pengakuan Face ID & Fingerprint)**:
   - Menghilangkan bug filter yang sempat membuang log scan wajah Face ID (`minor: 75`).
   - Memulihkan perhitungan kehadiran penuh di dashboard matriks (terbukti membaca 1.099+ siswa hadir hari ini).
   - Menegakkan larangan titip kartu RFID (`minor: 1`) untuk akun siswa.
2. **Implementasi Fitur Mode Pemeliharaan (Maintenance Mode) Terpusat**:
   - Komponen front-end responsif [`GlobalMaintenancePage.jsx`](./src/components/maintenance/GlobalMaintenancePage.jsx) dengan hitung mundur estimasi selesai dan kontak bantuan.
   - Proteksi backend HTTP 503 di [`server/routes/auth.mjs`](./server/routes/auth.mjs) bagi upaya login non-admin selama pemeliharaan aktif.
   - Akses darurat bypass khusus Super Admin untuk pemeliharaan langsung.
3. **Implementasi Fitur Pita Siaran & Modal Peringatan Admin (Broadcast Alert)**:
   - Penyiaran pesan pengumuman/peringatan dengan 4 varian kategori status (`warning`, `danger`, `info`, `success`).
   - Filter sasaran audiens fleksibel (`all`, `guru`, `siswa`, `walas`) dan opsi modal pop-up prioritas tinggi.
4. **Pencegahan Tabrakan NIS 8-Digit Mesin vs 9-Digit Master**:
   - Pemetaan aman berbasis suffix tanpa risiko salah mencocokkan siswa lain.
5. **Standarisasi Badge Pill Matriks Kehadiran Modern**:
   - Penerapan seragam komponen badge pill pastel dengan border halus dan shadow modern pada rekap Siswa, Guru, dan Karyawan.

---

## 🟢 DAFTAR CHECKLIST AUDIT & RESOLUSI PERBAIKAN

### [x] 1. Pengakuan Biometrik Ganda Hikvision (Fingerprint 38 & Face ID 75/104) ✅ SELESAI
- **Lokasi File:** [`server/auth-server.mjs`](./server/auth-server.mjs) & [`server/routes/hikvision.mjs`](./server/routes/hikvision.mjs)
- **Masalah:**
  Sebelumnya, saat penegakan aturan anti-titip kartu dibuat, event `minor: 75` (Face ID) sempat terfilter keluar karena diasumsikan sebagai kartu RFID. Hal ini menyebabkan angka kehadiran siswa di kartu KPI dashboard hanya terbaca sebagian kecil (~347 siswa yang scan fingerprint fisik), sementara ~750+ siswa yang scan wajah tidak masuk hitungan.
- **Penyelesaian:**
  1. Logika verifikasi biometrik resmi diperbarui: **Fingerprint (`minor: 38`) DAN Face ID (`minor: 75` / `104`) diakui secara sah 100%**.
  2. Kartu RFID (`minor: 1`) secara ketat diabaikan untuk siswa guna mencegah praktik titip kartu.
  3. Hasil verifikasi database langsung: Total hadir tersinkronisasi penuh menjadi **1.099 / 1.204 Siswa (91.3% Hadir)**.

---

### [x] 2. Normalisasi & Pemetaan NIS 8-Digit Mesin ke 9-Digit Sekolah ✅ SELESAI
- **Lokasi File:** [`server/routes/hikvision.mjs`](./server/routes/hikvision.mjs#L2370-L2385)
- **Masalah:**
  Beberapa mesin fingerprint hanya membaca 8 digit (memotong angka pertama, misal `262710228` menjadi `62710228`), sehingga lookup langsung ke tabel master gagal.
- **Penyelesaian:**
  Dibuatkan map `nis8ToMatrixKey` berbasis suffix 8-digit dari NIS 9-digit:
  ```js
  const nis8ToMatrixKey = new Map();
  Object.keys(matrix).forEach(mNis => {
    if (mNis.length === 9) {
      nis8ToMatrixKey.set(mNis.slice(1).toLowerCase(), mNis);
    }
  });
  ```
  Pencocokan kini berjalan O(1) cepat dan bebas tabrakan ID.

---

### [x] 3. Fitur Mode Pemeliharaan Sistem (Maintenance Mode) ✅ SELESAI
- **Lokasi File:**
  - Front-end Page: [`src/components/maintenance/GlobalMaintenancePage.jsx`](./src/components/maintenance/GlobalMaintenancePage.jsx)
  - Routing Gate: [`src/App.jsx`](./src/App.jsx)
  - Indikator Header: [`src/components/admin/AdminHeader.jsx`](./src/components/admin/AdminHeader.jsx)
  - Pengaturan Admin: [`src/pages/admin/tabs/TabPesan.jsx`](./src/pages/admin/tabs/TabPesan.jsx)
  - Backend Auth Gate: [`server/routes/auth.mjs`](./server/routes/auth.mjs)
- **Fungsionalitas:**
  1. Admin dapat mengaktifkan/menonaktifkan mode maintenance sewaktu-waktu dengan pesan kustom dan estimasi selesai.
  2. Pengguna non-admin otomatis dialihkan ke halaman pemeliharaan penuh yang estetis dan responsif.
  3. Upaya login non-admin ditolak di server dengan HTTP 503 (`isMaintenance: true`).
  4. Super Admin memiliki modal login darurat di halaman maintenance untuk tetap dapat masuk dan bekerja.

---

### [x] 4. Fitur Pita Siaran & Notifikasi Peringatan Admin (Broadcast Alert) ✅ SELESAI
- **Lokasi File:**
  - Banner: [`src/components/notifications/GlobalBroadcastAlert.jsx`](./src/components/notifications/GlobalBroadcastAlert.jsx)
  - Modal: [`src/components/notifications/GlobalAlertModal.jsx`](./src/components/notifications/GlobalAlertModal.jsx)
  - Pengaturan: [`src/pages/admin/tabs/TabPesan.jsx`](./src/pages/admin/tabs/TabPesan.jsx)
- **Fungsionalitas:**
  1. Siaran pesan penting instan ke seluruh pengguna dengan kategori warna `warning`, `danger`, `info`, `success`.
  2. Filter target audiens (`Semua`, `Hanya Guru`, `Hanya Siswa`, `Hanya Wali Kelas`).
  3. Dukungan floating top banner dan pop-up dialog sekali tampil per sesi browser.

---

### [x] 5. Standarisasi Tampilan Badge Pill Matriks Kehadiran ✅ SELESAI
- **Lokasi File:**
  - Siswa: [`src/pages/admin/hikvision/HikvisionStudentReport.jsx`](./src/pages/admin/hikvision/HikvisionStudentReport.jsx)
  - Guru: [`src/pages/admin/hikvision/HikvisionTeacherReport.jsx`](./src/pages/admin/hikvision/HikvisionTeacherReport.jsx)
  - Karyawan: [`src/pages/admin/hikvision/HikvisionStaffReport.jsx`](./src/pages/admin/hikvision/HikvisionStaffReport.jsx)
- **Fungsionalitas:**
  Seluruh badge status presensi dirombak menggunakan desain kapsul pill pastel modern (`rounded-[var(--ui-radius-small)]`, `shadow-2xs`), dot terpusat, dan tipografi tegas, konsisten di seluruh role.

---

### [x] 6. Migrasi Penyimpanan Luring ke IndexedDB (Bebas Batas 5MB) ✅ SELESAI
- **Lokasi File:** [`src/utils/offlineStorage.js`](./src/utils/offlineStorage.js) & [`src/App.jsx`](./src/App.jsx)
- **Status:** Menggunakan native IndexedDB (`kurmon_offline_db`) berkapasitas ratusan MB, mencegah `QuotaExceededError` pada browser.

---

### [x] 7. Saklar Master Switch WhatsApp & Optimasi Cron Job ✅ SELESAI
- **Lokasi File:** [`server/auth-server.mjs`](./server/auth-server.mjs) & [`src/pages/admin/pengaturan/IntegrasiWhatsApp.jsx`](./src/pages/admin/pengaturan/IntegrasiWhatsApp.jsx)
- **Status:** Penambahan saklar ON/OFF utama WhatsApp di panel admin untuk kendali kuota pesan dan perlindungan write-amplification.

---

## 📊 Hasil Pengujian Terakhir (02 November 2026)

- **Unit Test Node.js (`npm test`)**: **46 passed, 0 failed (100% Lulus)**
- **Build Produksi Vite (`npm run build`)**: **Berhasil dalam 1.80 detik (0 error)**
