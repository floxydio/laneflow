import type { Architecture, DbTable, Dashboard, KafkaTopic, RedisKey } from './types'

const id = () => Math.random().toString(36).slice(2, 10)
const tb = (name: string, purpose: string, cols: string[], indexes = ''): DbTable => ({ id: id(), name, purpose, columns: cols.join('\n'), indexes })
const rk = (key: string, type: string, ttl: string, purpose: string): RedisKey => ({ id: id(), key, type, ttl, purpose })
const kt = (name: string, producer: string, consumers: string[], key: string, payload: string, notes = ''): KafkaTopic => ({ id: id(), name, producer, consumers: consumers.join('\n'), key, payload, notes })
const dsh = (name: string, role: string, purpose: string, widgets: string[], source: string): Dashboard => ({ id: id(), name, role, purpose, widgets: widgets.join('\n'), source })

const PK = 'id|uuid|PK'
const TS = 'created_at|timestamptz|NOT NULL'
const OUTBOX = tb('outbox_events', 'Transactional outbox: event ditulis satu transaksi dengan data bisnis, lalu direlay ke Kafka.', [PK, 'topic|varchar|NOT NULL', 'event_key|varchar|NOT NULL', 'payload|jsonb|NOT NULL', TS, 'published_at|timestamptz|NULL = belum terkirim'], 'INDEX(published_at) WHERE published_at IS NULL')
const INBOX = tb('webhook_inbox', 'Payload webhook mentah dari pihak ketiga (verifikasi, dedupe, replay).', [PK, 'provider|varchar|midtrans / xendit / doku / bank', 'dedupe_key|varchar|NOT NULL', 'raw_body|text|NOT NULL', 'signature_valid|boolean|NOT NULL', 'status|varchar|RECEIVED / PROCESSED / FAILED', 'received_at|timestamptz|NOT NULL', 'processed_at|timestamptz|'], 'UNIQUE(provider, dedupe_key)')
const AUDIT = tb('audit_logs', 'Siapa melakukan apa & kapan (append-only).', [PK, 'actor_id|uuid|', 'actor_role|varchar|', 'action|varchar|NOT NULL', 'entity|varchar|', 'entity_id|varchar|', 'meta|jsonb|', TS], 'INDEX(entity, entity_id)')
const LEDGER = [
  tb('ledger_accounts', 'Akun ledger (wallet pengguna, clearing gateway, fee, dll).', [PK, 'owner_type|varchar|customer / merchant / system', 'owner_id|uuid|', 'code|varchar|UNIQUE NOT NULL', 'currency|varchar|NOT NULL', 'balance|bigint|cache saldo, sumber kebenaran = entries'], 'UNIQUE(code)'),
  tb('ledger_entries', 'Double-entry, immutable. Koreksi = entry pembalik.', [PK, 'txn_id|uuid|NOT NULL (satu txn = debit total = kredit total)', 'account_id|uuid|FK ledger_accounts.id NOT NULL', 'direction|varchar|DEBIT / CREDIT', 'amount|bigint|> 0, satuan terkecil', 'ref_type|varchar|', 'ref_id|varchar|', TS], 'INDEX(account_id, created_at)\nUNIQUE(ref_type, ref_id, direction, account_id)'),
]

