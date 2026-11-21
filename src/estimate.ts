import type { Project, StepKind, StepNode } from './types'

/* =========================================================================
   Estimasi effort HEURISTIK (hari kerja-orang). Titik awal untuk diskusi,
   bukan janji: kalibrasi dengan faktor produktivitas sesuai pengalamanmu.
   ========================================================================= */

export interface FlowEst { flow: string; steps: number; be: number; fe: number; mobile: number; qa: number; overhead: number; total: number; level: 'Rendah' | 'Sedang' | 'Tinggi'; drivers: string[] }
export interface FoundationEst { item: string; days: number; why: string }
export interface Estimate {
  flows: FlowEst[]; foundation: FoundationEst[]
  flowDays: number; foundationDays: number; subtotal: number
  buffer: number; total: number; min: number; max: number
  factor: number; dayRate: number | null; cost: { min: number; likely: number; max: number } | null
  assumptions: string[]
}

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const BUFFER = 0.15 // manajemen, revisi, hal tak terduga

const W: Record<StepKind, { be: number; fe: number; mobile: number }> = {
  start: { be: 0.25, fe: 0.25, mobile: 0.25 },
  action: { be: 0.25, fe: 0.75, mobile: 0.75 },
  decision: { be: 0.25, fe: 0, mobile: 0 },
  system: { be: 0.75, fe: 0, mobile: 0 },
  data: { be: 0.5, fe: 0, mobile: 0 },
  external: { be: 1.5, fe: 0, mobile: 0 },
  end: { be: 0, fe: 0.1, mobile: 0.1 },
}

function stepCost(n: StepNode) {
  const d = n.data
  const base = W[d.kind]
  const rules = Math.min(1, 0.1 * (lines(d.rules).length + lines(d.errors).length))
  const integ = /webhook|signature|hmac/i.test(d.techRef + ' ' + d.rules) ? 0.5 : 0
  const be = base.be + (d.kind === 'end' || d.kind === 'start' ? 0 : rules + integ)
  return { be, fe: base.fe, mobile: base.mobile, extra: rules + integ }
}

export function estimate(p: Project): Estimate {
  const hasWeb = !!p.stack.web, hasMobile = !!p.stack.mobile
  const factor = Math.min(3, Math.max(0.3, parseFloat(p.meta?.factor ?? '') || 1))
  const rate = parseFloat((p.meta?.dayRate ?? '').replace(/[^0-9.]/g, ''))
  const flows: FlowEst[] = p.flows.filter((f) => f.nodes.length).map((f) => {
    let be = 0, fe = 0, mobile = 0, extra = 0
    f.nodes.forEach((n) => { const c = stepCost(n); be += c.be; if (hasWeb) fe += c.fe; if (hasMobile) mobile += c.mobile; extra += c.extra })
    const qa = 0.25 * (be + fe + mobile)
    const overhead = 0.5
    const total = (be + fe + mobile + qa + overhead) * factor
    const ext = f.nodes.filter((n) => n.data.kind === 'external').length
    const drivers = [`${f.nodes.length} langkah`, ext ? `${ext} integrasi eksternal` : '', extra > 1.5 ? 'banyak aturan & kasus gagal' : ''].filter(Boolean)
    return { flow: f.name, steps: f.nodes.length, be: be * factor, fe: fe * factor, mobile: mobile * factor, qa: qa * factor, overhead: overhead * factor, total, level: total < 4 ? 'Rendah' : total < 9 ? 'Sedang' : 'Tinggi', drivers }
  })
  const ex = new Set(p.stack.extras)
  const nTables = p.architecture?.tables.length ?? 0
  const F: FoundationEst[] = []
  const add = (cond: boolean, item: string, days: number, why: string) => { if (cond) F.push({ item, days: days * factor, why }) }
  add(true, 'Setup project, struktur folder, konfigurasi dasar', 1.5, 'Scaffold sesuai stack, lint, env, logging')
  add(ex.has('auth-jwt'), 'Autentikasi + RBAC', 3, 'Login, refresh token, guard per role')
  add(nTables > 0, 'Skema database & migrasi', Math.max(0.5, Math.round(nTables / 5 * 10) / 10), `${nTables} tabel`)
  add(ex.has('redis'), 'Redis (cache, lock, rate limit)', 1, '')
  add(ex.has('kafka'), 'Kafka (topic, producer, consumer, DLQ)', 2.5, '')
  add(ex.has('outbox'), 'Transactional outbox + idempotent consumer', 1.5, '')
  add(ex.has('webhook'), 'Webhook inbox (verifikasi, dedupe, replay)', 1.5, '')
  add(ex.has('ledger'), 'Ledger double-entry', 3, 'Akun, entry immutable, saldo')
  add(ex.has('search'), 'Search engine & indexer', 2, '')
  add(ex.has('s3'), 'Object storage (presigned upload)', 1, '')
  add(ex.has('notif'), 'Notifikasi (email / push / WA)', 1.5, '')
  add(ex.has('audit'), 'Audit log', 1, '')
  add(ex.has('openapi'), 'Kontrak OpenAPI & dokumentasi API', 1, '')
  add(ex.has('observability'), 'Observability (log, metric, trace, error tracking)', 1.5, '')
  add(ex.has('cicd'), 'CI/CD', 1.5, '')
  add(ex.has('e2e'), 'Kerangka tes E2E', 2, '')
  add(p.stack.infra === 'docker', 'Infra: Docker Compose', 1, '')
  add(p.stack.infra === 'terraform-aws', 'Infra: Terraform + AWS', 4, '')
  add(p.stack.infra === 'k8s', 'Infra: Kubernetes + Helm', 5, '')
  add(p.stack.infra === 'vps', 'Infra: VPS + reverse proxy', 1.5, '')
  const flowDays = flows.reduce((a, f) => a + f.total, 0)
  const foundationDays = F.reduce((a, f) => a + f.days, 0)
  const subtotal = flowDays + foundationDays
  const buffer = subtotal * BUFFER
  const total = subtotal + buffer
  const r = Number.isFinite(rate) && rate > 0 ? rate : null
  return {
    flows, foundation: F, flowDays, foundationDays, subtotal, buffer, total, min: total * 0.8, max: total * 1.4, factor, dayRate: r,
    cost: r ? { min: total * 0.8 * r, likely: total * r, max: total * 1.4 * r } : null,
    assumptions: [
      'Estimasi awal berbasis heuristik dari jumlah dan jenis langkah, aturan bisnis, dan integrasi; bukan komitmen.',
      `Satuan: hari kerja-orang. Faktor produktivitas ${factor.toFixed(2)}× (1,00 = tim menengah; <1 lebih cepat, >1 lebih lambat).`,
      `Termasuk buffer ${Math.round(BUFFER * 100)}% (koordinasi, revisi kecil, hal tak terduga) dan tes 25% dari effort pengembangan.`,
      hasWeb ? 'UI web dihitung.' : 'UI web tidak dihitung (tidak ada frontend web dipilih).',
      hasMobile ? 'UI mobile dihitung.' : 'UI mobile tidak dihitung (tidak ada mobile dipilih).',
      'Tidak termasuk: desain UI/UX, migrasi data lama, konten, biaya pihak ketiga, dan perubahan lingkup setelah persetujuan.',
      'Rentang akhir: 0,8× sampai 1,4× dari estimasi tengah, tergantung kejelasan kebutuhan dan kesiapan pihak ketiga.',
    ],
  }
}

export const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const rupiah = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID')
