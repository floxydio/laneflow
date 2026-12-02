import type { Flow, Project, StepNode } from './types'
import { stepOrder } from './diagram'

/*
 * Turunan UI dari flow. Tidak disimpan di Project: dihitung ulang tiap kali dari step,
 * sehingga layar tidak bisa menyimpang dari flow (flow tetap satu-satunya sumber kebenaran).
 *
 * Aturan: deretan step milik SATU aktor manusia yang saling tersambung (Start/Aksi/Decision/End)
 * dianggap satu layar. Step Sistem/Data/Eksternal memotong layar dan menjadi "panggilan" dari layar itu.
 */

export interface ScreenLinkOut { label: string; toScreenId: string; via: string }
export interface Screen {
  id: string
  flowId: string
  flowName: string
  name: string
  route: string
  routeGuessed: boolean
  actorId: string
  actorName: string
  stepTitles: string[]
  fields: string[]
  shows: string[]
  validations: string[]
  errors: string[]
  calls: string[]
  branches: string[]
  successes: string[]
  links: ScreenLinkOut[]
}

const UI_KINDS = new Set(['start', 'action', 'decision', 'end'])
const SCREEN_RE = /screen|page|halaman|layar/i
const HTTP_RE = /^(GET|POST|PUT|PATCH|DELETE)\s/i
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'layar'
const uniq = (a: string[]) => [...new Set(a)]

