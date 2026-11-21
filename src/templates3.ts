import { st, type Template } from './build'
import { ECOM_ROLES } from './roles'
import { ecomArch } from './arch'
import type { Architecture } from './types'

const BE = 'Backend System'
const E = { cus: 'Customer', sel: 'Seller', adm: 'Admin', wh: 'Warehouse Staff', cs: 'Customer Support', fin: 'Finance', cr: 'Courier', pg: 'Payment Gateway', bs: 'Biteship (Agregator)' }

const id = () => Math.random().toString(36).slice(2, 10)

/** eCommerce + tambahan khusus pengiriman. */
const shippingArch = (): Architecture => {
  const a = ecomArch()
  a.tables.push(
    { id: id(), name: 'shipment_events', purpose: 'Riwayat mentah update status kurir / agregator (idempotent, urutan tidak dijamin).', columns: ['id|uuid|PK', 'shipment_id|uuid|FK shipments.id NOT NULL', 'provider|varchar|biteship / jnt / jne', 'delivery_id|varchar|NOT NULL (X-Biteship-Delivery-Id)', 'status|varchar|NOT NULL', 'raw|jsonb|NOT NULL', 'event_time|timestamptz|', 'received_at|timestamptz|NOT NULL'].join('\n'), indexes: 'UNIQUE(provider, delivery_id)\nINDEX(shipment_id, event_time)' },
    { id: id(), name: 'courier_area_map', purpose: 'Pemetaan wilayah internal ke kode area kurir (wajib untuk integrasi langsung J&T).', columns: ['id|uuid|PK', 'provider|varchar|NOT NULL', 'district|varchar|NOT NULL', 'city|varchar|', 'province|varchar|', 'provider_code|varchar|NOT NULL'].join('\n'), indexes: 'UNIQUE(provider, district, city, province)' },
  )
  a.redis.push(
    { id: id(), key: 'ship:rate:{origin}:{dest}:{weight}:{couriers}', type: 'string (JSON)', ttl: '15 menit', purpose: 'Cache hasil cek ongkir agar checkout cepat & hemat kuota API' },
    { id: id(), key: 'ship:booking:{orderId}', type: 'string NX', ttl: '10 menit', purpose: 'Cegah double booking ke kurir untuk order yang sama' },
  )
  a.kafka.push(
    { id: id(), name: 'shipment.booked', producer: 'Shipping Service', consumers: ['Order Service', 'Notification'].join('\n'), key: 'order_id', payload: '{ order_id, provider, courier, waybill_id, tracking_id }', notes: '' },
    { id: id(), name: 'shipment.status.changed', producer: 'Shipping Webhook Handler', consumers: ['Order Service', 'Notification', 'Customer Support view'].join('\n'), key: 'order_id', payload: '{ order_id, waybill_id, status, event_time }', notes: 'Key = order_id agar urutan per order terjaga' },
    { id: id(), name: 'shipment.price.adjusted', producer: 'Shipping Webhook Handler', consumers: ['Finance / Ledger'].join('\n'), key: 'order_id', payload: '{ order_id, old_price, new_price }', notes: 'Berat aktual berbeda dari estimasi' },
  )
  a.dashboards.push(
    { id: id(), name: 'Monitor Pengiriman', role: 'Customer Support, Admin, Warehouse Staff', purpose: 'Menemukan paket bermasalah lebih cepat dari keluhan customer.', widgets: ['Daftar shipment per status (booked, picked, in_transit, delivered, return, on_hold)', 'Shipment tanpa update > N jam (stuck)', 'Cari by order_no / AWB / nomor HP', 'Performa kurir: waktu pickup & waktu antar, rasio gagal kirim', 'Webhook gagal / belum terproses, tombol replay'].join('\n'), source: 'shipments, shipment_events, orders' },
  )
  return a
}

const ecomStack = { backend: 'go', database: 'postgres', infra: 'docker', extras: ['auth-jwt', 'redis', 'kafka', 'search', 'outbox', 'webhook', 'ledger', 's3', 'notif', 'audit', 'openapi', 'observability', 'cicd', 'e2e'] }

