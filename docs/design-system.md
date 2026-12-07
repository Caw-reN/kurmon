# Design system dan audit konsistensi UI

**Tanggal audit:** 7 Desember 2026
**Cakupan:** kode antarmuka admin, guru, siswa, halaman publik, komponen bersama, dan token CSS. Audit ini memeriksa implementasi di repositori; belum mencakup pemeriksaan visual setiap layar pada browser dan perangkat nyata.

## Kesimpulan

**Belum sepenuhnya konsisten.** Aplikasi sudah memiliki fondasi yang dapat dipakai bersama: token warna/radius, font utama, `PageHeader`, `Button`, `Modal`, `UISelect`, dan `CustomSelect`. Namun beberapa halaman masih menetapkan warna, radius, border, serta bayangan sendiri. Nilai awal token di CSS juga tidak seluruhnya sama dengan nilai cadangan tema admin. Karena tema dapat dikustomisasi, konsistensi harus diuji pada beberapa konfigurasi, bukan satu tangkapan layar saja.

## Sumber kebenaran

| Lapisan | Lokasi | Peran |
| --- | --- | --- |
| Token dasar dan kelas permukaan | `src/index.css` | Warna, tipografi, radius, border, fokus, gerak, `.ui-card`, `.ui-control` |
| Pengaturan tema runtime | `src/AdminApp.jsx` (`uiTheme`) | Nilai pilihan admin untuk warna, radius, kartu, dan bayangan |
| Komponen bersama | `src/components/ui.jsx`, `src/components/monitoring/ui/` | Tombol, dialog, header, dan kontrol |
| Pilihan dengan pencarian | `src/components/CustomSelect.jsx` | Dropdown dengan pencarian dan menu portal |
| Halaman siswa | `src/components/monitoring/ui/student-pages.css` | Adaptasi halaman siswa yang tetap memakai token global |
| Aturan produk | `.agents/AGENTS.md` | Ikon Lucide, responsivitas, badge status, dan batas perubahan UI |

Urutan keputusan untuk UI baru: **semantik komponen → token tema → utilitas layout lokal**. Warna literal dan ukuran lokal hanya untuk artefak cetak, identitas merek resmi, atau visualisasi data yang memiliki alasan khusus.

## Fondasi visual

### Acuan visual v1 (tahap 1)

Acuan ini menjadi patokan perubahan berikutnya. Nilainya diambil dari cadangan tema runtime dan fungsi **Reset tema** pada pengaturan Tampilan. Nilai tema yang sudah disimpan sekolah tetap harus dihormati; acuan ini berlaku ketika pengaturan belum tersedia. Tahap 2 akan menyelaraskan implementasi CSS/runtime dengan acuan ini.

| Elemen | Acuan default | Dasar keputusan |
| --- | --- | --- |
| Warna utama dan tombol utama | `#064e3b` | Cadangan `uiTheme` dan Reset tema |
| Aksen | `#a3e635` | Reset tema; hanya aksen, bukan arti status |
| Kanvas / permukaan / teks | `#eef2f7` / `#ffffff` / `#0f172a` | Reset tema |
| Font antarmuka | Plus Jakarta Sans | Font yang dimuat dan dipakai CSS aplikasi; surat cetak tetap Times New Roman |
| Radius default `md` | kartu 24 px; kontrol dan elemen kecil 12 px | Cabang `uiTheme` untuk `uiRadius === "md"` |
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
| Status | success, warning, danger, info, neutral | Badge pastel: latar lembut, teks gelap, border tipis, ikon Lucide bila membantu |

Nilai awal di `src/index.css` adalah hijau `#58cc02`, tetapi `uiTheme` di admin memakai cadangan `#064e3b`. Acuan v1 memilih `#064e3b`; keduanya perlu disatukan sebagai **satu set nilai cadangan** agar halaman sebelum dan sesudah tema runtime dimuat tidak berganti karakter warna.

### Tipografi

