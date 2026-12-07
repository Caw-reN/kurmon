# Migrasi ikon aplikasi

Keputusan desain: ikon UI memakai SVG dari `public/icons`. Ikon yang belum ada dibuat dengan gaya aset tersebut. Label menu tetap ditampilkan, sedangkan tombol berikon saja wajib memiliki nama aksesibel.

## Status

- Awal audit: 155 file di `src` mengimpor `lucide-react`.
- Tahap 1: `StudentLayout`, dashboard siswa, dan `PageHeader` bersama tidak lagi mengimpor Lucide. Dua aset baru ditambahkan untuk panah kanan dan tutup.
- Sisa setelah tahap 1: 152 file (100 halaman, 48 komponen, 2 utilitas, `AdminApp.jsx`, dan `App.jsx`). Ini bukan klaim bahwa seluruh aplikasi sudah selesai dimigrasi.

## Urutan migrasi

1. Halaman siswa lainnya dan komponen monitoring bersama.
2. Halaman guru, admin, dan navigasi utama.
3. Halaman publik, laporan, serta komponen dan utilitas tersisa.

Setiap modul diperiksa pada mobile dan desktop. Pertahankan arti ikon status, label tombol, fokus keyboard, dan kontras pada tema kustom. Jalankan lint, tes, dan build setelah tiap tahap.
