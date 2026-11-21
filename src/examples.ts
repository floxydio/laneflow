import { buildProject, type ExampleSpec } from './build'
import { TEMPLATES } from './templates'
import { cryptoArch, ecomArch, lmsArch, paymentArch, walletArch } from './arch'
import type { Actor, Project } from './types'

type Role = Partial<Actor>
const role = (jobdesc: string, responsibilities: string[], can: string[], cannot: string[]): Role => ({ jobdesc, responsibilities: responsibilities.join('\n'), can: can.join('\n'), cannot: cannot.join('\n') })
const sys = (jobdesc: string, responsibilities: string[]): Role => ({ jobdesc, responsibilities: responsibilities.join('\n'), can: 'Baca/tulis database & event sesuai domain', cannot: 'Menerima input tanpa validasi & otorisasi' })
const ext = (jobdesc: string, responsibilities: string[]): Role => ({ jobdesc, responsibilities: responsibilities.join('\n'), can: '-', cannot: 'Dipercaya tanpa verifikasi signature / konfirmasi status' })

export const EXAMPLES: ExampleSpec[] = [
  {
    id: 'lms', name: 'Contoh: Learning Management System (LMS)',
    desc: 'Platform kursus online: katalog, pembayaran, belajar & progres, quiz, publish kursus, sertifikat, refund.',
    businessContext: 'LMS berbayar dengan banyak instruktur. Student membeli kursus, menonton video yang diamankan, mengerjakan quiz, dan mendapat sertifikat. Instruktur membuat kursus yang direview admin sebelum tayang dan mendapat bagi hasil. Finance memantau transaksi, refund, dan payout. Event penting (enrollment, selesai kursus) lewat Kafka; Redis untuk cache katalog, progres, dan timer quiz.',
    templates: ['auth', 'lms-enroll', 'midtrans', 'lms-learn', 'lms-quiz', 'lms-publish', 'lms-cert', 'lms-refund'],
    stack: { web: 'nextjs', mobile: 'flutter', backend: 'nestjs', database: 'postgres', infra: 'terraform-aws', extras: ['auth-jwt', 'redis', 'kafka', 's3', 'webhook', 'outbox', 'ledger', 'notif', 'audit', 'openapi', 'observability', 'cicd', 'e2e'] },
    arch: lmsArch,
    alias: { User: 'Student', Customer: 'Student', Midtrans: 'Payment Gateway' },
    actorNotes: {
      Student: role('Peserta yang membeli dan mengikuti kursus.', ['Mendaftar & membayar kursus', 'Menonton materi dan mengerjakan quiz', 'Mengunduh sertifikat'], ['Melihat kursus & progres sendiri', 'Mengajukan refund sesuai kebijakan'], ['Melihat data student lain', 'Mengakses kursus yang belum dibayar']),
      Instructor: role('Pembuat dan pengelola kursus.', ['Membuat kurikulum & mengunggah video', 'Menilai esai', 'Menjawab pertanyaan student'], ['Mengedit kursus miliknya', 'Melihat statistik & pendapatan kursusnya'], ['Mempublikasikan kursus tanpa review admin', 'Melihat data pribadi student di luar kursusnya']),
      Admin: role('Moderator & operasional platform.', ['Review kursus sebelum tayang', 'Menindak konten bermasalah', 'Mengelola akun'], ['Publish / tolak kursus', 'Suspend akun'], ['Mengubah nominal transaksi', 'Menghapus data ledger']),
      Finance: role('Pengelola keuangan.', ['Memantau transaksi & rekonsiliasi', 'Menyetujui refund', 'Menjalankan payout instruktur'], ['Melihat seluruh transaksi', 'Approve refund & payout'], ['Mengedit konten kursus', 'Mengubah entry ledger (hanya entry koreksi lewat maker-checker)']),
      'Backend System': sys('API, worker, dan consumer Kafka platform.', ['Otorisasi akses kursus', 'Memproses webhook pembayaran', 'Menghitung progres & menerbitkan sertifikat']),
      'Payment Gateway': ext('Pihak ketiga pemrosesan pembayaran.', ['Memproses pembayaran', 'Mengirim webhook status']),
      'Video / CDN': ext('Penyimpanan, transcoding, dan distribusi video.', ['Transcode HLS', 'Mengirim video via signed URL']),
    },
  },
  {
    id: 'ecommerce', name: 'Contoh: eCommerce Marketplace',
    desc: 'Marketplace multi-seller: checkout, stok atomik, fulfillment, retur, listing & moderasi, settlement seller.',
    businessContext: 'Marketplace dengan banyak seller. Customer berbelanja, membayar lewat gateway, pesanan dikemas gudang dan dikirim kurir. Stok dijaga atomik (Redis + DB) agar tidak oversell. Antar service berkomunikasi lewat Kafka dengan outbox dan consumer idempotent. Finance memantau semua transaksi dan membayar seller setelah masa retur berakhir.',
    templates: ['auth', 'ecom-checkout', 'midtrans', 'ecom-fulfillment', 'ecom-return', 'ecom-listing', 'ecom-settlement'],
    stack: { web: 'nextjs', mobile: 'flutter', backend: 'go', database: 'postgres', infra: 'k8s', extras: ['auth-jwt', 'redis', 'kafka', 'outbox', 'webhook', 'ledger', 's3', 'notif', 'audit', 'openapi', 'observability', 'cicd', 'e2e'] },
    arch: ecomArch,
    alias: { User: 'Customer', Midtrans: 'Payment Gateway' },
    actorNotes: {
      Customer: role('Pembeli.', ['Memilih produk & checkout', 'Membayar', 'Mengajukan retur / komplain'], ['Melihat pesanan sendiri', 'Membatalkan order sebelum dikemas'], ['Mengubah harga / status order', 'Melihat data customer lain']),
      Seller: role('Pemilik toko.', ['Mengelola produk & stok', 'Memproses pesanan masuk', 'Memantau saldo & payout'], ['CRUD produk miliknya', 'Melihat order toko miliknya'], ['Melihat data toko lain', 'Mengubah komisi / fee']),
      Admin: role('Operasional & moderasi.', ['Moderasi produk', 'Menangani toko bermasalah', 'Memantau kesehatan platform'], ['Approve / tolak produk', 'Suspend toko'], ['Mengubah ledger', 'Menyetujui payout (tugas Finance)']),
      'Warehouse Staff': role('Staf gudang.', ['Picking & packing', 'Serah terima ke kurir', 'Inspeksi barang retur'], ['Melihat tugas gudang', 'Update status fulfillment'], ['Melihat data pembayaran', 'Mengubah harga / stok master']),
      'Customer Support': role('Layanan pelanggan.', ['Menangani komplain & retur', 'Menelusuri status pesanan'], ['Lookup order', 'Approve / tolak retur sesuai kebijakan'], ['Refund di luar kebijakan', 'Melihat data kartu / rekening']),
      Finance: role('Keuangan.', ['Memantau transaksi & rekonsiliasi', 'Approve batch payout seller'], ['Melihat semua transaksi', 'Approve payout (maker-checker)'], ['Mengubah status order', 'Mengedit entry ledger lama']),
      'Backend System': sys('Service order, inventory, payment, fulfillment, notifikasi.', ['Reservasi stok atomik', 'Orkestrasi event (saga)', 'Memproses webhook']),
      Courier: ext('Jasa pengiriman.', ['Pickup & pengantaran', 'Mengirim webhook tracking']),
      'Payment Gateway': ext('Pemrosesan pembayaran & disbursement.', ['Memproses pembayaran', 'Mengirim webhook', 'Menjalankan disbursement']),
    },
  },
  {
    id: 'wallet', name: 'Contoh: Fintech E-Wallet',
    desc: 'Dompet digital: KYC, top-up VA, transfer P2P, penarikan ke bank, dan rekonsiliasi harian dengan ledger double-entry.',
    businessContext: 'E-wallet berlisensi: nasabah mendaftar dengan KYC bertingkat, mengisi saldo via virtual account, mentransfer, dan menarik ke bank. Semua pergerakan uang dicatat di ledger double-entry yang immutable. Risk engine menilai tiap transaksi, compliance meninjau kasus berisiko, dan Finance merekonsiliasi dengan gateway/bank setiap hari. Patuhi regulasi lokal (KYC/AML, perlindungan data).',
    templates: ['auth', 'fin-kyc', 'fin-topup', 'midtrans', 'fin-transfer', 'fin-payout', 'fin-recon'],
    stack: { web: 'react-vite', mobile: 'flutter', backend: 'go', database: 'postgres', infra: 'terraform-aws', extras: ['auth-jwt', 'redis', 'kafka', 'outbox', 'webhook', 'ledger', 'audit', 'notif', 'openapi', 'observability', 'cicd', 'e2e'] },
    arch: walletArch,
    alias: { User: 'Customer', Midtrans: 'Bank / Payment Gateway' },
    actorNotes: {
      Customer: role('Nasabah individu.', ['Registrasi & KYC', 'Top-up, transfer, tarik saldo'], ['Transaksi sesuai limit tier', 'Melihat mutasi sendiri'], ['Melebihi limit tier', 'Melihat data nasabah lain']),
      Merchant: role('Pelaku usaha penerima pembayaran.', ['Menerima pembayaran', 'Menarik saldo ke bank'], ['Melihat transaksi masuk', 'Mengajukan penarikan'], ['Menarik ke rekening atas nama berbeda dari KYC']),
      'Ops Admin': role('Operasional transaksi.', ['Menelusuri transaksi bermasalah', 'Replay webhook yang gagal'], ['Melihat transaction explorer', 'Replay / tandai anomali (tercatat audit)'], ['Mengubah saldo langsung', 'Menyetujui keputusan compliance']),
      'Compliance Officer': role('Kepatuhan KYC/AML.', ['Review KYC manual & screening', 'Menangani alert risiko'], ['Approve / tolak KYC', 'Membekukan akun'], ['Melakukan transaksi atas nama nasabah', 'Mengubah ledger']),
      Finance: role('Keuangan & rekonsiliasi.', ['Rekonsiliasi harian', 'Approve penarikan besar & koreksi'], ['Melihat ledger & rekon', 'Approve sebagai checker'], ['Menjadi maker dan checker untuk item yang sama']),
      'Backend System': sys('Service wallet, ledger, risk, notifikasi.', ['Eksekusi transaksi atomik', 'Penilaian risiko', 'Memproses webhook']),
      'Bank / Payment Gateway': ext('Penyedia VA, kirim dana, dan laporan settlement.', ['Callback pembayaran VA', 'Disbursement', 'Laporan harian']),
      'KYC Provider': ext('Penyedia verifikasi identitas.', ['Verifikasi data kependudukan', 'Liveness & face match']),
    },
  },
  {
    id: 'crypto', name: 'Contoh: Fintech Kripto (custodial)',
    desc: 'Deposit & penarikan aset kripto dengan ledger double-entry, AML, dan penandatanganan HSM/MPC.',
    businessContext: 'Platform kripto custodial: user mendeposit dan menarik aset. Setiap pergerakan dana tercatat di ledger double-entry, private key terpisah di HSM/MPC, dan transaksi berisiko ditinjau tim compliance. Patuhi regulasi lokal (KYC/AML, Travel Rule).',
    templates: ['auth', 'crypto-deposit', 'crypto-withdraw'],
    stack: { web: 'nextjs', mobile: 'flutter', backend: 'nestjs', database: 'postgres', infra: 'terraform-aws', extras: ['auth-jwt', 'ledger', 'outbox', 'queue', 'kafka', 'redis', 'audit', 'observability', 'openapi', 'cicd'] },
    arch: cryptoArch,
    alias: { 'Backend System': 'Wallet Service' },
    actorNotes: {
      User: role('Nasabah yang mendeposit dan menarik aset.', ['Meminta alamat deposit', 'Mengajukan penarikan'], ['Melihat saldo sendiri', 'Mengajukan penarikan ke alamat whitelist'], ['Menyetujui penarikan sendiri']),
      Compliance: role('Meninjau transaksi berisiko & menyetujui penarikan besar.', ['Review AML', 'Four-eyes approval'], ['Approve / reject penarikan', 'Menahan dana'], ['Mengubah ledger langsung']),
      'Wallet Service': sys('Service dompet: alamat deposit, konfirmasi, validasi & eksekusi penarikan.', ['Derivasi alamat deposit', 'Menghitung konfirmasi', 'Validasi 2FA, whitelist, limit']),
      'Ledger Service': sys('Pencatatan saldo double-entry (immutable).', ['Kredit deposit', 'Hold & finalisasi penarikan']),
      'Blockchain Node / Indexer': ext('Node / indexer jaringan blockchain.', ['Mendeteksi transaksi masuk', 'Broadcast & memantau konfirmasi']),
      'HSM / MPC Signer': ext('Penandatangan transaksi; private key tidak pernah keluar.', ['Menandatangani transaksi yang disetujui']),
    },
  },
  {
    id: 'payment-id', name: 'Contoh: Payment Gateway Indonesia',
    desc: 'Integrasi Midtrans, Xendit, dan DOKU: webhook, signature, rekonsiliasi.',
    businessContext: 'Merchant online menerima pembayaran lewat satu atau lebih payment gateway lokal. Backend harus memastikan status order hanya berubah setelah pembayaran terverifikasi, tahan terhadap webhook ganda / terlambat / hilang, dan nominal tidak pernah dipercaya dari client.',
    templates: ['auth', 'midtrans', 'xendit', 'doku'],
    stack: { web: 'nextjs', mobile: '', backend: 'go', database: 'postgres', infra: 'docker', extras: ['auth-jwt', 'redis', 'webhook', 'ledger', 'queue', 'openapi', 'audit', 'cicd'] },
    arch: paymentArch,
    alias: { User: 'Customer' },
    actorNotes: {
      Customer: role('Pembeli yang membayar order.', ['Memilih metode bayar', 'Menyelesaikan pembayaran'], ['Melihat order sendiri'], ['Mengubah nominal / status order']),
      'Backend System': sys('API merchant: membuat order, memanggil gateway, memproses webhook, rekonsiliasi.', ['Membuat sesi pembayaran', 'Verifikasi webhook', 'Rekonsiliasi pending']),
      Midtrans: ext('Payment gateway (Snap).', ['Halaman pembayaran', 'HTTP notification']),
      Xendit: ext('Payment gateway (Payment Sessions).', ['Payment link', 'Webhook']),
      DOKU: ext('Payment gateway (Checkout).', ['Halaman pembayaran', 'Notifikasi HTTP']),
    },
  },
]

export const buildExample = (id: string): Project | null => {
  const s = EXAMPLES.find((x) => x.id === id)
  return s ? buildProject(s, TEMPLATES) : null
}
