# Format file project Laneflow (YAML / JSON)

Dipakai untuk **membawa project yang sudah ada** ke Laneflow, atau membuat project dengan bantuan AI, lalu diimpor lewat **File… > Buka file**.

Ada dua gaya, keduanya diimpor sama:

| Gaya | Cocok untuk | Catatan |
|---|---|---|
| **Format ringkas** (dokumen ini) | Ditulis tangan atau dibuat AI | Hanya isi yang bermakna. Posisi node, ID, warna, dan handle koneksi diisi otomatis. |
| **File hasil simpan** (File… > Simpan sebagai YAML) | Cadangan, pindah perangkat, git | Memuat semua field teknis. Jangan ditulis tangan. |

Contoh lengkap yang valid: [`examples/toko-kecil.laneflow.yaml`](../examples/toko-kecil.laneflow.yaml).

## Prinsip menulis

- **Satu flow = satu proses bisnis** (checkout, refund, onboarding), bukan satu layar.
- **Satu lane = satu aktor.** Aktor boleh manusia (role), sistem internal, atau layanan eksternal (payment gateway, kurir).
- Tiap node adalah **satu langkah** yang dilakukan satu aktor. Pindah aktor = node baru.
- ID cukup pendek dan unik (`s`, `v`, `pay`). Tidak perlu acak.
- Isi `techRef` dengan `METHOD /path` (mis. `POST /orders`) supaya endpoint, OpenAPI, dan matriks izin terbentuk otomatis.
- Jangan menulis kredensial atau data pribadi klien di file ini.

## Struktur

```yaml
laneflow: 1                  # opsional, penanda versi
name: Nama Project           # disarankan
description: Ringkasan satu kalimat
businessContext: |           # konteks bisnis: klien, masalah, istilah, batasan
  ...
actors: [...]                # WAJIB
flows: [...]                 # WAJIB
stack: {...}                 # opsional
architecture: {...}          # opsional
meta: { client, author, version, dayRate, factor }   # opsional (BRD & estimasi)
```

Kolom teks bebas (mis. `responsibilities`, `rules`, `input`) boleh berupa **teks biasa** (satu baris per butir) atau **daftar YAML**.

### actors (wajib, minimal 1)

| Field | Wajib | Keterangan |
|---|---|---|
| `id` | tidak | Dipakai node untuk merujuk. Bila kosong dibuat dari nama. |
| `name` | ya | Nama lane. |
| `kind` | tidak | `human` (default), `system`, atau `external`. |
| `jobdesc`, `responsibilities`, `can`, `cannot` | tidak | Job desc dan hak akses; dipakai matriks izin dan BRD. |
| `color` | tidak | Warna hex; otomatis bila kosong. |

Urutan aktor di daftar = urutan lane di kanvas. Lane hanya tampil untuk aktor yang dipakai flow itu.

### flows (wajib, minimal 1)

| Field | Keterangan |
|---|---|
| `name` | Nama flow (wajib dalam praktik). |
| `trigger`, `description` | Apa yang memicu flow, dan ringkasannya. |
| `references` | Tautan dokumentasi / catatan integrasi (daftar atau teks). |
| `nodes` | Daftar langkah (wajib, minimal 1). |
| `edges` | Daftar koneksi. |

**Node** (boleh ditulis datar tanpa `data:`):

| Field | Wajib | Keterangan |
|---|---|---|
| `id` | tidak | Unik di dalam flow. Bila kosong `n1`, `n2`, … |
| `kind` | ya | `start`, `action`, `decision`, `system`, `data`, `external`, `end` |
| `actor` | ya | `id` atau nama aktor. |
| `title` | ya | Judul langkah. |
| `description`, `input`, `output`, `rules`, `errors`, `techRef`, `sla` | tidak | Rincian langkah. |

Arti `kind`: `start` pemicu · `action` dikerjakan manusia · `decision` percabangan · `system` proses otomatis (API/job) · `data` baca/tulis database · `external` layanan pihak ketiga · `end` hasil akhir (sukses atau gagal).

**Edge** boleh ditulis `[dari, ke]`, `[dari, ke, label]`, atau `{ source, target, label }` (`from`/`to` juga diterima).

- Untuk `decision`, edge **pertama** keluar sebagai cabang **Ya**, edge **kedua** sebagai **Tidak**.
- Tiap flow idealnya punya satu `start`, minimal satu `end`, dan tidak ada langkah buntu. Tab Export menampilkan temuannya.

### stack (opsional)

Nilai harus salah satu dari ID berikut (selain itu diabaikan di tab Stack):

| Kunci | ID yang valid |
|---|---|
| `web` | `nextjs`, `nuxt`, `angular` |
| `mobile` | `flutter`, `expo`, `compose` |
| `backend` | `nestjs`, `express`, `go`, `laravel`, `django` |
| `database` | `postgres`, `mysql`, `mongodb` |
| `infra` | `docker`, `terraform-aws`, `k8s`, `vps` |
| `extras` (daftar) | `auth-jwt`, `redis`, `queue`, `s3`, `openapi`, `cicd`, `observability`, `e2e`, `audit`, `notif`, `search`, `kafka`, `webhook`, `ledger`, `outbox` |

