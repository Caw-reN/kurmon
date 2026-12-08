# Migrasi ikon aplikasi

Keputusan desain: ikon UI memakai SVG dari `public/icons`. Ikon yang belum ada dibuat dengan gaya aset tersebut. Label menu tetap ditampilkan, sedangkan tombol berikon saja wajib memiliki nama aksesibel.

## Status

- Awal audit: 155 file di `src` mengimpor `lucide-react`.
- Tahap 1: `StudentLayout`, dashboard siswa, dan `PageHeader` bersama tidak lagi mengimpor Lucide. Dua aset baru ditambahkan untuk panah kanan dan tutup.
- Tahap 2: `Absensi` dan `RiwayatAbsensi` siswa, serta `AttendanceStatusBadge`, `DataStateNotice`, `Button`, dan `EmptyState` bersama memakai SVG publik. Ikon status khusus menjaga pembedaan warna hadir, terlambat, izin, sakit, alpa, dan libur.
- Tahap 3: Administrasi PKL, Lokasi PKL, Jurnal PKL, Profil, dan Kartu Pelajar siswa memakai SVG publik. Seluruh halaman di `src/pages/monitoring/student` kini bebas impor Lucide.
- Tahap 4: navigasi dan halaman guru PKL memakai SVG publik. `StatCard` mendukung `iconSrc`; `Badge` guru memakai komponen UI yang benar. Loading bersama menampilkan satu teks singkat, dan Validasi Jurnal tidak lagi menampilkan keadaan kosong saat permintaan masih berjalan.
- Sisa setelah tahap 4: 135 file (89 halaman, 42 komponen, 2 utilitas, `AdminApp.jsx`, dan `App.jsx`). Ini bukan klaim bahwa seluruh aplikasi sudah selesai dimigrasi.

## Urutan migrasi

1. Komponen monitoring bersama dan navigasi admin.
2. Halaman admin.
3. Halaman publik, laporan, serta komponen dan utilitas tersisa.

Setiap modul diperiksa pada mobile dan desktop. Pertahankan arti ikon status, label tombol, fokus keyboard, dan kontras pada tema kustom. Jalankan lint, tes, dan build setelah tiap tahap.
