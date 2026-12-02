import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Actor, Architecture, Flow, Project, StepData, StepKind, StepNode, Tab } from './types'
import { emptyArch } from './types'
import { seedProject } from './seed'
import type { Template } from './build'
import type { SavedTemplate } from './savedTemplates'
import { applyExtras, dropUntouchedDefaults, instantiate } from './build'
import { COL, flowLanes, layoutColumns } from './layout'

export const LANE_H = 180
export const NODE_W = 120
export const laneY = (i: number) => i * LANE_H + 45
export const uid = () => Math.random().toString(36).slice(2, 10)

const PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#84cc16', '#a855f7']

export const emptyStep = (kind: StepKind, actorId: string, title: string): StepData => ({
  kind, actorId, title, description: '', input: '', output: '', rules: '', errors: '', techRef: '', sla: '',
})

export const newActor = (n: number): Actor => ({
  id: uid(), name: `Actor ${n}`, kind: 'human', color: PALETTE[(n - 1) % PALETTE.length],
  jobdesc: '', responsibilities: '', can: '', cannot: '',
})

export const newProject = (name = 'Project Baru'): Project => {
  const a = newActor(1)
  a.name = 'User'
  const s = newActor(2)
  s.name = 'System'
  s.kind = 'system'
  return {
    id: uid(), name, description: '', businessContext: '', actors: [a, s],
    flows: [newFlow('Flow 1')],
    stack: { web: '', mobile: '', backend: '', database: '', infra: '', extras: [] },
  }
}

export const newFlow = (name: string): Flow => ({ id: uid(), name, description: '', trigger: '', nodes: [], edges: [] })

/** Pastikan posisi Y setiap node sesuai lane aktornya. */
function relayout(p: Project): Project {
  const ids = p.actors.map((a) => a.id)
  return {
    ...p,
    flows: p.flows.map((f) => {
      const idx = new Map(flowLanes(ids, f.nodes).map((id, i) => [id, i]))
      return { ...f, nodes: f.nodes.map((n) => ({ ...n, position: { x: n.position.x, y: laneY(idx.get(n.data.actorId) ?? 0) } })) }
    }),
  }
}

interface State {
  projects: Project[]
  projectId: string
  flowId: string
  tab: Tab
  selectedNode: string | null
  selectedEdge: string | null
  setTab: (t: Tab) => void
  setProject: (id: string) => void
  setFlow: (id: string) => void
  select: (node: string | null, edge: string | null) => void
  addProject: (name?: string, description?: string) => void
  renameProject: (id: string, name: string) => void
  importProject: (p: Project) => void
  deleteProject: (id: string) => void
  patchProject: (patch: Partial<Project>) => void
  addActor: () => void
  patchActor: (id: string, patch: Partial<Actor>) => void
  moveActor: (id: string, dir: -1 | 1) => void
  deleteActor: (id: string) => void
  addFlow: () => void
  addFromTemplate: (tpl: Template) => void
  past: Project[]
  future: Project[]
  lastPush: number
  hold: boolean
  undo: () => void
  redo: () => void
  pushHistory: () => void
  holdHistory: (v: boolean) => void
  customTemplates: SavedTemplate[]
  addCustomTemplate: (t: SavedTemplate) => void
  removeCustomTemplate: (id: string) => void
  importCustomTemplates: (l: SavedTemplate[]) => void
  picker: boolean
  setPicker: (v: boolean) => void
  autoLayout: () => void
  patchArch: (patch: Partial<Architecture>) => void
  deleteFlow: (id: string) => void
  patchFlow: (id: string, patch: Partial<Flow>) => void
  setFlowGraph: (id: string, graph: Partial<Pick<Flow, 'nodes' | 'edges'>>, history?: boolean) => void
  addStep: (kind: StepKind, actorId: string, x?: number) => string
  patchStep: (nodeId: string, patch: Partial<StepData>) => void
  /** Salin step (beserta koneksi di antara mereka) ke clipboard internal. Mengembalikan jumlah step tersalin. */
  copySteps: (ids: string[]) => number
  /** Tempel clipboard ke flow aktif; hasilnya terpilih. Mengembalikan id step baru. */
  pasteSteps: () => string[]
  duplicateSteps: (ids: string[]) => string[]
  patchStack: (patch: Partial<Project['stack']>) => void
}