// ---------------------------------------------------------------- LMS
export const lmsArch = (): Architecture => ({
  tables: [
    tb('users', 'Semua akun & role.', [PK, 'email|varchar|UNIQUE NOT NULL', 'password_hash|varchar|NOT NULL', 'role|varchar|student / instructor / admin / finance / support', 'status|varchar|ACTIVE / SUSPENDED', TS]),
    tb('courses', 'Kursus milik instruktur.', [PK, 'instructor_id|uuid|FK users.id NOT NULL', 'title|varchar|NOT NULL', 'slug|varchar|UNIQUE NOT NULL', 'price|bigint|>= 0', 'status|varchar|DRAFT / REVIEW / PUBLISHED / ARCHIVED', TS], 'INDEX(status, created_at)'),
    tb('sections', 'Bab dalam kursus.', [PK, 'course_id|uuid|FK courses.id NOT NULL', 'title|varchar|NOT NULL', 'position|int|NOT NULL']),
    tb('lessons', 'Pelajaran: video, artikel, atau quiz.', [PK, 'section_id|uuid|FK sections.id NOT NULL', 'type|varchar|VIDEO / ARTICLE / QUIZ', 'video_asset_id|varchar|', 'duration_sec|int|', 'is_preview|boolean|default false', 'position|int|NOT NULL']),
    tb('enrollments', 'Pendaftaran student ke kursus.', [PK, 'user_id|uuid|FK users.id NOT NULL', 'course_id|uuid|FK courses.id NOT NULL', 'status|varchar|PENDING / ACTIVE / REFUNDED / EXPIRED', 'progress_pct|numeric(5,2)|default 0', 'enrolled_at|timestamptz|', TS], 'UNIQUE(user_id, course_id)'),
    tb('lesson_progress', 'Progres per pelajaran.', [PK, 'enrollment_id|uuid|FK enrollments.id NOT NULL', 'lesson_id|uuid|FK lessons.id NOT NULL', 'watched_sec|int|default 0', 'completed_at|timestamptz|'], 'UNIQUE(enrollment_id, lesson_id)'),
    tb('quiz_attempts', 'Percobaan quiz.', [PK, 'enrollment_id|uuid|FK enrollments.id NOT NULL', 'lesson_id|uuid|FK lessons.id NOT NULL', 'status|varchar|IN_PROGRESS / SUBMITTED / GRADED', 'score|numeric(5,2)|', 'started_at|timestamptz|NOT NULL', 'submitted_at|timestamptz|'], 'INDEX(enrollment_id, lesson_id)'),
    tb('payments', 'Pembayaran enrollment (satu per percobaan bayar).', [PK, 'enrollment_id|uuid|FK enrollments.id NOT NULL', 'gateway|varchar|midtrans / xendit / doku', 'gateway_ref|varchar|UNIQUE', 'amount|bigint|NOT NULL', 'status|varchar|PENDING / PAID / EXPIRED / FAILED / REFUNDED', 'paid_at|timestamptz|', TS], 'INDEX(status, created_at)'),
    tb('certificates', 'Sertifikat yang terbit.', [PK, 'enrollment_id|uuid|FK enrollments.id UNIQUE NOT NULL', 'code|varchar|UNIQUE NOT NULL (kode verifikasi publik)', 'file_url|varchar|', 'issued_at|timestamptz|NOT NULL']),
    INBOX, OUTBOX, AUDIT,
  ],
  redis: [
    rk('catalog:courses:page:{n}', 'string (JSON)', '5 menit', 'Cache katalog; dihapus saat course.published'),
    rk('session:{userId}', 'hash', '7 hari', 'Sesi / refresh token metadata'),
    rk('lock:enroll:{userId}:{courseId}', 'string NX', '30 detik', 'Cegah double enroll'),
    rk('voucher:quota:{code}', 'counter', 'sesuai masa voucher', 'Kuota voucher atomik (DECR/INCR)'),
    rk('progress:{enrollmentId}:{lessonId}', 'string', '1 hari', 'Buffer heartbeat progres, flush ke DB tiap 1 menit'),
    rk('quiz:attempt:{attemptId}', 'hash', 'durasi quiz + 5 menit', 'State & timer quiz di server'),
    rk('rl:login:{ip}', 'counter', '15 menit', 'Rate limit login'),
  ],
  kafka: [
    kt('enrollment.activated', 'Enrollment Service', ['Notification (email/struk)', 'Analytics', 'Instructor Revenue'], 'enrollment_id', '{ enrollment_id, user_id, course_id, amount, occurred_at }', 'Retensi 7 hari, DLQ enrollment.activated.dlq'),
    kt('lesson.completed', 'Progress Service', ['Progress aggregator', 'Analytics'], 'enrollment_id', '{ enrollment_id, lesson_id, occurred_at }'),
    kt('course.completed', 'Progress Service', ['Certificate Service', 'Notification'], 'enrollment_id', '{ enrollment_id, user_id, course_id, occurred_at }'),
    kt('certificate.issued', 'Certificate Service', ['Notification', 'Analytics'], 'enrollment_id', '{ certificate_id, code, user_id, course_id }'),
    kt('course.published', 'Course Service', ['Search Indexer', 'Cache Invalidator'], 'course_id', '{ course_id, slug, version }'),
    kt('payment.refunded', 'Payment Service', ['Enrollment Service', 'Instructor Revenue'], 'payment_id', '{ payment_id, enrollment_id, amount }'),
  ],
  dashboards: [
    dsh('Kursus Saya', 'Student', 'Lanjut belajar dan lihat pencapaian.', ['Daftar kursus + progres %', 'Tombol "Lanjutkan" ke pelajaran terakhir', 'Hasil quiz & percobaan tersisa', 'Sertifikat (unduh, bagikan, kode verifikasi)', 'Riwayat pembayaran & invoice'], 'enrollments, lesson_progress, quiz_attempts, certificates, payments (milik user sendiri)'),
    dsh('Dashboard Instruktur', 'Instructor', 'Pantau kinerja kursus dan pendapatan.', ['Jumlah enrollment per kursus (harian/bulanan)', 'Completion rate & drop-off per pelajaran', 'Pendapatan & bagi hasil (pending / available)', 'Antrian penilaian esai', 'Pertanyaan student belum dijawab', 'Status review kursus'], 'enrollments, lesson_progress, quiz_attempts, ledger instruktur; agregasi read replica'),
    dsh('Operasional & Moderasi', 'Admin', 'Kelola konten dan akun.', ['Antrian review kursus (SLA)', 'Pencarian user & kursus', 'Laporan konten bermasalah', 'Status transcoding video gagal', 'Statistik platform (user aktif, enrollment, revenue)'], 'courses, users, video_assets, audit_logs'),
    dsh('Transaksi & Payout', 'Finance', 'TEMPAT MELIHAT SEMUA TRANSAKSI: status pembayaran, refund, dan payout.', ['Transaction explorer: cari by enrollment/invoice/gateway_ref, filter status, tanggal, gateway', 'Detail timeline: enrollment -> payment -> webhook -> aktivasi -> refund', 'Antrian refund menunggu approval', 'Payout instruktur per periode + status disbursement', 'Rekonsiliasi: selisih gateway vs ledger', 'Webhook gagal verifikasi / belum terproses'], 'payments, webhook_inbox, ledger_entries, payouts'),
    dsh('Bantuan Pengguna', 'Support, Admin', 'Menjawab keluhan student.', ['Lookup user + enrollment + pembayaran', 'Aksi terbatas: kirim ulang email, perpanjang akses (dengan alasan, tercatat audit)', 'Riwayat tiket'], 'users, enrollments, payments, audit_logs'),
  ],
})

