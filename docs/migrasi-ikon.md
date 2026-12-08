# Migrasi ikon aplikasi

Keputusan desain: ikon UI memakai SVG dari `public/icons`. Ikon yang belum ada dibuat dengan gaya aset tersebut. Label menu tetap ditampilkan, sedangkan tombol berikon saja wajib memiliki nama aksesibel.

## Status

- Awal audit: 155 file di `src` mengimpor `lucide-react`.
- Tahap 1: `StudentLayout`, dashboard siswa, dan `PageHeader` bersama tidak lagi mengimpor Lucide. Dua aset baru ditambahkan untuk panah kanan dan tutup.
- Tahap 2: `Absensi` dan `RiwayatAbsensi` siswa, serta `AttendanceStatusBadge`, `DataStateNotice`, `Button`, dan `EmptyState` bersama memakai SVG publik. Ikon status khusus menjaga pembedaan warna hadir, terlambat, izin, sakit, alpa, dan libur.
- Tahap 3: Administrasi PKL, Lokasi PKL, Jurnal PKL, Profil, dan Kartu Pelajar siswa memakai SVG publik. Seluruh halaman di `src/pages/monitoring/student` kini bebas impor Lucide.
- Tahap 4: navigasi dan halaman guru PKL memakai SVG publik. `StatCard` mendukung `iconSrc`; `Badge` guru memakai komponen UI yang benar. Loading bersama menampilkan satu teks singkat, dan Validasi Jurnal tidak lagi menampilkan keadaan kosong saat permintaan masih berjalan.
- Tahap 5 (selesai): seluruh komponen monitoring bersama (`AdminLayout`, `ImportModal`, `SharedDashboardLogs`), komponen UI, utilitas (`constants.js`, `menuRegistry.js`), halaman admin, halaman kedisiplinan, halaman publik, `AdminApp.jsx`, dan `App.jsx` telah dimigrasi ke aset SVG publik melalui `publicIcons` dan komponen terpadu `src/components/ui/publicIconComponents.js`. Aset SVG publik dilengkapi hingga `160-git-merge.svg`.
- Sisa setelah tahap 5: **0 file** di `src` yang mengimpor `lucide-react`, paket `lucide-react` telah dihapus dari `package.json`, dan aturan chunk Vite telah dibersihkan. Seluruh ikon UI aplikasi kini memakai aset SVG di `public/icons`.

## Aturan Ikon Minimalis (100% Outline UI)

- **100% Outline untuk seluruh UI (`public/icons/outline/*.svg` & ikon kontrol transparan)**: seluruh navigasi sidebar (aktif maupun nonaktif memakai bentuk ikon yang sama, dibedakan warna tema vs abu-abu), `PageHeader`, `StatCard`, `EmptyState`, `AttendanceStatusBadge`, `DataStateNotice`, kontrol, aksi, input, dan tabel memakai SVG outline mandiri berlatar transparan yang mewarisi `currentColor`.
- **Ilustrasi warna terbatas**: aset warna penuh (`public/icons/*.svg` / `studentIcons`) hanya dipakai untuk tile **Menu Utama** pada Beranda siswa dan maskot aplikasi.
- **Bebas AI slop**: seluruh ikon dekoratif `<Sparkles>` / `<Wand2>` telah dihapus, tombol dan judul berteks tidak lagi dipenuhi ikon berulang, dan copy antarmuka memakai bahasa lugas & faktual.

## Verifikasi

- Pengujian otomatis `src/components/ui/publicIconComponents.test.mjs` memastikan seluruh path pada `publicIcons` dan seluruh komponen ikon publik merujuk ke berkas `.svg` yang benar-benar ada di `public/icons`.
- Setiap perubahan diverifikasi dengan `npm run lint`, `npm test`, dan `npm run build`.