function deriveFlow(p: Project, f: Flow, startIndex: number): Screen[] {
  const actorOf = (id: string) => p.actors.find((a) => a.id === id)
  const isUi = (n: StepNode) => UI_KINDS.has(n.data.kind) && actorOf(n.data.actorId)?.kind === 'human'
  const order = stepOrder(f)
  const rank = new Map(order.map((n, i) => [n.id, i]))
  const byId = new Map(f.nodes.map((n) => [n.id, n]))

  // union-find: step UI milik aktor yang sama dan langsung tersambung -> satu layar
  const parent = new Map<string, string>()
  f.nodes.filter(isUi).forEach((n) => parent.set(n.id, n.id))
  const find = (x: string): string => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x)!)!); x = parent.get(x)! } return x }
  for (const e of f.edges) {
    const a = byId.get(e.source), b = byId.get(e.target)
    if (a && b && parent.has(a.id) && parent.has(b.id) && a.data.actorId === b.data.actorId) parent.set(find(a.id), find(b.id))
  }
  const groups = new Map<string, StepNode[]>()
  f.nodes.filter(isUi).forEach((n) => { const r = find(n.id); groups.set(r, [...(groups.get(r) ?? []), n]) })

  // Start milik manusia = aksi pengguna (mis. "Checkout"), jadi layar. Grup yang hanya berisi End
  // bukan layar sendiri: hasilnya dicatat sebagai outcome di layar milik aktor yang sama.
  const all = [...groups.values()].map((g) => g.sort((x, y) => rank.get(x.id)! - rank.get(y.id)!))
  const real = all.filter((g) => g.some((n) => n.data.kind === 'action' || n.data.kind === 'start')).sort((a, b) => rank.get(a[0].id)! - rank.get(b[0].id)!)
  const orphanEnds = new Map<number, string[]>()
  all.filter((g) => g.every((n) => n.data.kind === 'end')).flat().forEach((end) => {
    const cand = real.map((g, i) => ({ i, g })).filter(({ g }) => g[0].data.actorId === end.data.actorId && rank.get(g[0].id)! < rank.get(end.id)!)
    const hit = cand.length ? cand[cand.length - 1].i : real.findIndex((g) => g[0].data.actorId === end.data.actorId)
    if (hit >= 0) orphanEnds.set(hit, [...(orphanEnds.get(hit) ?? []), end.data.title])
  })

  const screenOf = new Map<string, number>() // stepId -> index di `real`
  real.forEach((g, i) => g.forEach((n) => screenOf.set(n.id, i)))

  const usedNames = new Map<string, number>()
  const screens: Screen[] = real.map((g, i) => {
    const actor = actorOf(g[0].data.actorId)!
    const refs = g.flatMap((n) => lines(n.data.techRef))
    const screenRef = refs.find((r) => SCREEN_RE.test(r) && !HTTP_RE.test(r))
    const firstAction = g.find((n) => n.data.kind === 'action') ?? g[0]
    let name = (screenRef ? screenRef.replace(/^(screen|page|halaman|layar)\s*[:\-]?\s*/i, '').replace(/\s*[(/].*$/, '').trim() : '') || firstAction.data.title
    const seen = usedNames.get(name.toLowerCase()) ?? 0
    usedNames.set(name.toLowerCase(), seen + 1)
    if (seen) name = `${name} (${seen + 1})`
    const routeRef = refs.filter((r) => !HTTP_RE.test(r)).map((r) => r.match(/(?:^|\s)(\/[\w\-/:[\]{}.]*)/)?.[1]).find(Boolean)

    const outside = f.edges.filter((e) => g.some((n) => n.id === e.source) && !g.some((n) => n.id === e.target))
    const called = outside.map((e) => byId.get(e.target)).filter((n): n is StepNode => !!n && !isUi(n))
    const calls = uniq(called.filter((n) => n.data.kind !== 'decision').map((n) => (n.data.techRef.trim() ? `${n.data.title} — ${lines(n.data.techRef)[0]}` : n.data.title)))

    // navigasi: dari tiap tepi keluar, telusuri step non-layar sampai bertemu layar lain
    const links: ScreenLinkOut[] = []
    for (const e of outside) {
      const label = String(e.label ?? '').trim()
      const visited = new Set<string>()
      const stack = [{ id: e.target, via: byId.get(e.target)?.data.title ?? '' }]
      while (stack.length) {
        const c = stack.pop()!
        if (visited.has(c.id)) continue
        visited.add(c.id)
        const si = screenOf.get(c.id)
        if (si !== undefined && si !== i) { links.push({ label, toScreenId: `${startIndex + si}`, via: c.via }); continue }
        if (si === i) continue
        f.edges.filter((x) => x.source === c.id).forEach((x) => stack.push({ id: x.target, via: c.via }))
      }
    }

    const decisions = g.filter((n) => n.data.kind === 'decision')
    const branches = decisions.map((d) => {
      const outs = f.edges.filter((e) => e.source === d.id).map((e) => `${String(e.label ?? '').trim() || '?'} → ${byId.get(e.target)?.data.title ?? '?'}`)
      return `${d.data.title}: ${outs.join(' | ')}`
    })

    return {
      id: `${startIndex + i}`,
      flowId: f.id,
      flowName: f.name,
      name,
      route: routeRef ?? `/${slugify(name)}`,
      routeGuessed: !routeRef,
      actorId: actor.id,
      actorName: actor.name,
      stepTitles: g.map((n) => n.data.title),
      fields: uniq(g.flatMap((n) => lines(n.data.input))),
      shows: uniq(g.flatMap((n) => lines(n.data.output))),
      validations: uniq(g.flatMap((n) => lines(n.data.rules))),
      errors: uniq([...g, ...called].flatMap((n) => lines(n.data.errors))),
      calls,
      branches,
      successes: uniq([...g.filter((n) => n.data.kind === 'end').map((n) => n.data.title), ...(orphanEnds.get(i) ?? [])]),
      links,
    }
  })
  return screens
}

export function deriveScreens(p: Project): Screen[] {
  const out: Screen[] = []
  for (const f of p.flows) out.push(...deriveFlow(p, f, out.length))
  return out
}

