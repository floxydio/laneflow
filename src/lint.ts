import type { Project } from './types'
import { screenLint } from './screens'

export interface Suggestion { level: 'error' | 'warn' | 'tip'; scope: string; text: string }

export function analyze(p: Project): Suggestion[] {
  const out: Suggestion[] = []
  const add = (level: Suggestion['level'], scope: string, text: string) => out.push({ level, scope, text })
  const actorName = (id: string) => p.actors.find((a) => a.id === id)?.name ?? '?'

  if (!p.businessContext.trim()) add('warn', 'Project', 'Business context kosong — AI butuh konteks bisnis (siapa kliennya, masalah apa yang diselesaikan, istilah domain).')
  p.actors.forEach((a) => {
    if (!a.jobdesc.trim()) add('warn', `Aktor ${a.name}`, 'Job desc kosong.')
    if (a.kind === 'human' && !a.can.trim() && !a.cannot.trim()) add('warn', `Aktor ${a.name}`, 'Belum ada hak akses (boleh / tidak boleh) — dibutuhkan untuk RBAC.')
    const used = p.flows.some((f) => f.nodes.some((n) => n.data.actorId === a.id))
    if (!used) add('tip', `Aktor ${a.name}`, 'Belum dipakai di flow manapun.')
  })
  if (!p.flows.length) add('error', 'Project', 'Belum ada flow.')

  for (const f of p.flows) {
    const sc = `Flow "${f.name}"`
    if (!f.nodes.length) { add('warn', sc, 'Flow kosong.'); continue }
    const starts = f.nodes.filter((n) => n.data.kind === 'start')
    const ends = f.nodes.filter((n) => n.data.kind === 'end')
    if (starts.length === 0) add('error', sc, 'Tidak ada node Start.')
    if (starts.length > 1) add('tip', sc, 'Lebih dari satu Start (oke bila memang banyak trigger).')
    if (ends.length === 0) add('error', sc, 'Tidak ada node End — definisikan hasil akhir (sukses & gagal).')
    if (!f.trigger.trim()) add('tip', sc, 'Trigger belum diisi.')

    const out_ = new Map<string, number>(), in_ = new Map<string, number>()
    f.edges.forEach((e) => {
      out_.set(e.source, (out_.get(e.source) ?? 0) + 1)
      in_.set(e.target, (in_.get(e.target) ?? 0) + 1)
    })
    // reachability dari start
    const adj = new Map<string, string[]>()
    f.edges.forEach((e) => adj.set(e.source, [...(adj.get(e.source) ?? []), e.target]))
    const seen = new Set<string>()
    const stack = starts.map((s) => s.id)
    while (stack.length) {
      const c = stack.pop()!
      if (seen.has(c)) continue
      seen.add(c)
      ;(adj.get(c) ?? []).forEach((n) => stack.push(n))
    }
    const noDesc: string[] = [], noRef: string[] = []
    for (const n of f.nodes) {
      const d = n.data, nm = `"${d.title}" (${actorName(d.actorId)})`
      if (d.kind !== 'start' && !(in_.get(n.id))) add('error', sc, `Step ${nm} tidak punya jalur masuk.`)
      if (d.kind !== 'end' && !(out_.get(n.id))) add('error', sc, `Step ${nm} buntu (tidak ada jalur keluar).`)
      if (starts.length && !seen.has(n.id) && d.kind !== 'start') add('warn', sc, `Step ${nm} tidak terjangkau dari Start.`)
      if (d.kind === 'decision') {
        if ((out_.get(n.id) ?? 0) < 2) add('error', sc, `Decision ${nm} harus punya minimal 2 cabang.`)
        const lbl = f.edges.filter((e) => e.source === n.id && !String(e.label ?? '').trim())
        if (lbl.length) add('warn', sc, `Decision ${nm} punya cabang tanpa label kondisi.`)
      }
      if (!d.description.trim() && d.kind !== 'start' && d.kind !== 'end') noDesc.push(d.title)
      if ((d.kind === 'system' || d.kind === 'data' || d.kind === 'external') && !d.techRef.trim()) noRef.push(d.title)
      if ((d.kind === 'system' || d.kind === 'external') && d.techRef.trim() && !d.errors.trim()) add('warn', sc, `Step ${nm} belum punya error handling / edge case.`)
    }
    const list = (a: string[]) => a.slice(0, 5).map((t) => `"${t}"`).join(', ') + (a.length > 5 ? `, dan ${a.length - 5} lainnya` : '')
    if (noDesc.length) add('tip', sc, `${noDesc.length} step belum punya deskripsi: ${list(noDesc)}.`)
    if (noRef.length) add('tip', sc, `${noRef.length} step belum punya referensi teknis (endpoint/job/tabel): ${list(noRef)}.`)
    // flow yang dikerjakan manusia tapi tanpa endpoint tidak akan masuk matriks izin & OpenAPI
    const humanSteps = f.nodes.filter((n) => n.data.kind === 'action' && p.actors.find((a) => a.id === n.data.actorId)?.kind === 'human').length
    const hasEndpoint = f.nodes.some((n) => /(GET|POST|PUT|PATCH|DELETE)\s+\//i.test(n.data.techRef))
    if (humanSteps && !hasEndpoint) add('warn', sc, `Ada ${humanSteps} aksi manusia tapi tidak ada endpoint (mis. "POST /orders") di Referensi teknis, jadi flow ini tidak masuk matriks izin dan OpenAPI.`)
    // handoff antar aktor
    const byId = new Map(f.nodes.map((n) => [n.id, n]))
    let handoffs = 0
    f.edges.forEach((e) => {
      const a = byId.get(e.source), b = byId.get(e.target)
      if (a && b && a.data.actorId !== b.data.actorId) handoffs++
    })
    if (handoffs > 8) add('tip', sc, `Ada ${handoffs} handoff antar aktor — pertimbangkan pecah flow agar lebih mudah dikerjakan & dites.`)
  }

  // saran stack
  const s = p.stack
  const ex = (id: string) => s.extras.includes(id)
  const hasExternal = p.actors.some((a) => a.kind === 'external')
  const humanRoles = p.actors.filter((a) => a.kind === 'human').length
  if (!s.backend && !s.web && !s.mobile) add('warn', 'Stack', 'Belum memilih stack apapun.')
  if (s.backend && !s.database) add('warn', 'Stack', 'Backend dipilih tapi database belum.')
  if (humanRoles > 1 && !ex('auth-jwt')) add('tip', 'Stack', `Ada ${humanRoles} aktor manusia — aktifkan Auth + RBAC.`)
  if (hasExternal && !ex('queue') && !ex('redis')) add('tip', 'Stack', 'Ada aktor eksternal (webhook/callback) — siapkan queue/retry & idempotency key.')
  if (hasExternal && !ex('audit')) add('tip', 'Stack', 'Integrasi eksternal sebaiknya disertai audit log untuk debugging & rekonsiliasi.')
  if (s.backend && !ex('openapi')) add('tip', 'Stack', 'Pakai OpenAPI sebagai kontrak agar FE/Mobile/AI generate client dengan konsisten.')
  if (s.backend && !ex('cicd')) add('tip', 'Stack', 'Tambahkan CI/CD minimal: lint + test + build di tiap PR.')
  if (s.backend && !s.infra) add('tip', 'Stack', 'Infra belum dipilih — minimal Docker Compose untuk dev.')
  if (s.backend && !ex('observability')) add('tip', 'Stack', 'Tambahkan observability (structured log + error tracking) sejak awal.')
  if (s.web && s.mobile && !ex('openapi')) add('tip', 'Stack', 'Web + Mobile berbagi API — kontrak OpenAPI sangat disarankan.')
  // arsitektur data
  const ar = p.architecture
  const nt = ar?.tables.length ?? 0
  if (s.backend && s.database && nt === 0) add('warn', 'Arsitektur', 'Skema database belum didefinisikan — tab Arsitektur > Database.')
  if (ex('kafka') && !(ar?.kafka.length)) add('warn', 'Arsitektur', 'Kafka dipilih tapi belum ada topic/event yang didefinisikan.')
  if (ex('redis') && !(ar?.redis.length)) add('tip', 'Arsitektur', 'Redis dipilih tapi belum ada pola key & TTL yang didefinisikan.')
  if (humanRoles > 1 && !(ar?.dashboards.length)) add('tip', 'Arsitektur', 'Belum ada dashboard per role (termasuk tempat melihat transaksi).')
  if (ex('kafka') && ar && !ar.tables.some((t) => t.name === 'outbox_events')) add('tip', 'Arsitektur', 'Pakai tabel outbox_events agar event Kafka konsisten dengan transaksi database.')
  if (hasExternal && ar && !ar.tables.some((t) => /webhook/.test(t.name))) add('tip', 'Arsitektur', 'Ada aktor eksternal — simpan payload webhook mentah (webhook_inbox) untuk dedupe, audit, dan replay.')
  screenLint(p).forEach((f) => add(f.level, f.scope, f.text))
  if (!ex('e2e') && p.flows.length) add('tip', 'Stack', 'Jadikan tiap flow utama sebagai satu skenario E2E test.')
  return out
}