- Font UI utama: **Plus Jakarta Sans**. Skala teks mengikuti `appSettings.fontSizeScale`; jangan mengunci ukuran elemen penting ke piksel yang mengabaikan pengaturan ini.
- Hirarki rekomendasi: judul halaman 18–20 px, judul bagian 14–16 px, isi 12–14 px, keterangan 11–12 px. Teks 9–10 px hanya untuk label pendek yang bukan informasi utama.
- Berat huruf: 700 untuk judul, 600 untuk label/aksi, 400–500 untuk isi. Hindari `font-black` di seluruh isi tabel atau paragraf karena menghilangkan hirarki.
- **Times New Roman** pada surat resmi dan font pada dokumen cetak adalah pengecualian konten, bukan font antarmuka aplikasi.

### Bentuk, jarak, dan elevasi

- Radius kartu: `--ui-radius-card`; kontrol: `--ui-radius-control`; elemen kecil: `--ui-radius-small`. Hindari kombinasi radius literal berbeda pada kartu setara.
- Jarak pakai kelipatan dasar 4 px; rekomendasi ritme: 8 px antar unsur terkait, 12–16 px di dalam kartu ringkas, 20–24 px antar bagian utama. Pilih kepadatan sesuai isi, bukan padding besar untuk mengisi ruang kosong.
- Kartu memakai `.ui-card` dan pengaturan `cardStyle`. Jangan menambahkan `shadow-*` atau `border-none` langsung pada setiap layar tanpa kebutuhan khusus.
- Interaksi memakai `--ui-motion`, fokus yang terlihat, dan perubahan warna yang halus. Status penting tidak boleh disampaikan melalui warna saja.

## Pola komponen

| Kebutuhan | Komponen/pola utama | Aturan penggunaan |
| --- | --- | --- |
| Header halaman | `PageHeader`; `StudentPageHeader` untuk halaman siswa | Satu judul, deskripsi singkat bila perlu, aksi utama di tempat konsisten; jangan menggandakan header global dan header konten |
| Tombol | `Button` bersama dengan varian primary, outline/secondary, ghost, danger | Satu aksi utama per area; ukuran dan keadaan loading/disabled konsisten |
| Dropdown | `CustomSelect` atau `UISelect` yang sudah ada | Pilih satu API baku saat konsolidasi; pada pekerjaan baru jangan menambah `<select>` polos |
| Form | Label eksplisit + `.ui-control`/kontrol bersama | Error di dekat bidang, format dan contoh singkat, fokus terlihat, target sentuh nyaman |
| Kartu | `.ui-card` | Judul dan isi ringkas; border keliling seragam; tidak memakai strip aksen di tepi atas |
| Tabel | Header, filter, urut, pagination | Default urut jelas; kolom yang bisa diurutkan berupa tombol dengan `aria-sort`; sediakan ringkasan/card di mobile |
| Badge status | Kapsul pastel dengan teks/ikon | Istilah sama di semua modul, misalnya Hadir, Terlambat, Izin, Sakit, Alpa, Libur |
| Dialog | `Modal` bersama | Desktop di tengah; mobile muncul dari bawah; judul dan aksi tetap mudah dijangkau |
| Keadaan kosong/error | `.ui-empty-state` atau pola bersama | Jelaskan kondisi dan tindakan berikutnya, tidak hanya ilustrasi atau tanda `-` |
| Ikon | `lucide-react` | Ukuran umum 14–20 px, teks pendamping untuk aksi yang tidak jelas, tanpa emoji mentah |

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
| Tinggi | `src/index.css` memberi `.ui-card` `box-shadow: none !important`, sementara `uiTheme` menyediakan `--ui-card-shadow` dan halaman siswa menggunakannya. | Pilihan bayangan dapat tidak tampak sama pada modul yang berbeda. | Tetapkan satu cara penerapan `cardStyle` dan hilangkan override global yang menonaktifkan pilihan tema. |
| Tinggi | `.agents/AGENTS.md` meminta shadow kartu modern, tetapi token dasar CSS saat ini mendefinisikan bayangan kartu sebagai `none`. | Panduan perubahan dan tampilan aktual saling bertentangan. | Putuskan gaya dasar pada level tema, lalu selaraskan aturan repo dan CSS dalam satu perubahan teruji. |
| Tinggi | Nilai cadangan warna/radius di `src/index.css` berbeda dari `src/AdminApp.jsx`. | Tampilan awal dan tampilan bertema dapat berbeda. | Satukan nilai default token dan uji saat tema belum serta sudah dimuat. |
| Sedang | Ada `UISelect` dan `CustomSelect` dengan API dan perilaku berbeda; audit menemukan 14 pemakaian `<select>` native di 8 file JSX. | Bentuk, pencarian, keyboard, dan perilaku menu tidak seragam. | Tentukan satu komponen pilihan resmi; migrasi layar secara bertahap. |
| Sedang | Ada dua implementasi tombol bersama: `src/components/ui.jsx` dan `src/components/monitoring/ui/Button.jsx`. | Ukuran, varian, serta keadaan loading dapat berbeda. | Satukan kontrak varian/ukuran dan buat satu implementasi utama. |
| Sedang | Pencarian statis menemukan 362 pemakaian pola warna hex langsung di JSX; laporan absensi mempunyai banyak warna status khusus. | Tema kustom dan status dapat tampak berbeda antarhalaman. | Pindahkan warna status yang berulang ke token semantik/komponen badge; pertahankan warna khusus untuk cetak atau makna data yang jelas. |
| Sedang | Halaman siswa memakai `StudentPageHeader`/CSS tersendiri, sedangkan admin/guru sering memakai `PageHeader`. | Hirarki judul, jarak, dan aksi bisa berubah saat berpindah peran. | Samakan kontrak judul, deskripsi, ikon, dan aksi; izinkan tata letak responsif berbeda. |
| Rendah | Kombinasi `rounded-*`, `shadow-*`, dan kelas kartu lokal masih tersebar. | Halaman baru mudah menambah variasi visual. | Terapkan checklist review dan contoh komponen sebelum mengubah layar lama. |