const TECH_DECISIONS = [
  'KEPUTUSAN TEKNOLOGI (alasan singkat):',
  'Database: PostgreSQL — transaksi ACID untuk order, pembayaran, dan ledger; JSONB untuk snapshot alamat/harga.',
  'Cache & koordinasi: Redis — keranjang, gerbang stok atomik (Lua), cache katalog & ongkir, idempotency key, rate limit.',
  'Message broker: Kafka — event antar service (order.created, payment.completed, shipment.status.changed), replay, consumer group, DLQ. Untuk skala kecil RabbitMQ / NATS / SQS cukup.',
  'Pencarian produk: OpenSearch / Meilisearch, diindeks dari event product.updated.',
  'Object storage: S3 / MinIO untuk gambar produk (presigned URL).',
  'Pembayaran: Midtrans / Xendit / DOKU — lihat flow pembayaran masing-masing.',
  'Pengiriman: agregator (Biteship) untuk JNE & J&T sekaligus, atau integrasi langsung — lihat flow Integrasi Pengiriman.',
  'Dokumentasi: ekspor folder ai/ (AGENTS.md, flow, skema DB, Redis/Kafka, dashboard) dari tab Export.',
]

export const ECOM_E2E_TEMPLATES: Template[] = [
  {
    id: 'ecom-e2e', group: 'eCommerce', name: 'End-to-End: Dari Produk sampai Dana Diterima', desc: 'Peta besar semua role: seller listing, customer belanja & bayar, pengiriman JNE/J&T, retur, settlement. Detail tiap fase ada di flow terpisah.', trigger: 'Seller membuka toko dan menambah produk',
    references: [...TECH_DECISIONS, '', 'DETAIL PER FASE (flow terpisah): Seller: Tambah Produk & Moderasi, Keranjang & Checkout, Pembayaran Midtrans / Xendit / DOKU, Integrasi Pengiriman JNE / J&T, Fulfillment & Pengiriman, Retur & Refund, Settlement & Payout Seller.'].join('\n'),
    roles: ECOM_ROLES, arch: shippingArch, stack: ecomStack,
    actors: [[E.sel, 'human'], [E.adm, 'human'], [E.cus, 'human'], [BE, 'system'], [E.pg, 'external'], [E.wh, 'human'], [E.cr, 'external'], [E.cs, 'human'], [E.fin, 'human']],
    steps: [
      st('s', E.sel, 'start', 'Seller daftar & buka toko', { techRef: 'POST /sellers · table sellers', description: 'Seller mengisi profil toko dan rekening bank pencairan.', rules: 'Verifikasi identitas/usaha sesuai kebijakan\nRekening bank terenkripsi, nama rekening = nama pemilik' }),
      st('lp', E.sel, 'action', 'Tambah produk (SKU, harga, stok, foto)', { techRef: 'POST /products · S3 presigned URL', description: 'Detail: flow "Seller: Tambah Produk & Moderasi".', rules: 'Harga & stok integer satuan terkecil\nGambar di-resize & discan' }),
      st('md', E.adm, 'action', 'Moderasi produk (otomatis + manual bila ditandai)', { sla: '1 hari kerja', rules: 'Kata/kategori terlarang, harga janggal, duplikat' }),
      st('pb', BE, 'data', 'Produk ACTIVE + event product.updated', { techRef: 'table products, outbox_events · Kafka product.updated', rules: 'Status + outbox dalam satu transaksi\nConsumer: search indexer, invalidasi cache katalog' }),
      st('sr', E.cus, 'action', 'Cari & pilih produk', { techRef: 'GET /search?q= · OpenSearch · Redis catalog:search', rules: 'Hasil pencarian di-cache 2 menit\nFilter kategori, harga, rating, lokasi seller' }),
      st('dt', BE, 'system', 'Tampilkan detail produk & stok', { techRef: 'GET /products/:slug', rules: 'Stok tampil dari cache Redis (indikatif), keputusan akhir saat checkout', errors: 'Produk non-aktif / dihapus -> 404, jangan tampilkan dari cache lama\nCache Redis down -> baca langsung dari DB' }),
      st('ct', E.cus, 'action', 'Tambah ke keranjang', { techRef: 'POST /cart · Redis cart:{user}', rules: 'Keranjang di Redis (TTL 30 hari), sinkron ke DB saat login' }),
      st('co', E.cus, 'action', 'Checkout: pilih alamat, kurir & voucher', { description: 'Ongkir JNE / J&T dihitung real-time. Detail: flow "Keranjang & Checkout" dan "Integrasi Pengiriman".' }),
      st('rt', E.cr, 'external', 'Cek ongkir (JNE / J&T)', { techRef: 'POST https://api.biteship.com/v1/rates/couriers', errors: 'Timeout 3 detik -> pakai cache tarif / tarif flat dan beri peringatan', sla: 'Cache 15 menit' }),
      st('od', BE, 'data', 'Reservasi stok & buat order PENDING', { techRef: 'tables orders, order_items, payments, outbox_events · Redis stock:{sku} · Kafka order.created', rules: 'Stok atomik (Lua) semua SKU atau batal\nIdempotency-Key header\nSnapshot harga, alamat, ongkir', errors: 'Stok kurang -> 409 + daftar item bermasalah' }),
      st('pay', E.pg, 'external', 'Customer membayar', { description: 'Detail: flow Pembayaran Midtrans / Xendit / DOKU.', sla: 'Order kedaluwarsa 30 menit - 24 jam (konfigurasi)' }),
      st('wh', BE, 'system', 'Webhook pembayaran -> order PAID', { techRef: 'POST /webhooks/{gateway} · Kafka payment.completed', rules: 'Verifikasi signature, webhook inbox, idempotent, konfirmasi via Status API', errors: 'Webhook hilang -> job rekonsiliasi order PENDING' }),
      st('sc', E.sel, 'action', 'Seller menerima & konfirmasi pesanan', { techRef: 'Seller dashboard · PATCH /orders/:id/confirm', sla: 'Maks 1x24 jam' }),
      st('d1', E.sel, 'decision', 'Dikonfirmasi dalam SLA?'),
      st('pk', E.wh, 'action', 'Picking, packing & timbang', { rules: 'Scan SKU wajib; selisih berat terhadap data SKU ditandai (mempengaruhi ongkir)' }),
      st('bk', BE, 'system', 'Booking pengiriman ke kurir', { techRef: 'POST https://api.biteship.com/v1/orders · Kafka shipment.booked', rules: 'reference_id = order_no (idempotent, duplikat -> kode 40002060)\nSimpan waybill_id & tracking_id\nDetail: flow "Integrasi Pengiriman JNE / J&T"', errors: 'Gagal booking -> retry backoff lalu eskalasi Customer Support' }),
      st('pu', E.cr, 'external', 'Pickup & pengantaran (JNE / J&T)', { description: 'Kurir menjemput paket dan mengantar ke customer.' }),
      st('tr', BE, 'system', 'Webhook tracking -> update status', { techRef: 'POST /webhooks/biteship · Kafka shipment.status.changed', rules: 'Dedupe X-Biteship-Delivery-Id, balas 2xx < 45 detik\nUrutan event tidak dijamin: pakai event terbaru', errors: 'Webhook tidak datang -> polling GET /v1/trackings/:id' }),
      st('dl', BE, 'data', 'Status DELIVERED', { techRef: 'tables shipments, orders' }),
      st('d2', E.cus, 'decision', 'Tidak ada komplain dalam 3 hari?'),
      st('rr', E.cs, 'action', 'Tangani retur & refund', { description: 'Detail: flow "Retur & Refund". Refund via gateway, restock bila layak.' }),
      st('ac', BE, 'system', 'Auto-complete order', { techRef: 'scheduler auto-complete', rules: 'Memulai jendela settlement seller & undangan ulasan', errors: 'Job gagal di tengah -> idempotent, lanjut dari order yang belum diproses' }),
      st('rv', E.cus, 'action', 'Beri ulasan & rating', { techRef: 'POST /reviews' }),
      st('st', BE, 'system', 'Hitung settlement seller', { techRef: 'job settlement-harian · tables settlements, ledger_entries', rules: 'Komisi, biaya gateway, ongkir, pajak; ledger double-entry', errors: 'Selisih hitung -> tahan batch, jangan payout parsial tanpa approval Finance' }),
      st('fa', E.fin, 'action', 'Approve payout (maker-checker)', { rules: 'Batch besar butuh dua approver' }),
      st('ca', BE, 'system', 'Auto-cancel & refund otomatis', { rules: 'Lepas stok, refund via gateway, notifikasi customer' }),
      st('ok', E.sel, 'end', 'Dana diterima seller'),
      st('fin', E.cus, 'end', 'Pesanan selesai'),
      st('no', E.cus, 'end', 'Pesanan dibatalkan / refund'),
    ],
    edges: [['s', 'lp'], ['lp', 'md'], ['md', 'pb'], ['pb', 'sr', 'Produk tayang'], ['sr', 'dt'], ['dt', 'ct'], ['ct', 'co'], ['co', 'rt'], ['rt', 'od'], ['od', 'pay'], ['pay', 'wh', 'Bayar'], ['wh', 'sc'], ['sc', 'd1'], ['d1', 'pk', 'Ya'], ['d1', 'ca', 'Tidak'], ['pk', 'bk'], ['bk', 'pu'], ['pu', 'tr'], ['tr', 'dl'], ['dl', 'd2'], ['d2', 'ac', 'Ya'], ['d2', 'rr', 'Tidak'], ['ac', 'rv'], ['ac', 'st'], ['rv', 'fin'], ['st', 'fa'], ['fa', 'ok'], ['rr', 'no'], ['ca', 'no']],
  },
  {
    id: 'ecom-shipping', group: 'eCommerce', name: 'Integrasi Pengiriman JNE / J&T', desc: 'Cek ongkir, booking, AWB, webhook status, polling fallback, dan penanganan paket bermasalah (agregator Biteship atau langsung).', trigger: 'Customer memilih kurir saat checkout',
    references: [
      'PILIHAN INTEGRASI:',
      '1) Agregator (disarankan untuk mulai): Biteship — satu API untuk JNE, J&T, dan kurir lain. Docs: https://biteship.com/id/docs/intro',
      '2) Langsung ke J&T: portal developer https://developer.jet.co.id/documentation — perlu onboarding & perjanjian kerja sama.',
      '3) Langsung ke JNE: dokumentasi API resmi publik TIDAK ditemukan; umumnya lewat kemitraan bisnis JNE. Gunakan agregator atau hubungi JNE.',
      '',
      'BITESHIP (terverifikasi dari docs):',
      'Base URL https://api.biteship.com (HTTPS). Auth: header Authorization: Bearer <API_KEY> (key biteship_test.* untuk sandbox, biteship_live.* untuk produksi; order API produksi perlu aktivasi).',
      'Rates: POST /v1/rates/couriers — wajib couriers (mis. "jne,jnt") dan items[] (name, value, weight gram, quantity); asal & tujuan salah satu dari postal_code / area_id / coordinate. Respons pricing[]: courier_code, courier_service_code, price, duration.',
      'Create order: POST /v1/orders — wajib origin/destination (contact_name, contact_phone, address + postal_code/area_id/coordinate), courier_company, courier_type (dari rates), delivery_type (now/scheduled), items[]. Respons: id, courier.waybill_id, courier.tracking_id, status.',
      'Tracking: GET /v1/trackings/:id (hanya untuk order yang dibuat via Biteship API). Cancel: POST /v1/orders/:id/cancel dengan cancellation_reason_code (DELETE /v1/orders/:id deprecated).',
      'Status order: confirmed, scheduled, allocated, picking_up, picked, in_transit, dropping_off, delivered, on_hold, return_in_transit, returned, rejected, cancelled, disposed, courier_not_found.',
      'Webhook (diatur di dashboard): order.status, order.price, order.waybill_id. Header X-Biteship-Delivery-Id (sama di tiap retry) & X-Biteship-Delivery-Attempt. Balas 2xx dalam 45 detik. Retry nonaktif default (bisa 1-3x: menit 1, 5, 30).',
      'PERHATIAN: docs Biteship TIDAK menyebut algoritma signature webhook. Pengamanan yang tersedia: allowlist IP pengirim (43.218.194.247) dan header key/secret kustom yang kamu atur sendiri. Daftar status tracking & detail cancel per status belum terverifikasi.',
      '',
      'J&T LANGSUNG (sebagian terverifikasi):',
      'Create order: POST form-urlencoded dengan data_param (JSON string) dan data_sign. data_sign = base64( md5( data_param + key ) ) — key dari dashboard. Base URL sandbox/production hanya terlihat setelah login dashboard.',
      'Prasyarat: perjanjian dengan J&T, mapping nama provinsi/kota/kecamatan ke kode area J&T (origin_code, destination_code, receiver_area), tes di sandbox lalu pindah ke production.',
      'BELUM TERVERIFIKASI: endpoint tracking, tariff check, dan cancel J&T, serta daftar lengkap field data_param. Ambil dari portal setelah login.',
    ].join('\n'),
    roles: ECOM_ROLES, arch: shippingArch, stack: ecomStack,
    actors: [[E.cus, 'human'], [BE, 'system'], [E.bs, 'external'], [E.wh, 'human'], [E.cr, 'external'], [E.cs, 'human']],
    steps: [
      st('s', E.cus, 'start', 'Pilih alamat & layanan kurir saat checkout'),
      st('w', BE, 'system', 'Hitung berat, dimensi & nilai barang', { rules: 'Berat total dalam gram dari SKU; hitung volumetrik bila perlu\nNilai barang dikirim untuk asuransi (J&T Cargo mewajibkan asuransi: nilai 0 ditolak)', errors: 'SKU tanpa berat -> tolak checkout & beri tahu seller' }),
      st('rt', E.bs, 'external', 'Cek tarif (rates)', { techRef: 'POST https://api.biteship.com/v1/rates/couriers', input: 'couriers: "jne,jnt"\nitems[]: name, value, weight, quantity\norigin/destination: postal_code atau area_id', output: 'pricing[]: courier_code, courier_service_code, price, duration', rules: 'Cache hasil 15 menit (Redis ship:rate:*)\nAuth Bearer API key hanya di server', errors: 'Timeout 3 detik -> cache / tarif flat + peringatan\n401/40000001 -> key salah atau beda mode test/live' }),
      st('ch', E.cus, 'action', 'Pilih layanan (mis. JNE REG / J&T EZ)'),
      st('sv', BE, 'data', 'Simpan pilihan kurir & ongkir di order', { techRef: 'table orders (courier_company, courier_type, shipping_fee)', rules: 'Snapshot ongkir dan layanan; ongkir tidak dihitung ulang dari client' }),
      st('pd', BE, 'system', 'Order PAID diterima', { techRef: 'Kafka payment.completed', rules: 'Consumer idempotent (processed_events)', errors: 'Gagal berulang -> dead letter topic payment.completed.dlq + alert' }),
      st('ad', BE, 'system', 'Pilih adapter kurir sesuai konfigurasi', { techRef: 'interface ShippingProvider { rates, book, track, cancel }', description: 'Implementasi: BiteshipAdapter, JntDirectAdapter, JneDirectAdapter. Sisanya tidak peduli provider mana yang dipakai.', errors: 'Provider utama gagal berulang -> circuit breaker, fallback ke provider cadangan bila dikonfigurasi' }),
      st('d', BE, 'decision', 'Alamat valid & kode area terpetakan?', { rules: 'Biteship: postal_code / area_id; J&T langsung: kode area hasil mapping (courier_area_map)' }),
      st('fx', E.cs, 'action', 'Perbaiki alamat / mapping area', { sla: '1x24 jam', rules: 'Perubahan alamat dicatat di audit log' }),
      st('bk', E.bs, 'external', 'Buat order pengiriman (booking)', { techRef: 'POST https://api.biteship.com/v1/orders', input: 'origin_* & destination_* (contact_name, contact_phone, address, kode pos / area_id)\ncourier_company, courier_type, delivery_type\nitems[]\nreference_id = order_no', output: 'id, courier.waybill_id, courier.tracking_id, status "confirmed", price', rules: 'reference_id = order_no agar idempotent (duplikat -> kode 40002060)\nLock Redis ship:booking:{orderId} NX\nJ&T langsung: POST form-urlencoded, data_sign = base64(md5(data_param + key))', errors: 'Timeout -> cek order via reference_id sebelum membuat ulang\n40002072 / insurance J&T Cargo: nilai barang 0 ditolak\nSandbox/staging: kurir tidak menjemput paket' }),
      st('aw', BE, 'data', 'Simpan AWB & tracking id (SHIPPING_BOOKED)', { techRef: 'tables shipments · Kafka shipment.booked' }),
      st('lb', E.wh, 'action', 'Cetak label & serahkan ke kurir', { sla: 'Sebelum cut-off pickup harian', rules: 'Scan resi saat serah terima' }),
      st('pu', E.cr, 'external', 'Kurir pickup & antar (JNE / J&T)'),
      st('wh', BE, 'system', 'Terima webhook status', { techRef: 'POST /webhooks/biteship', input: 'Header: X-Biteship-Delivery-Id, X-Biteship-Delivery-Attempt\nBody: event (order.status | order.price | order.waybill_id), order_id, courier_tracking_id, courier_waybill_id, status', rules: 'Simpan mentah ke shipment_events, dedupe X-Biteship-Delivery-Id\nAllowlist IP 43.218.194.247 dan/atau header key-secret kustom (tidak ada HMAC di docs)\nBalas 2xx < 45 detik, proses di worker\norder.price: berat aktual beda -> selisih ongkir ke ledger\norder.status: abaikan bila sudah ada status lebih baru', errors: 'Retry bawaan nonaktif -> aktifkan 1-3x di dashboard (menit 1, 5, 30)\nTidak 2xx -> dianggap gagal' }),
      st('pl', BE, 'system', 'Job polling tracking (fallback)', { techRef: 'GET https://api.biteship.com/v1/trackings/:id · job poll-shipments', rules: 'Hanya untuk shipment in_transit tanpa update > N jam\nBatasi laju agar hemat kuota', errors: 'Rate limit / 5xx dari API -> backoff, coba pada putaran berikutnya' }),
      st('mp', BE, 'system', 'Petakan status kurir ke status internal', { techRef: 'Kafka shipment.status.changed', rules: 'confirmed/scheduled/allocated -> BOOKED\npicking_up/picked -> PICKED_UP\nin_transit/dropping_off -> IN_TRANSIT\ndelivered -> DELIVERED\non_hold/rejected/courier_not_found -> EXCEPTION\nreturn_in_transit/returned -> RETURNING\ncancelled/disposed -> CANCELLED\nUrutan event tidak dijamin: terapkan hanya jika lebih baru', errors: 'Status tidak dikenal -> simpan mentah, tandai UNKNOWN, alert agar mapping diperbarui' }),
      st('d3', BE, 'decision', 'Status DELIVERED?'),
      st('dl', BE, 'data', 'Set DELIVERED + mulai jendela retur', { techRef: 'tables shipments, orders' }),
      st('ex', E.cs, 'action', 'Tangani paket bermasalah', { description: 'on_hold, return, rejected, kurir tidak ditemukan: hubungi kurir/customer, kirim ulang, atau batalkan & refund. Cancel via POST /v1/orders/:id/cancel dengan cancellation_reason_code.', sla: '1x24 jam' }),
      st('ok', E.cus, 'end', 'Paket diterima'),
      st('rb', E.cus, 'end', 'Dikirim ulang / dibatalkan & refund'),
    ],
    edges: [['s', 'w'], ['w', 'rt'], ['rt', 'ch'], ['ch', 'sv'], ['sv', 'pd', 'Setelah dibayar'], ['pd', 'ad'], ['ad', 'd'], ['d', 'bk', 'Ya'], ['d', 'fx', 'Tidak'], ['fx', 'bk'], ['bk', 'aw'], ['aw', 'lb'], ['lb', 'pu'], ['pu', 'wh', 'Update status'], ['pu', 'pl', 'Webhook tidak datang'], ['wh', 'mp'], ['pl', 'mp'], ['mp', 'd3'], ['d3', 'dl', 'Ya'], ['d3', 'ex', 'Tidak'], ['dl', 'ok'], ['ex', 'rb']],
  },
]
