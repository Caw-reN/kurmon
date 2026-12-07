# Migrasi ikon aplikasi

Keputusan desain: ikon UI memakai SVG dari `public/icons`. Ikon yang belum ada dibuat dengan gaya aset tersebut. Label menu tetap ditampilkan, sedangkan tombol berikon saja wajib memiliki nama aksesibel.

## Status

- Awal audit: 155 file di `src` mengimpor `lucide-react`.
- Tahap 1: `StudentLayout`, dashboard siswa, dan `PageHeader` bersama tidak lagi mengimpor Lucide. Dua aset baru ditambahkan untuk panah kanan dan tutup.
- Tahap 2: `Absensi` dan `RiwayatAbsensi` siswa, serta `AttendanceStatusBadge`, `DataStateNotice`, `Button`, dan `EmptyState` bersama memakai SVG publik. Ikon status khusus menjaga pembedaan warna hadir, terlambat, izin, sakit, alpa, dan libur.
- Sisa setelah tahap 2: 146 file (98 halaman, 44 komponen, 2 utilitas, `AdminApp.jsx`, dan `App.jsx`). Ini bukan klaim bahwa seluruh aplikasi sudah selesai dimigrasi.

## Urutan migrasi

1. Halaman siswa lainnya dan komponen monitoring bersama.
2. Halaman guru, admin, dan navigasi utama.
3. Halaman publik, laporan, serta komponen dan utilitas tersisa.

Setiap modul diperiksa pada mobile dan desktop. Pertahankan arti ikon status, label tombol, fokus keyboard, dan kontras pada tema kustom. Jalankan lint, tes, dan build setelah tiap tahap.
