# Laneflow

Alat berbasis web untuk **memetakan alur bisnis per aktor (swimlane)** dan mengubahnya menjadi **dokumen Markdown siap pakai untuk AI coding agent**. Dibuat untuk freelancer dan tech lead yang menangani proyek backend, mobile, web, sampai infrastruktur, di mana setiap proyek punya alur bisnis berbeda.

Satu lane = satu aktor/role (customer, seller, admin, sistem, layanan eksternal). Setiap langkah punya deskripsi, aturan bisnis, error handling, referensi teknis, dan SLA. Hasil akhirnya adalah folder `ai/` yang bisa langsung dibaca Claude Code, Cursor, atau Codex sebagai sumber kebenaran sebelum menulis kode.

> Status: awal (early). Berjalan sepenuhnya di browser, tanpa backend dan tanpa akun.

## Fitur

- **Editor flow ala n8n** dengan swimlane per aktor. Node bertipe Start, Aksi, Decision (cabang Ya/Tidak), Sistem, Data, Eksternal, dan End. Seret node ke lane lain untuk memindahkan tanggung jawab. Lane hanya menampilkan aktor yang dipakai flow itu.
- **Rapikan** otomatis (tata letak tanpa tabrakan), **Undo / Redo** (Ctrl+Z, Ctrl+Shift+Z).
- **Template flow** siap pakai, lengkap dengan role, tabel database, Redis, Kafka, dan dashboard:
  - Umum: login & refresh token, approval, CI/CD
  - Pembayaran: Midtrans (Snap), Xendit (Payment Sessions), DOKU Checkout
  - Fintech / kripto: onboarding & KYC, top-up VA, transfer P2P, penarikan, rekonsiliasi, deposit & penarikan kripto
  - Microservice: order saga dengan outbox dan idempotent consumer
  - LMS: enroll, belajar & progres, quiz, publish kursus, sertifikat, refund
  - eCommerce: alur end-to-end semua role, checkout, fulfillment, retur, settlement, integrasi pengiriman JNE / J&T
- **Arsitektur data:** skema database (diagram ER otomatis), pola key Redis, topic Kafka, dan dashboard per role (termasuk tempat melihat transaksi).
- **Pilihan stack** dengan perintah scaffold `@latest` dan saran struktur folder (Next.js, React, Nuxt, SvelteKit, Angular, Flutter, Expo, NestJS, Go, Laravel, FastAPI, Hono, Spring Boot, PostgreSQL, MySQL, MongoDB, Docker, Terraform, Kubernetes, dan lainnya).
- **Analisis otomatis**: flow tanpa Start/End, langkah buntu, decision tanpa cabang, role tanpa hak akses, dan saran stack.
- **Simpan & buka project** sebagai YAML atau JSON. Data juga tersimpan otomatis di browser.

## Hasil export

Tombol **Export** menghasilkan zip berisi folder `ai/`:

```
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
└─ 09-dashboards.md
```

Zip juga menyertakan `laneflow.project.yaml` supaya project bisa dibuka lagi.

## Menjalankan

Butuh Node.js (versi terbaru yang didukung Vite).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + build produksi
```

Teknologi: React, Vite, TypeScript, [React Flow](https://reactflow.dev) (`@xyflow/react`), zustand, JSZip, yaml.

## Privasi

Semua data project disimpan di browser (localStorage) dan tidak dikirim ke server mana pun. Berkas hanya keluar dari browser saat kamu mengunduhnya.

## Catatan penting soal template integrasi

Detail integrasi pihak ketiga (Midtrans, Xendit, DOKU, Biteship, J&T) disusun dari dokumentasi publik saat template ditulis, dan sebagian berupa parafrase. **Perlakukan sebagai titik awal, bukan pengganti dokumentasi resmi.** Hal yang belum bisa diverifikasi ditandai "PERHATIAN" / "belum terverifikasi" di kolom Referensi tiap flow. Beberapa contoh:

- Rumus `signature_key` Midtrans dan jadwal retry berasal dari ringkasan dokumentasi.
- Xendit menandai Invoice API sebagai legacy; template memakai Payment Sessions. Base URL dan payload webhook belum terverifikasi penuh.
- Base URL dan endpoint tracking/tarif/cancel J&T langsung hanya terlihat setelah login dashboard mereka. Dokumentasi API resmi publik JNE tidak ditemukan.
- Biteship tidak mendokumentasikan tanda tangan HMAC untuk webhook.

Template kripto, LMS, dan microservice berbasis praktik umum, bukan spesifikasi vendor tertentu. Sesuaikan dengan regulasi dan kebutuhan proyekmu.

## Kontribusi

Issue dan pull request disambut setelah lisensi ditetapkan. Pedoman kontribusi menyusul.

## Lisensi

Belum ditentukan. Sampai berkas `LICENSE` ditambahkan, semua hak dilindungi oleh pemegang hak cipta dan kode ini belum boleh dipakai ulang atau didistribusikan.
