# Zakzav – Bilateral Cup V2

Update dari React Cup V1: dua layer cup independen, pilihan R / Both / L, tab sisi aktif, drag dan klik lokasi pusat cup, copy pengaturan tanpa mengubah posisi sisi tujuan. Demo membuka sisi kiri dengan preset Ø50 mm, HA, liner 20°, inklinasi 63°, anteversi 15°, rotasi lip 141°, dan opasitas 100%. Ini nilai demo saja, bukan rekomendasi klinis. Posisi awal pada pelvis demo: R (243,350), L (557,350) untuk 800×600; pada upload baru posisi diestimasi dari proporsi gambar, bukan deteksi anatomi. Periksa marker asli sebelum mengonfirmasi R/L; gambar tidak dibalik otomatis. Untuk radiograf dengan orientasi lain, normalisasi secara eksternal terlebih dahulu. R/L di PNG ekspor hanya ditambahkan setelah konfirmasi pengguna (atau demo).

Konvensi AP: kanan pasien di kiri layar. Lip rotation 0° adalah arah medial pada rim lokal, bukan posisi jam 12. Rumus fase kiri = 180° - lipRotation, kanan = lipRotation. Dengan konfigurasi sama, proyeksi arah lip dicerminkan. Sudut tetap simulatif. Setiap sisi memiliki `CupConfig` terpisah; file aset liner mengikuti diameter shell. Mode Both menunjukkan dua cup. Pilih sisi melalui tab atau klik layer. Salin setting ke sisi lain mempertahankan posisi tujuan; reset hanya sisi aktif. Export JSON menyimpan kedua konfigurasi; PNG menyimpan layer yang terlihat.

Verifikasi update: strict TypeScript projection.ts, transpile TSX, 60 kombinasi sudut mirror diuji secara numerik; preview PNG dirender dari mesh GLB asli dengan Canvas (bukan screenshot React). Folder penggunaan di proyek utama dijelaskan di bagian Jalankan di proyek Zakzav. Untuk integrasi manual, mount dua CupLayer dengan config masing-masing dan satu CupInspector dengan lockSide.

---

Referensi dokumentasi V1 di bawah ini: bagian yang menyebut satu cup/default lama sudah digantikan oleh V2.

# Zakzav – React Cup Layer (MVP)

Paket untuk proyek Next.js App Router yang sudah ada. Tidak perlu Three.js / R3F untuk versi ini: renderer Canvas2D memproyeksikan segitiga mesh GLB 3D dengan depth buffer dan kamera ortografis. Bukan sekadar gambar/icon. Rendering material/coating disederhanakan (warna dan noise, bukan tekstur PBR asli). Tidak memerlukan koneksi internet saat aplikasi dan aset sudah disajikan lokal.

## 1. Jalankan di proyek Zakzav

Jalankan `npm run dev` dari proyek utama, lalu buka `/cup-demo`. Komponen demo berada di `src/components/zakzav-cup`, renderer yang dipakai bersama oleh demo dan Rencana Hip berada di `src/lib/cupProjection.ts`, dan aset disajikan dari `public/models/zakzav-cup`.

Atau dari halaman client yang ada:

```tsx
import CupPlanner from '@/components/zakzav-cup/CupPlanner';
export default function Page() { return <CupPlanner />; }
```

Demo memuat ilustrasi pelvis dan mendukung gambar lokal. Diameter tersedia dari 46 hingga 62 mm dengan langkah 2 mm. Ø62 mm menggunakan shell dan liner Ø60 mm yang diperbesar seragam untuk simulasi. Pilih cup pada canvas dan drag, gunakan panah keyboard untuk penyesuaian, gunakan panel untuk perubahan live. 3D berarti proyeksi material 3D di atas gambar, Hybrid menambahkan garis tepi hijau, 2D menyajikan siluet hijau. Ketiganya memakai mesh yang sama. Tidak ada mode orbit bebas terpisah. Tombol Add cup/Reset cup untuk satu objek; Hapus mengosongkan objek. JSON/PNG export ada pada demo (PNG ukuran viewport). Jangan menggunakan gambar pasien dengan identitas terbuka. File lokal tidak diunggah oleh komponen ini.

## 2. Integrasikan ke canvas yang sudah ada

