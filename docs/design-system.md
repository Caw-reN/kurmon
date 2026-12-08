# Design system dan audit konsistensi UI

**Tanggal pembaruan audit:** 8 Desember 2026
**Cakupan:** kode antarmuka admin, guru, siswa, halaman publik, komponen bersama, dan token CSS. Audit ini memeriksa implementasi di repositori; belum mencakup pemeriksaan visual setiap layar pada browser dan perangkat nyata.

## Kesimpulan

**Belum sepenuhnya konsisten.** Token warna/radius dan gaya kartu sudah diselaraskan pada tahap 2. Tahap 3 menyatukan implementasi tombol dan dropdown; `UISelect` sekarang menjadi adaptor kompatibilitas untuk `CustomSelect`. Badge status dan keadaan data bersama kini dipakai pada matriks absensi siswa, guru, dan karyawan; warna status utama pada layar tersebut mengikuti pemetaan bersama. Tahap 5 menyatukan header halaman siswa dengan komponen admin/guru. Warna khusus, artefak cetak, dan halaman lain masih perlu ditinjau pada beberapa konfigurasi tema.

## Sumber kebenaran

| Lapisan | Lokasi | Peran |
| --- | --- | --- |
| Token dasar dan kelas permukaan | `src/index.css`, `src/utils/uiRadius.mjs` | Warna, tipografi, pemetaan radius bersama, border, fokus, gerak, `.ui-card`, `.ui-control` |
| Pengaturan tema runtime | `src/AdminApp.jsx` (`uiTheme`), `src/components/layout/PublicLayout.jsx`, `src/utils/branding.js` | Nilai radius admin dan publik membaca pemetaan yang sama; tema lain mengikuti pengaturan tersimpan |
| Komponen bersama | `src/components/ui.jsx`, `src/components/monitoring/ui/` | Tombol, dialog, header, badge status, dan keadaan data |
| Pilihan dengan pencarian | `src/components/CustomSelect.jsx` | Implementasi dropdown utama; `UISelect` mengadaptasi `<option>` lama |
| Halaman siswa | `src/pages/monitoring/student/` | Memakai `PageHeader` bersama; CSS lokal hanya untuk ukuran pratinjau kartu pelajar |
| Aturan produk | `.agents/AGENTS.md` | Ikon SVG publik (`public/icons`), dropdown `CustomSelect`, responsivitas, badge status, dan batas perubahan UI |

Urutan keputusan untuk UI baru: **semantik komponen → token tema → utilitas layout lokal**. Warna literal dan ukuran lokal hanya untuk artefak cetak, identitas merek resmi, atau visualisasi data yang memiliki alasan khusus.

## Fondasi visual

### Acuan visual v1 (tahap 1)

Acuan ini menjadi patokan perubahan berikutnya. Nilainya diambil dari cadangan tema runtime dan fungsi **Reset tema** pada pengaturan Tampilan. Nilai tema yang sudah disimpan sekolah tetap harus dihormati; acuan ini berlaku ketika pengaturan belum tersedia. Token CSS, tema runtime, dan tema publik kini memakai acuan yang sama.

| Elemen | Acuan default | Dasar keputusan |
| --- | --- | --- |
| Warna utama dan tombol utama | `#064e3b` | Cadangan `uiTheme` dan Reset tema |
| Aksen | `#a3e635` | Reset tema; hanya aksen, bukan arti status |
| Kanvas / permukaan / teks | `#eef2f7` / `#ffffff` / `#0f172a` | Reset tema |
| Font antarmuka | Plus Jakarta Sans | Font yang dimuat dan dipakai CSS aplikasi; surat cetak tetap Times New Roman |
| Radius default `compact` | kartu, kontrol, dan elemen kecil 8 px | Pilihan **Seragam 8 px** pada pengaturan Tampilan; nilai tema sekolah yang sudah tersimpan tetap berlaku |
| Gaya kartu | `border` sebagai pilihan awal, border keliling tipis | Cadangan pilihan pada pengaturan Tampilan; bayangan mengikuti pilihan tema, bukan dipaksa global |
| Skala teks | `normal` | Cadangan pilihan pada pengaturan Tampilan; tetap menghormati pengaturan pengguna |