// ---------------------------------------------------------------- ECOMMERCE
export const ecomArch = (): Architecture => ({
  tables: [
    tb('users', 'Akun customer, seller, dan staf.', [PK, 'email|varchar|UNIQUE NOT NULL', 'password_hash|varchar|NOT NULL', 'role|varchar|customer / seller / admin / warehouse / support / finance', TS]),
    tb('addresses', 'Alamat pengiriman.', [PK, 'user_id|uuid|FK users.id NOT NULL', 'recipient|varchar|', 'phone|varchar|', 'detail|text|', 'postal_code|varchar|']),
    tb('sellers', 'Toko / merchant.', [PK, 'user_id|uuid|FK users.id NOT NULL', 'shop_name|varchar|NOT NULL', 'status|varchar|ACTIVE / SUSPENDED', 'bank_account|jsonb|terenkripsi']),
    tb('products', 'Produk.', [PK, 'seller_id|uuid|FK sellers.id NOT NULL', 'title|varchar|NOT NULL', 'description|text|', 'category_id|uuid|', 'status|varchar|DRAFT / REVIEW / ACTIVE / REJECTED', TS], 'INDEX(seller_id, status)'),
    tb('product_variants', 'SKU, harga, dan stok.', [PK, 'product_id|uuid|FK products.id NOT NULL', 'sku|varchar|UNIQUE NOT NULL', 'price|bigint|NOT NULL', 'stock|int|NOT NULL >= 0', 'reserved|int|NOT NULL default 0', 'weight_gram|int|']),
    tb('orders', 'Order customer.', [PK, 'customer_id|uuid|FK users.id NOT NULL', 'status|varchar|PENDING / PAID / PACKED / SHIPPED / DELIVERED / COMPLETED / CANCELLED', 'subtotal|bigint|', 'shipping_fee|bigint|', 'discount|bigint|', 'total|bigint|NOT NULL', 'address_snapshot|jsonb|', 'idempotency_key|varchar|UNIQUE', TS], 'INDEX(customer_id, created_at)\nINDEX(status, created_at)'),
    tb('order_items', 'Item order (snapshot harga).', [PK, 'order_id|uuid|FK orders.id NOT NULL', 'variant_id|uuid|FK product_variants.id NOT NULL', 'seller_id|uuid|FK sellers.id NOT NULL', 'qty|int|NOT NULL', 'unit_price|bigint|NOT NULL']),
    tb('payments', 'Pembayaran order.', [PK, 'order_id|uuid|FK orders.id NOT NULL', 'gateway|varchar|midtrans / xendit / doku', 'gateway_ref|varchar|UNIQUE', 'amount|bigint|NOT NULL', 'status|varchar|PENDING / PAID / EXPIRED / FAILED / REFUNDED', 'paid_at|timestamptz|'], 'INDEX(status, created_at)'),
    tb('shipments', 'Pengiriman & tracking.', [PK, 'order_id|uuid|FK orders.id NOT NULL', 'courier|varchar|', 'awb|varchar|UNIQUE', 'status|varchar|', 'last_event_at|timestamptz|']),
    tb('fulfillment_tasks', 'Tugas gudang.', [PK, 'order_id|uuid|FK orders.id NOT NULL', 'assignee_id|uuid|FK users.id', 'status|varchar|PICKING / PACKED / HANDED_OVER', 'sla_due_at|timestamptz|']),
    tb('returns', 'Pengajuan retur.', [PK, 'order_id|uuid|FK orders.id NOT NULL', 'reason|varchar|', 'status|varchar|REQUESTED / APPROVED / RECEIVED / REFUNDED / REJECTED', 'refund_amount|bigint|', TS]),
    tb('vouchers', 'Voucher / promo.', [PK, 'code|varchar|UNIQUE NOT NULL', 'rule|jsonb|', 'quota|int|', 'valid_until|timestamptz|']),
    tb('settlements', 'Payout seller.', [PK, 'seller_id|uuid|FK sellers.id NOT NULL', 'period|varchar|', 'gross|bigint|', 'commission|bigint|', 'net|bigint|', 'status|varchar|PENDING / APPROVED / PAID / FAILED', 'disbursement_ref|varchar|']),
    ...LEDGER, INBOX, OUTBOX,
    tb('processed_events', 'Inbox idempotent consumer.', ['consumer|varchar|PK', 'event_id|uuid|PK', 'processed_at|timestamptz|NOT NULL']),
  ],
  redis: [
    rk('cart:{userId}', 'hash', '30 hari', 'Keranjang (sku -> qty)'),
    rk('stock:{sku}', 'counter', 'tanpa TTL (disinkron dari DB)', 'Gerbang cepat stok, dikurangi lewat Lua script atomik'),
    rk('reserve:{orderId}', 'hash', '30 menit', 'Reservasi stok; dikembalikan saat expire'),
    rk('idempotency:{key}', 'string', '24 jam', 'Hasil request POST agar aman diulang'),
    rk('catalog:search:{hash}', 'string (JSON)', '2 menit', 'Cache hasil pencarian / listing'),
    rk('flash:{promoId}:{userId}', 'string NX', 'durasi promo', 'Batas beli per user saat flash sale'),
    rk('rl:api:{userId}', 'counter', '1 menit', 'Rate limit API'),
  ],
  kafka: [
    kt('order.created', 'Order Service', ['Inventory Service', 'Payment Service', 'Analytics'], 'order_id', '{ order_id, customer_id, items[], total }', 'Dari outbox'),
    kt('inventory.reserved', 'Inventory Service', ['Order Service', 'Payment Service'], 'order_id', '{ order_id, items[] }'),
    kt('inventory.rejected', 'Inventory Service', ['Order Service'], 'order_id', '{ order_id, reason, sku }'),
    kt('payment.completed', 'Payment Service', ['Order Service', 'Fulfillment', 'Notification', 'Seller dashboard'], 'order_id', '{ order_id, payment_id, amount, paid_at }'),
    kt('payment.failed', 'Payment Service', ['Order Service', 'Inventory Service'], 'order_id', '{ order_id, reason }', 'Kompensasi: lepas stok'),
    kt('order.shipped', 'Fulfillment Service', ['Order Service', 'Notification'], 'order_id', '{ order_id, awb, courier }'),
    kt('shipment.tracking.updated', 'Courier Webhook Handler', ['Order Service', 'Notification'], 'awb', '{ awb, status, event_time }'),
    kt('refund.completed', 'Payment Service', ['Order Service', 'Inventory Service', 'Settlement'], 'order_id', '{ order_id, return_id, amount }'),
    kt('product.updated', 'Catalog Service', ['Search Indexer', 'Cache Invalidator'], 'product_id', '{ product_id, version }'),
    kt('order.created.dlq', 'Consumer error handler', ['Ops (alert)'], 'order_id', '{ original_event, error, attempts }', 'Dead letter: retry manual dari dashboard Ops'),
  ],
  dashboards: [
    dsh('Pesanan Saya', 'Customer', 'Riwayat dan pelacakan pesanan.', ['Daftar pesanan + status', 'Tracking pengiriman (timeline AWB)', 'Pembayaran & invoice', 'Ajukan retur / komplain'], 'orders, shipments, payments milik user'),
    dsh('Dashboard Seller', 'Seller', 'Kelola toko.', ['Pesanan masuk perlu diproses', 'Stok menipis', 'Performa produk (view, konversi, terjual)', 'Saldo: pending vs available + jadwal payout', 'Status moderasi produk'], 'orders/order_items by seller, product_variants, settlements'),
    dsh('Antrian Gudang', 'Warehouse Staff', 'Picking & packing.', ['Antrian picking per zona + SLA', 'Scan barcode & konfirmasi', 'Cetak label / manifest pickup kurir', 'Daftar retur masuk untuk inspeksi'], 'fulfillment_tasks, shipments, returns'),
    dsh('Customer Support', 'Support, Admin', 'Menangani komplain.', ['Lookup order by ID/telepon/AWB', 'Timeline order lengkap (order -> payment -> shipment)', 'Antrian retur menunggu review', 'Aksi: kirim ulang notifikasi, eskalasi (tercatat audit)'], 'orders, payments, shipments, returns, audit_logs'),
    dsh('Transaksi & Settlement', 'Finance, Admin', 'TEMPAT MELIHAT SEMUA TRANSAKSI: dari order sampai uang masuk ke seller.', ['Transaction explorer: cari by order_id / gateway_ref / AWB; filter status, gateway, tanggal', 'Drilldown timeline: order -> payment -> webhook -> pengiriman -> settlement', 'Ringkasan GMV, refund rate, biaya gateway', 'Batch payout menunggu approval (maker-checker)', 'Rekonsiliasi gateway vs ledger', 'Webhook gagal & event di DLQ'], 'orders, payments, webhook_inbox, settlements, ledger_entries (read replica)'),
    dsh('Operasional Platform', 'Admin', 'Kesehatan operasional.', ['Order per status & yang tertahan (stuck)', 'SLA pengiriman', 'Antrian moderasi produk', 'Lag consumer Kafka & jumlah DLQ'], 'orders, products, metrik Kafka/Prometheus'),
  ],
})

