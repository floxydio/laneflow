import type { Actor } from './types'

type Role = Partial<Actor>
const role = (jobdesc: string, responsibilities: string[], can: string[], cannot: string[]): Role => ({ jobdesc, responsibilities: responsibilities.join('\n'), can: can.join('\n'), cannot: cannot.join('\n') })
const sys = (jobdesc: string, responsibilities: string[]): Role => ({ jobdesc, responsibilities: responsibilities.join('\n'), can: 'Baca/tulis database & event sesuai domain', cannot: 'Menerima input tanpa validasi & otorisasi' })
const ext = (jobdesc: string, responsibilities: string[]): Role => ({ jobdesc, responsibilities: responsibilities.join('\n'), can: '-', cannot: 'Dipercaya tanpa verifikasi (signature / IP allowlist / konfirmasi status via API)' })

/** Role eCommerce marketplace, dipakai template eCommerce. */
export const ECOM_ROLES: Record<string, Role> = {
  Customer: role('Pembeli.', ['Mencari & memilih produk', 'Checkout & membayar', 'Melacak pesanan, mengajukan retur, memberi ulasan'], ['Melihat pesanan sendiri', 'Membatalkan order sebelum dikemas'], ['Mengubah harga / status order', 'Melihat data customer lain']),
  Seller: role('Pemilik toko.', ['Mengelola produk & stok', 'Mengonfirmasi & memproses pesanan masuk', 'Memantau saldo & payout'], ['CRUD produk miliknya', 'Melihat order toko miliknya'], ['Melihat data toko lain', 'Mengubah komisi / fee']),
  Admin: role('Operasional & moderasi platform.', ['Moderasi produk & toko', 'Memantau kesehatan platform (order stuck, SLA, lag Kafka)'], ['Approve / tolak produk', 'Suspend toko'], ['Mengubah ledger', 'Menyetujui payout (tugas Finance)']),
  'Warehouse Staff': role('Staf gudang / fulfillment.', ['Picking & packing', 'Cetak label & serah terima ke kurir', 'Inspeksi barang retur'], ['Melihat tugas gudang', 'Update status fulfillment'], ['Melihat data pembayaran', 'Mengubah harga / stok master']),
  'Customer Support': role('Layanan pelanggan.', ['Menangani komplain & retur', 'Menelusuri status pesanan & pengiriman', 'Memperbaiki alamat / masalah pengiriman'], ['Lookup order & AWB', 'Approve / tolak retur sesuai kebijakan'], ['Refund di luar kebijakan', 'Melihat data kartu / rekening']),
  Finance: role('Keuangan.', ['Memantau transaksi & rekonsiliasi', 'Approve batch payout seller'], ['Melihat semua transaksi', 'Approve payout (maker-checker)'], ['Mengubah status order', 'Mengedit entry ledger lama']),
  'Backend System': sys('Service order, inventory, payment, shipping, notifikasi.', ['Reservasi stok atomik', 'Orkestrasi event (Kafka)', 'Memproses webhook pembayaran & pengiriman']),
  Courier: ext('Jasa pengiriman (JNE / J&T, langsung atau lewat agregator).', ['Pickup & pengantaran', 'Mengirim update status / tracking']),
  'Payment Gateway': ext('Pemrosesan pembayaran & disbursement (Midtrans / Xendit / DOKU).', ['Memproses pembayaran', 'Mengirim webhook', 'Menjalankan disbursement']),
  'Biteship (Agregator)': ext('Agregator kurir: satu API untuk JNE, J&T, dan kurir lain.', ['Rates, booking, tracking, dan webhook status']),
}
