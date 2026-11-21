import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import type { TEdge, Template } from './build'
import type { Actor, ActorKind, Architecture, Flow, Project, StackSelection, StepData, StepKind } from './types'

const uid = () => Math.random().toString(36).slice(2, 10)

/** Template buatan sendiri: murni data (bisa disimpan / diekspor), fungsi dibuat saat dipakai. */
export interface SavedTemplate {
  id: string
  name: string
  desc: string
  trigger: string
  references: string
  savedAt: string
  actors: [string, ActorKind][]
  steps: { key: string; actor: string; kind: StepKind; title: string; extra: Partial<StepData> }[]
  edges: TEdge[]
  roles?: Record<string, Partial<Actor>>
  archData?: Architecture
  stackData?: Partial<StackSelection>
}

export interface SaveOptions { name: string; roles: boolean; arch: boolean; stack: boolean }

const reId = <T extends { id: string }>(a: T[]): T[] => a.map((x) => ({ ...x, id: uid() }))

export function flowToSaved(p: Project, f: Flow, o: SaveOptions): SavedTemplate {
  const actorOf = (id: string) => p.actors.find((a) => a.id === id)
  const used = [...new Set(f.nodes.map((n) => n.data.actorId))].map(actorOf).filter((a): a is Actor => !!a)
  const order = { yes: 0, no: 1 } as Record<string, number>
  const edges = [...f.edges].sort((a, b) => (order[String(a.sourceHandle)] ?? 2) - (order[String(b.sourceHandle)] ?? 2))
  const t: SavedTemplate = {
    id: 'saved-' + uid(), name: o.name.trim() || f.name, desc: f.description, trigger: f.trigger, references: f.references ?? '', savedAt: new Date().toISOString(),
    actors: used.map((a) => [a.name, a.kind]),
    steps: f.nodes.map((n) => {
      const { kind, actorId: _a, title, ...rest } = n.data
      const extra = Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v === 'string' && v.trim())) as Partial<StepData>
      return { key: n.id, actor: actorOf(n.data.actorId)?.name ?? 'Aktor', kind, title, extra }
    }),
    edges: edges.map((e) => [e.source, e.target, String(e.label ?? '')] as TEdge),
  }
  if (o.roles) t.roles = Object.fromEntries(used.map((a) => [a.name, { jobdesc: a.jobdesc, responsibilities: a.responsibilities, can: a.can, cannot: a.cannot }]))
  if (o.arch && p.architecture) t.archData = JSON.parse(JSON.stringify(p.architecture))
  if (o.stack) t.stackData = JSON.parse(JSON.stringify(p.stack))
  return t
}

export function toTemplate(s: SavedTemplate): Template {
  return {
    id: s.id, group: 'Template saya', name: s.name, desc: s.desc || 'Template buatan sendiri', trigger: s.trigger, references: s.references,
    actors: s.actors, steps: s.steps, edges: s.edges, roles: s.roles,
    arch: s.archData ? () => { const a = JSON.parse(JSON.stringify(s.archData)) as Architecture; return { tables: reId(a.tables), redis: reId(a.redis), kafka: reId(a.kafka), dashboards: reId(a.dashboards) } } : undefined,
    stack: s.stackData,
  }
}

export const serializeTemplates = (list: SavedTemplate[]) => stringifyYaml({ laneflowTemplates: 1, templates: list }, { lineWidth: 0 })

export function parseTemplates(text: string): SavedTemplate[] {
  const raw = (text.trim().startsWith('{') ? JSON.parse(text) : parseYaml(text)) as { templates?: SavedTemplate[] }
  if (!raw || !Array.isArray(raw.templates)) throw new Error('Bukan file template Laneflow')
  return raw.templates.filter((t) => t && Array.isArray(t.steps) && Array.isArray(t.edges) && Array.isArray(t.actors)).map((t) => ({ ...t, id: 'saved-' + uid() }))
}