// ---------------------------------------------------------------- FINTECH WALLET
export const walletArch = (): Architecture => ({
  tables: [
    tb('customers', 'Nasabah (individu / merchant).', [PK, 'phone|varchar|UNIQUE NOT NULL', 'full_name|varchar|', 'type|varchar|CUSTOMER / MERCHANT', 'kyc_tier|int|0 / 1 / 2', 'pin_hash|varchar|', 'status|varchar|ACTIVE / FROZEN / CLOSED', TS]),
    tb('kyc_submissions', 'Pengajuan KYC (data pribadi terenkripsi).', [PK, 'customer_id|uuid|FK customers.id NOT NULL', 'provider_ref|varchar|', 'score|numeric|', 'status|varchar|PENDING / AUTO_PASSED / MANUAL_REVIEW / APPROVED / REJECTED', 'reviewer_id|uuid|', 'doc_ref|varchar|lokasi dokumen terenkripsi', TS]),
    tb('wallets', 'Dompet per customer per mata uang.', [PK, 'customer_id|uuid|FK customers.id NOT NULL', 'currency|varchar|NOT NULL', 'account_id|uuid|FK ledger_accounts.id NOT NULL', 'status|varchar|'], 'UNIQUE(customer_id, currency)'),
    ...LEDGER,
    tb('topups', 'Top-up via VA.', [PK, 'wallet_id|uuid|FK wallets.id NOT NULL', 'gateway|varchar|', 'va_number|varchar|', 'gateway_ref|varchar|UNIQUE', 'amount|bigint|NOT NULL', 'status|varchar|PENDING / PAID / EXPIRED', 'expires_at|timestamptz|', TS]),
    tb('transfers', 'Transfer antar wallet / bayar merchant.', [PK, 'from_wallet_id|uuid|FK wallets.id NOT NULL', 'to_wallet_id|uuid|FK wallets.id NOT NULL', 'amount|bigint|NOT NULL', 'fee|bigint|default 0', 'status|varchar|COMPLETED / FAILED / REVERSED', 'idempotency_key|varchar|UNIQUE NOT NULL', TS], 'INDEX(from_wallet_id, created_at)\nINDEX(to_wallet_id, created_at)'),
    tb('disbursements', 'Penarikan ke bank.', [PK, 'wallet_id|uuid|FK wallets.id NOT NULL', 'bank_code|varchar|', 'account_no|varchar|terenkripsi', 'amount|bigint|NOT NULL', 'status|varchar|HELD / APPROVED / SENT / SUCCESS / FAILED', 'gateway_ref|varchar|UNIQUE', 'approved_by|uuid|', TS]),
    tb('reconciliation_runs', 'Satu proses rekonsiliasi per periode.', [PK, 'source|varchar|gateway / bank', 'period|date|NOT NULL', 'status|varchar|RUNNING / MATCHED / HAS_DIFF / CLOSED', TS]),
    tb('reconciliation_items', 'Selisih / item hasil pencocokan.', [PK, 'run_id|uuid|FK reconciliation_runs.id NOT NULL', 'gateway_ref|varchar|', 'category|varchar|MISSING_LEDGER / MISSING_SOURCE / AMOUNT_DIFF / DUPLICATE', 'amount_source|bigint|', 'amount_ledger|bigint|', 'resolution|varchar|']),
    tb('risk_events', 'Sinyal risiko & keputusan.', [PK, 'customer_id|uuid|FK customers.id NOT NULL', 'type|varchar|', 'score|int|', 'decision|varchar|ALLOW / STEP_UP / BLOCK', TS]),
    INBOX, OUTBOX, AUDIT,
  ],
  redis: [
    rk('otp:{phone}', 'hash (hash OTP, percobaan)', '5 menit', 'OTP registrasi / login'),
    rk('rl:otp:{phone}', 'counter', '1 jam', 'Rate limit pengiriman OTP'),
    rk('idempotency:{key}', 'string', '24 jam', 'Hasil request transfer/top-up agar aman diulang'),
    rk('limit:daily:{walletId}:{yyyymmdd}', 'counter', 'sampai akhir hari', 'Akumulasi limit transaksi harian'),
    rk('pin:fail:{customerId}', 'counter', '30 menit', 'Hitung salah PIN, kunci sementara'),
    rk('lock:wallet:{walletId}', 'string NX', '10 detik', 'Serialisasi operasi saldo (selain lock DB)'),
    rk('balance:{walletId}', 'string', '30 detik', 'Cache saldo untuk tampilan (bukan untuk keputusan)'),
  ],
  kafka: [
    kt('kyc.approved', 'KYC Service', ['Wallet Service', 'Notification'], 'customer_id', '{ customer_id, tier }'),
    kt('topup.confirmed', 'Topup Service', ['Notification', 'Risk', 'Analytics'], 'wallet_id', '{ topup_id, wallet_id, amount, gateway_ref }'),
    kt('transfer.completed', 'Transfer Service', ['Notification', 'Risk', 'Statement Builder'], 'from_wallet_id', '{ transfer_id, from, to, amount, fee }', 'Key = wallet pengirim agar urutan per wallet terjaga'),
    kt('disbursement.requested', 'Payout Service', ['Disbursement Worker', 'Risk'], 'disbursement_id', '{ disbursement_id, wallet_id, amount }'),
    kt('disbursement.completed', 'Payout Service', ['Ledger Finalizer', 'Notification'], 'disbursement_id', '{ disbursement_id, status }'),
    kt('risk.flagged', 'Risk Service', ['Compliance Queue', 'Notification (Ops)'], 'customer_id', '{ customer_id, type, score }'),
    kt('recon.mismatch', 'Reconciliation Job', ['Finance Ticketing'], 'run_id', '{ run_id, item_id, category }'),
    kt('transfer.completed.dlq', 'Consumer error handler', ['Ops (alert)'], 'transfer_id', '{ original_event, error, attempts }'),
  ],
  dashboards: [
    dsh('Dompet Saya', 'Customer, Merchant', 'Saldo dan mutasi.', ['Saldo & limit sisa hari ini', 'Mutasi (filter tanggal, jenis, status)', 'Detail transaksi + bukti', 'Top-up, transfer, tarik saldo'], 'wallets, ledger_entries (milik sendiri)'),
    dsh('Dashboard Merchant', 'Merchant', 'Pantau pembayaran masuk.', ['Transaksi masuk real-time', 'Ringkasan harian & fee', 'Saldo & riwayat penarikan', 'Unduh laporan settlement'], 'transfers, disbursements, ledger_entries'),
    dsh('Transaction Explorer', 'Ops Admin, Finance', 'TEMPAT MELIHAT SEMUA TRANSAKSI & posisinya.', ['Cari by transaction id / gateway_ref / nomor VA / nomor HP', 'Status & posisi transaksi (diterima, divalidasi, ledger, notifikasi)', 'Timeline event + payload webhook mentah', 'Transaksi tertahan (stuck) lebih dari N menit', 'Aksi terbatas: replay webhook, tandai anomali (tercatat audit, maker-checker)'], 'transfers, topups, disbursements, webhook_inbox, ledger_entries, audit_logs'),
    dsh('Compliance & AML', 'Compliance Officer', 'Antrian review.', ['Antrian KYC manual', 'Alert risiko / AML', 'Case management + catatan keputusan', 'Daftar akun dibekukan'], 'kyc_submissions, risk_events, audit_logs'),
    dsh('Rekonsiliasi & Treasury', 'Finance', 'Pastikan uang cocok.', ['Hasil rekonsiliasi harian (matched / selisih)', 'Antrian koreksi menunggu checker', 'Posisi akun clearing per gateway', 'Batch disbursement menunggu approval'], 'reconciliation_runs/items, ledger_accounts, disbursements'),
  ],
})

