# Dokumentasi Lengkap Aplikasi deRapor * SMP DWK

Dokumentasi ini disusun sebagai acuan jangka panjang bagi **Guru/Wali Kelas/Pembina/Mentor/Panitia**, **Operator/Admin Sekolah**, dan **Pengembang (Developer)** dalam menggunakan, mengelola, serta memelihara aplikasi **deRapor * SMP DWK**.

---

## Daftar Isi

1. [Gambaran Umum Aplikasi](#1-gambaran-umum-aplikasi)
2. [Bagian 1 — Panduan Pengguna (Guru, Wali Kelas, Mentor, Pembina & Panitia)](#2-bagian-1--panduan-pengguna-guru-wali-kelas-mentor-pembina--panitia)
   - [2.1 Peran Pengguna, Grup Akses & Matriks Izin](#21-peran-pengguna-grup-akses--matriks-izin)
   - [2.2 Cara Masuk (Login) & Keamanan PIN](#22-cara-masuk-login--keamanan-pin)
   - [2.3 Memasang Aplikasi di HP / Desktop (PWA) & Berbagi Tautan](#23-memasang-aplikasi-di-hp--desktop-pwa--berbagi-tautan)
   - [2.4 Navigasi Menu & Halaman](#24-navigasi-menu--halaman)
   - [2.5 Input Nilai (RT, RPH, SAS), Remidi & Capaian Kompetensi (CP/TP)](#25-input-nilai-rt-rph-sas-remidi--capaian-kompetensi-cptp)
   - [2.6 Input Program KANVAS (Mentor) & Ekstrakurikuler (Pembina)](#26-input-program-kanvas-mentor--ekstrakurikuler-pembina)
   - [2.7 Rumus Nilai Akhir, KKM, Remidi & Kalibrasi Nilai](#27-rumus-nilai-akhir-kkm-remidi--kalibrasi-nilai)
   - [2.8 Leger Kelas, Daftar Remidi, Kirim WA Wali & Ekspor Excel](#28-leger-kelas-daftar-remidi-kirim-wa-wali--ekspor-excel)
   - [2.9 Matriks Kelengkapan Nilai](#29-matriks-kelengkapan-nilai)
   - [2.10 Menu Rapor Wali Kelas & Cetak Rapor A4](#210-menu-rapor-wali-kelas--cetak-rapor-a4)
   - [2.11 Cek EYD Lokal & Pengisian Deskripsi yang Nyaman](#211-cek-eyd-lokal--pengisian-deskripsi-yang-nyaman)
3. [Bagian 2 — Panduan Operator & Admin](#3-bagian-2--panduan-operator--admin)
   - [3.1 Penyiapan Awal (Bootstrap Pertama Kali)](#31-penyiapan-awal-bootstrap-pertama-kali)
   - [3.2 Siklus Kerja Operasional Tiap Semester](#32-siklus-kerja-operasional-tiap-semester)
   - [3.3 Kontrol Saklar Operasional & Jadwal Tenggat](#33-kontrol-saklar-operasional--jadwal-tenggat)
   - [3.4 Panduan Sub-Menu Panel Admin](#34-panduan-sub-menu-panel-admin)
   - [3.5 Pengaturan Peran & Akses (Role Matrix & Override Akun)](#35-pengaturan-peran--akses-role-matrix--override-akun)
   - [3.6 Kustomisasi Aturan Cek EYD (Deskripsi Capaian & Catatan Wali)](#36-kustomisasi-aturan-cek-eyd-deskripsi-capaian--catatan-wali)
   - [3.7 Panduan Impor Data TSV (Salin dari Excel)](#37-panduan-impor-data-tsv-salin-dari-excel)
   - [3.8 Membuka Akun Terkunci & Reset PIN](#38-membuka-akun-terkunci--reset-pin)
   - [3.9 Profil Sekolah, Branding & Logo Tab](#39-profil-sekolah-branding--logo-tab)
   - [3.10 Notifikasi & Broadcast WhatsApp (WAHA)](#310-notifikasi--broadcast-whatsapp-waha)
4. [Bagian 3 — Dokumentasi Teknis (Developer & Maintenance)](#4-bagian-3--dokumentasi-teknis-developer--maintenance)
   - [4.1 Arsitektur Sistem & Tech Stack](#41-arsitektur-sistem--tech-stack)
   - [4.2 Struktur Direktori Penting](#42-struktur-direktori-penting)
   - [4.3 Konfigurasi Environment Variables](#43-konfigurasi-environment-variables)
   - [4.4 Skema Database Supabase (`smf_*`) & Daftar Migrasi](#44-skema-database-supabase-smf_--daftar-migrasi)
   - [4.5 Sistem Hak Akses (`src/lib/permissions.ts`)](#45-sistem-hak-akses-srclibpermissionsts)
   - [4.6 Sistem Cek EYD Lokal (`src/lib/eydChecker.ts`)](#46-sistem-cek-eyd-lokal-srclibeydcheckerts)
   - [4.7 Kontrak Integrasi Supabase Edge Function WAHA](#47-kontrak-integrasi-supabase-edge-function-waha)
   - [4.8 Arsitektur Performa, Routing & Caching](#48-arsitektur-performa-routing--caching)
   - [4.9 Referensi Endpoint API](#49-referensi-endpoint-api)
   - [4.10 Menjalankan Lokal, Build & Aturan Deployment Vercel](#410-menjalankan-lokal-build--aturan-deployment-vercel)
   - [4.11 Panduan Pemeliharaan & Troubleshooting](#411-panduan-pemeliharaan--troubleshooting)

---

## 1. Gambaran Umum Aplikasi

**deRapor * SMP DWK** adalah aplikasi web *mobile-first* (PWA) untuk mengelola penilaian sumatif, capaian kompetensi (CP/TP), program unggulan (Kitab Kuning, Tahfizh, KANVAS), ekstrakurikuler, hingga pengisian dan pencetakan **Rapor A4** secara kolaboratif antara **Admin**, **Guru Mata Pelajaran**, **Wali Kelas**, **Mentor KANVAS**, **Pembina Ekskul**, dan **Panitia**.

Kemampuan utama aplikasi:
- **Login cepat tanpa email/password** menggunakan pilihan nama + **PIN 4 digit** (kunci otomatis setelah 5x salah PIN).
- **Penilaian lengkap**: **RT** (Rata-rata Tugas), **RPH** (Rata-rata Penilaian Harian), **SAS/SAT/STS**, **Nilai Remidi** (dengan tenggat & plafon KKM), serta **Kalibrasi Nilai** terpusat oleh Admin.
- **Capaian Kompetensi & Rapor**: Tujuan Pembelajaran (TP), deskripsi otomatis/manual, 8 Dimensi Profil Lulusan, Program Unggulan (Kitab Kuning / Tahfizh / KANVAS), Ekstrakurikuler, Ketidakhadiran, Catatan Wali Kelas, Keputusan Kenaikan/Kelulusan (Semester Genap), Edit Identitas Halaman 1, penguncian status cetak kelas (`draft` → `siap_cetak` → `sudah_dicetak`), dan **Pratinjau & Cetak Rapor A4**.
- **Cek EYD Lokal (tanpa biaya API/AI)**: aturan terpisah untuk **Deskripsi Capaian** (pola SPO diawali subjek) dan **Catatan Wali Kelas** (kalimat perintah/saran/motivasi tanpa wajib subjek), lengkap dengan auto-perbaikan kata ulang `2` (`masing2` → `masing-masing`), koreksi huruf kapital di tengah kalimat, spasi/tanda baca, singkatan, kata baku, daftar *exclude*, dan tombol **Urungkan**.
- **Hak Akses Fleksibel (Role Matrix & Override Per Akun)**: Admin dapat mengatur izin per grup (`Guru Mapel`, `Wali Kelas`, `Panitia ASAS`) maupun mengecualikan akun tertentu — termasuk izin edit **Program Unggulan** dan **Ekstrakurikuler** langsung di menu Rapor Wali.
- **Integrasi WhatsApp (WAHA)** melalui Supabase Edge Function untuk pengingat guru, kabar wali kelas, ringkasan admin, broadcast manual, dan pengiriman gambar rekap leger.
- **Impor TSV & Ekspor Excel (`.xlsx`)** langsung dari/ke Excel atau Google Sheets.

---

## 2. Bagian 1 — Panduan Pengguna (Guru, Wali Kelas, Mentor, Pembina & Panitia)

### 2.1 Peran Pengguna, Grup Akses & Matriks Izin

Hak akses di aplikasi dikelompokkan menjadi **Admin** (akses penuh selalu aktif) dan 3 grup yang bisa disesuaikan Admin di **Admin → Peran & Akses**:

| Grup Akses | Keterangan | Izin Bawaan Utama |
| :--- | :--- | :--- |
| **Guru Mapel** (`guru`) | Guru pengampu tanpa tugas tambahan Wali Kelas. | Edit nilai RT/RPH & remidi mapel diampu, edit ekskul yang dibina. |
| **Wali Kelas** (`wali_kelas`) | Guru yang ditetapkan sebagai Wali Kelas pada salah satu rombel. | Semua izin Guru Mapel + edit semua mapel kelas wali, pengingat & share gambar WA kelas, isi rapor wali (Profil, Absensi, Catatan), cetak rapor A4, edit identitas Hal. 1. *(Edit **Program Unggulan** & **Ekskul** di menu Rapor bawaannya **NONAKTIF / Hanya Baca** karena merupakan tugas guru/mentor/pembina).* |
| **Panitia ASAS** (`panitia`) | Tim panitia ujian/evaluasi. | Edit nilai mapel diampu, edit ekskul dibina, cetak rapor A4, monitoring kelengkapan semua kelas, akses baca panel Admin. |
| **Admin** (`admin`) | Operator/administrator sekolah. | Seluruh izin aktif secara penuh (tidak dapat dimatikan). |

> **Izin khusus yang juga dapat diaktifkan Admin per grup atau per akun:**
> - **Edit Program Unggulan di Rapor Wali (`rapor.edit_program_wali`)**: bawaan **nonaktif** untuk non-admin.
> - **Edit Ekstrakurikuler di Rapor Wali (`rapor.edit_ekskul_wali`)**: bawaan **nonaktif** untuk non-admin.
> - **Abaikan Kunci & Deadline Mapel (`nilai.bypass_deadline`)**, **Edit Nilai ASAS (`nilai.edit_asas`)**, **Kirim WA Massal (`wa.admin_broadcast`)**, **Atur Jadwal & Deadline (`admin.kelola_deadline`)**.

> **Catatan Mata Pelajaran `Hanya SAS`:** Untuk mapel khusus yang ditandai **Hanya SAS** (contoh: praktik/P2AT/mapel sumber konversi), kolom `RT` dan `RPH` tidak digunakan.

---

### 2.2 Cara Masuk (Login) & Keamanan PIN

1. Buka URL aplikasi di browser HP atau komputer.
2. **Guru, Wali Kelas, Mentor, Pembina & Panitia:**
   - **HP:** pilih nama pada dropdown **Pilih Nama Pengguna**.
   - **Laptop/Desktop:** ketik nama atau kelas wali di kotak pencarian, lalu klik nama Anda.
   - Masukkan **PIN 4 digit** via keypad layar atau keyboard. Login diproses otomatis setelah digit ke-4.
3. **Admin:** klik tombol **Admin** (ikon perisai) di pojok kanan atas bilah navigasi, pilih akun Admin, lalu masukkan **PIN 4 digit**.
4. **Proteksi Salah PIN:** salah memasukkan PIN **5 kali berturut-turut** mengunci akun otomatis (`[Terkunci]`). Hubungi Admin untuk membuka kunci atau reset PIN.
5. **Masa Berlaku Sesi:** sesi login aktif selama **12 jam**.

---

### 2.3 Memasang Aplikasi di HP / Desktop (PWA) & Berbagi Tautan

- Saat tautan aplikasi dibagikan (WhatsApp, Telegram, dll.), pratinjau tautan menampilkan judul **`deRapor * SMP DWK`**.
- **Android / Chrome Desktop:** ketuk **Pasang Aplikasi** di bilah atas lalu konfirmasi *Install*.
- **iPhone / iPad (Safari):** ketuk **Pasang di HP** lalu ikuti panduan (*Share → Tambah ke Layar Utama*).
- Nama aplikasi terpasang pada layar utama HP: **`deRapor DWK`**.
- Saat koneksi internet terputus, banner peringatan akan muncul di layar.

---

### 2.4 Navigasi Menu & Halaman

Navigasi tersedia di **sidebar kiri** (layar lebar) dan **bilah bawah** (HP), serta mendukung tombol **Back** browser/HP:

| Menu | Alamat URL | Fungsi Utama |
| :--- | :--- | :--- |
| **Dasbor** | `/dasbor` | Ringkasan progres RT/RPH, SAS, Nilai Akhir, Capaian Kompetensi, remidi, serta progres kelas wali (bila Wali Kelas). |
| **Input Nilai** | `/input` | Kartu penugasan **Kelas × Mapel**, **Program KANVAS** (Mentor), dan **Ekstrakurikuler** (Pembina). |
| **Leger & Cek** *(Leger)* | `/leger` | Tabel leger kelas, tab **Daftar Remidi**, tombol **Ekspor Excel**, **Share Gambar WA**, dan sub-tab **Kelengkapan** (`/kelengkapan`). |
| **Rapor** | `/rapor-wali` | Pengisian 8 Dimensi Profil, Program & Ekskul, Absensi & Catatan Wali, Edit Identitas Hal. 1, status cetak kelas, dan **Pratinjau & Cetak Rapor A4** (`/rapor-wali?sub=cetak`). |
| **Admin** | `/admin` | Pengelolaan saklar operasional, impor TSV, siswa, kelas/mapel, jadwal/deadline, kalibrasi nilai, program, ekskul, akun, pemetaan, EYD, peran & akses, log aktivitas, dan WAHA. |

---

### 2.5 Input Nilai (RT, RPH, SAS), Remidi & Capaian Kompetensi (CP/TP)

1. Buka **Input Nilai** (`/input`), lalu klik kartu **Kelas + Mata Pelajaran**.
   - Gunakan kotak pencarian atau filter (**Semua**, **Belum Lengkap**, **Remidi**).
   - Ketik nilai bulat **`0`–`100`** (kosongkan untuk menghapus).
   - **Auto-Save:** perubahan tersimpan otomatis beberapa saat setelah berhenti mengetik atau berpindah kolom/baris.
   - Navigasi cepat keyboard: **Enter** atau panah atas/bawah.
2. **Input Nilai Remidi:** tersedia ketika saklar **Input Nilai Remidi** aktif dan Anda memiliki izin `nilai.edit_remidi`. Hanya berlaku bagi siswa yang nilai akhir murninya di bawah KKM (`nilai_akhir_murni < KKM`).
3. **Capaian Kompetensi (CP/TP):** tersedia di panel tab **Capaian Kompetensi** dalam halaman input mapel (bila saklar `input_cp_tp_dibuka` aktif).
   - Kelola daftar **Tujuan Pembelajaran (TP)** per kelas & mapel (tambah, urutkan, ubah, hapus, atau salin TP dari kelas lain).
   - Pilih TP **Tercapai** dan **Perlu Bimbingan**, atau tulis/edit deskripsi capaian secara langsung pada kotak teks yang luas (bisa ditarik tingginya/`resize-y`).
   - Tersedia filter **Semua / Kosong / Cek EYD**, tombol **Rapikan EYD** massal, saran EYD per baris dengan **Pratinjau** & **Urungkan**, serta **Reset**.
4. Pastikan indikator simpan selesai sebelum menekan **Kembali** atau tombol *Back*.

---

### 2.6 Input Program KANVAS (Mentor) & Ekstrakurikuler (Pembina)

- **Mentor KANVAS:** kartu kelas KANVAS yang ditugaskan kepada Anda muncul di menu **Input Nilai** (`/input?kanvas=...`). Isi nilai angka (bila dipakai), predikat, dan keterangan capaian. Input deskripsi dilengkapi cek EYD, filter **Semua / Kosong / Cek EYD**, **Rapikan EYD** massal, dan **Urungkan**.
- **Pembina Ekstrakurikuler:** kartu ekskul yang Anda bina muncul di menu **Input Nilai** (`/input?ekskul=...`). Anda dapat menambahkan anggota siswa baru ke ekskul binaan, menghapus anggota, mengisi predikat, serta menulis keterangan partisipasi lengkap dengan cek EYD dan **Rapikan EYD**.

---

### 2.7 Rumus Nilai Akhir, KKM, Remidi & Kalibrasi Nilai

Perhitungan diterapkan konsisten di server, tampilan web, database, dan file Excel:

1. **Mata Pelajaran Reguler (`Hanya SAS = Tidak`):**
   - **Kelengkapan:** `RT` dan `RPH` keduanya terisi.
   - **Nilai Akhir Murni:** dihitung jika `SAS`, `RT`, dan `RPH` ketiganya terisi:
     $$\text{Nilai Akhir Murni} = \text{round}\left(\frac{\text{SAS} + \text{RT} + \text{RPH}}{3}\right)$$
2. **Mata Pelajaran Khusus (`Hanya SAS = Ya`):**
   - **Kelengkapan:** `SAS` terisi.
   - **Nilai Akhir Murni:** langsung mengambil nilai `SAS`.
3. **Nilai Pasca Remidi:**
   - Jika `nilai_akhir_murni >= KKM`: tetap `nilai_akhir_murni`.
   - Jika `nilai_akhir_murni < KKM` dan `nilai_remidi` diisi:
     $$\text{Nilai Pasca Remidi} = \min\left(\text{KKM},\ \max(\text{Nilai Akhir Murni},\ \text{Nilai Remidi})\right)$$
     *(Hasil remidi maksimal mentok di nilai KKM).*
4. **Kalibrasi Nilai (opsional, diatur Admin per kelas & mapel):**
   - Hanya diterapkan pada siswa yang **sudah tuntas** (`nilai_pasca_remidi >= KKM`).
   - Mendukung mode **default global** (*Hanya siswa non-remidi* / *Semua pasca-remidi ≥ KKM*) serta *override* per kelas × mapel (`Ikut Global`, `Hanya Non-Remidi`, `Semua Pasca-Remidi`).
   - Menambahkan `poin_tambah` dengan batas atas `batas_atas` (default `100`, tidak pernah kurang dari `KKM`).
   - Guru hanya melihat info hasil kalibrasi bila saklar **Tampilkan hasil kalibrasi di Input Nilai Guru** diaktifkan oleh Admin.
5. **Status Remidi:**
   - **Perlu Remidi:** `nilai_akhir_murni < KKM`.
   - **Tuntas Remidi:** `perlu_remidi = true` dan `nilai_pasca_remidi >= KKM`.
6. **Kode Periode Ujian:** menyesuaikan **Judul Periode / Jenis Ujian** (`SAS`, `SAT`, `STS`, `PAT`, `PAS`).

---

### 2.8 Leger Kelas, Daftar Remidi, Kirim WA Wali & Ekspor Excel

1. Buka **Leger** (`/leger`) dan pilih kelas.
   - **Guru biasa:** hanya melihat mapel yang diampu.
   - **Wali Kelas / Panitia / Admin:** melihat seluruh mapel di kelas terkait.
2. **Sub-tab Leger Nilai:** klik sel nilai untuk melihat rincian (`SAS`, `RT`, `RPH`, `Nilai Remidi`, `Nilai Akhir`, `KKM`) dan mengedit langsung jika berwenang.
3. **Sub-tab Daftar Remidi:** daftar siswa di bawah KKM dengan filter per mapel.
4. **Pengingat & Gambar Rekap WA (Wali Kelas / Admin):** jika berizin (`wa.reminder_kelas` / `wa.share_rekap_image`), Wali Kelas dapat mengirim pengingat kekurangan nilai/capaian ke guru pengampu atau membagikan gambar tabel rekap leger ke grup WA kelas.
5. **Ekspor Excel:** mengunduh `Leger_Nilai_<Kelas>.xlsx` berisi 3 sheet: *Leger `<Kelas>`*, *Rincian Nilai*, dan *Daftar Remidi*.

---

### 2.9 Matriks Kelengkapan Nilai

Sub-tab **Kelengkapan** (`/kelengkapan`) menampilkan tabel silang **Kelas × Mata Pelajaran** berisi status keterisian RT/RPH, SAS, Nilai Akhir, Capaian Kompetensi (TP), dan remidi beserta nama guru pengampu.

---

### 2.10 Menu Rapor Wali Kelas & Cetak Rapor A4

Buka menu **Rapor** (`/rapor-wali`). Tampilan terbagi menjadi 2 mode utama di bagian atas: **Isian Rapor** dan **Cetak Rapor**.

#### A. Mode Isian Rapor (3 Sub-Tab)
1. **Dimensi Profil (8 Dimensi):** pilih siswa dari sidebar kiri (dilengkapi **pencarian nama/NISN** dan filter **Semua / Belum Lengkap**), isi predikat dan deskripsi tiap dimensi dengan bantuan cek EYD, tombol **Reset** per baris, **Rapikan EYD**, serta tombol **Simpan Profil** / **Simpan & Lanjut** pada header sticky maupun bagian bawah.
2. **Program & Ekskul:**
   - **Program Unggulan** (Baris 1: pilihan *Kitab Kuning* / *Tahfizh*, Baris 2: *KANVAS*). Jika predikat sumber konversi diaktifkan Admin, predikat Baris 1 otomatis mengikuti nilai mapel sumber (terkunci).
   - **Ekstrakurikuler** (maksimal 10 baris).
   - **Status Edit Berbasis Role & Akses:** bawaannya kedua bagian ini tampil **Hanya Baca** (badge gembok) bagi Wali Kelas agar data diisi oleh guru/mentor/pembina. Apabila Admin mengaktifkan izin **Edit Program Unggulan di Rapor Wali** atau **Edit Ekstrakurikuler di Rapor Wali** di menu **Peran & Akses**, kolom input dan tombol simpan otomatis terbuka.
3. **Absensi & Catatan Wali Kelas (per kelas sekaligus):**
   - Dilengkapi **toolbar sticky**, **pencarian nama/NISN**, filter **Semua / Kosong / Cek EYD**, tombol **Rapikan EYD** massal, **Isi Contoh Kosong** (bila template massal aktif), dan **Isi Massal Keputusan** (khusus Semester Genap).
   - Kolom `Sakit`, `Izin`, `Alpha`, `Catatan Wali Kelas` (luas & bisa ditarik tingginya), serta `Keputusan` (Semester Genap).
   - Setiap baris Catatan Wali Kelas dilengkapi tombol **Reset** di samping label, **cek EYD khusus Catatan Wali** (tanpa wajib awalan *"Siswa ..."*, boleh `!`, memeriksa kata perintah/saran/motivasi), serta **Urungkan** untuk membatalkan reset atau perapian.
   - Tampilan otomatis berubah menjadi kartu rapi di HP dan tablet potret (`< lg`) agar tidak perlu geser horizontal.

#### B. Edit Identitas Halaman 1
Bagi akun dengan izin `rapor.edit_identitas`, tombol **Identitas** tersedia di header siswa maupun daftar Cetak Rapor untuk memperbaiki NIS, NISN, alamat, sekolah asal, dan data orang tua secara langsung tanpa keluar dari menu Rapor.

#### C. Mode Cetak Rapor (`/rapor-wali?sub=cetak`)
- **Kartu KPI `Siap Cetak Penuh` & tombol `Pilih Siap`:** memvalidasi kelengkapan **Identitas Hal. 1**, nilai, capaian mapel, 8 Dimensi Profil, Program Unggulan, dan Catatan Wali Kelas.
- **Daftar Siswa & Kesiapan Cetak (header sticky):** dilengkapi pencarian, filter **Semua / Siap / Belum**, serta tombol cepat **Cetak (N)**.
- **Pintasan Langsung:** pada tabel desktop, indikator status `Profil`, `Program`, dan `Catatan` bisa diklik untuk langsung melompat ke tab dan siswa yang belum lengkap.
- **Panduan Tombol Nonaktif:** bila tombol **Pratinjau & Cetak** belum bisa ditekan, pesan bantuan di bawah tombol menjelaskan apakah belum ada bagian cetakan yang dicentang atau belum ada siswa terpilih.
- **Kunci Status Kelas:** kelas dapat berstatus **`draft`**, **`siap_cetak`** (terkunci bagi non-admin), atau **`sudah_dicetak`** (terkunci bagi non-admin).
- **Atur Tampilan Cetak:** pada mode pratinjau cetak (`Rapor A4 | Leger & Ranking | Label Map | Tanda Terima`), tombol **Atur Tampilan** menyesuaikan pengaturan per jenis dokumen: Rapor A4 (preset cepat, font, ukuran `pt`, tinggi baris, margin `mm`, padding, tanda tangan, kotak Tanggapan, footer, header tabel, kapitalisasi Ortu/Wali), **Leger & Ranking** (A4 Landscape, urutan NIS/Ranking berbasis rata-rata tanpa P2AT, toggle NIS/NISN, S/I/A, dan baris statistik kelas), **Label Map** (preset & ukuran custom `mm` + kolom + poin isian), dan **Tanda Terima** (toggle isi otomatis kolom Nama Orang Tua/Wali). Perubahan langsung tampil sebagai draf browser; Admin dapat menyimpan permanen untuk seluruh akun melalui kolom JSONB `rapor_print_config`.

---

### 2.11 Cek EYD Lokal & Pengisian Deskripsi yang Nyaman

Seluruh kotak teks deskripsi (Capaian Kompetensi, Dimensi Profil, Program Utama, KANVAS, Ekstrakurikuler, dan Catatan Wali Kelas) menggunakan pemeriksa EYD lokal tanpa biaya API/AI:

- **Sifat saran halus (non-blocking):** tidak menghambat tombol **Simpan**, namun memberi peringatan kuning lembut jika ada hal yang perlu dirapikan.
- **Auto-perbaikan otomatis saat klik `Rapikan` / `Rapikan EYD`:**
  - Spasi ganda & jarak tanda baca (sebelum/sesudah koma dan titik, titik/koma berulang).
  - Singkatan informal (`yg` → `yang`, `dgn` → `dengan`, `utk` → `untuk`, `tdk` → `tidak`, dll.).
  - Kata tidak baku & typo umum (`aktifitas` → `aktivitas`, `mepraktikkan` → `mempraktikkan`, `tahfidz` → `Tahfizh`, `sholat` → `salat`, dll.).
  - Kata depan & imbuhan `di`/`di-` (`dikelas` → `di kelas`, `di lakukan` → `dilakukan`, dll.).
  - Kata ulang memakai angka `2`/`²` (`masing2` → `masing-masing`, `teman2nya` → `teman-temannya`) — otomatis melewati kata bernomor seperti `juz2`, `bab2`, `ayat2`, dan akronim pendek huruf kapital.
  - Huruf kapital nyasar di tengah kalimat (`Siswa mulai Mampu` → `Siswa mulai mampu`), melewati istilah dalam daftar **Exclude**.
  - Penulisan ALL CAPS seluruh kalimat.
  - Kapital huruf pertama kalimat & tanda baca akhir.
- **Dua mode aturan berbeda:**
  1. **Deskripsi Capaian** *(Capaian Mapel, Profil, Program, KANVAS, Ekskul)*: bawaan wajib diawali subjek (mis. `"Siswa ..."`), cek kata kerja/predikat capaian (SPO), wajib titik akhir (`.`) dan menghindari `!`.
  2. **Catatan Wali Kelas**: bawaan **tidak** wajib diawali subjek, **memperbolehkan** tanda seru (`!`), dan memeriksa kata perintah/saran/motivasi (mis. *pertahankan, tingkatkan, biasakan, tetap, semoga*).
- **Kenyamanan input:** debounce 450 ms agar tidak berkedip saat mengetik, tombol **Pratinjau** hasil perbaikan langsung di HP/desktop, tombol **Urungkan** (Undo) untuk perapian maupun reset, serta penghitung kata/karakter dengan peringatan lembut jika teks terlalu panjang untuk ruang cetak rapor (`> 320` karakter).

---

## 3. Bagian 2 — Panduan Operator & Admin

### 3.1 Penyiapan Awal (Bootstrap Pertama Kali)

1. Pastikan proyek Supabase sudah dibuat dan **`supabase/schema.sql`** sudah dijalankan di **Supabase SQL Editor**.
2. Saat belum ada akun Admin, halaman **Setup Guide** muncul otomatis: isi **Nama Admin**, **Nomor WA** (opsional), **PIN 4 digit**, dan centang opsi muat kelas/mapel default bila diperlukan.

---

### 3.2 Siklus Kerja Operasional Tiap Semester

1. **Persiapan:** atur **Profil Sekolah** (nama aplikasi, sekolah, semester, tahun ajaran, kepala sekolah, tanggal rapor, logo), master **Kelas & Mapel** (beserta KKM, kelompok *Umum/Mulok*, nama rapor, *Hanya SAS*, dan jadwal/tenggat), **Akun Guru**, **Pemetaan Guru**, **Program Unggulan**, **Ekstrakurikuler**, **Identitas Siswa**, **Peran & Akses**, serta **Aturan Cek EYD**.
2. **Input Guru / Mentor / Pembina:** aktifkan saklar **Input Dibuka**, **Input CP/TP**, dan pastikan jadwal/tenggat mapel sesuai. Pantau progres di **Kelengkapan** dan kirim pengingat via **WAHA**.
3. **Remidi & Kalibrasi:** aktifkan **Input Nilai Remidi** (dengan tenggat pengingat bila perlu), lalu sesuaikan **Kalibrasi Nilai** per kelas/mapel bila diperlukan.
4. **Rapor Wali & Finalisasi:** aktifkan **Menu Rapor**, tutup input nilai guru bila tenggat selesai agar Wali Kelas melakukan verifikasi, lalu ubah status kelas ke **`siap_cetak`**, cetak rapor A4, dan tandai **`sudah_dicetak`**.

---

### 3.3 Kontrol Saklar Operasional & Jadwal Tenggat

Di sub-menu **Pengaturan / Saklar** pada Panel Admin, tersedia saklar utama:
- **Input Nilai Guru (`input_dibuka`):** saat ditutup, guru mapel biasa terkunci dan Wali Kelas dapat mengedit RT/RPH di kelas binaannya.
- **Input Nilai Remidi (`input_remidi_dibuka`)** + **Tenggat Remidi (`deadline_remidi`)**: mengontrol periode input remidi (penutupan tetap manual).
- **Input CP/TP (`input_cp_tp_dibuka`):** membuka/menutup pengisian Tujuan Pembelajaran & deskripsi capaian mapel.
- **Menu Rapor (`menu_rapor_aktif`):** menampilkan/menyembunyikan menu Rapor bagi non-admin.
- **Template Massal Catatan (`template_massal_aktif`):** menampilkan tombol *Isi Contoh Kosong* di tab Absensi & Catatan.
- **Tampilkan hasil kalibrasi ke Guru (`tampilkan_katrol_guru`):** menampilkan/menyembunyikan hasil kalibrasi pada tampilan guru.

---

### 3.4 Panduan Sub-Menu Panel Admin

Panel **Admin** (`/admin`) terdiri atas sub-menu berikut *(sebagian tab dapat tampil hanya-baca bagi Panitia atau terbuka khusus akun berizin)*:

1. **Pengaturan / Saklar:** kontrol buka/tutup periode input, CP/TP, remidi, menu rapor, template massal, dan tampilan kalibrasi.
2. **Impor TSV:** impor massal siswa & nilai SAS/SAT, identitas siswa halaman 1, daftar guru, pemetaan mengajar, mapel, kelas/anggota program, serta anggota ekskul.
3. **Data Siswa:** tambah/edit/cari/filter siswa, **arsip lunak** otomatis jika siswa sudah memiliki nilai, serta pulihkan arsip.
4. **Kelas & Mapel:** kelola kelas (urutan, rename cascade), mapel (KKM, urutan, *Hanya SAS*, kelompok *Umum/Mulok*, nama cetak rapor), dan sub-tab **Jadwal Ujian & Deadline RT/RPH**.
5. **Kalibrasi Nilai** *(khusus Admin)*: atur `poin_tambah`, `batas_atas`, dan mode sasaran (`Ikut Global`, `Hanya Non-Remidi`, `Semua Pasca-Remidi`) per kelas & mapel dengan simulasi statistik langsung (rata-rata, min, maks, jumlah naik, mentok, dan eks-remidi dilewati).
6. **Program Unggulan:** kelola daftar kelas *Kitab Kuning*, *Tahfizh*, *KANVAS*, pemetaan **Mentor KANVAS**, pengaturan **Konversi Nilai Otomatis** dari mapel sumber ke predikat Program Utama, serta **Deskripsi P2AT** (bank deskripsi berbasis level progres siswa, impor level per siswa, pola kalimat per predikat, pratinjau, dan generate massal).
7. **Ekstrakurikuler:** kelola master ekskul, urutan, pemetaan **Pembina Ekskul**, dan keanggotaan siswa.
8. **Akun Guru:** kelola akun (`guru`, `panitia`, `admin`), NIP, kelas wali, nomor WA, aktif/nonaktif, buka kunci, reset PIN, serta tombol **Override Izin** per akun.
9. **Pemetaan Guru:** atur pasangan `Guru + Kelas + Mapel`.
10. **Setting & Profil Sekolah:** identitas sekolah, semester, tahun ajaran, tanggal & kota TTD rapor, kepala sekolah & NIP, logo/favicon, **dan panel Aturan Cek EYD**.
11. **Peran & Akses:** matriks izin per grup (`Guru Mapel`, `Wali Kelas`, `Panitia ASAS`).
12. **Log Aktivitas:** riwayat audit perubahan nilai, status rapor, identitas siswa, dan pengaturan.
13. **WhatsApp WAHA:** konfigurasi Edge Function, daftar grup WA kelas, pratinjau, kirim, dan 50 log terakhir.

---

### 3.5 Pengaturan Peran & Akses (Role Matrix & Override Akun)

Pada **Admin → Peran & Akses**:
- Admin dapat mengaktifkan/menonaktifkan tiap izin untuk grup **`Guru Mapel`**, **`Wali Kelas`**, dan **`Panitia ASAS`**.
- **Pengaturan khusus Program & Ekskul di Rapor Wali:**
  - `Edit Program Unggulan di Rapor Wali` (`rapor.edit_program_wali`): bawaannya **Mati**. Centang jika Wali Kelas perlu ikut mengisi/mengoreksi Program Utama & KANVAS dari menu Rapor.
  - `Edit Ekstrakurikuler di Rapor Wali` (`rapor.edit_ekskul_wali`): bawaannya **Mati**. Centang jika Wali Kelas perlu menambah/mengubah/menghapus baris ekstrakurikuler dari menu Rapor.
- Jika hanya **satu akun tertentu** yang butuh pengecualian (misal Wakil Kurikulum atau staf TU), gunakan **Override Izin** di menu **Akun Guru** tanpa mengubah izin seluruh grup.
- Tersedia tombol **Reset Default** untuk mengembalikan matriks ke nilai bawaan.

---

### 3.6 Kustomisasi Aturan Cek EYD (Deskripsi Capaian & Catatan Wali)

Pada **Admin → Setting & Profil Sekolah → Aturan Cek EYD & Struktur Kalimat**:
1. Saklar utama **Aktif / Nonaktif** berlaku untuk seluruh pemeriksa EYD.
2. Pilih tab aturan:
   - **Deskripsi Capaian:** atur *Wajib awalan subjek* (`Siswa`, dll.), *Cek predikat (SPO)*, *Minimal kata*, *Kapital awal*, *Wajib titik akhir (.) tanpa !*, *Ejaan & spasi bawaan*, daftar **Awalan Subjek** (item pertama dipakai saat *Rapikan*), dan daftar **Kata Kerja / Predikat**.
   - **Catatan Wali Kelas:** saklar aktif tersendiri, *Wajib awalan tertentu* (bawaan **nonaktif**), *Cek kata perintah / saran* (`pertahankan`, `tingkatkan`, `biasakan`, `tetap`, `semoga`, dll.), *Minimal kata*, *Kapital awal*, *Wajib tanda baca akhir (. atau !)*, dan *Ejaan & spasi bawaan*.
3. **Daftar bersama untuk semua mode:**
   - **Pengecualian (Exclude):** istilah sekolah/keagamaan yang tidak boleh ditandai atau diubah otomatis (mis. `KANVAS`, `Tahfizh`, `Kitab Kuning`, `ASAS`, `P2AT`, `Al-Qur'an`).
   - **Kamus Koreksi Kustom (`Salah → Benar`):** menambah atau menimpa koreksi bawaan.
4. Gunakan kotak **Uji Coba Langsung** di bagian bawah sebelum menekan **Simpan Aturan EYD**.

---

### 3.7 Panduan Impor Data TSV (Salin dari Excel)

Blok tabel di Excel/Google Sheets (termasuk baris judul) → `Ctrl+C` → tempel (`Ctrl+V`) ke panel impor.

- **Siswa & Nilai SAS/SAT:** `Kelas` | `Nama Siswa` | `[Nama Mapel...]` *(hanya memperbarui `SAS`, tidak menimpa `RT`/`RPH`)*.
- **Identitas Rapor Siswa:** `Kelas` | `Nama Siswa` | `NIS` | `NISN` | `JK` | `Tempat Lahir` | `Tanggal Lahir` | `Agama` | `Status Keluarga` | `Anak Ke` | `Alamat` | `Sekolah Asal` | `Diterima Kelas` | `Diterima Tanggal` | `Nama Ayah` | `Nama Ibu` | `Pekerjaan Ayah` | `Pekerjaan Ibu`.
- **Akun Guru & Staf:** `Nama` | `Nomor WA` | `PIN Awal` | `Peran` | `Kelas Wali` *(biarkan "Timpa PIN" tidak dicentang untuk menjaga PIN lama)*.
- **Pemetaan Mengajar:** `Guru` | `Kelas` | `Mapel`.
- **Daftar Mapel:** `Nama Mapel` | `KKM` | `Hanya SAS/SAT` | `Urutan`.
- **Program Kelas / Program Siswa / Anggota Ekskul:** tersedia di masing-masing panel **Program Unggulan** & **Ekstrakurikuler** dengan tombol **Muat Contoh**.

---

### 3.8 Membuka Akun Terkunci & Reset PIN

Masuk sebagai **Admin → Akun Guru**: akun terkunci ditandai badge merah **Terkunci**. Klik **Buka Kunci** (tetap memakai PIN lama) atau **Reset PIN** untuk menetapkan PIN 4 digit baru sekaligus membuka kunci.

---

### 3.9 Profil Sekolah, Branding & Logo Tab

Pada **Admin → Setting & Profil Sekolah**:
- Atur **Nama Aplikasi**, **Nama Sekolah**, **Judul Periode / Jenis Ujian**, **NPSN**, **Alamat Sekolah**, **Semester**, **Tahun Ajaran**, **Kota & Tanggal TTD Rapor**, **Nama & NIP Kepala Sekolah**.
- **Logo Aplikasi & Favicon:** unggah PNG/JPG/WebP (otomatis diperkecil ke max `192px` oleh browser) atau tempel URL `https://...`. Snapshot branding disimpan di cache browser (`ns_branding_v1`) agar tidak berkedip saat reload.
- *Catatan pratinjau tautan (share link):* meta OpenGraph/Twitter & PWA manifest diatur statis di `index.html` dan `vite.config.ts` dengan nama **`deRapor * SMP DWK`** (karena *crawler* WhatsApp/sosial tidak menjalankan JavaScript).

---

### 3.10 Notifikasi & Broadcast WhatsApp (WAHA)

1. Pada **Admin → WhatsApp WAHA**, pastikan nama **Edge Function** sesuai fungsi aktif di Supabase (mis. `waha`).
2. Kelola daftar **Grup WhatsApp Kelas** (`@g.us`) agar Wali Kelas dapat mengirim rekap langsung ke grup kelas.
3. Tersedia 4 mode pengiriman admin: **Pengingat Guru**, **Kabar Wali Kelas**, **Ringkasan Admin**, dan **Broadcast Manual** (mendukung variabel `{nama}` dan `{kelas_wali}`).
4. Periksa & sunting pesan pada **Pratinjau Penerima**, klik **Kirim Pesan Terpilih**, dan pantau **50 log terakhir** (dengan fitur **Kirim Ulang yang Gagal**).

---

## 4. Bagian 3 — Dokumentasi Teknis (Developer & Maintenance)

### 4.1 Arsitektur Sistem & Tech Stack

- **Frontend:** React 19 + TypeScript 7 + Vite 8 + Tailwind CSS v4 + Lucide Icons + `motion` + `vite-plugin-pwa` (Workbox).
- **Spreadsheet Export:** `xlsx` (SheetJS), dimuat via *dynamic import* hanya saat ekspor.
- **Backend API:** Express 4 (`server/app.ts`) berjalan sebagai **Vercel Serverless Function** lewat `api/index.ts` (region `sin1`), dan dibungkus `scripts/dev.ts` saat dev lokal di port `3000`.
- **Database:** Supabase PostgreSQL (`@supabase/supabase-js`) dengan `SUPABASE_SERVICE_ROLE_KEY` di backend.
- **WhatsApp Gateway:** Supabase Edge Function (Deno) → server **WAHA**.

```text
[Browser / PWA]
   │  (Cookie HttpOnly + Bearer token + SWR Cache)
   ▼
[Vercel CDN (dist/)]  ── /api/* ──▶  [Vercel Function: api/index.ts (sin1)]
                                            │
                                            ├──▶ [Supabase PostgreSQL (smf_*)]
                                            └──▶ [Supabase Edge Function (WAHA)] ──▶ [WAHA Server]
```

---

### 4.2 Struktur Direktori Penting

```text
├── api/
│   └── index.ts                    # Entrypoint Vercel Serverless Function (createApiApp)
├── scripts/
│   └── dev.ts                      # Dev server lokal port 3000 (Express API + Vite middleware)
├── server/
│   ├── app.ts                      # Seluruh Express routes, auth/RBAC middleware & logika bisnis
│   ├── calculations.ts             # Rumus Nilai Akhir, remidi, katrol & validasi skor 0-100
│   ├── crypto.ts                   # Hashing PIN (scrypt) & token sesi (HMAC-SHA256)
│   ├── dataBridge.ts               # Layer akses Supabase + paginasi + TTL cache pengaturan/profil
│   ├── supabaseClient.ts           # Client Supabase Admin & cek kesiapan skema
│   └── waha.ts                     # Normalisasi nomor WA/chatId & invoke Edge Function WAHA
├── src/
│   ├── App.tsx                     # History API router, guard izin, sync branding & skeleton boot
│   ├── types.ts                    # Kontrak TypeScript bersama FE & BE
│   ├── lib/
│   │   ├── api.ts                  # Fetch wrapper, SWR cache, dedupe GET & invalidasi otomatis
│   │   ├── dateFormat.ts           # Utilitas format tanggal Indonesia
│   │   ├── deadline.ts             # Perhitungan status tenggat mapel/remidi
│   │   ├── examLabel.ts            # Parser kode singkat periode ujian (SAS/SAT/STS/PAT/PAS)
│   │   ├── excelExport.ts          # Generator .xlsx (dynamic import('xlsx'))
│   │   ├── eydChecker.ts           # Pemeriksa & auto-fix EYD lokal (mode capaian & catatan_wali)
│   │   ├── permissions.ts          # Definisi PermissionKey, PERMISSION_GROUPS & DEFAULT_ROLE_ACCESS
│   │   ├── programKonversi.ts      # Logika konversi nilai mapel -> predikat program
│   │   ├── rekapImageCanvas.ts     # Generator gambar PNG rekap leger untuk WAHA
│   │   ├── scoreStatus.ts          # Helper status warna & label skor
│   │   └── viewStateCache.ts       # Persistensi state UI & scroll saat navigasi/Back
│   └── components/
│       ├── LoginScreen.tsx         # Login guru/panitia + modal admin
│       ├── SetupGuideScreen.tsx    # Panduan setup awal & bootstrap admin
│       ├── DashboardView.tsx       # Dasbor progres & ringkasan wali kelas
│       ├── TeacherHomeView.tsx     # Kartu penugasan mengajar, KANVAS & ekskul
│       ├── GradeInputView.tsx      # Lembar input RT/RPH/SAS/Remidi + panel CP/TP
│       ├── CapaianKompetensiPanel.tsx # CRUD TP & deskripsi capaian mapel + EYD
│       ├── KanvasInputView.tsx     # Lembar input Mentor KANVAS + EYD
│       ├── EkskulInputView.tsx     # Lembar input Pembina Ekskul + anggota + EYD
│       ├── LegerRemidiView.tsx     # Leger kelas, tab remidi, share WA & ekspor Excel
│       ├── CompletenessView.tsx    # Matriks kelengkapan kelas × mapel
│       ├── WaliWahaModal.tsx       # Modal pengingat guru & share gambar WA wali
│       ├── RaporWaliView.tsx       # Menu Rapor (Profil, Program/Ekskul, Absensi/Catatan, Cetak)
│       ├── RaporPrintSheets.tsx    # Layout cetak A4 (Cover, Identitas, Rapor A-G)
│       ├── AdminHubView.tsx        # Hub Admin (semua sub-tab, Peran & Akses, Log Aktivitas)
│       ├── AdminEydPanel.tsx       # Editor aturan EYD (tab Deskripsi Capaian & Catatan Wali)
│       ├── AdminImportPanel.tsx    # Impor TSV massal
│       ├── AdminKatrolPanel.tsx    # Pengaturan katrol nilai per kelas/mapel
│       ├── AdminProgramPanel.tsx   # Master program unggulan, mentor KANVAS & konversi
│       ├── AdminEkskulPanel.tsx    # Master ekskul, pembina & anggota
│       ├── AdminWahaPanel.tsx      # Pengiriman WAHA, grup kelas & log
│       ├── EydHint.tsx             # Komponen hint EYD (debounce, pratinjau, undo, word count)
│       ├── ConfirmDialog.tsx       # Modal konfirmasi reusable
│       ├── PWAInstallButton.tsx    # Tombol install PWA & indikator offline
│       └── ToastProvider.tsx       # Notifikasi toast
├── supabase/
│   ├── schema.sql                  # Skema lengkap DDL, indeks, view & RLS
│   └── migrations/                 # 18 migrasi inkremental SQL
├── index.html                      # HTML entry, SEO/OpenGraph "deRapor * SMP DWK" & branding cache
├── vite.config.ts                  # Konfigurasi Vite + Tailwind + VitePWA ("deRapor * SMP DWK")
└── vercel.json                     # Konfigurasi build, rewrites SPA/API, includeFiles & region sin1
```

---

### 4.3 Konfigurasi Environment Variables

| Variabel | Wajib | Keterangan |
| :--- | :---: | :--- |
| `SUPABASE_URL` | Ya | URL proyek Supabase (`https://xxxx.supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Kunci `service_role` Supabase (khusus server, **jangan** memakai prefix `VITE_`). |
| `SESSION_SECRET` | **Wajib di Vercel** | String acak minimal 32 karakter untuk signing HMAC token sesi. |
| `SUPABASE_WAHA_FUNCTION` | Opsional | Nama default Edge Function WAHA (bawaan: `waha`, bisa ditimpa di UI Admin). |

---

### 4.4 Skema Database Supabase (`smf_*`) & Daftar Migrasi

#### Tabel & View Utama (`supabase/schema.sql`)
| Objek DB | Jenis | Fungsi |
| :--- | :---: | :--- |
| `smf_kelas` | Tabel | Master rombel/kelas (`nama`, `urutan`, `aktif`, `program_aktif`, `program_utama_aktif`, `program_kanvas_aktif`, `ekskul_aktif` per rombel untuk sekolah cabang). |
| `smf_mapel` | Tabel | Master mapel (`nama`, `nama_rapor`, `tanggal_ujian`, `deadline_rt_rph`, `urutan`, `kkm`, `hanya_sas`, `kelompok`, `aktif`). |
| `smf_profiles` | Tabel | Akun pengguna (`role`, `nip`, `kelas_wali`, `nomor_wa`, `pin_hash`, `gagal_login`, `terkunci`, `aktif`, `akses_override`). |
| `smf_siswa` | Tabel | Data siswa & identitas lengkap Halaman 1 rapor (`aktif` untuk arsip lunak). |
| `smf_guru_mapel` | Tabel | Pemetaan `(guru_id, kelas, mapel_id)`. |
| `smf_nilai` | Tabel | Nilai per `(siswa_id, mapel_id)`: `sas`, `rt`, `rph`, `nilai_remidi`, `diubah_pada`, `diubah_oleh`. |
| `smf_katrol_nilai` | Tabel | Aturan kalibrasi nilai per `(kelas, mapel_id)`: `poin_tambah`, `batas_atas`, `mode_non_remidi`. |
| `smf_pengaturan` | Tabel | Konfigurasi baris tunggal `id = 1`: saklar operasional (termasuk `katrol_hanya_non_remidi`), profil sekolah, kepala sekolah, `konversi_program`, `template_deskripsi_p2at`, `waha_groups`, `akses_peran` (JSONB), `eyd_config` (JSONB), `rapor_print_config` (JSONB). |
| `smf_wa_logs` | Tabel | Riwayat pengiriman WA (`pengingat`, `wali_lengkap`, `ringkasan`, `broadcast`). |
| `smf_tujuan_pembelajaran` | Tabel | Daftar TP per `(kelas, mapel_id)`. |
| `smf_rapor_capaian_mapel` | Tabel | Pilihan TP tercapai/bimbingan & deskripsi capaian per `(siswa_id, mapel_id)`. |
| `smf_rapor_profil_lulusan` | Tabel | 8 Dimensi Profil Lulusan per siswa. |
| `smf_program_kelas` | Tabel | Daftar kelas Kitab Kuning, Tahfizh, dan KANVAS. |
| `smf_program_level_deskripsi` | Tabel | Bank deskripsi P2AT per pasangan `(kelas_program, level)`. |
| `smf_mentor_kanvas` | Tabel | Pemetaan mentor ke kelas KANVAS. |
| `smf_rapor_program` | Tabel | Data Program Utama & KANVAS per siswa (`kategori`, `level_program`, `nilai_angka`, `predikat`, `keterangan`). |
| `smf_ekskul` | Tabel | Master kegiatan ekstrakurikuler. |
| `smf_pembina_ekskul` | Tabel | Pemetaan pembina ke ekskul. |
| `smf_rapor_ekskul` | Tabel | Keanggotaan, predikat & keterangan ekskul per siswa. |
| `smf_rapor_catatan` | Tabel | Ketidakhadiran (`sakit`, `izin`, `tanpa_keterangan`), `catatan_wali`, `keputusan_naik`. |
| `smf_rapor_status_kelas` | Tabel | Status penguncian cetak kelas (`draft` / `siap_cetak` / `sudah_dicetak`). |
| `smf_activity_logs` | Tabel | Audit log aktivitas (`nilai`, `rapor_status`, `identitas`, `pengaturan`). |
| `smf_v_nilai_akhir` | View | Kalkulasi `nilai_akhir` & `remidi` di level SQL (`security_invoker = true`). |
| `smf_v_kelengkapan_kelas_mapel` | View | Agregasi progres kelengkapan per `kelas × mapel`. |

> **Keamanan RLS:** seluruh tabel mengaktifkan RLS hanya untuk `auth.role() = 'service_role'`.

#### Daftar Migrasi Inkremental (`supabase/migrations/`)
1. `20261208_rapor_fase1_fase3.sql` — tabel rapor fase 1–3 (profil, program, ekskul, catatan, identitas siswa).
2. `20261209_konversi_program.sql` — kolom `konversi_program` di `smf_pengaturan`.
3. `20261209_mentor_kanvas.sql` — tabel `smf_mentor_kanvas` & `nilai_angka` KANVAS.
4. `20261209_rapor_fase2_tp.sql` — tabel `smf_tujuan_pembelajaran` & `smf_rapor_capaian_mapel`.
5. `20261210_mapel_nama_rapor.sql` — kolom `nama_rapor` pada `smf_mapel`.
6. `20261210_profile_nip.sql` — kolom `nip` pada `smf_profiles`.
7. `20261210_saklar_cp_tp.sql` — kolom `input_cp_tp_dibuka` pada `smf_pengaturan`.
8. `20261210_waha_groups.sql` — kolom `waha_groups` pada `smf_pengaturan`.
9. `20261212_deadline_dan_akses.sql` — tenggat mapel, `akses_peran` (JSONB), dan `akses_override` (JSONB).
10. `20261212_rapor_cetak_audit_log.sql` — tabel `smf_rapor_status_kelas`, `smf_activity_logs`, dan `keputusan_naik`.
11. `20261213_mapel_mulok.sql` — kolom `kelompok` (`umum`/`mulok`) pada `smf_mapel`.
12. `20261217_nilai_remidi.sql` — kolom `nilai_remidi` pada `smf_nilai` & pembaruan view.
13. `20261218_deadline_remidi.sql` — kolom `deadline_remidi` pada `smf_pengaturan`.
14. `20261218_ekskul_pembina.sql` — tabel `smf_ekskul` & `smf_pembina_ekskul`.
15. `20261218_saklar_remidi.sql` — kolom `input_remidi_dibuka` pada `smf_pengaturan`.
16. `20261220_katrol_nilai.sql` — tabel `smf_katrol_nilai`.
17. `20261220_saklar_tampilkan_katrol_guru.sql` — kolom `tampilkan_katrol_guru` pada `smf_pengaturan`.
18. `20261221_eyd_config.sql` — kolom `eyd_config` (JSONB) pada `smf_pengaturan` *(sudah termasuk sub-objek `catatan_wali` — tidak perlu migrasi baru).*
19. `20261221_katrol_mode_non_remidi.sql` — kolom `katrol_hanya_non_remidi` pada `smf_pengaturan` dan `mode_non_remidi` pada `smf_katrol_nilai`.
20. `20261223_p2at_level_deskripsi.sql` — tabel `smf_program_level_deskripsi`, kolom `level_program` pada `smf_rapor_program`, dan kolom `template_deskripsi_p2at` pada `smf_pengaturan`.
21. `20261224_rapor_print_config.sql` — kolom `rapor_print_config` (JSONB) pada `smf_pengaturan` untuk menyimpan pengaturan tampilan cetak rapor A4.
22. `20261224_kelas_program_ekskul_aktif.sql` — kolom `program_aktif`, `program_utama_aktif`, `program_kanvas_aktif` & `ekskul_aktif` (boolean, default `true`) pada `smf_kelas` untuk mengaktifkan/menonaktifkan Program Utama (Kitab Kuning/Tahfizh), KANVAS, dan Ekstrakurikuler per rombel.

---

### 4.5 Sistem Hak Akses (`src/lib/permissions.ts`)

Seluruh kunci izin disimpan dalam `smf_pengaturan.akses_peran` (JSONB per grup) dan `smf_profiles.akses_override` (JSONB per akun). Penambahan izin baru pada array `PERMISSION_KEYS` & `PERMISSION_GROUPS` otomatis tampil di UI **Admin → Peran & Akses** dan **Override Izin Akun** tanpa migrasi database.

Daftar 16 kunci izin aktif:
- **Nilai & Tenggat:** `nilai.edit_own`, `nilai.edit_asas`, `nilai.edit_wali_all`, `nilai.edit_remidi`, `nilai.bypass_deadline`
- **WhatsApp:** `wa.reminder_kelas`, `wa.share_rekap_image`, `wa.admin_broadcast`
- **Rapor, Ekskul & Identitas:** `rapor.isi_non_mapel`, `rapor.edit_program_wali` *(default: false)*, `rapor.edit_ekskul_wali` *(default: false)*, `ekskul.edit_own`, `rapor.cetak`, `rapor.edit_identitas`
- **Monitoring & Jadwal:** `monitoring.kelengkapan_all`, `admin.kelola_deadline`

Resolusi akhir `hasPermission(user, pengaturan, key)`:
1. Jika `user.role === 'admin'` → selalu `true`.
2. Jika `user.akses_override[key]` bertipe boolean → pakai override akun.
3. Jika tidak → pakai `normalizeRoleAccessMatrix(pengaturan?.akses_peran)[group][key]`.

Pada `PUT /api/rapor/siswa/:siswaId`, backend memeriksa izin per bagian payload:
- `profil_lulusan` dan `catatan` memerlukan `rapor.isi_non_mapel`.
- `program_unggulan` memerlukan `rapor.edit_program_wali` (saat aktif, predikat sumber konversi tetap dihitung/dikunci server dari nilai mapel sumber).
- `ekskul` memerlukan `rapor.edit_ekskul_wali`.

---

### 4.6 Sistem Cek EYD Lokal (`src/lib/eydChecker.ts`)

- Disimpan dalam kolom JSONB `smf_pengaturan.eyd_config` (termasuk objek opsional `catatan_wali: EydCatatanWaliConfig`).
- Fungsi utama:
  - `normalizeEydConfig(raw)` & `normalizeCatatanWaliConfig(raw)` — dipakai bersama oleh frontend dan backend (`server/app.ts`, `server/dataBridge.ts`).
  - `getEffectiveEydConfig(rawConfig, mode)` — memproyeksikan konfigurasi efektif untuk mode `'capaian'` atau `'catatan_wali'` sambil mewarisi `koreksi_kustom` dan `exclude_kata` bersama.
  - `checkEydText(rawText, rawConfig, mode)` — mengembalikan `{ issues, fixedText, canAutoFix }`.
- Urutan pemeriksaan:
  1. Masking istilah `exclude_kata` (frasa lebih panjang didahulukan).
  2. Deteksi ALL CAPS.
  3. Perapian spasi ganda & jarak tanda baca.
  4. Kamus bawaan (`BUILTIN_WORD_FIXES`) + `koreksi_kustom` (aturan kustom menimpa bawaan).
  5. Deteksi kata ulang angka `2`/`²` (melewati daftar `NUMBERED_NOUN_SKIP_SET` & akronim pendek huruf kapital).
  6. Unmask istilah `exclude_kata`.
  7. Awalan subjek wajib (aktif default pada `'capaian'`, nonaktif default pada `'catatan_wali'`).
  8. Kapital huruf pertama kalimat & setelah titik.
  9. Huruf kecil untuk kata umum/predikat/imperatif bertipe Title-Case di tengah kalimat (dengan re-masking `exclude_kata`).
  10. Tanda baca akhir (mode `'capaian'` menolak `!`, mode `'catatan_wali'` mengizinkan `.`, `!`, `?`).
  11. Heuristik kata kerja/predikat capaian atau kata imperatif/motivasi & minimal kata.

---

### 4.7 Kontrak Integrasi Supabase Edge Function WAHA

Backend (`server/waha.ts`) memanggil `supabase.functions.invoke(slug, { body })`:
```json
{
  "target": "6281234567890",
  "message": "Isi pesan teks..."
}
```
*(Mendukung juga `image` / `file` / `filename` / `url` untuk pengiriman gambar rekap leger).*

Respons diharapkan `{ "success": true, "type": "text", "target": "...@c.us", "httpStatus": 200, "waha": {} }`. Kegagalan dicatat ke `smf_wa_logs`.

---

### 4.8 Arsitektur Performa, Routing & Caching

- **Client SWR Cache (`src/lib/api.ts`):** menampilkan data cache instan, *deduplikasi* GET bersamaan, menyegarkan di latar belakang, dan otomatis menginvalidasi cache endpoint terkait pada mutasi (`POST`/`PUT`/`PATCH`/`DELETE`).
- **Routing (`src/App.tsx`):** HTML5 History API (`/dasbor`, `/input`, `/leger`, `/kelengkapan`, `/rapor-wali`, `/admin`) dengan `React.lazy` + `Suspense` untuk halaman berat dan dynamic import `xlsx`.
- **State UI Cache (`src/lib/viewStateCache.ts`):** menjaga posisi tab, siswa terpilih, dan scroll saat navigasi bolak-balik.
- **Branding Cache (`index.html`):** menyimpan `ns_branding_v1` di `localStorage` dan menerapkannya sinkron sebelum render pertama. Metadata share link & PWA manifest memakai **`deRapor * SMP DWK`**.
- **Backend Scoping & TTL Cache (`server/dataBridge.ts`):** membatasi query sesuai kelas relevan dan caching TTL singkat untuk `pengaturan` dan `profile`.

---

### 4.9 Referensi Endpoint API

#### Sistem & Autentikasi
| Method | Endpoint | Akses | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/system/status` | Publik | Status Supabase, skema, keberadaan Admin & pengaturan. |
| `POST` | `/api/system/bootstrap-admin` | Publik *(belum ada Admin)* | Bootstrap Admin pertama & opsi seed default. |
| `GET` | `/api/auth/users` | Publik | Daftar kandidat akun untuk login. |
| `POST` | `/api/auth/login`, `/api/auth/logout` | Publik | Verifikasi PIN (`scrypt`), lockout 5x, cookie `HttpOnly` + Bearer. |
| `GET` | `/api/me` | Auth | Profil sesi aktif & pengaturan terbaru. |

#### Nilai, Leger, Remidi, Kelengkapan & Capaian Kompetensi
| Method | Endpoint | Akses | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/kelas`, `/api/mapel` | Auth | Master kelas & mapel aktif. |
| `GET` | `/api/dasbor`, `/api/guru/assignments` | Auth | Ringkasan dasbor & kartu tugas mengajar/KANVAS/ekskul. |
| `GET/PATCH` | `/api/nilai` | Auth + Izin | Baca & simpan nilai `sas`, `rt`, `rph`, `nilai_remidi`. |
| `GET` | `/api/leger`, `/api/remidi`, `/api/kelengkapan` | Auth + Izin | Leger kelas, daftar remidi & matriks kelengkapan. |
| `GET/PUT` | `/api/capaian-kompetensi` | Auth + Izin | Baca & simpan capaian kompetensi mapel siswa. |
| `POST/PATCH/DELETE` | `/api/tp`, `/api/tp/reorder`, `/api/tp/:id`, `/api/tp/copy` | Auth + Izin | CRUD, urutkan & salin Tujuan Pembelajaran (TP). |

#### KANVAS, Ekstrakurikuler & Rapor Wali
| Method | Endpoint | Akses | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET/PUT` | `/api/kanvas/sheet` | Mentor / Admin | Lembar input nilai & deskripsi kelas KANVAS. |
| `GET/PUT` | `/api/ekskul/sheet` | Pembina / Admin | Lembar input predikat & keterangan ekskul. |
| `GET/POST/DELETE` | `/api/ekskul/candidates`, `/api/ekskul/members` | Pembina / Admin | Kelola anggota ekskul. |
| `GET` | `/api/rapor/kelas-data` | Izin Rapor | Bundle data rapor kelas (profil, program, ekskul, catatan, mentor/pembina, status kelas). |
| `PUT` | `/api/rapor/kelas-status` | Izin Rapor / Admin | Ubah status cetak kelas (`draft`/`siap_cetak`/`sudah_dicetak`). |
| `GET` | `/api/rapor/cetak-data` | Izin Rapor | Data nilai & capaian mapel untuk cetak rapor A4. |
| `PUT` | `/api/rapor/siswa/:siswaId` | Izin Per Bagian | Simpan profil (`rapor.isi_non_mapel`), program (`rapor.edit_program_wali`), dan/atau ekskul (`rapor.edit_ekskul_wali`). |
| `POST` | `/api/rapor/kelas/batch-catatan` | `rapor.isi_non_mapel` | Simpan massal absensi, catatan wali & keputusan kenaikan. |

#### WAHA Wali & Administrasi (`/api/admin/*`)
| Method | Endpoint | Akses | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET/POST` | `/api/wali/waha/reminder-preview`, `/api/wali/waha/send-reminder`, `/api/wali/waha/send-image` | Izin WA Kelas | Pratinjau pengingat wali, kirim pengingat & kirim gambar rekap leger. |
| `PATCH` | `/api/admin/pengaturan` | Admin | Ubah saklar, profil sekolah, `eyd_config`, `akses_peran`, `konversi_program`, `waha_groups`, `waha_function_name`. |
| `GET` | `/api/admin/activity-logs` | Admin / Panitia | Riwayat audit log aktivitas. |
| `POST` | `/api/admin/seed-defaults` | Admin | Muat kelas & mapel default. |
| `GET/POST/PATCH/DELETE` | `/api/admin/kelas`, `mapel`, `profiles`, `mappings`, `siswa`, `program-kelas`, `mentor-kanvas`, `ekskul`, `pembina-ekskul`, `ekskul-anggota` | Read: Admin/Panitia; Write: Admin | CRUD seluruh master data & pemetaan (termasuk `reorder`, `akses_override`, & `mapel-deadlines`). |
| `GET/PATCH` | `/api/admin/siswa-identitas`, `/api/admin/siswa/:id/identitas` | Izin Identitas | Baca & ubah identitas Hal. 1 rapor siswa. |
| `GET/PUT` | `/api/admin/program-siswa`, `/api/admin/program-siswa/batch`, `/api/admin/program-siswa/:siswaId` | Admin | Kelola penempatan program siswa. |
| `GET/POST/DELETE` | `/api/admin/p2at-deskripsi`, `/import-bank`, `/bank/:id`, `/import-level`, `/generate` | Admin | Bank deskripsi P2AT, impor level siswa, pratinjau, & generate massal keterangan Program Utama. |
| `GET/PUT` | `/api/admin/katrol-nilai` | Admin | Lihat & simpan aturan kalibrasi nilai per kelas/mapel. |
| `POST` | `/api/admin/import/siswa-sas`, `identitas-siswa`, `guru`, `pemetaan`, `mapel`, `program-kelas`, `program-siswa`, `ekskul-anggota` | Admin | Impor massal format TSV. |
| `POST/GET` | `/api/admin/waha/preview`, `send`, `logs` | Preview/Logs: Read; Send: Admin/Izin | Pratinjau, kirim broadcast & 50 log terakhir WAHA. |

---

### 4.10 Menjalankan Lokal, Build & Aturan Deployment Vercel

```bash
npm install        # Pasang dependensi
npm run dev        # Jalankan server dev (tsx scripts/dev.ts) di http://localhost:3000
npm run lint       # Pengecekan tipe TypeScript (tsc --noEmit)
npm run build      # Build produksi ke folder dist/
```

Aturan penting Node ESM & Vercel Serverless:
1. Import relatif di dalam `api/` dan `server/` **wajib** memakai ekstensi `.js` (karena `"type": "module"`).
2. Jangan membuat `server.ts` di root; semua logika Express berada di `server/app.ts` agar tidak konflik `ERR_UNSUPPORTED_DIR_IMPORT`.
3. Jangan memanggil `app.listen()` di `server/app.ts`; ekspor `createApiApp()`.
4. `vercel.json` menggunakan region `sin1`, `includeFiles: "supabase/schema.sql"`, dan rewrites `/api/(.*)` → `/api` serta fallback SPA → `/index.html`.

---

### 4.11 Panduan Pemeliharaan & Troubleshooting

| Gejala / Masalah | Kemungkinan Penyebab | Solusi |
| :--- | :--- | :--- |
| **`401` pada `/api/me` sebelum login** | Normal ketika belum ada sesi cookie aktif. | Tidak perlu tindakan jika layar login muncul normal. |
| **Semua user ter-logout setelah idle / deploy** | `SESSION_SECRET` belum diset permanen di Vercel. | Set `SESSION_SECRET` (min. 32 karakter) di Vercel lalu *redeploy*. |
| **Akun terkunci setelah 5x salah PIN** | Proteksi `gagal_login >= 5`. | Admin → **Akun Guru** → **Buka Kunci** atau **Reset PIN**. |
| **Wali Kelas tidak bisa edit Program / Ekskul di menu Rapor** | Perilaku bawaan (`rapor.edit_program_wali` & `rapor.edit_ekskul_wali` default **nonaktif**). | Jika memang diperlukan, aktifkan di **Admin → Peran & Akses** (atau override per akun di **Akun Guru**). |
| **Catatan Wali Kelas ditandai "belum memuat kata perintah"** | Kalimat tidak mengandung satu pun kata pada daftar kata perintah/saran/motivasi. | Lengkapi catatan atau sesuaikan daftar kata di **Admin → Setting & Profil Sekolah → Aturan Cek EYD → Catatan Wali Kelas**. |
| **Aturan EYD kustom gagal disimpan** | Migrasi kolom `eyd_config` belum dijalankan. | Jalankan `supabase/migrations/20261221_eyd_config.sql` di Supabase SQL Editor. |
| **Fitur Peran & Akses / Override tidak tersimpan** | Kolom `akses_peran` / `akses_override` belum ada. | Jalankan `supabase/migrations/20261212_deadline_dan_akses.sql` di Supabase SQL Editor. |
| **Status cetak / Log Aktivitas tidak muncul** | Migrasi audit & status rapor belum dijalankan. | Jalankan `supabase/migrations/20261212_rapor_cetak_audit_log.sql` di Supabase SQL Editor. |
| **Kalibrasi Nilai belum aktif** | Migrasi `smf_katrol_nilai` / mode non-remidi belum dijalankan. | Jalankan `supabase/migrations/20261220_katrol_nilai.sql`, `20261220_saklar_tampilkan_katrol_guru.sql`, dan `20261221_katrol_mode_non_remidi.sql`. |
| **Nama/logo pratinjau share link masih lama di WhatsApp** | Cache *scraper* WhatsApp menyimpan pratinjau lama. | Pastikan meta `og:title`/`og:description` di `index.html` sudah `deRapor * SMP DWK` lalu kirim tautan baru (atau tambahkan query sementara saat uji coba). |
| **Pengiriman WAHA gagal** | Nama Edge Function salah, secrets Supabase belum lengkap, sesi WAHA putus, atau nomor WA tidak valid. | Periksa pengaturan **WhatsApp WAHA**, status sesi `WORKING`, dan nomor penerima. |
