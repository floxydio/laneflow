import type { Actor, ActorKind, Architecture, Flow, Project, StepData, StepKind, StepNode, StackSelection } from './types'

export interface TStep { key: string; actor: string; kind: StepKind; title: string; extra: Partial<StepData> }
export type TEdge = [from: string, to: string, label?: string]
export interface Template {
  id: string
  group: string
  name: string
  desc: string
  trigger: string
  references: string
  roles?: Record<string, Partial<Actor>>
  arch?: () => Architecture
  stack?: Partial<StackSelection>
  actors: [name: string, kind: ActorKind][]
  steps: TStep[]
  edges: TEdge[]
}

const PALETTE = ['#5b8def', '#2fb8a6', '#e0a63b', '#e5534b', '#a77bf0', '#ff6d5a', '#84cc16', '#06b6d4']
const uid = () => Math.random().toString(36).slice(2, 10)
import { COL, flowLanes, layoutColumns } from './layout'
import { allOpts } from './catalog'
const LANE = 180
const laneY = (i: number) => i * LANE + 45

export const st = (key: string, actor: string, kind: StepKind, title: string, extra: Partial<StepData> = {}): TStep => ({ key, actor, kind, title, extra })

const blank = (kind: StepKind, actorId: string, title: string): StepData => ({
  kind, actorId, title, description: '', input: '', output: '', rules: '', errors: '', techRef: '', sla: '',
})

/** Buat flow dari template; aktor dengan nama sama dipakai ulang, sisanya ditambahkan. */
export function instantiate(existing: Actor[], tpl: Template, alias: Record<string, string> = {}): { actors: Actor[]; flow: Flow } {
  const actors = [...existing]
  const idOf = (orig: string) => {
    const name = alias[orig] ?? orig
    let a = actors.find((x) => x.name.trim().toLowerCase() === name.toLowerCase())
    if (!a) {
      const kind = tpl.actors.find((x) => x[0] === orig)?.[1] ?? 'human'
      a = { id: uid(), name, kind, color: PALETTE[actors.length % PALETTE.length], jobdesc: '', responsibilities: '', can: '', cannot: '' }
      actors.push(a)
    }
    return a.id
  }
  tpl.actors.forEach(([n]) => idOf(n))
  const ids = new Map(tpl.steps.map((s) => [s.key, uid()]))
  const kindOf = new Map(tpl.steps.map((s) => [s.key, s.kind]))
  const aidOf = new Map(tpl.steps.map((s) => [s.key, idOf(s.actor)]))
  const cols = layoutColumns(tpl.steps.map((s) => ({ id: s.key, actorId: aidOf.get(s.key)!, start: s.kind === 'start' })), tpl.edges.map((e) => ({ source: e[0], target: e[1] })))
  const nodes: StepNode[] = tpl.steps.map((s) => {
    const aid = aidOf.get(s.key)!
    return { id: ids.get(s.key)!, type: 'step', position: { x: (cols.get(s.key) ?? 0) * COL, y: 0 }, data: { ...blank(s.kind, aid, s.title), ...s.extra } }
  })
  const seen = new Map<string, number>()
  const edges = tpl.edges.map((e) => {
    const n = seen.get(e[0]) ?? 0
    seen.set(e[0], n + 1)
    const handle = kindOf.get(e[0]) === 'decision' ? (n === 0 ? 'yes' : n === 1 ? 'no' : 'r') : 'r'
    return { id: uid(), source: ids.get(e[0])!, target: ids.get(e[1])!, sourceHandle: handle, targetHandle: 'l', label: e[2] ?? '' }
  })
  const flow: Flow = { id: uid(), name: tpl.name, description: tpl.desc, trigger: tpl.trigger, references: tpl.references, nodes, edges }
  // posisi Y final mengikuti urutan aktor akhir
  flow.nodes = layoutY(actors, flow.nodes)
  return { actors, flow }
}