Angka pencarian adalah indikator kode, bukan jumlah bug visual: satu pola bisa muncul berkali-kali pada komponen yang memang memerlukan variasi status.

## Urutan penyelarasan

Urutan ini adalah rencana implementasi. Selesaikan satu tahap dan uji layar terdampak sebelum lanjut ke tahap berikutnya; jangan merombak seluruh halaman sekaligus.

| Urut | Prioritas | Perbaikan | Cakupan awal | Tanda selesai |
| --- | --- | --- | --- | --- |
| 1 | P0 | **Tetapkan tampilan acuan dan tangkap kondisi awal.** Pilih nilai default warna/radius/cardStyle yang berlaku untuk seluruh peran. Ambil contoh layar admin, guru, siswa, dan publik pada mobile serta desktop. | `src/index.css`, `src/AdminApp.jsx`, pengaturan Tampilan | Nilai default disepakati dan ada pembanding visual sebelum perubahan. |
| 2 | P0 | **Selaraskan token dan kartu.** Samakan fallback CSS dengan tema runtime; rapikan konflik `box-shadow: none !important` dengan pilihan `cardStyle`. Selaraskan aturan repo tentang bayangan kartu. | Token `--ui-*`, `.ui-card`, `.card-*`, `.agents/AGENTS.md` | Tema default dan tema kustom memberi warna, radius, border, dan bayangan yang sesuai pilihan di semua peran. |
| 3 | P1 | **Satukan komponen dasar.** Tentukan satu kontrak `Button` dan satu kontrak dropdown; migrasi pemakaian `UISelect`/`CustomSelect` serta select native secara bertahap. Seragamkan label, fokus, disabled, loading, dan error. | `src/components/ui.jsx`, `src/components/monitoring/ui/Button.jsx`, `src/components/CustomSelect.jsx` | Satu pola resmi per jenis kontrol; aksi dan pilihan dapat dipakai dengan mouse, sentuh, dan keyboard. |
| 4 | P1 | **Satukan status dan pola data.** Buat token/komponen badge untuk Hadir, Terlambat, Izin, Sakit, Alpa, Libur, serta loading/kosong/error. Pakai di tabel, kartu, dan rincian absensi. | Laporan Hikvision, dashboard, komponen badge | Istilah dan makna warna sama pada admin, guru, dan siswa; tidak mengandalkan warna saja. |
| 5 | P2 | **Samakan kerangka halaman.** Satukan kontrak header, judul, deskripsi, ikon, aksi, jarak, dan kepadatan. Pertahankan konten khusus tiap peran. | `PageHeader`, `StudentPageHeader`, layout admin/guru/siswa/publik | Navigasi dan hirarki informasi terasa sama di mobile dan desktop tanpa ruang kosong berlebihan. |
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