const esc = (s: string) => s.replace(/"/g, '#quot;').replace(/\n/g, ' ')
const bullets = (a: string[]) => a.map((x) => `- ${x}`).join('\n')

export function screensMd(p: Project): string {
  const screens = deriveScreens(p)
  const md: string[] = [
    '# Daftar Layar (UI)',
    '',
    'Dihasilkan otomatis dari flow: deretan langkah satu aktor manusia yang tersambung dianggap satu layar. Ini **draf**: tinjau nama, route, dan susunan sebelum didesain atau dikodekan. Bila ada yang kurang, perbaiki di flow (field, aturan, error), bukan di dokumen ini.',
    '',
  ]
  if (!screens.length) return md.concat('_Belum ada layar: tambahkan langkah Aksi untuk aktor manusia di flow._', '').join('\n')

  const byId = new Map(screens.map((s) => [s.id, s]))
  md.push('## Peta navigasi', '', '```mermaid', 'flowchart LR')
  screens.forEach((s) => md.push(`  S${s.id}["${esc(s.name)}<br/><small>${esc(s.actorName)}</small>"]`))
  const edges = new Set<string>()
  screens.forEach((s) => s.links.forEach((l) => {
    const to = byId.get(l.toScreenId)
    if (!to) return
    const text = l.label || l.via
    edges.add(text ? `  S${s.id} -->|"${esc(text)}"| S${to.id}` : `  S${s.id} --> S${to.id}`)
  }))
  md.push(...edges, '```', '')

  md.push('## Ringkasan', '', '| # | Layar | Route | Role | Flow |', '|---|-------|-------|------|------|')
  screens.forEach((s, i) => md.push(`| ${i + 1} | ${s.name} | \`${s.route}\`${s.routeGuessed ? ' (usulan)' : ''} | ${s.actorName} | ${s.flowName} |`))
  md.push('')

  screens.forEach((s, i) => {
    md.push(`## ${i + 1}. ${s.name}`, '', `- **Route:** \`${s.route}\`${s.routeGuessed ? ' (usulan, belum ada di referensi teknis)' : ''}`, `- **Role:** ${s.actorName}`, `- **Flow:** ${s.flowName}`, `- **Langkah terkait:** ${s.stepTitles.join(' → ')}`, '')
    if (s.fields.length) md.push('**Input / field**', bullets(s.fields), '')
    if (s.validations.length) md.push('**Validasi**', bullets(s.validations), '')
    if (s.shows.length) md.push('**Menampilkan**', bullets(s.shows), '')
    if (s.branches.length) md.push('**Percabangan di layar**', bullets(s.branches), '')
    if (s.calls.length) md.push('**Memanggil**', bullets(s.calls), '')
    md.push('**State yang harus didesain**', '', '| State | Isi |', '|---|---|')
    md.push(`| Loading | ${s.calls.length ? 'Tampil saat memanggil layanan di atas' : '-'} |`)
    md.push(`| Kosong | ${s.shows.length ? 'Tampil bila data yang ditampilkan belum ada' : '-'} |`)
    md.push(`| Error | ${s.errors.length ? s.errors.map((e) => e.replace(/\|/g, '\\|')).join('<br>') : '**belum didefinisikan**'} |`)
    md.push(`| Hasil akhir | ${s.successes.length ? s.successes.join('<br>') : '-'} |`, '')
    const nav = s.links.map((l) => ({ ...l, to: byId.get(l.toScreenId) })).filter((l) => l.to)
    if (nav.length) md.push('**Navigasi**', ...nav.map((l) => `- ${l.label ? `Jika _${l.label}_ → ` : '→ '}${l.to!.name}${l.via && l.via !== l.to!.stepTitles[0] ? ` (lewat: ${l.via})` : ''}`), '')
  })

  const dash = p.architecture?.dashboards ?? []
  if (dash.length) md.push('## Dashboard per role', '', 'Dijabarkan di `09-dashboards.md`:', '', ...dash.map((d) => `- **${d.name}** (${d.role || '-'})`), '')
  return md.join('\n')
}

export interface ScreenFinding { level: 'warn' | 'tip'; scope: string; text: string }

export function screenLint(p: Project): ScreenFinding[] {
  const out: ScreenFinding[] = []
  for (const s of deriveScreens(p)) {
    const sc = `Layar "${s.name}"`
    if (!s.fields.length && !s.shows.length) out.push({ level: 'tip', scope: sc, text: 'Langkah-langkahnya belum punya Input maupun Output, jadi isi layar tidak bisa diturunkan.' })
    if (s.calls.length && !s.errors.length) out.push({ level: 'tip', scope: sc, text: 'Memanggil layanan tapi belum ada error handling di langkah terkait, jadi state error layar belum terdefinisi.' })
  }
  return out
}