export interface ExampleSpec {
  id: string
  name: string
  desc: string
  businessContext: string
  templates: string[]
  stack: StackSelection
  actorNotes?: Record<string, Partial<Actor>>
  arch?: () => Architecture
  alias?: Record<string, string> // ganti nama aktor template -> aktor project (hindari aktor ganda)
}

export function buildProject(spec: ExampleSpec, all: Template[]): Project {
  let actors: Actor[] = []
  const flows: Flow[] = []
  for (const tid of spec.templates) {
    const t = all.find((x) => x.id === tid)
    if (!t) continue
    const r = instantiate(actors, t, spec.alias)
    actors = r.actors
    flows.push(r.flow)
  }
  actors = actors.map((a) => ({ ...a, ...(spec.actorNotes?.[a.name] ?? {}) }))
  flows.forEach((f) => { f.nodes = layoutY(actors, f.nodes) })
  return { id: uid(), name: spec.name, description: spec.desc, businessContext: spec.businessContext, actors, flows, stack: spec.stack, architecture: spec.arch?.() }
}

/** Y tiap node mengikuti lane aktor yang dipakai flow itu saja. */
function layoutY(actors: Actor[], nodes: StepNode[]): StepNode[] {
  const idx = new Map(flowLanes(actors.map((a) => a.id), nodes).map((id, i) => [id, i]))
  return nodes.map((n) => ({ ...n, position: { x: n.position.x, y: laneY(idx.get(n.data.actorId) ?? 0) } }))
}

/** Terapkan data pendukung template: role aktor, arsitektur (digabung tanpa duplikat), dan saran stack (hanya yang masih kosong). */
export function applyExtras(p: Project, tpl: Template): Project {
  const actors = p.actors.map((a) => {
    const r = tpl.roles?.[a.name]
    if (!r || a.jobdesc.trim()) return a
    return { ...a, jobdesc: r.jobdesc ?? '', responsibilities: a.responsibilities || r.responsibilities || '', can: a.can || r.can || '', cannot: a.cannot || r.cannot || '' }
  })
  const add = tpl.arch?.()
  const cur = p.architecture ?? { tables: [], redis: [], kafka: [], dashboards: [] }
  const uniq = <T,>(a: T[], b: T[] | undefined, key: (x: T) => string) => {
    const seen = new Set(a.map(key))
    return [...a, ...(b ?? []).filter((x) => !seen.has(key(x)))]
  }
  const architecture = add ? {
    tables: uniq(cur.tables, add.tables, (x) => x.name),
    redis: uniq(cur.redis, add.redis, (x) => x.key),
    kafka: uniq(cur.kafka, add.kafka, (x) => x.name),
    dashboards: uniq(cur.dashboards, add.dashboards, (x) => x.name),
  } : p.architecture
  const t = tpl.stack ?? {}
  const stack = {
    web: p.stack.web || t.web || '', mobile: p.stack.mobile || t.mobile || '', backend: p.stack.backend || t.backend || '',
    database: p.stack.database || t.database || '', infra: p.stack.infra || t.infra || '',
    extras: [...new Set([...p.stack.extras, ...(t.extras ?? [])])],
    opts: p.stack.opts,
  }
  stack.opts = { ...allOpts(stack), ...(p.stack.opts ?? {}) }
  return { ...p, actors, architecture, stack }
}

/** Buang aktor bawaan project baru (User / System) yang belum diisi & tidak dipakai step manapun. */
export function dropUntouchedDefaults(p: Project): Project {
  const used = new Set(p.flows.flatMap((f) => f.nodes.map((n) => n.data.actorId)))
  const untouched = (a: Actor) => ['user', 'system'].includes(a.name.trim().toLowerCase()) && !used.has(a.id) && !a.jobdesc.trim() && !a.responsibilities.trim() && !a.can.trim() && !a.cannot.trim()
  return { ...p, actors: p.actors.filter((a) => !untouched(a)) }
}