// ---------------------------------------------------------------- CRYPTO
export const cryptoArch = (): Architecture => ({
  tables: [
    tb('users', 'Nasabah & staf.', [PK, 'email|varchar|UNIQUE NOT NULL', 'password_hash|varchar|NOT NULL', 'role|varchar|user / compliance / treasury / ops / admin', 'kyc_level|int|', 'twofa_secret|varchar|terenkripsi', TS]),
    tb('deposit_addresses', 'Alamat deposit per user per jaringan.', [PK, 'user_id|uuid|FK users.id NOT NULL', 'chain|varchar|NOT NULL', 'address|varchar|NOT NULL', 'memo_tag|varchar|', 'derivation_path|varchar|NOT NULL'], 'UNIQUE(chain, address)\nUNIQUE(user_id, chain)'),
    tb('chain_txs', 'Transaksi on-chain yang terdeteksi.', [PK, 'chain|varchar|NOT NULL', 'txid|varchar|NOT NULL', 'log_index|int|default 0', 'address|varchar|', 'amount|numeric(38,0)|satuan terkecil', 'confirmations|int|', 'status|varchar|DETECTED / CONFIRMED / ORPHANED'], 'UNIQUE(chain, txid, log_index)'),
    tb('deposits', 'Deposit yang dikreditkan.', [PK, 'user_id|uuid|FK users.id NOT NULL', 'chain_tx_id|uuid|FK chain_txs.id UNIQUE NOT NULL', 'status|varchar|PENDING / AML_REVIEW / CREDITED / HELD', TS]),
    tb('withdrawals', 'Penarikan.', [PK, 'user_id|uuid|FK users.id NOT NULL', 'chain|varchar|NOT NULL', 'to_address|varchar|NOT NULL', 'amount|numeric(38,0)|NOT NULL', 'fee|numeric(38,0)|', 'status|varchar|REQUESTED / HELD / APPROVED / SIGNED / BROADCAST / CONFIRMED / REJECTED / FAILED', 'txid|varchar|', 'idempotency_key|varchar|UNIQUE NOT NULL', TS], 'INDEX(status, created_at)'),
    tb('withdrawal_whitelist', 'Alamat tujuan terdaftar.', [PK, 'user_id|uuid|FK users.id NOT NULL', 'chain|varchar|', 'address|varchar|', 'active_at|timestamptz|cooling period']),
    tb('aml_alerts', 'Alert AML / Travel Rule.', [PK, 'subject_type|varchar|deposit / withdrawal', 'subject_id|uuid|', 'risk_score|int|', 'status|varchar|OPEN / CLEARED / ESCALATED', 'reviewer_id|uuid|FK users.id']),
    ...LEDGER, OUTBOX, AUDIT,
  ],
  redis: [
    rk('session:{userId}', 'hash', '7 hari', 'Sesi'),
    rk('twofa:fail:{userId}', 'counter', '15 menit', 'Percobaan 2FA salah'),
    rk('price:{pair}', 'string', '2 detik', 'Harga referensi terbaru (untuk tampilan)'),
    rk('idempotency:{key}', 'string', '24 jam', 'Idempotensi permintaan withdraw'),
    rk('lock:withdraw:{userId}', 'string NX', '30 detik', 'Satu permintaan penarikan per user pada satu waktu'),
    rk('chain:head:{chain}', 'string', '10 detik', 'Tinggi blok terakhir untuk hitung konfirmasi'),
  ],
  kafka: [
    kt('chain.tx.detected', 'Indexer', ['Deposit Service'], 'address', '{ chain, txid, log_index, address, amount }'),
    kt('deposit.confirmed', 'Deposit Service', ['AML Service', 'Ledger Service'], 'user_id', '{ deposit_id, user_id, amount }'),
    kt('aml.flagged', 'AML Service', ['Compliance Queue'], 'subject_id', '{ subject_type, subject_id, score }'),
    kt('withdrawal.requested', 'Withdrawal Service', ['Risk Service', 'Ledger Service'], 'withdrawal_id', '{ withdrawal_id, user_id, amount, to }'),
    kt('withdrawal.approved', 'Compliance / Risk', ['Signer Gateway'], 'withdrawal_id', '{ withdrawal_id }'),
    kt('withdrawal.broadcast', 'Signer Gateway', ['Chain Monitor'], 'withdrawal_id', '{ withdrawal_id, txid }'),
    kt('withdrawal.confirmed', 'Chain Monitor', ['Ledger Service', 'Notification'], 'withdrawal_id', '{ withdrawal_id, txid, confirmations }'),
  ],
  dashboards: [
    dsh('Aset Saya', 'User', 'Saldo dan riwayat.', ['Saldo per aset', 'Riwayat deposit & penarikan + status konfirmasi', 'Alamat deposit & whitelist penarikan', 'Pengaturan 2FA'], 'ledger_accounts, deposits, withdrawals (milik sendiri)'),
    dsh('Review AML', 'Compliance', 'Antrian transaksi berisiko.', ['Alert terbuka + skor risiko', 'Detail transaksi & riwayat alamat', 'Approve / tolak penarikan (four-eyes)', 'Catatan keputusan & laporan'], 'aml_alerts, deposits, withdrawals, audit_logs'),
    dsh('Treasury', 'Treasury, Admin', 'Posisi dana.', ['Saldo hot / warm / cold per aset', 'Rekomendasi sweep & top-up hot wallet', 'Selisih ledger vs saldo on-chain', 'Antrian penarikan menunggu tanda tangan'], 'ledger_accounts, snapshot saldo on-chain'),
    dsh('Pelacak Transaksi', 'Ops, Finance', 'TEMPAT MELIHAT TRANSAKSI & posisinya on-chain.', ['Cari by txid / alamat / user / withdrawal id', 'Status on-chain: konfirmasi, reorg, fee stuck', 'Timeline: request -> approval -> tanda tangan -> broadcast -> konfirmasi', 'Aksi terbatas: speed-up / replace-by-fee (tercatat audit)'], 'chain_txs, withdrawals, deposits, audit_logs'),
  ],
})

