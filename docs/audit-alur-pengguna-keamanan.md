# Audit alur Pengguna & Keamanan

Tanggal: 6 Desember 2026
Status: perubahan diterapkan dan diverifikasi secara otomatis. Lihat ringkasan hasil di bagian akhir.

## Cakupan dan hasil singkat

Audit ini mencakup enam kartu pada halaman **Pengguna & Keamanan**: Akun Pengguna, Jabatan Pengguna, Hak Akses Jabatan, Keamanan Akun, Status Sandi, dan Log Aktivitas. Pemeriksaan dilakukan pada alur antarmuka, penyimpanan data, rute API terkait, dan aturan desain proyek. Belum ada uji interaksi langsung dengan data produksi, sehingga temuan yang memerlukan reproduksi ditandai sebagai risiko, bukan klaim kegagalan produksi.

Masalah utamanya: enam kartu membagi satu pekerjaan admin ke terlalu banyak tempat. Istilah “jabatan”, “role”, “hak akses”, “status sandi”, dan “log ganti sandi” dipakai tanpa batas tugas yang konsisten. Dua halaman menyediakan reset sandi dengan mekanisme berbeda.

## Peta alur saat ini

| Kebutuhan admin | Lokasi saat ini | Kendala |
| --- | --- | --- |
| Menambah guru/staf | Akun Pengguna | Form memakai alur data master; pengguna perlu tahu bahwa akun login dibuat dari data tersebut. |
| Menetapkan jabatan | Jabatan Pengguna | Tombol penugasan pernah terbaca sebagai pembuatan jenis jabatan. |
| Membuat/menghapus jenis jabatan | Hak Akses Jabatan | Terpisah dari daftar penugasan; hanya jabatan kustom yang bisa dihapus. |
| Mengatur izin menu jabatan | Hak Akses Jabatan | Matriks izin sangat padat dan istilah izin belum seragam. |
| Mengubah sandi sendiri | Keamanan Akun | Halaman bernama “keamanan” tetapi yang tersedia di sana hanya ganti sandi sendiri. |
| Mereset sandi orang lain | Akun Pengguna **dan** Status Sandi | Dua jalur berbeda, dengan umpan balik dan sumber data berbeda. |
| Menyetujui permintaan lupa sandi | Akun Pengguna | Tercampur dengan CRUD akun. |
| Memantau sandi bawaan | Status Sandi | Disebut “log”, padahal daftar ini terutama status akun. |
| Melihat riwayat tindakan | Log Aktivitas | Filter berjalan pada halaman yang sudah dimuat, bukan seluruh log. |

## Temuan yang perlu diperbaiki

### P0 — Integritas data dan keamanan

1. **Reset sandi memiliki dua sumber kebenaran.** `TabPengaturanUser.jsx` menghitung hash, menyimpan data master, lalu menyinkronkan akun. `TabLogPassword.jsx` memanggil endpoint reset sandi server, tetapi setelah berhasil menyimpan ulang array guru/staf lokal yang masih membawa field `password` lama. Alur kedua berisiko menimpa hash baru di server. Satukan reset melalui satu layanan server; setelah berhasil, segarkan data dari server. Jangan menulis ulang password dari snapshot lokal.
2. **Reset ke sandi bawaan menghasilkan sandi yang mudah ditebak.** Endpoint reset memakai kode guru/staf atau NIS ketika opsi “default” dipilih. Rencana: ganti dengan sandi sementara acak, tampilkan sekali kepada admin, dan wajibkan pengguna mengubahnya saat login berikutnya. Tetapkan kebijakan sekolah sebelum mengaktifkan perubahan ini.
3. **Pesan sukses reset dapat mendahului sinkronisasi penuh.** Permintaan lupa sandi dan reset langsung memiliki jalur respons berbeda. Aksi harus berstatus jelas: tersimpan, sinkron, gagal, atau perlu dicoba ulang. Jangan mengirim sandi sementara melalui WhatsApp sebelum akun login benar-benar menerima perubahan.

### P1 — Alur dan izin