// Clipboard hanya di memori (tidak ikut disimpan ke localStorage).
interface Clip { nodes: StepNode[]; edges: Flow['edges'] }
let clipboard: Clip | null = null
const PASTE_GAP = 140

const first = seedProject()

export const useStore = create<State>()(
  persist(
    (set, get) => {
      // riwayat undo/redo per project; perubahan beruntun < 500ms digabung jadi satu langkah
      const upd = (fn: (p: Project) => Project, history = true) =>
        set((s) => {
          const cur = s.projects.find((p) => p.id === s.projectId)
          if (!cur) return {}
          const nxt = fn(cur)
          if (nxt === cur) return {}
          const projects = s.projects.map((p) => (p.id === s.projectId ? nxt : p))
          if (!history || s.hold) return { projects }
          const now = Date.now()
          if (now - s.lastPush < 500) return { projects, future: [], lastPush: now }
          return { projects, past: [...s.past.slice(-99), cur], future: [], lastPush: now }
        })
      const updFlow = (id: string, fn: (f: Flow) => Flow, history = true) =>
        upd((p) => ({ ...p, flows: p.flows.map((f) => (f.id === id ? fn(f) : f)) }), history)
      return {
        projects: [first],
        projectId: first.id,
        flowId: first.flows[0].id,
        tab: 'home',
        selectedNode: null,
        selectedEdge: null,
        setTab: (tab) => set({ tab }),
        setProject: (id) => {
          const p = get().projects.find((x) => x.id === id)
          if (p) set({ projectId: id, flowId: p.flows[0]?.id ?? '', selectedNode: null, selectedEdge: null, past: [], future: [] })
        },
        setFlow: (flowId) => set({ flowId, selectedNode: null, selectedEdge: null }),
        select: (selectedNode, selectedEdge) => set({ selectedNode, selectedEdge }),
        renameProject: (id, name) => set((st) => ({ projects: st.projects.map((p) => (p.id === id && name.trim() ? { ...p, name: name.trim() } : p)) })),
        addProject: (name, description) => {
          const p = newProject(name?.trim() || 'Project Baru')
          if (description) p.description = description
          set((s) => ({ projects: [...s.projects, p], projectId: p.id, flowId: p.flows[0].id, tab: 'flows', past: [], future: [] }))
        },
        importProject: (p) => {
          const np = { ...p, id: uid() }
          set((s) => ({ projects: [...s.projects, np], projectId: np.id, flowId: np.flows[0]?.id ?? '', past: [], future: [] }))
        },
        deleteProject: (id) =>
          set((s) => {
            let projects = s.projects.filter((p) => p.id !== id)
            if (!projects.length) projects = [newProject()]
            const cur = projects.find((p) => p.id === s.projectId) ?? projects[0]
            return { projects, projectId: cur.id, flowId: cur.flows[0]?.id ?? '', past: [], future: [] }
          }),
        patchProject: (patch) => upd((p) => ({ ...p, ...patch })),
        addActor: () => upd((p) => ({ ...p, actors: [...p.actors, newActor(p.actors.length + 1)] })),
        patchActor: (id, patch) => upd((p) => ({ ...p, actors: p.actors.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
        moveActor: (id, dir) =>
          upd((p) => {
            const i = p.actors.findIndex((a) => a.id === id)
            const j = i + dir
            if (i < 0 || j < 0 || j >= p.actors.length) return p
            const actors = [...p.actors]
            ;[actors[i], actors[j]] = [actors[j], actors[i]]
            return relayout({ ...p, actors })
          }),
        deleteActor: (id) =>
          upd((p) => {
            const actors = p.actors.filter((a) => a.id !== id)
            const flows = p.flows.map((f) => {
              const gone = new Set(f.nodes.filter((n) => n.data.actorId === id).map((n) => n.id))
              return {
                ...f,
                nodes: f.nodes.filter((n) => !gone.has(n.id)),
                edges: f.edges.filter((e) => !gone.has(e.source) && !gone.has(e.target)),
              }
            })
            return relayout({ ...p, actors, flows })
          }),
        addFromTemplate: (tpl) => {
          const proj = get().projects.find((q) => q.id === get().projectId)!
          const r = instantiate(proj.actors, tpl)
          upd((p) => dropUntouchedDefaults(applyExtras(relayout({ ...p, actors: r.actors, flows: [...p.flows, r.flow] }), tpl)))
          set({ flowId: r.flow.id, selectedNode: null, selectedEdge: null })
        },
        past: [],
        future: [],
        lastPush: 0,
        hold: false,
        holdHistory: (hold) => set({ hold }),
        pushHistory: () => set((s) => {
          const cur = s.projects.find((p) => p.id === s.projectId)
          return cur ? { past: [...s.past.slice(-99), cur], future: [], lastPush: 0 } : {}
        }),
        undo: () => set((s) => {
          const prev = s.past[s.past.length - 1]
          const cur = s.projects.find((p) => p.id === s.projectId)
          if (!prev || !cur || prev.id !== cur.id) return {}
          return {
            projects: s.projects.map((p) => (p.id === prev.id ? prev : p)), past: s.past.slice(0, -1), future: [...s.future, cur], lastPush: 0,
            flowId: prev.flows.some((f) => f.id === s.flowId) ? s.flowId : (prev.flows[0]?.id ?? ''), selectedNode: null, selectedEdge: null,
          }
        }),
        redo: () => set((s) => {
          const next = s.future[s.future.length - 1]
          const cur = s.projects.find((p) => p.id === s.projectId)
          if (!next || !cur || next.id !== cur.id) return {}
          return {
            projects: s.projects.map((p) => (p.id === next.id ? next : p)), future: s.future.slice(0, -1), past: [...s.past, cur], lastPush: 0,
            flowId: next.flows.some((f) => f.id === s.flowId) ? s.flowId : (next.flows[0]?.id ?? ''), selectedNode: null, selectedEdge: null,
          }
        }),
        customTemplates: [],
        addCustomTemplate: (t) => set((s) => ({ customTemplates: [...s.customTemplates, t] })),
        removeCustomTemplate: (id) => set((s) => ({ customTemplates: s.customTemplates.filter((t) => t.id !== id) })),
        importCustomTemplates: (l) => set((s) => ({ customTemplates: [...s.customTemplates, ...l] })),
        picker: false,
        setPicker: (picker) => set({ picker }),
        autoLayout: () => {
          const fid = get().flowId
          upd((p) => relayout({
            ...p,
            flows: p.flows.map((f) => {
              if (f.id !== fid) return f
              const cols = layoutColumns(f.nodes.map((n) => ({ id: n.id, actorId: n.data.actorId, start: n.data.kind === 'start' })), f.edges)
              return { ...f, nodes: f.nodes.map((n) => ({ ...n, position: { x: (cols.get(n.id) ?? 0) * COL, y: n.position.y } })) }
            }),
          }))
        },
        addFlow: () => {
          const f = newFlow(`Flow ${get().projects.find((p) => p.id === get().projectId)!.flows.length + 1}`)
          upd((p) => ({ ...p, flows: [...p.flows, f] }))
          set({ flowId: f.id, selectedNode: null, selectedEdge: null })
        },
        deleteFlow: (id) => {
          upd((p) => ({ ...p, flows: p.flows.filter((f) => f.id !== id) }))
          const p = get().projects.find((x) => x.id === get().projectId)!
          if (get().flowId === id) set({ flowId: p.flows[0]?.id ?? '' })
        },
        patchFlow: (id, patch) => updFlow(id, (f) => ({ ...f, ...patch })),
        setFlowGraph: (id, g, history = true) => updFlow(id, (f) => ({ ...f, ...g }), history),
        addStep: (kind, actorId, x) => {
          const id = uid()
          const p = get().projects.find((q) => q.id === get().projectId)!
          const titles: Record<StepKind, string> = {
            start: 'Mulai', action: 'Aksi baru', decision: 'Keputusan?', system: 'Proses sistem',
            data: 'Simpan data', external: 'Layanan eksternal', end: 'Selesai',
          }
          const flow = p.flows.find((f) => f.id === get().flowId)!
          const maxX = flow.nodes.reduce((m, n) => Math.max(m, n.position.x), -COL)
          const node: StepNode = {
            id, type: 'step', position: { x: x ?? maxX + COL, y: 0 },
            data: emptyStep(kind, actorId, titles[kind]),
          }
          upd((pp) => relayout({ ...pp, flows: pp.flows.map((f) => (f.id === flow.id ? { ...f, nodes: [...f.nodes, node] } : f)) }))
          return id
        },
        patchStep: (nodeId, patch) => {
          const flowId = get().flowId
          upd((p) => {
            const np = {
              ...p,
              flows: p.flows.map((f) =>
                f.id !== flowId ? f : { ...f, nodes: f.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n)) },
              ),
            }
            return 'actorId' in patch ? relayout(np) : np
          })
        },
        copySteps: (ids) => {
          const p = get().projects.find((q) => q.id === get().projectId)
          const f = p?.flows.find((x) => x.id === get().flowId)
          if (!f) return 0
          const pick = new Set(ids)
          const nodes = f.nodes.filter((n) => pick.has(n.id))
          if (!nodes.length) return 0
          clipboard = {
            nodes: nodes.map((n) => ({ ...n, position: { ...n.position }, data: { ...n.data } })),
            edges: f.edges.filter((e) => pick.has(e.source) && pick.has(e.target)).map((e) => ({ ...e })),
          }
          return nodes.length
        },
        pasteSteps: () => {
          const clip = clipboard
          const st = get()
          const proj = st.projects.find((q) => q.id === st.projectId)
          if (!clip || !proj || !proj.flows.some((f) => f.id === st.flowId)) return []
          const xs = clip.nodes.map((n) => n.position.x)
          const dx = Math.ceil((Math.max(...xs) - Math.min(...xs) + PASTE_GAP) / 20) * 20 // kelipatan grid, tepat di kanan kelompok asal
          const ids = new Map(clip.nodes.map((n) => [n.id, uid()]))
          const fallback = proj.actors[0]?.id ?? ''
          const nodes: StepNode[] = clip.nodes.map((n) => ({
            ...n,
            id: ids.get(n.id)!,
            selected: true,
            position: { x: n.position.x + dx, y: n.position.y },
            data: {
              ...n.data,
              actorId: proj.actors.some((a) => a.id === n.data.actorId) ? n.data.actorId : fallback, // clipboard bisa berasal dari project lain
              title: `${n.data.title} (salinan)`,
            },
          }))
          const edges = clip.edges.map((e) => ({ ...e, id: uid(), source: ids.get(e.source)!, target: ids.get(e.target)!, selected: false }))
          upd((pp) => relayout({
            ...pp,
            flows: pp.flows.map((f) => (f.id !== st.flowId ? f : {
              ...f,
              nodes: [...f.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), ...nodes],
              edges: [...f.edges, ...edges],
            })),
          }))
          // tempel berikutnya mendarat di kanan hasil tempel ini, bukan menumpuk
          clipboard = { ...clip, nodes: clip.nodes.map((n) => ({ ...n, position: { x: n.position.x + dx, y: n.position.y } })) }
          set({ selectedNode: nodes.length === 1 ? nodes[0].id : null, selectedEdge: null })
          return nodes.map((n) => n.id)
        },
        duplicateSteps: (ids) => (get().copySteps(ids) ? get().pasteSteps() : []),
        patchArch: (patch) => upd((p) => ({ ...p, architecture: { ...emptyArch(), ...(p.architecture ?? {}), ...patch } })),
        patchStack: (patch) => upd((p) => ({ ...p, stack: { ...p.stack, ...patch } })),
      }
    },
    { name: 'flow-maker-v1', partialize: (s) => ({ projects: s.projects, projectId: s.projectId, flowId: s.flowId, tab: s.tab, customTemplates: s.customTemplates }) },
  ),
)

export const useProject = () => useStore((s) => s.projects.find((p) => p.id === s.projectId) ?? s.projects[0])
export const useFlow = () => {
  const p = useProject()
  const fid = useStore((s) => s.flowId)
  return p.flows.find((f) => f.id === fid) ?? p.flows[0]
}
