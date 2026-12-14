# Normmed Standard Cementless Stem 3D — NMHSS0–10

Untuk Zakzav Templating (edukasi / prototipe visual, bukan CAD resmi atau model klinis tervalidasi).

- 11 GLB satuan meter sesuai glTF; koordinat lokal +X medial, +Y proximal, +Z depth. Origin estimasi pusat head +0 dari marker sizer AP.
- Kurva vektor AP dan lateral dari 11 PDF pengguna; panjang bahu-ke-ujung distal disetel pada panjang tertulis. Lebar pada tiga level AP dan lateral disetel pada nilai tertulis, lokasi level diestimasi dari gambar. Lateral proximal diinterpolasi dari landmark gambar. Penampang elips diasumsikan; bentuk 3D tidak unik walaupun kedua proyeksi diketahui.
- Metadata `manifest.json`: panjang body, angle 135°, opsi head 28/32/36, tabel offset horizontal dari drawing untuk −3/+0/+4/+8/+12, dimensi tiga level. Panjang body bukan tinggi keseluruhan mesh.
- Material titanium visual seragam; coating, taper aktual, cross-section, toleransi, neck/head fit belum direkonstruksi secara presisi. Tidak untuk produksi, sterilisasi, atau keputusan klinis.
- Di Three.js: GLTFLoader memuat `stem-NMHSS6.glb`, gunakan meter atau konversi sekali (×1000 ke mm), jangan rescale tiap size. Pada renderer Zakzav yang sebelumnya, GLB sudah dikonversi ke mm. R/L harus dikonfirmasi dari marker radiograf.
- Head neutral nominal mengikuti origin; neck length +/− adalah perpindahan visual sepanjang axis 45°, tidak menjamin reproduksi offset katalog karena pembulatan, geometri neck dan taper belum tervalidasi.
- Seluruh mesh berhasil dibaca ulang dan watertight; verifikasi panjang body dan lebar ring dilakukan secara numerik.

## Lokasi di proyek Zakzav

- Buka `/tha-planner` untuk simulator THA. Halaman ini membuka demo di `public/tha-demo/`.
- Rencana Hip di `/simple` memakai renderer V5 yang sama untuk membuat layer Stem dan Head.
- Model Stem dan Head berada di `public/models/zakzav-femoral/` bersama manifest dan profil ukuran. Model Cup dan Liner berada di `public/models/zakzav-cup/`.
- Hasil verifikasi numerik paket sumber tersedia di `validation.json` pada folder dokumentasi ini.

## Workspace update
Mode 2D/3D/Hybrid tersedia langsung di atas canvas, dengan status sisi aktif. Panel femoral menampilkan panjang body dan offset horizontal nominal sesuai tabel PDF untuk neck length yang dipilih. Align head center mempertahankan pilihan neck length dan menyelaraskan pusat head pada proyeksi 2D (bukan uji fit atau reduksi 3D). Renderer berbasis Canvas memakai mesh GLB, bukan Three.js. Kontrol mode berlaku pada sisi aktif.

## V5 realistic surfaces
# Normmed NMHSS realistic visual revision
11 GLB sizes 0–10; replace same-name files in public/models/zakzav-femoral. Units meters; original origin and global extents preserved. Surface design inspired by published Normmed product photography: Ti plasma + HA body, smooth neck, proximal transverse and distal longitudinal grooves. Groove depth ≤0.30 mm is a visual assumption; coating color/grain and boundary, actual taper and cross sections are not official CAD. Do not use for manufacturing or clinical decisions. Model has two PBR materials and float COLOR_0 vertex colors. Zakzav V5 demo renderer now reads COLOR_0; the standalone GLB also works with glTF-compatible viewers. Workspace Hip dan simulator memakai renderer V5 dengan dukungan COLOR_0.

Source: user NMHSS 0–10 sizer PDFs and previous GLB reconstruction. Visual reference: https://www.normmed.com.tr/technologies.html and https://www.medicalexpo.com/ja/prod/normmed-medical-devices/product-118799-1085589.html .
