# Panduan Penggunaan Kurmon

Kurmon, yang tampil sebagai **KG2 School**, adalah portal akademik untuk mengelola data sekolah, jadwal pelajaran, presensi, jurnal KBM, perangkat ajar, kedisiplinan, dan Praktik Kerja Lapangan (PKL). Gambar di bawah adalah diagram panduan dengan contoh ilustrasi.

![Alur Kurmon dari data master hingga laporan dan tindak lanjut](assets/panduan-kurmon/alur-aplikasi.png)

## 1. Masuk dan menemukan menu

1. Buka portal sekolah dan pilih **Masuk Akun**. [Buka KG2 School](https://school.smkkg2.sch.id/)
2. Masukkan username atau kode yang diberikan sekolah, lalu masukkan kata sandi dan pilih **Masuk ke Akun**.
3. Periksa nama dan peran akun di header. Gunakan menu samping untuk membuka modul. Di ponsel, buka menu navigasi terlebih dahulu.
4. Jika diminta, perbarui kata sandi bawaan. Izinkan lokasi pada perangkat jika akan memakai presensi GPS untuk PKL.
5. Pilih **Keluar** setelah selesai menggunakan perangkat bersama. Jika lupa kata sandi, gunakan **Lupa Sandi?** atau hubungi admin sekolah sesuai prosedur internal.

Menu dan tindakan yang tersedia mengikuti hak akses akun. Nama menu dapat berbeda antara tampilan ringkas dan halaman detail.

## 2. Modul dan peran

| Peran | Pekerjaan utama di Kurmon |
| --- | --- |
| Kepala Sekolah | Meninjau presensi, jadwal dan jurnal KBM, kelengkapan perangkat ajar, log login, serta laporan sekolah. |
| Admin / Super Admin | Memelihara data master, hak akses, konfigurasi sekolah, integrasi mesin presensi, dan operasional sistem. |
| Waka Kurikulum | Menyiapkan beban mengajar dan jadwal, memantau jurnal, serta meninjau perangkat ajar. |
| Waka Kesiswaan, BK, Piket | Menangani rekap siswa, catatan kehadiran, kedisiplinan, serta prestasi sesuai kewenangan. |
| Guru dan Wali Kelas | Membaca jadwal, mengisi jurnal dan absensi kelas, mengunggah perangkat ajar, serta memantau kelas binaan jika ditugaskan. |
| Waka Hubin / pembimbing PKL | Memantau penempatan di mitra industri, presensi, jurnal, dan laporan PKL sesuai penugasan. |
| Waka Sarpras / Humas | Mengelola fasilitas serta denah, atau mengelola pesan dan informasi sekolah, sesuai bidang dan izin. |
| TU / Karyawan | Mengakses administrasi sekolah, laporan, pengumuman, atau presensi pribadi sesuai izin. |
| Siswa | Membaca informasi sekolah, jadwal, materi, serta mengisi presensi dan jurnal PKL jika menjadi peserta. |

## 3. Dashboard Kepala Sekolah

![Tiga tab utama Dashboard Kepala Sekolah](assets/panduan-kurmon/dashboard-kepala-sekolah.png)

### Ringkasan Eksekutif

1. Buka **Dashboard → Ringkasan Eksekutif**. Kartu harian merangkum kehadiran, KBM, ruang, dan indikator lain yang tersedia.
2. Pada **Ringkasan Analitik & Persentase Kehadiran**, pilih **Siswa**, **Guru**, atau **Karyawan**, lalu pilih bulan. Bulan berjalan dihitung sampai tanggal sekolah saat ini.
3. Gunakan **Per Jurusan**, **Per Tingkat**, atau **Per Rombel Kelas** untuk melihat distribusi status siswa. Periksa **Alpa**, **Belum Hadir**, serta **Libur / Dikecualikan** sebagai status terpisah. Alpa otomatis mengikuti batas jam masuk dan pengecualian kalender.
4. Gulir ke **Log Login Hari Ini** untuk melihat login berhasil yang tercatat. **Sejak login pertama** menunjukkan waktu yang berlalu sejak login pertama yang tercatat pada hari itu.
5. Gunakan **Cetak Laporan** bila perlu menyimpan atau mencetak ringkasan eksekutif.

Pada ringkasan bulanan, **Kehadiran** memakai hari efektif sebagai penyebut. **Tepat waktu** dan **Terlambat** memakai total hadir sebagai penyebut. Contoh 9.698 dari 10.708 hari-orang berarti 9.698 catatan hadir dari 10.708 kesempatan hadir yang dihitung pada periode tersebut.

### Jam Ajar & KBM

1. Buka **Jam Ajar & KBM Hari Ini**. Pilih **Tanggal KBM** untuk meninjau hari sebelumnya.
2. Pada **Rekap Per Guru**, cari nama, mapel, atau kelas. Filter **Jurnal Terisi** menampilkan guru yang seluruh sesi terjadwalnya tercatat terisi. **Belum Isi Jurnal** juga mencakup guru dengan sebagian sesi belum terisi.
3. Buka **Rincian jurnal** pada baris guru. Periksa kelas, mapel, nomor jam, status, dan waktu pengisian jika tersimpan. Gunakan **Timeline Jam** untuk meninjau jadwal pada jam tertentu.
4. Untuk evaluasi mingguan, buka **Rekap Jurnal per Periode**, isi **Tanggal mulai** dan **Tanggal akhir**, lalu pilih **Tampilkan Rekap**. Rentang mencakup kedua tanggal, maksimal 31 hari, dan berakhir paling lambat hari ini.
5. Periksa jumlah sesi dan gunakan filter **Terisi** atau **Belum diisi**. Cari nama guru, kelas, atau mapel untuk menelusuri hasilnya.
6. Pilih **Belum cocok dengan jadwal** untuk menemukan jurnal tersimpan yang perlu diperiksa. Pilih **Ekspor Rekap Jurnal (Excel)** untuk mengunduh hasil sesuai filter dan pencarian.
7. Pada sesi lampau yang belum terisi, pilih **Isi Cepat**. Periksa guru, tanggal, rombel, dan mapel. Isi materi pokok dan kegiatan pembelajaran, lalu pilih **Simpan Jurnal Susulan**. Sistem mencatat pengelola yang melakukan pengisian.

![Langkah membuka dan menyaring rekap jurnal KBM per periode](assets/panduan-kurmon/alur-jurnal.png)

Satu sesi rekap adalah satu kombinasi **tanggal, guru, kelas, dan mata pelajaran**. Jam mapel blok digabung menurut kombinasi tersebut. Rekap historis memakai versi jadwal terakhir yang berlaku pada tanggal tersebut dan pengecualian kalender. Tanggal sebelum versi pertama memakai jadwal reguler saat ini dan diberi keterangan. Jumlah KBM dapat kosong saat libur atau ketika hari itu belum memiliki slot pelajaran.

### Perangkat Ajar Guru

1. Buka **Perangkat Ajar Guru**. Gunakan pencarian atau status **Lengkap**, **Progres**, dan **Belum Mengisi**.
2. Baca kolom **Perangkat Wajib**. Angka **2 / 6** berarti dua kategori wajib sudah terpenuhi.
3. Pilih **Rincian yang kurang** pada baris guru untuk melihat daftar kategorinya.
4. Pilih **Ekspor Tindak Lanjut (Excel)** untuk mengunduh seluruh guru yang masih memiliki kategori wajib yang kurang. Workbook berisi kode, nama, mapel, jumlah terisi, target, dan kategori yang kurang.
5. Pilih **Buka Kelola Silabus & Modul Ajar** untuk meninjau dokumen sumber sesuai izin akun.
6. Dari rincian kategori, pilih **Buat Tindak Lanjut** untuk menyiapkan tugas bagi guru terkait.

![Alur membaca progres, membuka kategori yang kurang, dan mengunduh Excel](assets/panduan-kurmon/alur-perangkat-ajar.png)

Enam kategori wajib adalah **Kalender Pendidikan**, **PROTA dan PROMES**, **PROMES**, **CP, ATP dan TP**, **Modul Ajar**, dan **LKPD**. Materi dan proyek P5 bersifat opsional dalam penghitungan perangkat wajib. Guru yang sudah mengunggah dokumen atau materi dapat berstatus **Dalam Progres** meskipun persentase perangkat wajibnya masih rendah.

### Tindak lanjut dan kesegaran data

Pilih **Tindak Lanjut Akademik** untuk melihat tugas terbuka dan selesai. Isi judul, penanggung jawab, dan tenggat sebelum menambah tugas. Jika tugas dibuat dari rekap jurnal atau rincian perangkat ajar, formulir mengisi judul dan calon penanggung jawab berdasarkan baris yang dipilih. Gunakan **Tandai Selesai** setelah pekerjaan diperiksa.

Bagian atas dashboard menampilkan waktu presensi dan perangkat ajar berhasil dimuat serta waktu versi jadwal tersimpan, dalam WIB. Waktu pemuatan presensi merupakan waktu data diterima dashboard.

## 4. Alur kerja harian

### Guru dan wali kelas

1. Buka **Jadwal Pelajaran** dan periksa tanggal, kelas, mapel, serta jam.
2. Buka **Jurnal Harian**. Pilih tanggal dan sesi kelas. Isi materi pokok, kegiatan, metode, dan catatan jika diperlukan. Periksa rincian kehadiran siswa sebelum menyimpan.
3. Buka kembali sesi untuk memastikan jurnal tercatat pada kelas dan tanggal yang benar.
4. Untuk perangkat ajar, buka **Modul & Perangkat Ajar**, pilih tab dokumen yang sesuai, lalu gunakan aksi unggah. Isi kategori, mapel, kelas, atau periode sesuai kolom yang ditampilkan. Pastikan unggahan masuk kategori yang benar pada monitoring.
5. Jika menjadi wali kelas, buka laporan wali kelas atau rekap absensi kelas. Cocokkan tanggal, kelas, dan keterangan resmi sebelum menindaklanjuti ketidakhadiran.

**Isi massal jurnal terlewat untuk guru**

1. Pada **Jurnal Harian → Jurnal Terlewat**, pilih rentang **7**, **14**, atau **30 hari**, lalu buka **Isi Massal / Rekap Susulan**.
2. Pilih mata pelajaran dan centang maksimal 20 sesi milik Anda. Isi templat materi dan kegiatan. Pilih **Simpan Templat** jika ingin memakai teks yang sama pada browser ini nanti.
3. Pilih **Tinjau Sesi**. Periksa tanggal, rombel, dan jam, lalu sesuaikan isi setiap baris sebelum menyimpan.
4. Periksa hasil per sesi. Jika sebuah jurnal sudah terisi, sistem menandainya dan melewati penyimpanan ulang. Sesi yang gagal dapat diperiksa dan dicoba lagi.
5. Buka **Rekap Jurnal Susulan Saya** untuk melihat tanggal KBM dan waktu kirim jurnal yang baru diisi setelah tanggal mengajar.

### Operator presensi, Kesiswaan, dan BK

1. Buka **Laporan Kehadiran**, lalu pilih **Siswa**, **Guru**, atau **Karyawan** sesuai tugas.
2. Pilih bulan dan filter kelas atau nama jika tersedia. Klik catatan untuk meninjau rincian masuk, pulang, dan status.
3. Jika ada koreksi izin, sakit, atau dispensasi, catat melalui menu keterangan presensi yang tersedia pada akun berwenang. Catatan resmi memiliki prioritas pada alur presensi.
4. Pilih **Cetak Absen**. Atur periode dan opsi cetak, lalu pilih pratinjau, unduh, atau cetak. Aktifkan ringkasan analitik bila dibutuhkan.
5. Untuk pelanggaran dan prestasi, gunakan **Pusat Kedisiplinan & BK** atau **Riwayat Prestasi** sesuai izin. Periksa identitas siswa sebelum menyimpan.

Siswa menggunakan pemindaian wajah atau sidik jari pada mesin yang didukung. Jika scan belum muncul, periksa waktu kejadian, kecocokan identitas di data master, dan sinkronisasi mesin atau relay.

### Kurikulum dan administrator

1. Periksa **Data Master**. Pastikan kode guru, identitas siswa, rombel, mapel, dan ruang sudah lengkap dan konsisten.
2. Siapkan **beban mengajar**, ketersediaan guru, slot jam, dan jeda istirahat. Jalankan **Generate Jadwal** dari akun yang berwenang, lalu periksa hasil dan konflik sebelum digunakan.
3. Isi **Kalender Akademik**. Tentukan rentang tanggal, kategori, dan kelas yang berlaku. Untuk rotasi libur, periksa penetapan per tanggal dan kelas.
4. Periksa **Jadwal Pelajaran**, **Jurnal Harian**, dan **Monitoring Administrasi** menggunakan data yang sama dengan guru.
5. Gunakan **Pesan Dashboard** untuk pengumuman sekolah. Pilih sasaran dan tampilan yang sesuai sebelum menerbitkan.
6. Kelola perangkat Hikvision dan konfigurasi sistem dari akun admin yang berwenang. Pilih jalur koneksi perangkat sesuai jaringan sekolah, langsung dari server atau melalui relay lokal.

### Siswa PKL, pembimbing, dan Hubin

1. **Hubin** menyiapkan data mitra industri, penempatan siswa, pembimbing, dan lokasi presensi jika diperlukan. Periksa penugasan sebelum periode berjalan.
2. **Siswa PKL** masuk ke portal siswa, buka menu **Presensi**, lalu catat kehadiran di lokasi yang ditetapkan. Di **Jurnal Harian**, laporkan kegiatan dan unggah bukti bila diminta.
3. **Pembimbing** memeriksa presensi serta jurnal siswa yang ditugaskan. Gunakan menu monitoring atau penilaian yang tersedia untuk tindak lanjut.
4. **Hubin** menggunakan modul administrasi dan laporan PKL untuk meninjau pengajuan serta menyiapkan dokumen sesuai alur sekolah.

## 5. Memeriksa kendala

| Gejala | Pemeriksaan |
| --- | --- |
| Menu tidak terlihat | Periksa peran akun dan konfirmasikan hak akses ke admin sekolah. |
| Angka presensi berbeda | Samakan tanggal, kelompok, dan filter. Periksa hari efektif, libur kelas, batas jam masuk, serta keterangan resmi. |
| Scan belum muncul | Periksa identitas di data master, jam tap, koneksi mesin atau relay, lalu muat ulang laporan. |
| KBM kosong | Periksa tanggal, slot jam, jadwal reguler, dan agenda yang mengecualikan KBM. |
| Jurnal terlihat belum terisi | Cocokkan tanggal, guru, rombel, mapel, dan nomor jam dengan jurnal sumber. |
| Unggahan belum masuk progres wajib | Periksa kategori dan pemilik dokumen di **Monitoring Administrasi**. |
| Excel atau PDF belum terlihat | Periksa panel unduhan browser dan pastikan proses ekspor telah selesai. |
| Tampilan masih versi lama | Muat ulang halaman. Jika memakai aplikasi terpasang, tutup dan buka kembali setelah pembaruan tersedia. |
| GPS PKL gagal | Aktifkan izin lokasi, periksa akurasi perangkat, dan konfirmasi titik serta radius ke pembimbing atau Hubin. |

Jika perlu melapor ke admin, sertakan nama menu, waktu kejadian, tanggal atau filter yang dipakai, dan tangkapan layar yang menyamarkan data pribadi. Untuk arsitektur, basis data, deployment, dan pemulihan, gunakan dokumentasi teknis yang sudah tersedia. [Dokumentasi teknis](../DOCUMENTATION.md) · [Panduan deploy](../README.md#deploy-vps-dan-relay-absensi) · [Pemulihan cadangan](full-backup-recovery.md)