**Pembanding layar untuk setiap perubahan UI:**

| Peran | Layar acuan | Mobile 390 px | Desktop 1440 px | Hal yang diperiksa |
| --- | --- | --- | --- | --- |
| Admin | Dashboard, Pengguna & Keamanan, pengaturan Tampilan | Menu, header, filter, aksi, kartu | Navigasi, kepadatan tabel, dialog | Tema dan hak akses; tindakan utama terlihat |
| Guru | Dashboard dan absensi | Menu, kartu ringkas, detail absensi | Grid dashboard, filter, tabel | Data yang sama pada dua ukuran; tanpa ruang kosong berlebihan |
| Siswa | Dashboard, Absensi, Profil, Kartu Pelajar | Header, kartu, kalender, aksi | Kepadatan konten dan grid | Konten sesuai siswa; tidak ada header ganda |
| Publik | Landing dan layanan akademik | Navigasi, layanan, formulir | Hero, navigasi, grid layanan | Akses layanan jelas tanpa login |

Untuk setiap layar, bandingkan tema default dan satu tema kustom; ambil keadaan normal, loading, kosong, dan error bila tersedia. Simpan tangkapan layar dengan nama `peran-layar-viewport-tema-keadaan` sebelum dan sesudah perubahan. Saat audit tahap 1 ini, pembanding masih berupa **matriks acuan berbasis kode**: tangkapan layar aplikasi terautentikasi belum diambil, sehingga penilaian visual nyata belum dapat dinyatakan selesai.

### Warna

| Tujuan | Token/pola yang dipakai | Aturan |
| --- | --- | --- |
| Aksi utama | `--ui-primary`, `--ui-primary-button` | Tombol utama, fokus, navigasi aktif; teks harus tetap terbaca pada tema yang dipilih |
| Aksen sekunder | `--ui-accent` | Penekanan sekunder; jangan dipakai untuk arti sukses/gagal |
| Kanvas | `--ui-bg-page` / `--ui-bg` | Latar halaman; permukaan konten harus tetap terpisah jelas |
| Permukaan | `--ui-surface`, `--ui-card-bg`, `--ui-surface-muted` | Kartu, kontrol, dan area informasi sekunder |
| Teks | `--ui-text`, `--ui-text-muted` | Judul/isi dan keterangan; jaga kontras di semua tema |
| Garis | `--ui-border-soft`, `--ui-border-muted`, `--ui-border-strong` | Gunakan ketebalan dan warna sesuai hirarki, bukan nilai hex baru per halaman |
| Status | success, warning, danger, info, neutral | Badge pastel: latar lembut, teks gelap, border tipis, ikon SVG publik bila membantu |

Sebelumnya `src/index.css` memakai hijau `#58cc02`, sedangkan `uiTheme` admin memakai `#064e3b`. Nilai awal kini disatukan ke `#064e3b`; warna tema tersimpan tetap mengungguli nilai cadangan.

### Tipografi

- Font UI utama: **Plus Jakarta Sans**. Skala teks mengikuti `appSettings.fontSizeScale`; jangan mengunci ukuran elemen penting ke piksel yang mengabaikan pengaturan ini.
- Hirarki rekomendasi: judul halaman 18–20 px, judul bagian 14–16 px, isi 12–14 px, keterangan 11–12 px. Teks 9–10 px hanya untuk label pendek yang bukan informasi utama.
- Berat huruf: 700 untuk judul, 600 untuk label/aksi, 400–500 untuk isi. Hindari `font-black` di seluruh isi tabel atau paragraf karena menghilangkan hirarki.
- **Times New Roman** pada surat resmi dan font pada dokumen cetak adalah pengecualian konten, bukan font antarmuka aplikasi.

### Bentuk, jarak, dan elevasi