```tsx
'use client';
import { useState } from 'react';
import { CupLayer, CupInspector } from '@/components/zakzav-cup/CupPlanner';
import { initialCup } from '@/components/zakzav-cup/projection';
import type { CupConfig } from '@/components/zakzav-cup/projection';

export default function ExistingCanvasExample() {
  const [cup,setCup] = useState<CupConfig>({...initialCup});
  // Contoh ukuran viewport dan transform. Ganti dengan nilai aktual canvas Anda.
  const viewport = {width:800,height:600};
  const imageRect = {x:0,y:0,ratio:1};
  const pixelsPerMm = 5; // contoh saja, ganti hasil kalibrasi aktual dalam piksel gambar sumber
  return <div style={{display:'flex', gap:12}}>
    <div style={{position:'relative',overflow:'hidden',width:800,height:600,background:'#111'}}>
      {/* X-ray dan alat ukur existing berada dalam container ini. */}
      <CupLayer config={cup} onChange={setCup} viewport={viewport}
        imageRect={imageRect} pixelsPerMm={pixelsPerMm} />
    </div>
    <CupInspector config={cup} onChange={setCup} />
  </div>;
}
```

Untuk styling panel, tempatkan kedua komponen di dalam parent className="zc-root" atau adaptasi CSS existing. CupLayer menggunakan canvas transparan (pointer-events:none) dan area drag terpisah dengan pointer capture; canvas tools di bawah tetap dapat dipakai di luar area drag. Untuk multiple implants, gunakan state array, selection ID, urutan layer/z-index dan pointer arbitration; contoh ini hanya mengelola satu cup. Jangan menerapkan skala bebas pada model bila ingin diameter nominal tetap konsisten.

### Kontrak koordinat
- `position`: piksel gambar sumber (bukan piksel layar atau persen).
- `imageRect.x/y`: posisi origin gambar pada viewport; `ratio`: piksel CSS layar per piksel sumber, termasuk zoom seragam. Sesuaikan ketika pan/zoom/resize. `viewport` adalah lebar/tinggi kontainer aktual dalam piksel CSS.
- `pixelsPerMm`: piksel gambar sumber per mm, diperoleh dari kalibrasi eksternal Zakzav. Tidak diukur otomatis. `screenPxPerMm = pixelsPerMm * imageRect.ratio`. Tidak memperhitungkan distorsi perspektif, rotasi gambar, atau transformasi non-uniform; untuk itu adaptasi renderer dan inverse transform drag.
- Aset GLB dalam meter; renderer mengalikan 1000 untuk mm. Opening axis local +Y, pivot rim center; liner berputar pada sumbu +Y sebelum orientasi induk. Inclination 0 = rim horizontal, anteversion positif membuka ke arah viewer, side membalik tanda kemiringan visual. Konvensi ini tidak tervalidasi terhadap sudut klinis. Posisi tidak dibatasi ke gambar; drag bisa keluar viewport. Demo tidak mengelola riwayat undo/redo atau persistensi database.
- Mapping: shell `cup-${coating}-${size}.glb`, liner `liner-${size}-${liner}deg.glb`. Liner mengikuti ukuran **shell** bukan hanya head nominal; gunakan file terpisah untuk setiap size.

## 3. Verifikasi
- Semua 48 GLB berhasil diparse oleh renderer khusus aset ini; matriks orientasi ortonormal untuk sampel sisi dan sudut.
- TypeScript strict check untuk projection.ts berhasil. TSX transpile berhasil, bukan full type-check React/Next.
- Chromium Canvas engine test menghasilkan perubahan piksel pada rotasi lip, tilt, pergantian liner, perpindahan koordinat, dan mode 2D. `Zakzav_Cup_Projection_Test.png` adalah screenshot tes mesin proyeksi, bukan screenshot UI React.
- Performa CPU pada perangkat nyata belum dibenchmark; jika diperlukan migrasi ke Three.js/WebGL dengan kontrak state dan koordinat yang sama.

**Bukan CAD resmi atau perangkat klinis tervalidasi.** Diameter/kedalaman nominal mengikuti PDF Normmed 46–60 mm; bentuk detail, coating, screw holes, liner, locking dan fit hanya aproksimasi. Model porous bergaya Zimmer memakai ukuran Normmed sesuai permintaan. Liner 10/15/20° tidak menyatakan kompatibilitas produk komersial, efektivitas anti-dislokasi atau indikasi klinis. Validasi geometri dan proyeksi terhadap referensi pabrikan serta proses kalibrasi diperlukan sebelum pemakaian klinis.