Pilihan turunan di `opts` (default bertanda *):

| Kunci | Nilai | Berlaku untuk |
|---|---|---|
| `web.state` | `zustand`*, `redux` | `nextjs` |
| `web.query` | `yes`*, `no` | `nextjs` (React Query) |
| `web.css` | `tailwind`, `mui`, `shadcn`, `antd`, `bootstrap`, `vuetify` | `nextjs` (tailwind*), `nuxt` (vuetify*), `angular` (tailwind*); `vuetify` hanya `nuxt`; `shadcn` tidak untuk `angular` |
| `mobile.arch` | `mvvm`*, `repository` | `flutter` |
| `mobile.state` | `riverpod`*, `bloc`, `provider` | `flutter` |
| `mobile.router` | `go_router`*, `auto_route` | `flutter` |
| `backend.http` | `fastify`*, `express` / `fiber`*, `echo` | `nestjs` / `go` |
| `backend.orm` | `prisma`*, `typeorm` | `nestjs`, `express` |

### architecture (opsional)

```yaml
architecture:
  tables:
    - name: orders
      purpose: Order pelanggan.
      columns: |                      # satu kolom per baris: nama|tipe|constraint/catatan
        id|uuid|PK
        customer_id|uuid|FK users.id NOT NULL
        total|bigint|NOT NULL
      indexes: INDEX(status, created_at)   # UNIQUE(a, b) | INDEX(a, b) [WHERE ...]
  redis:      [{ key: "cart:{userId}", type: hash, ttl: 30 hari, purpose: ... }]
  kafka:      [{ name: order.created, producer: Order Service, consumers: [Inventory, Payment], key: order_id, payload: "{ ... }", notes: ... }]
  dashboards: [{ name: ..., role: "Finance, Admin", purpose: ..., widgets: [...], source: ... }]
```

Tipe kolom yang dikenali: `uuid`, `varchar(n)`, `text`, `bigint`, `int`, `numeric(p,s)`, `timestamptz`, `jsonb`, `boolean`, `date`. Tulis relasi sebagai `FK tabel.kolom` agar diagram ER, constraint, dan relasi ORM terbentuk. Kolom `created_at` otomatis diberi default waktu sekarang.

## Pesan error yang akan kamu lihat

Impor berhenti dan menyebut lokasinya bila:

- `actors` / `flows` kosong atau tidak ada;
- node merujuk aktor yang tidak ada (daftar aktor tersedia ikut ditampilkan);
- `kind` tidak dikenal (daftar pilihan ikut ditampilkan);
- edge menunjuk node yang tidak ada;
- ID node, aktor, atau flow ganda;
- sintaks YAML/JSON rusak.

Setelah impor, buka tab **Export** dan baca bagian "Ringkasan & saran" untuk melihat flow yang masih bolong.

## Membawa project yang sudah ada

Laneflow tidak membaca kode otomatis. Urutan yang efisien:

1. **Kumpulkan bahan** dari project: README / dokumen bisnis (untuk `businessContext`), sistem role/permission (untuk `actors`), route / controller / use case (untuk flow dan `techRef`), migrasi database (untuk `tables`), konfigurasi Redis/Kafka, dan daftar integrasi pihak ketiga.
2. **Pilih 3 sampai 5 flow terpenting** dulu, bukan semuanya. Mulai dari yang paling sering berubah atau paling berisiko.
3. **Buat file YAML**, tulis sendiri atau minta AI (prompt di bawah).
4. **Impor**, cek hasilnya di kanvas, lalu baca temuan di tab Export.
5. Lengkapi aturan bisnis dan kasus gagal; ekspor `ai/`, `generated/`, atau BRD.

### Prompt untuk AI

Tempel bersama bahan project (atau jalankan di dalam repo-nya):

```text
Baca project ini lalu buat SATU file YAML berformat Laneflow (ikuti docs/FORMAT.md dan
contoh examples/toko-kecil.laneflow.yaml). Aturan:
- Hanya tulis yang benar-benar ada di kode / dokumen. Jangan mengarang langkah, endpoint,
  tabel, atau aturan bisnis. Bila ragu, tulis "[perlu konfirmasi]" di field description.
- Ambil aktor dari sistem role dan integrasi pihak ketiga yang ada.
- Pilih 3-5 flow bisnis utama. Satu flow = satu proses bisnis; satu node = satu langkah satu aktor.
- Isi techRef dengan "METHOD /path" persis seperti di route. Isi rules dan errors dari
  validasi dan penanganan error yang nyata di kode.
- Skema database dari migrasi, format kolom nama|tipe|constraint, relasi sebagai "FK tabel.kolom".
- stack hanya memakai ID yang valid di docs/FORMAT.md.
- Jangan menulis rahasia (kunci API, kata sandi, data pelanggan).
Keluarkan hanya isi file YAML.
```

Periksa hasilnya sebelum dipakai: AI bisa salah membaca alur, dan dokumen ini akan menjadi sumber kebenaran untuk agent berikutnya.