4. **Pembuatan jabatan, penugasan, dan izin terpisah.** Jabatan bawaan dikodekan dalam aplikasi, jabatan kustom disimpan dalam `rolePermissions`, sedangkan penugasan tersimpan pada guru/staf. Gabungkan tiga langkah ini dalam satu halaman **Jabatan & Hak Akses** dengan urutan: pilih/buat jabatan → atur izin → lihat anggota → tetapkan pengguna. Tampilkan alasan yang jelas saat jabatan bawaan tidak dapat dihapus.
5. **Label “Keamanan Akun” terlalu luas.** Isinya saat ini adalah form ganti sandi sendiri. Ubah nama menjadi **Sandi Saya** di dalam area Sandi & Keamanan. Fitur keamanan lain hanya ditampilkan jika benar-benar tersedia dan berfungsi.
6. **Status Sandi menyamarkan kegagalan API dengan data lokal.** Saat permintaan server gagal, halaman menghitung data dari snapshot lokal tanpa tanda sumbernya. Tampilkan status “Data lokal / belum tersinkron”, waktu pembaruan, dan tombol coba lagi. Jangan menyebut angka lokal sebagai status server terkini.
7. **Permintaan reset dan aksi reset berulang.** Pindahkan antrean permintaan ke area Sandi & Keamanan, dengan satu tindakan reset yang sama untuk permintaan maupun reset manual. Pada Akun Pengguna, cukup sediakan tautan aksi ke alur tersebut dengan pengguna sudah terpilih.

### P2 — Konsistensi UI dan audit

8. **Enam kartu navigasi memakan banyak ruang.** Gunakan empat area utama: **Akun Pengguna**, **Jabatan & Hak Akses**, **Sandi & Keamanan**, **Aktivitas**. Pada mobile, tampilkan navigasi ringkas dua kolom atau kontrol yang tetap mudah disentuh; konten tetap satu kolom dan tidak membuka modal untuk navigasi.
9. **Istilah dan warna berubah antarhalaman.** Gunakan “jabatan” untuk pilihan pengguna dan “hak akses” untuk izin; “role” hanya untuk kode internal. Pakai komponen, ukuran kontrol, ikon Lucide, token tema, radius, dan status yang sama sesuai `DESIGN.md` serta `.agents/AGENTS.md`.
10. **Pencarian Log Aktivitas hanya memfilter halaman aktif.** UI mengambil halaman log dari server lalu mencari di array halaman itu. Pindahkan pencarian/filter utama ke API atau jelaskan secara eksplisit bahwa filter hanya berlaku pada halaman ini. Jumlah hasil dan paginasi harus mengikuti filter yang sama.
11. **Aksi “Bersihkan” log terlalu mudah dan respons tidak diperiksa.** Tombol tampil dekat Refresh; UI menampilkan sukses tanpa memeriksa `result.ok`. Pindahkan ke area tindakan lanjutan khusus admin, tampilkan jumlah log terdampak, minta konfirmasi yang menyebut akibatnya, dan hanya tampilkan sukses setelah server mengonfirmasi. Pertahankan kebijakan retensi log sekolah.

## Rancangan alur baru yang diusulkan

1. **Akun Pengguna:** cari/filter pengguna, tambah guru/staf, edit identitas, aktif/nonaktif, dan lihat jabatan saat ini. Aksi “Atur jabatan” membuka penugasan pengguna terkait. Aksi “Reset sandi” membuka satu alur reset yang sama.
2. **Jabatan & Hak Akses:** satu daftar jabatan bawaan dan kustom. Detail jabatan menampilkan nama, ringkasan izin, jumlah pengguna, dan aksi tetapkan. Admin dapat membuat jabatan kustom dari nama, memilih contoh izin, memeriksa izin sebelum simpan, serta menghapus jabatan kustom dengan ringkasan pengguna yang akan kembali ke jabatan dasar. Jabatan bawaan tidak menampilkan tombol hapus.
3. **Sandi & Keamanan:** ganti sandi sendiri, antrean permintaan reset, dan daftar status sandi dalam satu halaman dengan bagian yang jelas. Reset manual dan persetujuan permintaan memakai endpoint dan aturan yang sama. Tampilkan sumber serta waktu data status.
4. **Aktivitas:** daftar log yang dapat dicari di seluruh hasil, filter yang konsisten dengan hitungan dan paginasi, detail tindakan, serta tindakan administrasi log yang terpisah dari alat baca harian.

Alur umum: **buat akun → tetapkan jabatan → atur hak akses bila jabatan kustom → kelola sandi bila perlu → periksa jejak di Aktivitas**. Tidak ada menu di dalam menu untuk berpindah di antara empat area utama.