- Radius kartu: `--ui-radius-card`; kontrol: `--ui-radius-control`; elemen kecil: `--ui-radius-small`. Hindari kombinasi radius literal berbeda pada kartu setara.
- Pilihan admin **Seragam 8 px** menjadi nilai awal untuk kartu, kontrol, dan elemen kecil. Pilihan lama `sm` tetap berarti kartu 16 px serta kontrol/elemen kecil 8 px. Pengaturan yang telah disimpan tidak diubah otomatis.
- Jarak pakai kelipatan dasar 4 px; rekomendasi ritme: 8 px antar unsur terkait, 12–16 px di dalam kartu ringkas, 20–24 px antar bagian utama. Pilih kepadatan sesuai isi, bukan padding besar untuk mengisi ruang kosong.
- Kartu memakai `.ui-card` dan pengaturan `cardStyle`. Jangan menambahkan `shadow-*` atau `border-none` langsung pada setiap layar tanpa kebutuhan khusus.
- Interaksi memakai `--ui-motion`, fokus yang terlihat, dan perubahan warna yang halus. Status penting tidak boleh disampaikan melalui warna saja.

## Pola komponen

| Kebutuhan | Komponen/pola utama | Aturan penggunaan |
| --- | --- | --- |
| Header halaman | `PageHeader`; `showOnMobile` untuk halaman siswa | Satu judul, deskripsi singkat bila perlu, aksi utama di tempat konsisten; jangan menggandakan header global dan header konten |
| Tombol | `Button` bersama dengan varian primary, outline/secondary, ghost, danger | Satu aksi utama per area; ukuran dan keadaan loading/disabled konsisten |
| Dropdown | `CustomSelect` | API baru memakai `options` dan `onChange(value)`; `UISelect` hanya untuk kompatibilitas pemanggil lama dengan `onChange(event)`; jangan menambah `<select>` polos |
| Form | Label eksplisit + `.ui-control`/kontrol bersama | Error di dekat bidang, format dan contoh singkat, fokus terlihat, target sentuh nyaman |
| Kartu | `.ui-card` | Judul dan isi ringkas; border keliling seragam; tidak memakai strip aksen di tepi atas |
| Tabel | Header, filter, urut, pagination | Default urut jelas; kolom yang bisa diurutkan berupa tombol dengan `aria-sort`; sediakan ringkasan/card di mobile |
| Badge status | `AttendanceStatusBadge` | Istilah dan warna sama: Hadir, Terlambat, Izin, Sakit, Alpa, Libur; detail status tetap dapat ditampilkan di teks pendamping |
| Dialog | `Modal` bersama | Desktop di tengah; mobile muncul dari bawah; judul dan aksi tetap mudah dijangkau |
| Keadaan kosong/error | `DataStateNotice` atau `.ui-empty-state` | Bedakan loading, kosong, dan error; pada error sediakan tindakan coba lagi bila relevan |
| Ikon layanan | SVG `public/icons` | Menu dan header memakai aset yang sama; menu siswa dipetakan di `studentIcons.js`. Selalu tampilkan label menu. |
| Ikon aksi dan status | SVG `public/icons` & `publicIconComponents.js` | Ikon mengikuti bentuk dan palet aset `public/icons`. Tombol ikon wajib punya nama aksesibel; ikon dekoratif memakai `alt=""`. Seluruh impor `lucide-react` telah dimigrasi penuh. |

### Responsif

- Desain dimulai dari lebar mobile. Kartu, filter, dan aksi menumpuk dengan jarak tetap; tabel lebar mendapat ringkasan mobile atau gulir horizontal yang jelas.
- Modal tugas di mobile berupa lembar dari bawah, dengan area gulir dan tombol yang tetap dapat dijangkau.
- Fungsi yang ada di desktop harus tetap tersedia di mobile, termasuk filter, sort, detail, dan ekspor jika relevan.
- Hindari ruang kosong tinggi yang tidak memberi informasi. Lebar konten dan kepadatan disesuaikan dengan jumlah data.

### Aksesibilitas dan perilaku

