# Coronal Alignment — Zakzav Templating

Buka Simple → TKA → Coronal Alignment. Panel landmark dan hasil memakai canvas X-ray existing untuk Knee AP maupun Long Leg.

## Overlay
- Anatomical Axis solid (femur cyan, tibia kuning) melalui dua titik shaft yang dapat digeser, diperpanjang sampai intersection dengan Actual Joint Line.
- Actual Joint Line (femur lime, tibia merah muda) menghubungkan M dan LAT. Reference 90° (femur cyan muda, tibia kuning muda) putus-putus melewati intersection yang sama, dengan marker siku.
- Both, Femur only, Tibia only, Compare side-by-side menggunakan landmark yang sama. Side-by-side membagi viewport existing dan mempertahankan transformasi gambar yang sama.
- Label overlay tampil tanpa kotak latar. Slider Ketebalan garis mengatur stroke 0,5–6 px.
- Target Resection (femur hijau, tibia oranye) memiliki kontrol sudut dan kedalaman independen. Arsiran diagonal berwarna menunjukkan proyeksi area antara joint line dan bidang potong. Ketebalan M/LAT ditampilkan dengan garis ukur tegak lurus dalam mm; bagian dengan jarak negatif tidak diarsir dan ditandai merah. Tombol Arsiran dan Ketebalan M/LAT mengatur tampilan. Intensitas warna dapat diatur 15–80%. Handle ↕ menggeser cutting line dan ↻ memutar sudut; landmark anatomi tetap independen. Kedalaman dan ketebalan mm memerlukan kalibrasi; target tidak mengubah landmark.
- VCA perkiraan AP ditonjolkan dengan asumsi mLDFA 87° (rentang referensi ±3°). Tombol asumsi atau target mekanis hanya mengubah simulasi setelah dipilih pengguna.
- aLDFA/aMPTA dan Joint Line Inclination terpisah dari VCA, mechanical alignment dan target guide.

## Landmark korteks dan panduan
- Metode **4 titik korteks**: korteks medial dan lateral pada dua level shaft per tulang. Pusat shaft = midpoint pasangan korteks, lalu dipakai mesin ukur yang sama (`fProx/fDist/tProx/tDist`).
- Metode **2 titik tengah** tetap tersedia. Midpoint dari pengukuran lama dipakai apa adanya; empat titik korteks tidak pernah direka dari midpoint. Menggeser midpoint manual melepas pasangan korteks di level itu.
- Panduan maju ke titik kosong berikutnya. Undo/Redo mengembalikan landmark dan skala, bukan target potong. Titik kalibrasi tidak pernah dimasuki otomatis.
- Bila titik femur dan tibia bertumpuk: tap memasang titik yang diminta, drag memindahkan titik yang ada.
- Peringatan: level terlalu dekat, shaft pendek, pasangan miring, medial/lateral tertukar.
- aTFA (+ valgus) dan JLCA (+ terbuka lateral) tersedia pada Knee AP. aTFA lokal bukan HKA.
- **Lihat hasil potong** memutar tibia sampai kedua bidang potong sejajar pada canvas yang sama. Celah 18 mm hanya skematik. HKA simulasi hanya muncul dari pusat hip, lutut, dan ankle yang terukur.

## Panel sederhana dan alur ke Reseksi Tulang
- Satu panel dengan empat tab: Titik, Hasil, Simulasi, Tampilan. Pengaturan yang jarang dipakai ada di "Pengaturan lanjutan". Compare AP/Long Leg dibuka dari tab Tampilan.
- Tab Hasil → **Lanjut ke Reseksi Tulang** mengirim sumbu, garis sendi dan sisi medial. Rencana reseksi yang sudah ada meminta konfirmasi; sudut, kedalaman, layer dan skenario tidak berubah. Target Coronal hanya mengisi rencana baru.
- Skala mm hanya berasal dari kalibrasi canvas yang sudah ada, sama untuk Coronal dan Reseksi Tulang. Kalibrasi dua titik terpisah di Coronal sudah tidak dipakai.
- Landmark Coronal disimpan di `planningSessions.tka.coronalCases` bersama proyek, dan dipulihkan hanya untuk sisi, jenis foto, crop dan ukuran citra yang sama.
- **Lihat hasil potong** memakai fungsi yang sama (`alignPlanes`) di Coronal dan Reseksi Tulang.

