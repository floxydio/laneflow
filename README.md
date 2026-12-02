<p align="center">
  <img src="docs/assets/banner.svg" alt="Laneflow: petakan alur bisnis per aktor, ekspor spesifikasi untuk AI agent, turunkan SQL, ORM, dan OpenAPI, susun BRD dan estimasi untuk klien" width="100%">
</p>

<p align="center">
  <b>Alat web dan desktop untuk memetakan alur bisnis per aktor (swimlane)</b><br>
  lalu mengubahnya menjadi <b>spesifikasi untuk AI coding agent</b> dan <b>dokumen untuk klien</b>.
</p>

<p align="center">
  🧭 Flow &nbsp;·&nbsp; 🗄️ Arsitektur &nbsp;·&nbsp; 🧰 Stack &nbsp;·&nbsp; 📦 Export &nbsp;&nbsp;|&nbsp;&nbsp; berjalan 100% di browser atau aplikasi desktop, tanpa backend dan tanpa akun
</p>

<p align="center">
  <a href="#-fitur">Fitur</a> ·
  <a href="#-tampilan">Tampilan</a> ·
  <a href="#-cara-kerja">Cara kerja</a> ·
  <a href="#-mulai-cepat">Mulai cepat</a> ·
  <a href="#-versi-desktop">Desktop</a> ·
  <a href="#-membawa-project-yang-sudah-ada">Impor project</a> ·
  <a href="#-pembaruan">Pembaruan</a>
</p>

---

Dibuat untuk **freelancer dan tech lead** yang menangani backend, mobile, web, sampai infrastruktur, di mana setiap project punya alur bisnis berbeda. Satu lane adalah satu aktor atau role (customer, seller, admin, sistem, layanan eksternal). Setiap langkah punya deskripsi, aturan bisnis, penanganan kesalahan, referensi teknis, dan SLA. Hasil akhirnya adalah folder `ai/` yang bisa langsung dibaca Claude Code, Cursor, atau Codex sebagai sumber kebenaran sebelum menulis kode.

> 🚧 **Status: awal (early).** Data tersimpan di browser kamu (atau di folder data aplikasi pada versi desktop). Cadangkan project penting lewat menu File (YAML / JSON).

**Sekilas:** 27 template flow · 3 pilihan web · 3 mobile · 5 backend · 15 kapabilitas tambahan · 4 jenis keluaran (AI, kode turunan, BRD, berkas project) · aplikasi desktop untuk Windows dan macOS

## ✨ Fitur

- 🧱 **Editor flow ala n8n** dengan swimlane per aktor. Node bertipe Start, Aksi, Decision (cabang Ya/Tidak), Sistem, Data, Eksternal, dan End. Seret node ke lane lain untuk memindahkan tanggung jawab: lane tujuan menyala dan menyebut aktornya sebelum kamu melepas. Posisi menempel ke grid 20px. Lane hanya menampilkan aktor yang dipakai flow itu.
- 📋 **Duplikat dan salin-tempel step:** Ctrl+D menduplikat, Ctrl+C / Ctrl+V menyalin dan menempel. Pilih beberapa step dengan Ctrl+klik atau Shift+seret; koneksi di antara step yang dipilih ikut tersalin. Hasil tempel mendarat di kanan kelompok asal dan bisa lintas flow atau project.
- 🪄 **Rapikan** otomatis (tata letak tanpa tabrakan), **Undo / Redo** (Ctrl+Z, Ctrl+Shift+Z), dan tombol **?** bantuan di tiap halaman.
- 🧩 **Template flow** siap pakai, lengkap dengan role, tabel database, Redis, Kafka, dan dashboard:
  - Umum: login & refresh token, approval, CI/CD
  - Pembayaran: Midtrans (Snap), Xendit (Payment Sessions), DOKU Checkout
  - Fintech / kripto: onboarding & KYC, top-up VA, transfer P2P, penarikan, rekonsiliasi, deposit & penarikan kripto
  - Microservice: order saga dengan outbox dan idempotent consumer
  - LMS: enroll, belajar & progres, quiz, publish kursus, sertifikat, refund
  - eCommerce: alur end-to-end semua role, checkout, fulfillment, retur, settlement, integrasi pengiriman JNE / J&T