- Setiap input mempunyai label yang terbaca pembaca layar; placeholder bukan pengganti label.
- Tombol ikon memiliki nama aksesibel. Elemen interaktif dapat dipakai dengan keyboard dan fokusnya terlihat.
- Target sentuh aksi utama sekitar 40–44 px bila ruang memungkinkan; teks status tidak bergantung pada warna.
- Loading, sukses, kosong, dan gagal punya tampilan serta pesan yang berbeda. Data yang belum dimuat tidak boleh tampil seolah-olah nilainya nol.

## Temuan audit konsistensi

| Prioritas | Temuan terverifikasi | Dampak | Arah perbaikan |
| --- | --- | --- | --- |
| Selesai tahap 2 | `.ui-card` dulu menonaktifkan bayangan; kelas `card-elevated` dan `card-bordered` juga memaksanya menjadi `none`. | Pilihan bayangan tidak tampak pada beberapa modul. | Kini ketiganya memakai `--ui-card-shadow`; mode `flat` tetap tanpa bayangan. |
| Selesai tahap 2 | Token dasar CSS dulu mendefinisikan bayangan kartu sebagai `none`, bertentangan dengan aturan repo. | Panduan dan tampilan aktual berbeda. | Bayangan default halus dipakai; intensitas tetap mengikuti pengaturan tema. |
| Selesai tahap 2 | Nilai cadangan warna/radius di CSS, tema admin, fungsi branding, dan tema publik berbeda. | Tampilan awal dan tampilan bertema dapat berbeda. | Default warna/radius disatukan; nilai tema tersimpan tetap berlaku. |
| Selesai tahap 3 | `CustomSelect` kini implementasi resmi dan `UISelect` menjadi adaptor; seluruh 13 `<select>` native yang tersisa telah dimigrasi. | Tidak ada lagi `<select>` native di `src/` (dijaga tes otomatis). | Pertahankan `CustomSelect` / `UISelect` untuk setiap dropdown baru. |
| Selesai tahap 3 | Dua ekspor `Button` kini memakai implementasi yang sama di `src/components/monitoring/ui/Button.jsx`. | Varian, fokus, disabled, dan loading tidak lagi memiliki dua implementasi. | Pemanggil lama tetap didukung. |
| Selesai di kode tahap 4 | Matriks siswa, guru, karyawan, daftar surat izin guru/staf, halaman Absensi Saya, serta helper `getAttendanceStatusTone` kini memakai satu pemetaan status bersama dan membedakan loading, kosong, serta error dengan aksi coba lagi. | Arti dan warna status konsisten lintas layar utama. | Pemeriksaan visual pada perangkat nyata dan dokumen cetak tetap dipisahkan. |
| Diperbaiki pada laporan utama | Warna status utama pada matriks dan panel detail tiga laporan Hikvision sebelumnya berbeda, terutama Sakit, Izin, Terlambat, dan Libur. | Arti status kini lebih seragam; warna khusus dan cetak masih tersisa. | Pemetaan status bersama dipakai pada layar; warna cetak tetap eksplisit agar dokumen konsisten. |
| Selesai di kode tahap 5 | Tujuh halaman siswa sebelumnya memakai `StudentPageHeader` dan CSS umum tersendiri. | Header dan permukaan kartu dapat berbeda dari admin/guru. | Sekarang memakai `PageHeader` bersama dengan judul terlihat di mobile; CSS umum lama dihapus, CSS ukuran kartu tetap lokal. Pemeriksaan visual perangkat nyata masih diperlukan. |
| Rendah | Kombinasi `rounded-*`, `shadow-*`, dan kelas kartu lokal masih tersebar. | Halaman baru mudah menambah variasi visual. | Terapkan checklist review dan contoh komponen sebelum mengubah layar lama. |

Jumlah select native adalah inventaris elemen yang perlu ditinjau, bukan jumlah bug visual.

## Urutan penyelarasan

Urutan ini adalah rencana implementasi. Selesaikan satu tahap dan uji layar terdampak sebelum lanjut ke tahap berikutnya; jangan merombak seluruh halaman sekaligus.