## Urutan pengerjaan setelah rencana disetujui

| Tahap | Perubahan | Kriteria selesai |
| --- | --- | --- |
| 1 | Satukan reset sandi dan perbaiki sinkronisasi server/lokal. | Reset guru, staf, siswa, dan permintaan lupa sandi memakai satu alur; hash baru tidak tertimpa snapshot; kegagalan terlihat jelas. |
| 2 | Satukan penugasan jabatan dengan pengelolaan jenis jabatan dan izin. | Jabatan kustom baru segera tersedia untuk penugasan; penghapusan menyelesaikan pengguna terdampak secara konsisten; jabatan bawaan jelas dilindungi. |
| 3 | Ringkas navigasi menjadi empat area dan rapikan konten desktop/mobile. | Aksi utama terlihat tanpa mencari di tab lain; tidak ada header/navigasi ganda; layout sesuai token dan komponen desain. |
| 4 | Benahi status sandi dan log aktivitas. | Sumber data diketahui; pencarian dan jumlah hasil cocok; gagal API tidak tampak sebagai sukses; tindakan bersihkan log aman dan jelas. |

## Verifikasi yang direncanakan

- Uji alur tambah/edit/nonaktif akun, buat/tetapkan/hapus jabatan kustom, reset sandi, dan baca log dengan akun admin serta peran terbatas.
- Uji kegagalan jaringan, data belum tersinkron, duplikasi kode pengguna, dan data kosong.
- Periksa desktop serta mobile pada lebar sempit; fokus keyboard, label tombol, status loading, dan pesan kesalahan.
- Jalankan tes otomatis yang relevan, `npm test`, `npm run build`, dan lint untuk file yang berubah. Data produksi tidak akan diubah dalam pengujian lokal.

## Rujukan kode yang diaudit

- `src/pages/admin/pengaturan/DashboardKonfigurasiSistem.jsx` — enam kartu, pemetaan tab, dan komposisi halaman.
- `src/pages/admin/tabs/TabPengaturanUser.jsx` — CRUD akun, status akun, permintaan lupa sandi, reset manual.
- `src/pages/admin/tabs/ManajemenRole.jsx` — penugasan jabatan dan daftar jabatan kustom.
- `src/pages/admin/tabs/TabHakAkses.jsx` — pembuatan/penghapusan jabatan kustom dan matriks izin.
- `src/pages/admin/tabs/TabKeamanan.jsx` — ganti sandi sendiri.
- `src/pages/admin/tabs/TabLogPassword.jsx` — status sandi, fallback lokal, reset melalui API.
- `src/pages/admin/pengaturan/AuditLog.jsx` dan `server/auth-server.mjs` — log serta filter.
- `server/routes/auth.mjs` — endpoint status dan reset sandi.

## Hasil implementasi 6 Desember 2026

- Navigasi utama menjadi empat area: Akun Pengguna, Jabatan & Hak Akses, Sandi & Keamanan, dan Aktivitas. Penugasan jabatan serta matriks hak akses kini tampil pada area yang sama. Daftar penugasan dibuka lebih dulu agar pekerjaan harian cepat ditemukan.
- Antrean permintaan lupa sandi dipindahkan dari Akun Pengguna ke Sandi & Keamanan. Tombol reset dari daftar akun mengarah ke formulir reset pada area sandi.
- Seluruh reset admin memakai endpoint server yang sama. Sandi sementara dibuat acak; opsi reset ke kode/NIS ditolak server. Akun yang direset ditandai perlu mengganti sandi. Snapshot lama tidak dapat menimpa sandi dengan waktu perubahan yang lebih baru.
- Status Sandi menandai sumber data server/lokal dan waktu pemuatan. Pada mobile, daftar akun, status sandi, dan log memakai kartu yang dapat dibaca tanpa tabel lebar.
- Log Aktivitas mencari dan memfilter di server; jumlah hasil mengikuti filter. Kegagalan memuat ditampilkan, respons pembersihan diperiksa, dan aksi pembersihan berada di bagian lanjutan khusus admin.
- Verifikasi otomatis mencakup reset sandi dan perlindungan snapshot lama. `npm test` lulus (140 tes), `npm run build` lulus, dan lint file yang berubah tanpa error. Alur UI belum diuji dengan akun produksi.