// ---------------------------------------------------------------- PAYMENT GATEWAY
export const paymentArch = (): Architecture => ({
  tables: [
    tb('orders', 'Order merchant.', [PK, 'order_no|varchar|UNIQUE NOT NULL', 'customer_id|uuid|', 'amount|bigint|NOT NULL', 'status|varchar|PENDING / PAID / EXPIRED / FAILED / REFUNDED', TS], 'INDEX(status, created_at)'),
    tb('payments', 'Percobaan bayar per gateway.', [PK, 'order_id|uuid|FK orders.id NOT NULL', 'provider|varchar|midtrans / xendit / doku', 'provider_ref|varchar|(order_id / payment_session_id / invoice_number)', 'payment_url|text|', 'status|varchar|PENDING / PAID / EXPIRED / FAILED', 'raw_status|varchar|status asli dari gateway', 'expires_at|timestamptz|', 'paid_at|timestamptz|', TS], 'UNIQUE(provider, provider_ref)'),
    INBOX,
    tb('refunds', 'Refund.', [PK, 'payment_id|uuid|FK payments.id NOT NULL', 'amount|bigint|NOT NULL', 'refund_key|varchar|UNIQUE NOT NULL', 'status|varchar|REQUESTED / SUCCESS / FAILED', TS]),
    tb('reconciliation_items', 'Selisih hasil rekon harian.', [PK, 'payment_id|uuid|FK payments.id', 'provider_status|varchar|', 'ledger_status|varchar|', 'category|varchar|', 'resolved_at|timestamptz|']),
    ...LEDGER, OUTBOX, AUDIT,
  ],
  redis: [
    rk('idempotency:{key}', 'string', '24 jam', 'Cegah order / payment ganda'),
    rk('lock:order:{orderId}', 'string NX', '30 detik', 'Serialisasi proses webhook & status check untuk satu order'),
    rk('webhook:seen:{provider}:{dedupeKey}', 'string NX', '48 jam', 'Dedupe cepat sebelum cek DB'),
    rk('rl:api:{ip}', 'counter', '1 menit', 'Rate limit endpoint publik'),
  ],
  kafka: [
    kt('payment.completed', 'Payment Service', ['Order Service', 'Notification', 'Ledger'], 'order_id', '{ order_id, payment_id, provider, amount }'),
    kt('payment.expired', 'Payment Service', ['Order Service'], 'order_id', '{ order_id, payment_id }'),
    kt('payment.refunded', 'Payment Service', ['Order Service', 'Ledger'], 'payment_id', '{ payment_id, amount }'),
    kt('webhook.failed', 'Webhook Handler', ['Ops alert'], 'provider', '{ provider, reason, inbox_id }', 'Signature gagal / payload tidak dikenal'),
  ],
  dashboards: [
    dsh('Transaksi Pembayaran', 'Finance, Admin', 'TEMPAT MELIHAT TRANSAKSI per gateway dan statusnya.', ['Daftar transaksi: filter provider (Midtrans / Xendit / DOKU), status, tanggal, metode bayar', 'Cari by order_no / provider_ref / nominal', 'Detail: status internal vs status gateway, timeline webhook, refund', 'Ringkasan: success rate per provider, nominal, biaya'], 'orders, payments, refunds (read replica)'),
    dsh('Monitor Webhook', 'Ops, Admin', 'Kesehatan integrasi.', ['Webhook masuk per provider (sukses / signature gagal / belum diproses)', 'Replay webhook dari payload mentah', 'Order PENDING melewati batas (butuh cek status API)'], 'webhook_inbox, payments'),
    dsh('Rekonsiliasi', 'Finance', 'Selisih harian.', ['Hasil rekon per provider', 'Item selisih + status penyelesaian', 'Unduh laporan'], 'reconciliation_items, ledger_entries'),
  ],
})