| Urut | Prioritas | Perbaikan | Cakupan awal | Tanda selesai |
| --- | --- | --- | --- | --- |
| 1 | P0 | **Tetapkan tampilan acuan dan tangkap kondisi awal.** Pilih nilai default warna/radius/cardStyle yang berlaku untuk seluruh peran. Ambil contoh layar admin, guru, siswa, dan publik pada mobile serta desktop. | `src/index.css`, `src/AdminApp.jsx`, pengaturan Tampilan | Nilai default disepakati dan ada pembanding visual sebelum perubahan. |
| 2 | P0 | **Selaraskan token dan kartu.** Fallback CSS, tema admin, branding, dan publik telah disatukan; `.ui-card` kini membaca bayangan tema. | Token `--ui-*`, `.ui-card`, `.card-*` | Implementasi kode selesai; pemeriksaan visual layar terautentikasi dan tema kustom masih diperlukan. |
| 3 | P1 | **Satukan komponen dasar.** Tombol, ikon SVG publik, dan implementasi dropdown sudah tunggal; adaptor `UISelect` menjaga formulir lama dan seluruh `<select>` native telah dimigrasi. | `src/components/ui.jsx`, `src/components/monitoring/ui/Button.jsx`, `src/components/CustomSelect.jsx`, `src/components/ui/publicIconComponents.js` | Selesai di kode (0 `<select>` native dan 0 impor `lucide-react` di `src/`). |
| 4 | P1 | **Satukan status dan pola data.** Matriks Hikvision, absensi siswa, izin guru/staf, Absensi Saya, serta helper `getAttendanceStatusTone` memakai pemetaan status dan keadaan data bersama. | Laporan siswa, guru, karyawan, layar siswa, Absensi Saya, dan helper status | Selesai di kode; pemeriksaan visual tema kustom menyusul di tahap 7. |
| 5 | P2 | **Samakan kerangka halaman.** Tujuh halaman siswa kini memakai `PageHeader` bersama; keadaan kosong utama memakai `DataStateNotice`. Konten dan alur siswa tetap mengikuti data admin. | `PageHeader`, halaman siswa, layout admin/guru/siswa/publik | Migrasi kode siswa selesai; tinjauan visual mobile/desktop dan tema kustom masih diperlukan. |
| 6 | P2 | **Rapikan layar dengan frekuensi pakai tinggi.** Mulai dari akun & keamanan, absensi, PKL, surat, dan landing. Ganti nilai lokal yang berulang dengan komponen/token; pertahankan data, hak akses, dan alur yang sudah berjalan. | Halaman prioritas per modul | Filter, sort, aksi, dialog mobile, dan keadaan data konsisten; tidak ada regresi fungsi. |
| 7 | P0 gate | **Verifikasi lintas tema/perangkat.** Tinjau layar nyata, aksesibilitas, teks panjang, data kosong, loading, error, dan cetak. Jalankan tes serta build. | Tema default + satu tema kustom; mobile + desktop | Perbedaan yang tersisa tercatat sebagai pengecualian sah; tes dan build lulus. |

**Urutan praktis:** mulai dari tahap 1–3 sebelum migrasi massal. Pengecualian dokumen cetak (misalnya surat Times New Roman) tetap diperlakukan sebagai format dokumen, bukan pola UI umum.

## Checklist perubahan UI berikutnya

- [ ] Menggunakan token tema dan komponen bersama; tidak menambah warna/radius literal tanpa alasan.
- [ ] Layout mobile dan desktop menyajikan fungsi yang sama dengan kepadatan yang nyaman.
- [ ] Status, loading, kosong, dan error dapat dibedakan dengan teks dan ikon.
- [ ] Form memiliki label, pesan validasi, fokus keyboard, dan target sentuh yang cukup.
- [ ] Tabel dengan banyak data mempunyai pencarian/filter, urutan yang jelas, pagination, dan tampilan mobile.
- [ ] Perubahan diuji pada tema default dan satu tema kustom tanpa mengubah kontrak data atau hak akses.
