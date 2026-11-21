import type { Actor, Flow, Project, StepKind, StepNode } from './types'

const id = () => Math.random().toString(36).slice(2, 10)
const LANE_H = 180
const laneY = (i: number) => i * LANE_H + 45

export function seedProject(): Project {
  const mk = (name: string, kind: Actor['kind'], color: string, jobdesc: string, responsibilities: string, can: string, cannot: string): Actor => ({
    id: id(), name, kind, color, jobdesc, responsibilities, can, cannot,
  })
  const customer = mk('Customer', 'human', '#6366f1', 'Pembeli yang memesan produk lewat aplikasi.', 'Memilih produk\nMengisi alamat\nMembayar', 'Membuat order\nMelihat status order sendiri', 'Melihat order orang lain\nMengubah harga')
  const admin = mk('Admin Toko', 'human', '#10b981', 'Mengelola stok & pengiriman.', 'Memverifikasi order\nMengemas barang\nInput resi', 'Melihat semua order\nUpdate status kirim', 'Refund tanpa approval owner')
  const sys = mk('Backend System', 'system', '#f59e0b', 'API & worker yang memproses order.', 'Validasi stok\nMembuat invoice\nMengirim notifikasi', 'Baca/tulis DB', '-')
  const pay = mk('Payment Gateway', 'external', '#ef4444', 'Layanan pihak ketiga (Midtrans/Xendit).', 'Memproses pembayaran\nMengirim webhook', '-', '-')
  const actors = [customer, admin, sys, pay]
  const li = (a: Actor) => actors.indexOf(a)

  const steps: { key: string; a: Actor; kind: StepKind; t: string; d: string; extra?: Partial<StepNode['data']> }[] = [
    { key: 's', a: customer, kind: 'start', t: 'Checkout', d: 'Customer menekan tombol checkout dari keranjang.' },
    { key: 'v', a: sys, kind: 'system', t: 'Validasi stok & harga', d: 'Cek stok tiap item dan hitung ulang total di server.', extra: { input: 'cart_id, address_id', output: 'order draft', rules: 'Stok >= qty. Harga selalu dari DB, bukan dari client.', errors: 'Stok kurang -> 409 + daftar item bermasalah', techRef: 'POST /orders' } },
    { key: 'ok', a: sys, kind: 'decision', t: 'Stok cukup?', d: '' },
    { key: 'inv', a: sys, kind: 'data', t: 'Buat order & invoice', d: 'Simpan order status PENDING_PAYMENT.', extra: { output: 'order_id, payment_url', techRef: 'table orders, invoices' } },
    { key: 'pay', a: pay, kind: 'external', t: 'Proses pembayaran', d: 'Customer membayar di halaman gateway.', extra: { sla: 'Expire 24 jam' } },
    { key: 'wh', a: sys, kind: 'system', t: 'Terima webhook', d: 'Verifikasi signature lalu update status PAID.', extra: { rules: 'Idempotent berdasarkan payment_id', errors: 'Signature invalid -> 401, log audit', techRef: 'POST /webhooks/payment' } },
    { key: 'pack', a: admin, kind: 'action', t: 'Kemas & input resi', d: 'Admin mengemas barang dan menginput nomor resi.', extra: { sla: 'Maks 1x24 jam' } },
    { key: 'done', a: customer, kind: 'end', t: 'Terima barang', d: 'Order selesai.' },
    { key: 'fail', a: customer, kind: 'end', t: 'Order dibatalkan', d: 'Customer diberi tahu stok tidak cukup.' },
  ]
  const idOf: Record<string, string> = {}
  const nodes: StepNode[] = steps.map((s, i) => {
    idOf[s.key] = id()
    return {
      id: idOf[s.key], type: 'step', position: { x: i * 270, y: laneY(li(s.a)) },
      data: { kind: s.kind, actorId: s.a.id, title: s.t, description: s.d, input: '', output: '', rules: '', errors: '', techRef: '', sla: '', ...s.extra },
    }
  })
  const e = (a: string, b: string, label = '') => ({ id: id(), source: idOf[a], target: idOf[b], sourceHandle: 'r', targetHandle: 'l', label, type: 'smoothstep' })
  const flow: Flow = {
    id: id(), name: 'Checkout & Pembayaran', description: 'Alur dari checkout sampai barang dikirim.', trigger: 'Customer menekan Checkout',
    nodes,
    edges: [e('s', 'v'), e('v', 'ok'), e('ok', 'inv', 'Ya'), e('ok', 'fail', 'Tidak'), e('inv', 'pay'), e('pay', 'wh', 'Bayar'), e('wh', 'pack'), e('pack', 'done')],
  }
  return {
    id: id(), name: 'Contoh: Toko Online', description: 'Contoh project agar kamu langsung paham cara pakai. Hapus kapan saja.',
    businessContext: 'Toko online UMKM dengan pembayaran lewat payment gateway dan pengiriman manual oleh admin.',
    actors, flows: [flow],
    stack: { web: 'nextjs', mobile: 'flutter', backend: 'go', database: 'postgres', infra: 'docker', extras: ['auth-jwt', 'openapi', 'cicd'] },
  }
}