- 🗄️ **Arsitektur data:** skema database (diagram ER otomatis), pola key Redis, topic Kafka, dan dashboard per role (termasuk tempat melihat transaksi).
- 🧰 **Pilihan stack** bertingkat, dengan perintah scaffold `@latest` dan struktur folder yang menyesuaikan pilihan:
  - Web: Next.js (App Router; Zustand atau Redux Toolkit, React Query ya/tidak), Nuxt.js (Pinia), Angular
  - Mobile: Flutter (MVVM atau Repository Pattern; Bloc / Provider / Riverpod; go_router / auto_route), React Native (Expo), Jetpack Compose (Kotlin)
  - Backend: NestJS (Fastify / Express; Prisma / TypeORM), Express TypeScript (Prisma / TypeORM), Golang (Fiber / Echo + GORM), Laravel, Django
  - CSS web: Tailwind, Material UI, shadcn/ui, Ant Design, Bootstrap, Vuetify (khusus Nuxt)
  - Database (PostgreSQL, MySQL, MongoDB) dan infra (Docker, Terraform AWS, Kubernetes, VPS)
- 💾 **Template pribadi:** simpan flow (opsional beserta role, arsitektur, dan saran stack) sebagai template, pakai ulang di project lain, ekspor dan impor sebagai YAML.
- ⚙️ **Kode turunan** dari skema dan flow (folder `generated/`): migrasi SQL (PostgreSQL / MySQL), schema ORM sesuai backend (Prisma, TypeORM, GORM, Django, Laravel), dan kerangka OpenAPI 3.1 dari "Referensi teknis" tiap step. Ini kerangka awal: tinjau sebelum dipakai.
- 🔐 **Matriks izin** role × endpoint (turunan otomatis) di `ai/10-permission-matrix.md`.
- 🖼️ **Daftar layar (UI)** turunan dari flow di `ai/11-screens.md`: layar per role, field, validasi, state (loading, kosong, error, hasil akhir), dan peta navigasi. Dihitung ulang dari flow setiap ekspor, jadi tidak bisa menyimpang dari flow.
- 📄 **Dokumen klien:** BRD berbahasa Indonesia (.docx) dengan kode kebutuhan FR, diagram per flow, estimasi effort, risiko, dan tanda tangan. Estimasi bersifat heuristik dan bisa dikalibrasi dengan faktor produktivitas.
- 🔎 **Analisis otomatis:** flow tanpa Start/End, langkah buntu, decision tanpa cabang, role tanpa hak akses, flow yang dikerjakan manusia tetapi tanpa endpoint (tidak akan masuk matriks izin dan OpenAPI), layar tanpa error handling, dan saran stack. Temuan serupa diringkas satu baris per flow.
- 📂 **Simpan & buka project** sebagai YAML atau JSON. Data juga tersimpan otomatis di browser.
- 💻 **Aplikasi desktop** (Electron) untuk Windows dan macOS: offline, dengan ikon dan jendela sendiri. Lihat [Versi desktop](#-versi-desktop).

## 📸 Tampilan

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshot-home.png" alt="Halaman Home Laneflow"><br><sub><b>Home</b>: project kamu, cara mulai, dan diagram contoh yang bisa di-hover</sub></td>
    <td width="50%"><img src="docs/assets/screenshot-flow.png" alt="Editor flow dengan swimlane per aktor"><br><sub><b>Flow</b>: swimlane per aktor, satu lane satu role</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshot-detail.png" alt="Panel detail langkah"><br><sub><b>Detail langkah</b>: aturan bisnis, error handling, referensi teknis, SLA</sub></td>
    <td width="50%"><img src="docs/assets/screenshot-export.png" alt="Halaman export"><br><sub><b>Export</b>: pratinjau semua file sebelum diunduh, termasuk OpenAPI hasil turunan</sub></td>
  </tr>
</table>

## 🔄 Cara kerja

```mermaid
flowchart LR
  A["🧭 Flow<br/>aktor, langkah, aturan"] --> B["🗄️ Arsitektur<br/>DB, Redis, Kafka, dashboard"]
  B --> C["🧰 Stack<br/>framework dan folder"]
  C --> D{"📦 Export"}
  D --> E["ai/<br/>untuk AI agent"]
  D --> F["generated/<br/>SQL, ORM, OpenAPI"]
  D --> G["BRD .docx<br/>plus estimasi"]
  D --> H["YAML / JSON<br/>project"]
```

Tiap halaman punya alamat sendiri (`#/flow`, `#/arsitektur`, `#/stack`, `#/export`) sehingga bisa di-bookmark.

## 🚀 Mulai cepat

Butuh Node.js (versi terbaru yang didukung Vite).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + build produksi
```

1. Buka **Home**, klik **Project baru**, beri nama.
2. Di **Flow**, pilih **Dari template…** atau mulai dari nol dengan tombol **+**.
3. Isi detail langkah, lalu cek temuan di **Export** > "Ringkasan & saran".
4. Unduh folder `ai/`, kode turunan, atau BRD.

Teknologi: React, Vite, TypeScript, [React Flow](https://reactflow.dev) (`@xyflow/react`), zustand, JSZip, yaml, docx, [Electron](https://www.electronjs.org) dan electron-builder untuk versi desktop.

## 💻 Versi desktop

Aplikasi yang sama dibungkus Electron: berjalan offline, punya jendela dan ikon sendiri. Publisher: **floxy**.

| Platform | Hasil | Cara membuat |
|---|---|---|
| Windows | installer (`.exe`, NSIS) dan versi portable | `npm run desktop:dist` di Windows, hasilnya di folder `release/` |
| macOS | DMG untuk Apple Silicon dan Intel | GitHub Actions (di bawah), atau `npm run desktop:mac` di Mac |

Untuk mencoba tanpa membuat installer: `npm run desktop` (build web lalu buka jendela desktop).

**GitHub Actions.** Workflow [`.github/workflows/desktop.yml`](.github/workflows/desktop.yml) membuat DMG dan installer Windows. Jalankan dari tab *Actions > Desktop build > Run workflow*, atau push tag versi supaya hasilnya otomatis dilampirkan ke GitHub Release:

```bash
git tag v0.1.0
git push origin v0.1.0
```

macOS (DMG) hanya bisa dibuat di Mac atau lewat GitHub Actions, tidak dari Windows.

**Perlu diketahui**
- **Data terpisah dari browser.** Versi desktop menyimpan project di folder data aplikasi. Untuk memindahkan project dari browser, pakai **Simpan .yaml** lalu buka berkasnya di aplikasi desktop.
- **Belum ditandatangani.** Windows SmartScreen bisa menampilkan peringatan "publisher tidak dikenal" saat pertama dijalankan. Di macOS aplikasi hanya ditandatangani ad-hoc (belum ada Apple Developer ID), jadi Gatekeeper menolaknya saat pertama dibuka: klik kanan > Buka, atau jalankan `xattr -cr /Applications/Laneflow.app`.
- **Build macOS belum pernah dijalankan.** Konfigurasinya sudah ditulis, tetapi belum teruji karena tidak ada Mac saat pengembangan. Jalankan workflow sekali untuk memastikan; bila gagal, log-nya menunjukkan bagian yang perlu diperbaiki.
- **Logo dan ikon.** Sumbernya `docs/assets/icon.svg` (ikon) dan `docs/assets/logo.svg` (dengan nama). `build/icon.png` (512px) dan `build/icon.ico` (multi-ukuran) dipakai installer, dan `public/icon.svg` dipakai di web. Bila logo diganti, ekspor ulang ketiganya.

## 🗂️ Struktur repo

```
src/                   aplikasi: editor flow, exporter, generator kode, lint, turunan layar
electron/              proses utama aplikasi desktop
build/                 ikon installer (icon.png, icon.ico)
public/                ikon untuk web (icon.svg)
docs/                  FORMAT.md dan aset README
examples/              contoh project (.yaml)
.github/workflows/     build desktop (Windows dan macOS)
```

## 📥 Membawa project yang sudah ada

Project bisa diimpor dari YAML / JSON (File… > Buka file). Format ringkas yang ramah tulis tangan dan AI, daftar ID yang valid, dan prompt siap pakai ada di [docs/FORMAT.md](docs/FORMAT.md). Contoh: [examples/toko-kecil.laneflow.yaml](examples/toko-kecil.laneflow.yaml).

## 📦 Hasil export

Tombol **Export** menghasilkan zip berikut. Ekstrak ke root repo project tujuan:

```
AGENTS.md                     # penunjuk ke ai/AGENTS.md (dimuat otomatis dari root oleh Codex dan sejenisnya)
CLAUDE.md                     # mengimpor ai/AGENTS.md (dimuat otomatis oleh Claude Code)
laneflow.project.yaml         # supaya project bisa dibuka lagi di Laneflow

ai/
├─ AGENTS.md                  # aturan kerja untuk AI agent
├─ CLAUDE.md
├─ 00-overview.md
├─ 01-actors.md               # role, job desc, hak akses, matriks aktor x flow
├─ flows/NN-<nama-flow>.md    # diagram Mermaid per lane + detail tiap langkah
├─ 02-tech-stack.md
├─ 03-folder-structure.md
├─ 04-starter-prompt.md
├─ 05-suggestions.md          # temuan analisis
├─ 06-implementation-plan.md  # checklist kerja per flow
├─ 07-database.md             # skema + diagram ER
├─ 08-redis-kafka.md
├─ 09-dashboards.md
├─ 10-permission-matrix.md    # role x endpoint
└─ 11-screens.md              # layar, field, state, dan peta navigasi (draf turunan flow)

generated/                    # kerangka kode turunan, tinjau sebelum dipakai
├─ README.md
├─ db/001_init.sql            # migrasi awal
├─ orm/...                    # Prisma / TypeORM / GORM / Django / Laravel, sesuai backend
└─ openapi.yaml
```

Bila repo tujuan sudah punya `AGENTS.md` atau `CLAUDE.md` di root, jangan timpa: gabungkan secara manual, cukup tambahkan rujukan ke `ai/AGENTS.md`.

## 🔒 Privasi

Semua data project disimpan di browser (localStorage) dan tidak dikirim ke server mana pun. Berkas hanya keluar dari browser saat kamu mengunduhnya. Versi desktop memperlakukan data dengan cara yang sama: disimpan lokal di folder data aplikasi, tanpa koneksi ke server.

## 📝 Pembaruan

Riwayat perubahan, terbaru di atas.

### 2 Desember 2026 — aplikasi desktop, logo baru, editor lebih lentur, dan perbaikan export
- **Aplikasi desktop** dengan Electron: installer Windows (NSIS) dan versi portable. Publisher diset ke **floxy**. Lihat bagian [Versi desktop](#-versi-desktop).
- **Build macOS (DMG)** untuk Apple Silicon dan Intel lewat GitHub Actions (`.github/workflows/desktop.yml`), dengan penandatanganan ad-hoc. Belum pernah dijalankan; workflow-nya perlu dicoba sekali.
- **Logo dan ikon baru:** tiga node tersambung satu jalur yang berpindah antar lane, di atas dua pita lane. Dipakai di header, favicon, banner README, serta jendela dan installer desktop.
- **Editor flow lebih lentur:**
  - Saat node diseret ke lane aktor lain, lane tujuan menyala dan menyebut aktornya sebelum dilepas.
  - Posisi node menempel ke grid 20px.
  - Ctrl+D, Ctrl+C, dan Ctrl+V untuk step, termasuk multi-pilih (Ctrl+klik atau Shift+seret) beserta koneksi di antaranya; bisa lintas flow dan project.
  - Menyeret beberapa node sekaligus kini ikut ter-snap ke lane masing-masing; sebelumnya hanya node yang dipegang.
- **Export:** `AGENTS.md` dan `CLAUDE.md` ikut dibuat di root zip supaya agent memuatnya otomatis. Tautan di `00-overview.md` kini selalu cocok dengan nama file flow, termasuk bila dua flow bernama sama.
- **Saran lebih tajam:** temuan "belum punya deskripsi" dan "belum punya referensi teknis" diringkas satu baris per flow (dulu satu baris per step). Peringatan baru untuk flow yang punya aksi manusia tetapi tanpa endpoint di Referensi teknis, karena flow itu tidak akan masuk matriks izin dan OpenAPI.
- **Pengujian:** export diperiksa pada 5 project contoh (semua tautan antar-file utuh, semua diagram Mermaid lolos parser Mermaid). Interaksi editor diuji di Electron dengan mouse dan keyboard sungguhan. Peringatan `ResizeObserver loop` di konsol sudah ada sebelum perubahan ini dan berasal dari React Flow.

### 22 November 2026 — daftar layar (UI) dari flow
- **`ai/11-screens.md`**: layar diturunkan otomatis dari flow. Deretan langkah Start / Aksi / Decision milik satu aktor manusia yang tersambung menjadi satu layar; langkah Sistem, Data, dan Eksternal menjadi "Memanggil". Tiap layar memuat route, role, field (dari Input), validasi (dari Aturan bisnis), tampilan (dari Output), state error (dari Error handling, termasuk dari layanan yang dipanggil), hasil akhir, dan navigasi. Ada juga peta navigasi Mermaid antar layar.
- **Tidak disimpan di data project**, tetapi dihitung ulang dari flow setiap ekspor, sehingga layar tidak bisa menyimpang dari flow. Nama dan route diambil dari Referensi teknis yang menyebut screen / page / halaman; bila tidak ada, route ditandai "(usulan)".
- **Dua saran baru** di panel Saran: layar tanpa Input maupun Output, dan layar yang memanggil layanan tetapi belum punya error handling.
- Dicoba pada project contoh dan 27 template tanpa error. Hasilnya draf: tinjau nama, route, dan pengelompokan sebelum didesain atau dikodekan. Belum ada editor layar dan sinkronisasi Figma.
- `AGENTS.md` memuat `11-screens.md` di daftar "Urutan baca".

### 21 November 2026 — halaman Home dan bantuan
- **Halaman Home** sebagai halaman awal: daftar project dan cara mulai di kiri, diagram swimlane contoh di kanan (arahkan kursor ke sebuah langkah untuk melihat deskripsi, aturan bisnis, kasus gagal, dan referensi teknisnya), contoh isi folder export, urutan kerja dengan alamat tiap fitur, indeks template, dan pintasan keyboard. Tata letaknya sengaja dibuat seperti ruang kerja, bukan halaman pemasaran. Di Home tidak ada header editor (menu project, tab, Export); yang ada hanya logo dan tautan, karena semua aksinya sudah tersedia di daftar "Mulai". Header muncul kembali di halaman Flow, Arsitektur, Stack, dan Export.
- **Alamat per fitur** (hash, jalan di hosting statis): `#/` Home, `#/flow`, `#/arsitektur`, `#/stack`, `#/export`. Bisa di-bookmark dan dibuka langsung; tombol Back / Forward browser ikut bekerja.
- **Tombol ? bantuan** di tiap halaman: tujuan, cara pakai, tips, dan legenda jenis langkah di halaman Flow.
- **README** diperbarui: banner animasi (SVG yang disimpan di repo), tangkapan layar, diagram alur, dan tautan cepat.
- **Nama project** dapat ditentukan saat membuat project dan diubah kapan saja (header atau daftar di Home), lewat dialog, bukan lagi "Project Baru" yang tidak bisa diganti.

### 21 November 2026 — pembaruan lanjutan
- **Kode turunan** dari skema dan flow (`generated/`): migrasi SQL PostgreSQL / MySQL, schema ORM (Prisma, TypeORM, GORM, Django, Laravel), dan OpenAPI 3.1. Divalidasi pada 5 skema contoh: SQL dijalankan di PostgreSQL (PGlite), Prisma 7 `validate`, TypeORM dikompilasi `tsc`, GORM `gofmt` + `go vet`, OpenAPI `swagger-parser`. MySQL, Django, dan Laravel dihasilkan tetapi belum dieksekusi.
- **Matriks izin** role × endpoint di `ai/10-permission-matrix.md`.
- **Dokumen klien:** BRD berbahasa Indonesia (.docx) dengan kode FR, diagram per flow, estimasi effort heuristik, risiko, dan tanda tangan.
- **Template pribadi:** simpan flow sebagai template (opsional dengan role, arsitektur, dan saran stack), ekspor dan impor YAML.
- **Impor lebih toleran dan ketat:** format ringkas yang ramah tulis tangan dan AI (posisi, warna, dan handle diisi otomatis), kesalahan dilaporkan dengan lokasinya. Lihat [docs/FORMAT.md](docs/FORMAT.md).
- **Katalog stack dirombak:** Web (Next.js dengan Zustand / Redux Toolkit dan React Query ya/tidak, Nuxt.js dengan Pinia, Angular), Mobile (Flutter dengan MVVM atau Repository Pattern, state Bloc / Provider / Riverpod, router go_router / auto_route; React Native Expo; Jetpack Compose), Backend (NestJS dengan Fastify / Express, Express, Golang dengan Fiber / Echo, Laravel, Django; ORM Prisma / TypeORM / GORM), serta pilihan CSS (Tailwind, MUI, shadcn/ui, Ant Design, Bootstrap, Vuetify khusus Nuxt).
- Daftar "Urutan baca" di `AGENTS.md` dilengkapi dengan file 06 sampai 10 dan folder `generated/`.
- Catatan: format Prisma mengikuti Prisma 7. Prisma 8 memakai alur berbeda dan belum divalidasi.

### 21 November 2026 — rilis awal
- Editor flow ala n8n dengan swimlane per aktor, tata letak otomatis (Rapikan), Undo / Redo, dan panel detail langkah.
- Template: login, approval, CI/CD, pembayaran (Midtrans, Xendit, DOKU), fintech dan kripto, microservice saga, LMS, eCommerce (alur end-to-end semua role, checkout, fulfillment, retur, settlement, integrasi pengiriman JNE / J&T lewat Biteship atau langsung).
- Arsitektur data: skema database dengan diagram ER, Redis, Kafka, dan dashboard per role.
- Export folder `ai/` untuk AI agent; simpan dan buka project sebagai YAML / JSON.

## 🤝 Kontribusi

Issue dan pull request disambut setelah lisensi ditetapkan. Pedoman kontribusi menyusul.

## 📄 Lisensi

Belum ditentukan. Sampai berkas `LICENSE` ditambahkan, semua hak dilindungi oleh pemegang hak cipta dan kode ini belum boleh dipakai ulang atau didistribusikan.