## Referensi
- [Zimmer Persona surgical technique](https://www.zimmerbiomet.com/content/dam/zimmer-biomet-OUS-Surg-techniques/knee/persona-knee-surgical-technique.pdf) halaman cetak 6, 15–16 dan 52: IM 0–9°, distal 10 mm dasar, stilus 2/10 mm.
- [Radiological assessment of lower limb alignment](https://pmc.ncbi.nlm.nih.gov/articles/PMC8246117/) dan [DFVA study](https://pubmed.ncbi.nlm.nih.gov/37168584/).

## Data dan validasi
Landmark menggunakan koordinat piksel gambar crop-local. Zoom, pan, rotasi dan flip memakai transformasi workspace. Konfirmasi sisi dan orientasi sebelum interpretasi. Crop baru memerlukan validasi ulang landmark dan skala. Landmark tidak lengkap atau garis paralel tidak menghasilkan reference intersection. AP pendek tidak menghasilkan VCA/HKA aktual; offset AP hanya asumsi eksplisit. Long Leg membutuhkan landmark mekanis aktual.

Compare AP/Long Leg menyimpan snapshot dua citra berbeda dengan sisi yang sama. JSON memuat geometri tanpa gambar atau identitas citra; PNG memakai canvas existing. Snapshot dipertahankan selama workspace aktif.

Prototipe edukasi dan riset, belum tervalidasi untuk navigasi klinis.

## Verifikasi
Jalankan `npm run check` untuk typecheck, unit/regression tests dan production build. Uji browser pada Knee AP dan Long Leg, drag landmark, empat mode display, transformasi, crop, target dan ekspor.

- Pada Bone Resection, tahap Anatomi, Cutting, dan Result menampilkan handle selama cutting line terlihat dan tidak dikunci. Tanpa kalibrasi, arsiran geometri dan jarak dalam piksel diberi label px; mm hanya tersedia setelah kalibrasi.

- Warna reseksi: femur hijau, tibia oranye. Tombol Layer arsiran membuat snapshot PNG transparan pada koordinat citra asli, dengan gabungan femur-tibia dalam satu klik atau pilihan per tulang. Batas PNG mengikuti area arsiran dengan margin garis minimal, sementara posisi dan ukuran pada foto tetap terdaftar; layer dapat diatur melalui Planning Log. VCA memiliki modal sumber perhitungan. Tabel inti memuat sudut awal, target, M dan LAT; rincian tersimpan pada disclosure dan JSON.

- Kontrol lapisan menggunakan dua kolom Femur/Tibia. Center pada sumbu dan joint line menggeser segmen dan titik korteks terkait secara bersamaan; kedua ujung tetap dapat dikoreksi. Cutting line memiliki kontrol tengah untuk kedalaman dan kontrol ujung untuk sudut. Referensi pustaka disimpan di penjelasan VCA dan petunjuk teknik.

- Opsi 3 level M/L memperoleh tiga center dari enam titik korteks per tulang (proksimal, tengah, distal). Sumbu lurus menggunakan fit ortogonal terhadap ketiga center; titik asli tetap tersimpan. Hasil potong menampilkan foto yang dipotong pada garis reseksi yang aktif, tanpa translasi atau rotasi tibia. Mode Koreksi alignment memakai pratinjau reduksi terpisah. Hasil femur/tibia menampilkan target dan ketebalan medial/lateral bila terkalibrasi.

- Pada panel Reseksi Tulang, pilihan Femur/Tibia 2 level atau 3 level langsung menampilkan diameter pada Anatomical Axis yang sedang digambar. Setiap level memiliki handle medial, lateral, dan center untuk menggeser pasangan. Panduan awal harus diperiksa pada foto sebelum konfirmasi anatomi. Center memperbarui sumbu, acuan 90°, dan bidang potong sesuai pengaturan yang mengikuti sumbu; nilai kedalaman dan landmark sendi tetap independen.

- Format default dua level pada sumbu anatomi mengikuti contoh visual: setiap diameter korteks adalah garis emas solid dengan dua marker tepi bulat dan center sewarna sumbu. Garis memanjang melewati level terluar dan menuju intersection joint line. Tiga level tetap tersedia.

- Aksi Real Cut membuat dua layer free-cut yang berasal dari piksel foto aktif dan mengikuti garis potong yang sama dengan pratinjau. Femur dan tibia dapat dipindahkan dan diputar secara independen dengan skala awal terkunci. Mode hasil potong mempertahankan posisi aslinya; mode koreksi alignment menerapkan posisi tibia yang dihitung. Area di antara potongan tidak ikut pada fragmen, dan foto asli tetap tersedia saat kembali ke planner atau melalui Undo.

- Hasil arsiran tampil di panel Hasil/Simulasi sebagai kartu Femur dan Tibia dengan bentuk bidang yang dipotong, warna, dan ketebalan M/LAT. Visibilitas arsiran dan garis potong independen. Penutupan planner dan Real Cut mempertahankan snapshot PNG transparan serta garis sumbu, sendi, acuan 90° dan potong sebagai objek Measurement pada koordinat rencana awal. Layer dan Measurement dapat disembunyikan terpisah melalui ikon mata; ketika planner dibuka kembali, overlay hidup digunakan untuk menghindari penggambaran ganda.

### Wizard utama TKA

Live Landmark dan workflow pengukuran TKA menggunakan Coronal Alignment.
Panduan memperlihatkan titik yang aktif pada ilustrasi anatomi kanan/kiri,
termasuk pasangan korteks medial/lateral dan titik tengah shaft. Posisi
ilustrasi merupakan panduan visual; landmark pengukuran tetap berada pada
koordinat foto X-ray pengguna. Wizard lama TKA disembunyikan dari workflow
dan overlay, dengan data pengukuran lama tetap tersimpan. AP Knee memberikan
VCA perkiraan; HKA dan mechanical angles tersedia dari landmark Long Leg.

### Layer hasil arsiran

Klik kartu Femur atau Tibia pada hasil arsiran untuk menyimpan layer yang
bersangkutan. Tombol simpan F + T membuat dua layer terpisah dalam satu
tindakan. Snapshot otomatis saat menutup planner dan saat Real Cut juga
dipisah per tulang. Di workspace utama, panel **Layer tulang & arsiran**
menampilkan fragmen Real Cut serta arsiran hijau femur dan oranye tibia
dengan pemilihan dan visibilitas independen. Memilih fragmen menyorot
kelompok tulang yang bersangkutan. Snapshot otomatis gabungan lama dapat
dipulihkan menjadi masing-masing layer ketika fragmen dipilih.

### Penyimpanan layer arsiran

Tombol **Simpan & tampilkan layer F + T** membuat dua objek layer nyata
sekaligus, menutup planner, dan memilih salah satu objek di kanvas.
Klik kartu tulang untuk menyimpan satu layer. Setiap objek membawa resep
raster ringkas (geometri bidang, warna, opasitas, dan batas asli).
Story lokal memulihkan gambar arsiran dari resep ini meski data URL PNG
tidak disimpan di localStorage. Posisi, rotasi, grup, dan visibilitas
tetap berasal dari metadata layer yang disimpan. Layer lama yang masih
memiliki kunci geometri dapat direkonstruksi. Foto X-ray lokal yang
mempunyai layer arsiran tersimpan dipulihkan dari IndexedDB dengan nama
foto yang cocok; project JSON juga tetap menyertakan PNG portabel.

### Geser, adjust, dan rotasi grup

Pilih layer pada panel **Layer tulang & arsiran**, lalu drag langsung dari
baris layer ke posisi yang diinginkan di kanvas, termasuk ruang di luar
foto. Layer terpilih memiliki handle geser empat arah dengan target sentuh
yang lebih besar; handle scale dan rotate tetap tersedia mengikuti kunci
masing-masing. Layer yang dikelompokkan dapat diputar bersama garis reseksi
di sekitar pusat rotasi grup. Klik dua kali layer pada kanvas atau pada
daftar untuk edit individual tanpa melepaskan keanggotaan grup. Klik sekali
baris layer untuk kembali ke pengaturan grup.

Pembaruan transformasi per frame tidak lagi memicu rekonsiliasi seleksi
jika ID layer tetap sama. Pembaruan geometri grup yang menghasilkan nilai
identik juga diabaikan, untuk mencegah siklus update React saat drag lama.

### Audit UI dan alur

Nama tombol utama adalah **Coronal Alignment**. Navigasi titik menampilkan
nama landmark aktif, jumlah titik, serta tombol sebelumnya/berikutnya.
Pengguna dapat langsung berpindah dari titik lengkap ke Hasil dan dari
Hasil ke Simulasi. Pada layar kecil, panel dapat diperbesar untuk mengatur
potongan, kemudian diperkecil agar kanvas lebih luas.

Perubahan display Femur/Tibia menjaga fokus dalam kelompok landmark
yang terlihat. Perpindahan AP/Long Leg menyimpan draf aktif terlebih dahulu.
Story dengan nama foto berbeda tidak menggunakan ulang landmark tersimpan
hanya karena dimensinya sama. Kontrol visibilitas arsiran dan garis potong
dibatasi pada sisi dan jenis foto aktif; setiap tulang dapat disembunyikan
secara independen. Daftar layer menampilkan jumlah layer terlihat dan status
grup, individual, serta snapshot AP/Long Leg saat ada beberapa hasil.
