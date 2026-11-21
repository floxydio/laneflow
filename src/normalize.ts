import { COL, flowLanes, layoutColumns } from './layout'
import type { Actor, ActorKind, Architecture, Flow, Project, StepKind, StepNode } from './types'

/* Normalisasi file project (YAML/JSON) menjadi Project yang valid.
   Toleran: field teknis (posisi, handle, id, warna) diisi otomatis.
   Ketat: referensi yang salah dilaporkan dengan pesan yang jelas. */

const uid = () => Math.random().toString(36).slice(2, 10)
const PALETTE = ['#5b8def', '#2fb8a6', '#e0a63b', '#e5534b', '#a77bf0', '#ff6d5a', '#84cc16', '#06b6d4']
const KINDS: StepKind[] = ['start', 'action', 'decision', 'system', 'data', 'external', 'end']
const ACTOR_KINDS: ActorKind[] = ['human', 'system', 'external']
const LANE_H = 180
const laneY = (i: number) => i * LANE_H + 45

type Any = Record<string, unknown>
const isObj = (v: unknown): v is Any => !!v && typeof v === 'object' && !Array.isArray(v)
/** Teks bebas: terima string atau daftar string (lebih enak ditulis di YAML). */
const text = (v: unknown): string => (Array.isArray(v) ? v.map((x) => String(x ?? '')).join('\n') : v == null ? '' : String(v))
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export function normalizeProject(raw: unknown): Project {
  if (!isObj(raw)) throw new Error('Isi file kosong atau bukan objek YAML/JSON.')
  const problems: string[] = []

  // ---- aktor
  const aRaw = Array.isArray(raw.actors) ? raw.actors : []
  if (!aRaw.length) throw new Error('"actors" wajib diisi minimal satu aktor.')
  const actors: Actor[] = aRaw.map((a, i) => {
    const o: Any = isObj(a) ? a : { name: String(a) }
    const name = text(o.name) || `Aktor ${i + 1}`
    return {
      id: text(o.id) || slug(name) || uid(), name,
      kind: ACTOR_KINDS.includes(o.kind as ActorKind) ? (o.kind as ActorKind) : 'human',
      color: text(o.color) || PALETTE[i % PALETTE.length],
      jobdesc: text(o.jobdesc), responsibilities: text(o.responsibilities), can: text(o.can), cannot: text(o.cannot),
    }
  })
  const dupA = actors.map((a) => a.id).filter((id, i, arr) => arr.indexOf(id) !== i)
  if (dupA.length) throw new Error(`ID aktor ganda: ${[...new Set(dupA)].join(', ')}.`)
  const resolveActor = (v: unknown): string | undefined => {
    const s = text(v).trim().toLowerCase()
    if (!s) return undefined
    return actors.find((a) => a.id.toLowerCase() === s)?.id ?? actors.find((a) => a.name.trim().toLowerCase() === s)?.id
  }

  // ---- flow
  const fRaw = Array.isArray(raw.flows) ? raw.flows : []
  if (!fRaw.length) throw new Error('"flows" wajib diisi minimal satu flow.')
  const flows: Flow[] = fRaw.map((fr, fi) => {
    const f: Any = isObj(fr) ? fr : {}
    const fname = text(f.name) || `Flow ${fi + 1}`
    const nRaw = Array.isArray(f.nodes) ? f.nodes : []
    const ids = new Set<string>()
    const nodes: StepNode[] = nRaw.map((nr, ni) => {
      const n: Any = isObj(nr) ? nr : {}
      const d: Any = isObj(n.data) ? n.data : n // boleh ditulis datar (tanpa "data:")
      const id = text(n.id) || `n${ni + 1}`
      if (ids.has(id)) problems.push(`Flow "${fname}": ID node ganda "${id}".`)
      ids.add(id)
      const kind = (text(d.kind) || 'action') as StepKind
      if (!KINDS.includes(kind)) problems.push(`Flow "${fname}", node "${id}": kind "${kind}" tidak dikenal (pilihan: ${KINDS.join(', ')}).`)
      const actorId = resolveActor(d.actorId ?? d.actor)
      if (!actorId) problems.push(`Flow "${fname}", node "${id}": aktor "${text(d.actorId ?? d.actor)}" tidak ditemukan (tersedia: ${actors.map((a) => a.id).join(', ')}).`)
      const pos = isObj(n.position) && Number.isFinite(Number(n.position.x)) && Number.isFinite(Number(n.position.y)) ? { x: Number(n.position.x), y: Number(n.position.y) } : null
      return {
        id, type: 'step', position: pos ?? { x: 0, y: 0 },
        data: { kind: KINDS.includes(kind) ? kind : 'action', actorId: actorId ?? actors[0].id, title: text(d.title) || id, description: text(d.description), input: text(d.input), output: text(d.output), rules: text(d.rules), errors: text(d.errors), techRef: text(d.techRef), sla: text(d.sla) },
        ...(pos ? {} : { _nopos: true }),
      } as StepNode
    })
    if (!nodes.length) problems.push(`Flow "${fname}": belum ada node.`)
    const eRaw = Array.isArray(f.edges) ? f.edges : []
    const outCount = new Map<string, number>()
    const kindOf = new Map(nodes.map((n) => [n.id, n.data.kind]))
    const edges = eRaw.map((er, ei) => {
      const arr = Array.isArray(er) ? er : null
      const e: Any = isObj(er) ? er : {}
      const source = text(arr ? arr[0] : e.source ?? e.from), target = text(arr ? arr[1] : e.target ?? e.to)
      const label = text(arr ? arr[2] : e.label)
      if (!ids.has(source)) problems.push(`Flow "${fname}", koneksi #${ei + 1}: node asal "${source}" tidak ada.`)
      if (!ids.has(target)) problems.push(`Flow "${fname}", koneksi #${ei + 1}: node tujuan "${target}" tidak ada.`)
      const k = outCount.get(source) ?? 0
      outCount.set(source, k + 1)
      const defHandle = kindOf.get(source) === 'decision' ? (k === 0 ? 'yes' : k === 1 ? 'no' : 'r') : 'r'
      return { id: text(e.id) || `e${ei + 1}`, source, target, sourceHandle: text(e.sourceHandle) || defHandle, targetHandle: text(e.targetHandle) || 'l', label }
    })
    // tata letak: x dihitung bila posisi tidak diberikan; y selalu mengikuti lane aktor
    const noPos = nodes.length > 0 && nodes.every((n) => (n as unknown as { _nopos?: boolean })._nopos || (n.position.x === nodes[0].position.x && n.position.y === nodes[0].position.y))
    if (noPos && !problems.length) {
      const cols = layoutColumns(nodes.map((n) => ({ id: n.id, actorId: n.data.actorId, start: n.data.kind === 'start' })), edges)
      nodes.forEach((n) => { n.position = { x: (cols.get(n.id) ?? 0) * COL, y: 0 } })
    }
    const lane = new Map(flowLanes(actors.map((a) => a.id), nodes).map((id, i) => [id, i]))
    nodes.forEach((n) => { delete (n as unknown as { _nopos?: boolean })._nopos; n.position = { x: n.position.x, y: laneY(lane.get(n.data.actorId) ?? 0) } })
    return { id: text(f.id) || `flow-${fi + 1}`, name: fname, description: text(f.description), trigger: text(f.trigger), references: text(f.references), nodes, edges }
  })
  const dupF = flows.map((f) => f.id).filter((id, i, arr) => arr.indexOf(id) !== i)
  if (dupF.length) problems.push(`ID flow ganda: ${[...new Set(dupF)].join(', ')}.`)
  if (problems.length) throw new Error(problems.slice(0, 8).join('\n') + (problems.length > 8 ? `\n…dan ${problems.length - 8} masalah lain.` : ''))

  // ---- stack & arsitektur
  const s: Any = isObj(raw.stack) ? raw.stack : {}
  const opts: Record<string, string> = {}
  if (isObj(s.opts)) for (const [k, v] of Object.entries(s.opts)) opts[k] = text(v)
  const arr = (v: unknown): Any[] => (Array.isArray(v) ? v.filter(isObj) : [])
  const a: Any = isObj(raw.architecture) ? raw.architecture : {}
  const architecture: Architecture | undefined = isObj(raw.architecture) ? {
    tables: arr(a.tables).map((t) => ({ id: text(t.id) || uid(), name: text(t.name), purpose: text(t.purpose), columns: text(t.columns), indexes: text(t.indexes) })),
    redis: arr(a.redis).map((r) => ({ id: text(r.id) || uid(), key: text(r.key), type: text(r.type), ttl: text(r.ttl), purpose: text(r.purpose) })),
    kafka: arr(a.kafka).map((k) => ({ id: text(k.id) || uid(), name: text(k.name), producer: text(k.producer), consumers: text(k.consumers), key: text(k.key), payload: text(k.payload), notes: text(k.notes) })),
    dashboards: arr(a.dashboards).map((d) => ({ id: text(d.id) || uid(), name: text(d.name), role: text(d.role), purpose: text(d.purpose), widgets: text(d.widgets), source: text(d.source) })),
  } : undefined
  const m: Any = isObj(raw.meta) ? raw.meta : {}
  return {
    id: text(raw.id) || uid(), name: text(raw.name) || 'Project impor', description: text(raw.description), businessContext: text(raw.businessContext),
    actors, flows,
    stack: { web: text(s.web), mobile: text(s.mobile), backend: text(s.backend), database: text(s.database), infra: text(s.infra), extras: Array.isArray(s.extras) ? s.extras.map(String) : [], opts },
    architecture,
    meta: isObj(raw.meta) ? { client: text(m.client), author: text(m.author), version: text(m.version) || '1.0', dayRate: text(m.dayRate), factor: text(m.factor) || '1' } : undefined,
  }
}
