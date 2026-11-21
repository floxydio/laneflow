import { permissionRows } from './apispec'
import { CATEGORY_LABEL, EXTRAS, choiceSummary, getStack, resolveOpts, type Category } from './catalog'
import { flowSvg, stepOrder, svgToPng } from './diagram'
import { estimate, fmt, rupiah } from './estimate'
import type { Flow, Project, StepKind } from './types'

const KIND: Record<StepKind, string> = { start: 'Pemicu', action: 'Aksi manual', decision: 'Keputusan', system: 'Proses sistem', data: 'Data', external: 'Layanan eksternal', end: 'Hasil akhir' }
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const dateId = (d = new Date()) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

const NFR_MAP: Record<string, string> = {
  'auth-jwt': 'Keamanan: autentikasi berbasis token (dengan refresh token) dan kontrol akses per role (RBAC) di sisi server.',
  audit: 'Akuntabilitas: audit log untuk aksi sensitif (siapa melakukan apa dan kapan).',
  redis: 'Performa: cache untuk data yang sering dibaca, pembatasan laju (rate limit), dan penguncian operasi kritis.',
  kafka: 'Ketahanan: pemrosesan asinkron berbasis event dengan retry, dead letter queue, dan consumer idempoten.',
  queue: 'Ketahanan: pemrosesan asinkron lewat message broker dengan retry dan dead letter.',
  outbox: 'Konsistensi data: event dikirim lewat transactional outbox agar selaras dengan transaksi database.',
  webhook: 'Integrasi: setiap callback pihak ketiga diverifikasi (signature / token), disimpan mentah, dan diproses idempoten.',
  ledger: 'Integritas keuangan: pencatatan double-entry yang tidak dapat diubah; koreksi lewat entri pembalik.',
  observability: 'Observabilitas: log terstruktur, metrik, tracing, dan pelacakan error.',
  cicd: 'Kualitas pengiriman: pipeline CI/CD (lint, tes, build, deploy) otomatis.',
  openapi: 'Kontrak API: dokumentasi OpenAPI sebagai sumber kebenaran integrasi antar sistem.',
  e2e: 'Kualitas: tes end-to-end untuk alur utama.',
  notif: 'Komunikasi: notifikasi (email / push / WhatsApp) untuk peristiwa penting.',
  s3: 'Penyimpanan: unggah file melalui object storage dengan presigned URL.',
  search: 'Pencarian: mesin pencari dengan relevansi dan filter.',
}

