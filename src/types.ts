import type { Edge, Node } from '@xyflow/react'

export type ActorKind = 'human' | 'system' | 'external'
export interface Actor {
  id: string
  name: string
  kind: ActorKind
  color: string
  jobdesc: string
  responsibilities: string // satu per baris
  can: string // hak akses (boleh), satu per baris
  cannot: string // larangan, satu per baris
}

export type StepKind = 'start' | 'action' | 'decision' | 'system' | 'data' | 'external' | 'end'
export interface StepData extends Record<string, unknown> {
  kind: StepKind
  actorId: string
  title: string
  description: string
  input: string
  output: string
  rules: string // business rules / validasi
  errors: string // error handling / edge case
  techRef: string // screen / endpoint / job / topic
  sla: string
}
export type StepNode = Node<StepData, 'step'>
export type FlowEdge = Edge

export interface Flow {
  id: string
  name: string
  description: string
  trigger: string
  references?: string // link docs / catatan integrasi (satu per baris)
  nodes: StepNode[]
  edges: FlowEdge[]
}

export interface StackSelection {
  web: string
  mobile: string
  backend: string
  database: string
  infra: string
  extras: string[]
  opts?: Record<string, string> // pilihan turunan: state, router, ORM, CSS, dsb.
}

export interface Project {
  id: string
  name: string
  description: string
  businessContext: string
  actors: Actor[]
  flows: Flow[]
  stack: StackSelection
  architecture?: Architecture
  meta?: { client: string; author: string; version: string; dayRate: string; factor: string }
}

export type Tab = 'home' | 'project' | 'flows' | 'arch' | 'stack' | 'export'

export interface DbTable { id: string; name: string; purpose: string; columns: string; indexes: string } // columns: "nama|tipe|constraint" per baris
export interface RedisKey { id: string; key: string; type: string; ttl: string; purpose: string }
export interface KafkaTopic { id: string; name: string; producer: string; consumers: string; key: string; payload: string; notes: string }
export interface Dashboard { id: string; name: string; role: string; purpose: string; widgets: string; source: string }
export interface Architecture { tables: DbTable[]; redis: RedisKey[]; kafka: KafkaTopic[]; dashboards: Dashboard[] }
export const emptyArch = (): Architecture => ({ tables: [], redis: [], kafka: [], dashboards: [] })
