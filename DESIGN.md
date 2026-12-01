# DESIGN.md — Panduan Desain & Kustomisasi UI (KG2 School / Kurmon)

Dokumen ini menjadi acuan standar desain antarmuka untuk aplikasi **KG2 School**, selaras dengan aturan pada `.agents/AGENTS.md` dan pembaruan tampilan desktop maupun mobile.

---

## 1. Prinsip Utama & Kepatuhan UI (Strict UI Compliance)

1. **Larangan Emoji / Emoticon Teks:**
   - Dilarang menggunakan emoji/emoticon Unicode pada tombol, badge, label, tab, modal, maupun pita pengumuman.
   - Seluruh ikon antarmuka wajib menggunakan SVG resmi dari `lucide-react` atau aset ikon/maskot resmi di `public/icons/` dan `public/maskot/`.
2. **Larangan Garis Aksen Atas Kartu (No Top Accent Line):**
   - Dilarang menggunakan garis aksen warna di bagian atas kartu (`border-t` tebal atau `div` strip warna).
   - Seluruh kartu menggunakan border keliling seragam (`border border-slate-200/80`) dan sudut melengkung halus.
3. **Tampilan Bersih Tanpa Shadow Berlebih:**
   - Header aplikasi (`.app-header`) tampil datar tanpa `box-shadow` dan tanpa garis pemisah bawah (`border-b-0`, `shadow-none`).
   - Kartu, tombol aksi mobile, dan tab menggunakan batas border tipis (`border-slate-200/80`) atau kontras latar belakang tanpa `shadow-2xs`/`shadow-xs` yang berlebihan.

---

## 2. Token Tema, Warna, & Radius (Admin Customizer)

Seluruh komponen wajib membaca variabel CSS dinamis yang diatur dari Pengaturan Tampilan Admin:

- **Warna Utama:** `var(--ui-primary)` dan `var(--ui-primary-btn, var(--ui-primary))` untuk tombol primer, tab aktif, badge status aktif, dan hero banner.
- **Latar & Permukaan:** `var(--ui-card-bg, #ffffff)`, `var(--ui-bg, #f8fafc)`, `var(--ui-surface-muted)`.
- **Radius Konsisten:**
  - Kartu utama: `rounded-[var(--ui-radius-card)]`
  - Kontrol / tombol / input: `rounded-[var(--ui-radius-control)]`
  - Badge / pill / chip kecil: `rounded-[var(--ui-radius-small)]`
- **Badge Indikator & Legenda Matriks:** Menggunakan *badge pill pastel* dengan border tipis dan ikon terpusat (`rounded-[var(--ui-radius-small)]`).
- **Dropdown Ber-CSS (`CustomSelect`):** Setiap dropdown/select baru wajib menggunakan komponen `<CustomSelect />` (`src/components/CustomSelect.jsx`) dengan tinggi kontrol seragam, radius `--ui-radius-control`, dan warna fokus `--ui-primary` (dilarang memakai `<select>` polos bawaan browser tanpa CSS).

---

## 3. Standar Layout Desktop & Mobile

### A. Konsistensi Margin & Padding Mobile
- **Header & Konten Sejajar:** `AdminHeader` dan kontainer utama `.app-content` sama-sama menggunakan `px-4` (`16px`) di mobile agar tepi kiri dan kanan sejajar dan tidak mepet layar.
- **Jarak Vertikal:** `.app-content` menggunakan `pt-4` dan `pb-[calc(96px+env(safe-area-inset-bottom,0px))]` di mobile agar konten tidak tertutup navigasi bawah, dengan jarak antar kartu `gap-4`.

### B. Hero Banner Dashboard (Mobile & Desktop)
- Baik tampilan **Mobile** maupun **Desktop** (Guru/Staf & Admin/Manajemen) menggunakan hero banner berwarna gradasi `var(--ui-primary)` dengan lingkaran dekoratif lembut (`bg-white/15`, `bg-white/10`) tanpa shadow.
- **Maskot Interaktif Kara:** Menampilkan pose maskot sesuai kondisi aktual pengguna:
  - Hadir tepat waktu: `/maskot/05-Ekspresi/kara-gembira.svg`
  - Datang terlambat: `/maskot/05-Ekspresi/kara-kaget.svg`
  - Izin / Sakit: `/maskot/05-Ekspresi/kara-sedih.svg`
  - Belum absen: `/maskot/05-Ekspresi/kara-penasaran.svg` (atau `kara-mengantuk.svg` setelah pukul 15.00)
  - Pengumuman aktif: `/maskot/11-Pose-sosial/kara-pengumuman.svg`
- Menampilkan badge status kehadiran/peran dan tanggal hari ini.

### C. Notifikasi Mobile (Non-Modal Popover)
- Tombol lonceng pada header mobile membuka **dropdown popover** ringan tepat di bawah header (`fixed left-4 right-4 top-16`), bukan modal layar penuh dengan backdrop gelap.
- Konten notifikasi berfokus pada **Notifikasi Realtime**, **Jadwal Mengajar**, dan **Notifikasi Kehadiran / Sistem** (terpisah dari kartu Informasi / Pesan Dashboard).

### D. Monitor & Aktivitas (Mobile)
- Filter dan kolom pencarian diletakkan sejajar dalam satu baris (`42%` + `flex-1`).
- 6 tab kategori menggunakan **grid 3×2 kompak** (`grid-cols-3 lg:grid-cols-6`) agar seluruh kategori dan jumlah datanya langsung terlihat tanpa perlu scroll horizontal.
- Daftar item dibatasi `4` baris per halaman di mobile agar ringkas dan lega.

### E. Matriks Kehadiran Siswa (Mobile)
- Bagian kontrol atas (3 kartu KPI `HADIR` / `TERLAMBAT` / `TIDAK HADIR`, banner **Validasi Wali Kelas**, kotak pencarian/filter/ekspor, serta header **Matriks Kehadiran Siswa** mode `Kartu | Tabel`) dibungkus `sticky -top-4 z-30` agar tetap diam di atas saat daftar siswa di-scroll.