export async function buildBrd(p: Project): Promise<Blob> {
  const D = await import('docx')
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType, HeadingLevel, ImageRun, PageBreak, Footer, PageNumber, BorderStyle, VerticalAlign } = D
  const meta = p.meta ?? { client: '', author: '', version: '1.0', dayRate: '', factor: '1' }
  const est = estimate(p)
  const flows = p.flows.filter((f) => f.nodes.length) // flow kosong tidak masuk dokumen
  const ACCENT = '1F3A8A'

  const run = (text: string, o: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}) => new TextRun({ text, bold: o.bold, size: o.size, color: o.color, italics: o.italics })
  const para = (text: string, o: { bold?: boolean; size?: number; color?: string; italics?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; after?: number } = {}) =>
    new Paragraph({ children: [run(text, o)], alignment: o.align, spacing: { after: o.after ?? 120 } })
  const h = (text: string, level: 1 | 2 | 3 = 1) => new Paragraph({ heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][level - 1], children: [new TextRun(text)] })
  const bullet = (text: string) => new Paragraph({ children: [run(text)], bullet: { level: 0 }, spacing: { after: 60 } })
  const cellParas = (v: string | string[], o: { bold?: boolean; size?: number } = {}) => {
    const parts = (Array.isArray(v) ? v : v.split('\n')).filter((x, i, a) => x !== '' || a.length === 1)
    return (parts.length ? parts : ['']).map((t) => new Paragraph({ children: [run(t, { bold: o.bold, size: o.size ?? 19 })], spacing: { after: 40 } }))
  }
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'C9CED8' }
  const borders = { top: border, bottom: border, left: border, right: border }
  const table = (head: string[], rows: (string | string[])[][], widths: number[]) => new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      ...(head.some(Boolean) ? [new TableRow({ tableHeader: true, children: head.map((t, i) => new TableCell({ borders, width: { size: widths[i], type: WidthType.PERCENTAGE }, shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'E8ECF4' }, children: cellParas(t, { bold: true }) })) })] : []),
      ...rows.map((r) => new TableRow({ children: r.map((c, i) => new TableCell({ borders, width: { size: widths[i], type: WidthType.PERCENTAGE }, verticalAlign: VerticalAlign.TOP, children: cellParas(c) })) })),
    ],
  })
  const spacer = () => new Paragraph({ children: [], spacing: { after: 120 } })

  const body: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = []
  const push = (...x: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[]) => body.push(...x)

  // ---------- Cover ----------
  push(
    new Paragraph({ children: [], spacing: { before: 2400 } }),
    para('BUSINESS REQUIREMENT DOCUMENT', { bold: true, size: 22, color: '667085', align: AlignmentType.LEFT, after: 200 }),
    para(p.name, { bold: true, size: 56, color: ACCENT, after: 240 }),
    para(p.description || 'Dokumen kebutuhan bisnis dan lingkup pekerjaan', { size: 26, color: '475467', after: 800 }),
    table(['', ''], [['Klien', meta.client || '[Nama klien]'], ['Penyusun', meta.author || '[Nama penyusun]'], ['Versi', meta.version || '1.0'], ['Tanggal', dateId()], ['Status', 'Draf untuk ditinjau']], [25, 75]),
    new Paragraph({ children: [new PageBreak()] }),
  )

  // ---------- Kontrol dokumen & daftar isi ----------
  push(h('Kontrol Dokumen'), table(['Versi', 'Tanggal', 'Penyusun', 'Keterangan'], [[meta.version || '1.0', dateId(), meta.author || '[Nama penyusun]', 'Draf awal']], [12, 22, 26, 40]), spacer(), h('Daftar Isi'))
  ;['1. Pendahuluan', '2. Pemangku Kepentingan dan Role', '3. Kebutuhan Fungsional', '4. Kebutuhan Non-Fungsional', '5. Arsitektur dan Teknologi', '6. Integrasi Pihak Ketiga', '7. Estimasi dan Timeline', '8. Asumsi, Risiko, dan Ketergantungan', '9. Persetujuan', 'Lampiran A. Matriks Izin Role dan Endpoint'].forEach((t) => push(para(t, { after: 60 })))
  push(new Paragraph({ children: [new PageBreak()] }))

  // ---------- 1 Pendahuluan ----------
  push(h('1. Pendahuluan'), h('1.1 Latar belakang', 2), para(p.businessContext || '[Jelaskan latar belakang bisnis, masalah yang diselesaikan, dan siapa penggunanya.]'))
  push(h('1.2 Tujuan', 2), bullet('Menyepakati kebutuhan bisnis dan alur kerja sebelum pengembangan dimulai.'), bullet('Menjadi acuan lingkup, estimasi, dan penerimaan hasil pekerjaan.'), bullet('Mengurangi salah paham antara klien dan penyusun melalui alur yang eksplisit per peran.'))
  push(h('1.3 Ruang lingkup', 2), para('Lingkup pekerjaan mencakup alur berikut (rinciannya di Bagian 3):'), ...flows.map((f, i) => bullet(`FR-${String(i + 1).padStart(2, '0')} · ${f.name}${f.description ? ' — ' + f.description : ''}`)))
  push(h('1.4 Di luar lingkup', 2), bullet('Hal yang tidak tercantum pada Bagian 3 dianggap di luar lingkup dan ditangani lewat permintaan perubahan.'), bullet('[Tambahkan pengecualian khusus yang disepakati dengan klien.]'))

  // ---------- 2 Stakeholder ----------
  push(h('2. Pemangku Kepentingan dan Role'), para('Setiap aktor adalah satu peran dalam alur kerja. Aktor manusia menjadi role akses pada sistem.'))
  push(table(['Aktor', 'Tipe', 'Peran', 'Tanggung jawab', 'Hak akses'], p.actors.map((a) => [a.name, a.kind === 'human' ? 'Pengguna (role)' : a.kind === 'system' ? 'Sistem internal' : 'Layanan eksternal', a.jobdesc || '-', lines(a.responsibilities).map((x) => '• ' + x), [...lines(a.can).map((x) => '✔ ' + x), ...lines(a.cannot).map((x) => '✘ ' + x)]]), [14, 11, 20, 27, 28]))

  // ---------- 3 Fungsional ----------
  push(new Paragraph({ children: [new PageBreak()] }), h('3. Kebutuhan Fungsional'), para('Kode kebutuhan: FR-<nomor flow>-<nomor langkah>. Nomor pada diagram sama dengan nomor langkah.'))
  for (let i = 0; i < flows.length; i++) {
    const f = flows[i]
    const fc = String(i + 1).padStart(2, '0')
    const order = stepOrder(f)
    const actor = (id: string) => p.actors.find((a) => a.id === id)?.name ?? '-'
    push(h(`3.${i + 1} ${f.name}`, 2))
    if (f.description) push(para(f.description))
    push(para(`Pemicu: ${f.trigger || '-'}`, { italics: true }))
    if (f.nodes.length) {
      const d = flowSvg(p, f)
      const png = await svgToPng(d.svg, d.width, d.height, 2)
      const wpx = Math.min(640, d.width), hpx = Math.round((d.height * wpx) / d.width)
      push(new Paragraph({ children: [new ImageRun({ type: 'png', data: png, transformation: { width: wpx, height: Math.min(hpx, 820) }, altText: { title: f.name, description: `Diagram alur ${f.name}`, name: `diagram-${fc}` } })], spacing: { after: 160 } }))
    }
    push(table(['Kode', 'Kebutuhan', 'Aturan bisnis', 'Penanganan kesalahan / kasus khusus'],
      order.map((n, k) => {
        const d = n.data
        const req = [`${d.title} — ${actor(d.actorId)} (${KIND[d.kind]})`, ...(d.description ? [d.description] : []), ...(lines(d.input).length ? ['Input: ' + lines(d.input).join(', ')] : []), ...(lines(d.output).length ? ['Output: ' + lines(d.output).join(', ')] : []), ...(d.sla ? ['SLA: ' + d.sla] : [])]
        return [`FR-${fc}-${String(k + 1).padStart(2, '0')}`, req, lines(d.rules).map((x) => '• ' + x), lines(d.errors).map((x) => '• ' + x)]
      }), [11, 37, 26, 26]))
    push(spacer())
  }

  // ---------- 4 Non-fungsional ----------
  push(h('4. Kebutuhan Non-Fungsional'), para('Diturunkan dari kapabilitas teknis yang dipilih. Target angka perlu disepakati bersama klien.'))
  const nfr = EXTRAS.filter((e) => p.stack.extras.includes(e.id) && NFR_MAP[e.id]).map((e) => NFR_MAP[e.id])
  ;[...nfr, 'Keamanan data: seluruh komunikasi memakai HTTPS; data sensitif dienkripsi; rahasia (kunci API, token) tidak disimpan di repositori.', 'Backup & pemulihan: backup database terjadwal dan prosedur pemulihan yang diuji.', 'Performa: [isi target, mis. 95% request < 500 ms pada beban puncak X pengguna].', 'Ketersediaan: [isi target uptime yang disepakati].'].forEach((t) => push(bullet(t)))

  // ---------- 5 Arsitektur ----------
  push(h('5. Arsitektur dan Teknologi'), h('5.1 Stack', 2))
  const cats: Category[] = ['web', 'mobile', 'backend', 'database', 'infra']
  const stackRows = cats.map((c) => { const o = getStack(p.stack[c]); return o ? [CATEGORY_LABEL[c], o.label, choiceSummary(o, resolveOpts(o, p.stack.opts)).join('; ') || '-'] : null }).filter((x): x is string[] => !!x)
  push(stackRows.length ? table(['Kategori', 'Pilihan', 'Rincian'], stackRows, [20, 35, 45]) : para('[Stack belum dipilih]'))
  const a = p.architecture
  if (a?.tables.length) push(h('5.2 Data', 2), para(`Database relasional dengan ${a.tables.length} tabel utama:`), table(['Tabel', 'Fungsi'], a.tables.map((t) => [t.name, t.purpose || '-']), [30, 70]))
  if (a?.kafka.length || a?.redis.length) push(h('5.3 Cache dan event', 2), ...(a.redis.length ? [para(`Redis (${a.redis.length} pola key): ` + a.redis.slice(0, 6).map((r) => r.purpose.split('.')[0]).filter(Boolean).join('; ') + '.')] : []), ...(a.kafka.length ? [para(`Kafka (${a.kafka.length} topic): ` + a.kafka.map((k) => k.name).join(', ') + '.')] : []))
  if (a?.dashboards.length) push(h('5.4 Dashboard per role', 2), table(['Dashboard', 'Role', 'Tujuan'], a.dashboards.map((d) => [d.name, d.role || '-', d.purpose || '-']), [28, 22, 50]))

  // ---------- 6 Integrasi ----------
  push(h('6. Integrasi Pihak Ketiga'))
  const ext = p.actors.filter((x) => x.kind === 'external')
  if (ext.length) {
    push(table(['Layanan', 'Dipakai pada flow', 'Peran', 'Referensi'], ext.map((x) => {
      const used = p.flows.filter((f) => f.nodes.some((n) => n.data.actorId === x.id))
      const urls = used.flatMap((f) => (f.references ?? '').split('\n').filter((l) => /https?:\/\//i.test(l)).slice(0, 2)).slice(0, 3)
      return [x.name, used.map((f) => f.name), x.jobdesc || '-', urls.length ? urls : '[tambahkan tautan dokumentasi resmi]']
    }), [18, 27, 25, 30]))
    push(para('Detail teknis integrasi (endpoint, signature, retry) mengikuti dokumentasi resmi masing-masing penyedia dan diverifikasi di lingkungan sandbox sebelum produksi.', { italics: true }))
  } else push(para('Tidak ada integrasi pihak ketiga yang teridentifikasi.'))

  // ---------- 7 Estimasi ----------
  push(new Paragraph({ children: [new PageBreak()] }), h('7. Estimasi dan Timeline'), para(`Satuan: hari kerja-orang. Estimasi tengah ${fmt(est.total)} hari; rentang ${fmt(est.min)} – ${fmt(est.max)} hari.`))
  push(h('7.1 Per flow', 2), table(['Flow', 'Langkah', 'Backend', 'Web', 'Mobile', 'QA', 'Total', 'Kompleksitas'], est.flows.map((r) => [r.flow, String(r.steps), fmt(r.be), fmt(r.fe), fmt(r.mobile), fmt(r.qa), fmt(r.total), r.level]), [30, 9, 11, 9, 10, 8, 10, 13]))
  push(spacer(), h('7.2 Fondasi dan infrastruktur', 2), est.foundation.length ? table(['Pekerjaan', 'Hari', 'Catatan'], est.foundation.map((r) => [r.item, fmt(r.days), r.why || '-']), [55, 12, 33]) : para('-'))
  push(spacer(), h('7.3 Ringkasan', 2), table(['Komponen', 'Hari'], [['Flow', fmt(est.flowDays)], ['Fondasi & infra', fmt(est.foundationDays)], ['Subtotal', fmt(est.subtotal)], ['Buffer 15%', fmt(est.buffer)], ['Total (tengah)', fmt(est.total)], ['Rentang', `${fmt(est.min)} – ${fmt(est.max)}`]], [60, 40]))
  if (est.cost) push(spacer(), para(`Biaya indikatif pada tarif ${rupiah(est.dayRate!)} per hari: ${rupiah(est.cost.min)} – ${rupiah(est.cost.max)} (tengah ${rupiah(est.cost.likely)}). Belum termasuk pajak dan biaya pihak ketiga.`, { bold: true }))
  push(h('7.4 Asumsi estimasi', 2), ...est.assumptions.map(bullet))

  // ---------- 8 Risiko ----------
  push(h('8. Asumsi, Risiko, dan Ketergantungan'), h('8.1 Asumsi', 2), bullet('Klien menyediakan akses sandbox dan kredensial pihak ketiga tepat waktu.'), bullet('Keputusan bisnis dan umpan balik diberikan dalam waktu yang disepakati.'), bullet('Lingkup berubah hanya melalui permintaan perubahan tertulis.'))
  const risky = p.flows.filter((f) => /PERHATIAN|belum terverifikasi|TIDAK ditemukan|TIDAK terverifikasi/i.test(f.references ?? ''))
  push(h('8.2 Risiko', 2), ...(risky.length ? risky.map((f) => bullet(`Detail integrasi pada flow "${f.name}" belum terverifikasi penuh terhadap dokumentasi resmi; perlu validasi di sandbox sebelum estimasi dikunci.`)) : []), bullet('Perubahan kebijakan atau API pihak ketiga selama pengembangan.'), bullet('Kebutuhan yang belum jelas dapat menggeser estimasi hingga batas atas rentang.'), bullet('Kepatuhan regulasi (mis. perlindungan data, KYC/AML bila relevan) memerlukan konfirmasi dari pihak berwenang klien.'))
  push(h('8.3 Ketergantungan', 2), bullet('Akses ke lingkungan staging dan produksi.'), bullet('Konten, aset, dan data awal dari klien.'), bullet('Persetujuan desain dan alur sebelum implementasi tiap flow.'))

  // ---------- 9 Persetujuan ----------
  push(h('9. Persetujuan'), para('Dengan menandatangani, para pihak menyetujui kebutuhan dan lingkup pada dokumen ini.'), table(['Pihak', 'Nama', 'Jabatan', 'Tanggal', 'Tanda tangan'], [['Klien', meta.client || '', '', '', ['', '', '']], ['Penyusun', meta.author || '', '', '', ['', '', '']]], [16, 24, 20, 16, 24]))

  // ---------- Lampiran ----------
  push(new Paragraph({ children: [new PageBreak()] }), h('Lampiran A. Matriks Izin Role dan Endpoint'), para('Diturunkan otomatis dari langkah yang memicu tiap endpoint. Perlu ditinjau bersama klien.', { italics: true }))
  const pm = permissionRows(p)
  push(pm.rows.length ? table(['Endpoint', ...pm.roles, 'Catatan'], pm.rows.map((r) => [r.endpoint, ...r.cells, r.note]), [30, ...pm.roles.map(() => Math.floor(52 / Math.max(1, pm.roles.length))), 18]) : para('Belum ada endpoint yang terdefinisi.'))

  const doc = new Document({
    creator: meta.author || 'Laneflow', title: `BRD — ${p.name}`, description: 'Business Requirement Document',
    styles: {
      default: { document: { run: { font: 'Calibri', size: 21 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 32, bold: true, color: ACCENT }, paragraph: { spacing: { before: 360, after: 160 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 26, bold: true, color: '2B3A55' }, paragraph: { spacing: { before: 240, after: 120 } } },
      ],
    },
    sections: [{
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [`BRD — ${p.name} — v${meta.version || '1.0'}   |   Halaman `, PageNumber.CURRENT], size: 17, color: '667085' })] })] }) },
      children: body,
    }],
  })
  return Packer.toBlob(doc)
}

export const brdFileName = (p: Project) => `brd-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'project'}.docx`
export type { Flow }
