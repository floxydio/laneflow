import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Background, BackgroundVariant, Controls, Handle, MarkerType, MiniMap, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Connection, type Edge, type EdgeChangeset, type Node, type NodeChangeset, type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { LANE_H, NODE_W, laneY, useFlow, useProject, useStore } from '../store'
import type { StepKind, StepNode } from '../types'
import { TEMPLATES } from '../templates'
import { toTemplate } from '../savedTemplates'
import { flowLanes } from '../layout'
import { ActorsSide, ProjectSide, TemplatesSide } from './SideTabs'
import { HelpButton } from './Dialogs'
import { KIND_COLOR, KindIcon } from './icons'

const KINDS: { k: StepKind; label: string; hint: string }[] = [
  { k: 'start', label: 'Trigger / Start', hint: 'Kejadian yang memulai flow' },
  { k: 'action', label: 'Aksi manual', hint: 'Dikerjakan oleh manusia / role' },
  { k: 'decision', label: 'Decision', hint: 'Percabangan berdasarkan kondisi' },
  { k: 'system', label: 'Proses sistem', hint: 'API, job, atau worker otomatis' },
  { k: 'data', label: 'Data', hint: 'Baca / tulis database atau storage' },
  { k: 'external', label: 'Layanan eksternal', hint: 'Gateway, email, webhook pihak ketiga' },
  { k: 'end', label: 'End', hint: 'Hasil akhir flow (sukses / gagal)' },
]

const radius = (k: StepKind) => (k === 'start' ? '34px 8px 8px 34px' : '8px')

function StepView({ id, data, selected }: NodeProps<StepNode>) {
  const p = useProject()
  const flow = useFlow()
  const { select, setPicker } = useStore()
  const actor = p.actors.find((a) => a.id === data.actorId)
  const outs = flow.edges.filter((e) => e.source === id).length
  const open = data.kind !== 'end' && outs < (data.kind === 'decision' ? 2 : 1)
  return (
    <div className="n8n-node">
      <Handle id="l" type="target" position={Position.Left} />
      <div className={`n8n-box ${selected ? 'sel' : ''}`} style={{ borderRadius: radius(data.kind) }}>
        <KindIcon kind={data.kind} />
      </div>
      {data.kind === 'decision' ? (
        <>
          <Handle id="yes" type="source" position={Position.Right} style={{ top: '30%' }} />
          <Handle id="no" type="source" position={Position.Right} style={{ top: '70%' }} />
          <Handle id="r" type="source" position={Position.Right} style={{ opacity: 0, pointerEvents: 'none' }} />
          
        </>
      ) : (
        <Handle id="r" type="source" position={Position.Right} />
      )}
      {open && (
        <button className="n8n-plus nodrag nopan" title="Tambah step berikutnya" onClick={(e) => { e.stopPropagation(); select(id, null); setPicker(true) }}>+</button>
      )}
      <div className="n8n-label">
        <b>{data.title || '(tanpa judul)'}</b>
        <span><i style={{ background: actor?.color }} />{actor?.name ?? '—'}</span>
        {data.techRef && <em>{data.techRef}</em>}
      </div>
    </div>
  )
}

function LaneView({ data }: NodeProps<Node<{ name: string; color: string; kind: string; odd: boolean; moveTo?: boolean }>>) {
  return (
    <div className={`lane ${data.odd ? 'odd' : ''} ${data.moveTo ? 'hot' : ''}`}>
      {data.moveTo && <span className="lane-badge" style={{ borderColor: data.color }}>Pindah ke: <b>{data.name}</b></span>}
      <div className="lane-label" style={{ borderLeftColor: data.color }}>
        <b>{data.name}</b>
        <small>{data.kind === 'human' ? 'role' : data.kind === 'system' ? 'sistem' : 'eksternal'}</small>
      </div>
    </div>
  )
}

const nodeTypes = { step: StepView, lane: LaneView }

function Picker({ onAdd, onClose }: { onAdd: (k: StepKind, actorId: string) => void; onClose: () => void }) {
  const p = useProject()
  const [actorId, setActor] = useState(p.actors[0]?.id ?? '')
  const [q, setQ] = useState('')
  return (
    <aside className="side">
      <div className="side-head"><h3>Tambah step</h3><button className="ghost small" onClick={onClose}>Tutup</button></div>
      <input autoFocus placeholder="Cari tipe step…" value={q} onChange={(e) => setQ(e.target.value)} />
      <label>Dikerjakan oleh
        <select value={actorId} onChange={(e) => setActor(e.target.value)}>
          {p.actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      <div className="picker">
        {KINDS.filter((k) => (k.label + k.hint).toLowerCase().includes(q.toLowerCase())).map((k) => (
          <button key={k.k} onClick={() => onAdd(k.k, actorId)}>
            <span className="pk-ico" style={{ borderRadius: radius(k.k) }}><KindIcon kind={k.k} size={20} /></span>
            <span><b>{k.label}</b><small>{k.hint}</small></span>
          </button>
        ))}
      </div>
      <p className="muted small">Bila ada step terpilih, step baru otomatis tersambung dari step tersebut.</p>
    </aside>
  )
}

function Inspector({ onClose }: { onClose: () => void }) {
  const p = useProject()
  const flow = useFlow()
  const { selectedNode, selectedEdge, patchStep, patchFlow, setFlowGraph, select, duplicateSteps } = useStore()
  const [view, setView] = useState<'flow' | 'actors' | 'project' | 'tpl'>('flow')
  const [nodeTab, setNodeTab] = useState<'main' | 'rules'>('main')
  const node = flow.nodes.find((n) => n.id === selectedNode)
  const edge = flow.edges.find((e) => e.id === selectedEdge)

  if (edge) {
    return (
      <aside className="side">
        <div className="side-head"><h3>Koneksi</h3><button className="ghost small" onClick={onClose}>Tutup</button></div>
        <label>Label / kondisi
          <input value={String(edge.label ?? '')} placeholder="mis. Ya, Stok kurang, Bayar sukses"
            onChange={(e) => setFlowGraph(flow.id, { edges: flow.edges.map((x) => (x.id === edge.id ? { ...x, label: e.target.value } : x)) })} />
        </label>
        <button className="danger" onClick={() => { setFlowGraph(flow.id, { edges: flow.edges.filter((x) => x.id !== edge.id) }); select(null, null) }}>Hapus koneksi</button>
      </aside>
    )
  }
  if (!node) {
    return (
      <aside className="side">
        <div className="side-head"><nav className="seg mini grow">
          {([['flow', 'Flow'], ['actors', 'Aktor'], ['project', 'Project'], ['tpl', 'Template']] as const).map(([k, l]) => (
            <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>
          ))}
        </nav><button className="ghost small" onClick={onClose}>Tutup</button></div>
        {view === 'actors' && <ActorsSide />}
        {view === 'project' && <ProjectSide />}
        {view === 'tpl' && <TemplatesSide />}
        {view === 'flow' && (
          <>
            <label>Nama flow<input value={flow.name} onChange={(e) => patchFlow(flow.id, { name: e.target.value })} /></label>
            <label>Trigger<input value={flow.trigger} placeholder="Apa yang memulai flow ini?" onChange={(e) => patchFlow(flow.id, { trigger: e.target.value })} /></label>
            <label>Deskripsi<textarea rows={4} value={flow.description} onChange={(e) => patchFlow(flow.id, { description: e.target.value })} /></label>
            <label>Referensi (docs / catatan integrasi)<textarea rows={6} value={flow.references ?? ''} placeholder="URL docs, endpoint, catatan versi API" onChange={(e) => patchFlow(flow.id, { references: e.target.value })} /></label>
            <p className="muted small">Klik node untuk mengedit detailnya. Seret node ke lane lain untuk memindahkan tanggung jawab ke aktor lain (lane tujuan menyala saat diseret). Ctrl+D menduplikat step terpilih. Tarik dari titik di sisi kanan node untuk menyambungkan.</p>
          </>
        )}
      </aside>
    )
  }
  const d = node.data
  const f = (k: keyof typeof d, label: string, rows = 2, ph = '') => (
    <label>{label}
      <textarea rows={rows} value={String(d[k] ?? '')} placeholder={ph} onChange={(e) => patchStep(node.id, { [k]: e.target.value })} />
    </label>
  )
  const f2 = (k: keyof typeof d, rows: number, ph: string) => (
    <textarea rows={rows} value={String(d[k] ?? '')} placeholder={ph} onChange={(e) => patchStep(node.id, { [k]: e.target.value })} />
  )
  const rulesCount = [d.rules, d.errors, d.sla].filter((x) => String(x).trim()).length
  return (
    <aside className="side">
      <div className="side-head">
        <span className="pk-ico" style={{ borderRadius: radius(d.kind) }}><KindIcon kind={d.kind} size={18} /></span>
        <h3>{d.title || 'Step'}</h3>
        <button className="ghost small" onClick={onClose}>Tutup</button>
      </div>
      <label>Judul<input value={d.title} onChange={(e) => patchStep(node.id, { title: e.target.value })} /></label>
      <div className="row">
        <label className="grow">Aktor (lane)
          <select value={d.actorId} onChange={(e) => patchStep(node.id, { actorId: e.target.value })}>
            {p.actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="grow">Tipe
          <select value={d.kind} onChange={(e) => patchStep(node.id, { kind: e.target.value as StepKind })}>
            {KINDS.map((k) => <option key={k.k} value={k.k}>{k.label}</option>)}
          </select>
        </label>
      </div>
      <nav className="seg mini">
        <button className={nodeTab === 'main' ? 'on' : ''} onClick={() => setNodeTab('main')}>Utama</button>
        <button className={nodeTab === 'rules' ? 'on' : ''} onClick={() => setNodeTab('rules')}>Aturan &amp; error{rulesCount > 0 && <small>{rulesCount}</small>}</button>
      </nav>
      {nodeTab === 'main' && (
        <>
          {f('description', 'Deskripsi (apa yang terjadi)', 3)}
          <label>Referensi teknis<input value={d.techRef} placeholder="POST /orders · screen CheckoutPage · job send-email" onChange={(e) => patchStep(node.id, { techRef: e.target.value })} /></label>
          <div className="row io">
            <label className="grow">Input{f2('input', 3, 'cart_id\naddress_id')}</label>
            <label className="grow">Output{f2('output', 3, 'order_id')}</label>
          </div>
        </>
      )}
      {nodeTab === 'rules' && (
        <>
          {f('rules', 'Aturan bisnis / validasi', 5, 'Stok >= qty\nHarga dari DB')}
          {f('errors', 'Error handling / edge case', 5, 'Stok kurang -> 409\nTimeout -> retry 3x')}
          <label>SLA / timeout<input value={d.sla} placeholder="maks 1x24 jam" onChange={(e) => patchStep(node.id, { sla: e.target.value })} /></label>
        </>
      )}
      <button title="Salin step ini (Ctrl+D)" onClick={() => duplicateSteps([node.id])}>Duplikat step</button>
      <button className="danger" onClick={() => {
        setFlowGraph(flow.id, { nodes: flow.nodes.filter((n) => n.id !== node.id), edges: flow.edges.filter((e) => e.source !== node.id && e.target !== node.id) })
        select(null, null)
      }}>Hapus step</button>
    </aside>
  )
}

function Canvas() {
  const p = useProject()
  const flow = useFlow()
  const { selectedNode, selectedEdge, select, setFlowGraph, addStep, patchStep, picker, setPicker, autoLayout, pushHistory, holdHistory, undo, redo, copySteps, pasteSteps, duplicateSteps } = useStore()
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const { setViewport } = useReactFlow()
  const canvasRef = useRef<HTMLDivElement>(null)
  const [side, setSide] = useState(false)
  const showSide = picker || side || !!selectedNode || !!selectedEdge
  const closeAll = useCallback(() => { select(null, null); setPicker(false); setSide(false) }, [select, setPicker])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) closeAll() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [closeAll])
  // step terpilih: yang bertanda selected (multi-pilih) atau step yang sedang dibuka di panel
  const selectedIds = useCallback(() => {
    const st = useStore.getState()
    const f = st.projects.find((x) => x.id === st.projectId)?.flows.find((x) => x.id === st.flowId)
    const ids = f ? f.nodes.filter((n) => n.selected).map((n) => n.id) : []
    if (!ids.length && st.selectedNode) ids.push(st.selectedNode)
    return ids
  }, [])
  // Ctrl+C / Ctrl+V / Ctrl+D untuk step. Tidak aktif saat mengetik di kolom isian.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable)) return
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      const k = e.key.toLowerCase()
      if (k === 'c') { const ids = selectedIds(); if (ids.length) { copySteps(ids); e.preventDefault() } }
      else if (k === 'v') { if (pasteSteps().length) e.preventDefault() }
      else if (k === 'd') { const ids = selectedIds(); if (ids.length) { duplicateSteps(ids); e.preventDefault() } }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [selectedIds, copySteps, pasteSteps, duplicateSteps])
  const hasSelection = !!selectedNode || flow.nodes.some((n) => n.selected)
  const laneActors = useMemo(() => {
    const order = flowLanes(p.actors.map((a) => a.id), flow.nodes)
    return order.map((id) => p.actors.find((a) => a.id === id)!)
  }, [p.actors, flow.nodes])
  const laneW = useMemo(() => Math.max(1200, flow.nodes.reduce((m, n) => Math.max(m, n.position.x), 0) + 190 + 320), [flow.nodes])
  // tampilan awal terbaca: zoom wajar, mulai dari kiri (lane + Start), bukan "fit semua"
  const resetView = useCallback(() => {
    const h = canvasRef.current?.clientHeight ?? 700
    const z = Math.min(0.95, Math.max(0.6, (h - 20) / (Math.max(1, laneActors.length) * LANE_H + 40)))
    setViewport({ x: 200 * z + 16, y: 16, zoom: z }, { duration: 200 })
  }, [laneActors.length, setViewport])
  // lane tujuan saat sebuah node diseret ke lane aktor lain (null = tetap di lane sendiri)
  const [hotLane, setHotLane] = useState<number | null>(null)
  const laneIndexAt = useCallback((y: number) => Math.min(laneActors.length - 1, Math.max(0, Math.floor((y + 40) / LANE_H))), [laneActors.length])
  const lanes: Node[] = useMemo(
    () => laneActors.map((a, i) => ({
      id: `lane-${a.id}`, type: 'lane', width: laneW, height: LANE_H, position: { x: -190, y: i * LANE_H }, draggable: false, selectable: false, focusable: false,
      zIndex: -1, style: { width: laneW, height: LANE_H, pointerEvents: 'none' as const },
      data: { name: a.name, color: a.color, kind: a.kind, odd: i % 2 === 1, moveTo: hotLane === i },
    })),
    [laneActors, laneW, hotLane],
  )
  const nodes = useMemo(() => [...lanes, ...flow.nodes], [lanes, flow.nodes])
  const edges = useMemo(
    () => flow.edges.map((e) => ({
      ...e, type: 'default', markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
      labelBgPadding: [6, 3] as [number, number], labelBgBorderRadius: 4, labelBgStyle: { fill: 'var(--panel)', stroke: 'var(--border)' },
      labelStyle: { fontSize: 11, fill: 'var(--text)' },
    })),
    [flow.edges],
  )

  // hanya penghapusan yang masuk riwayat; ukuran/seleksi/posisi saat drag tidak (drag dicatat sekali di dragStart)
  const onNodesChange = useCallback((ch: NodeChangeset<Node>) => {
    const hist = ch.toArray().some((c) => c.type === 'remove')
    setFlowGraph(flow.id, { nodes: ch.applyTo(nodes).filter((n) => n.type === 'step') as StepNode[] }, hist)
  }, [flow.id, nodes, setFlowGraph])
  const onEdgesChange = useCallback((ch: EdgeChangeset<Edge>) => {
    const hist = ch.toArray().some((c) => c.type === 'remove')
    setFlowGraph(flow.id, { edges: ch.applyTo(flow.edges as Edge[]) }, hist)
  }, [flow.id, flow.edges, setFlowGraph])
  const onConnect = useCallback((c: Connection) => {
    setFlowGraph(flow.id, { edges: [...flow.edges, { id: Math.random().toString(36).slice(2, 10), source: c.source, target: c.target, sourceHandle: c.sourceHandle, targetHandle: c.targetHandle, label: c.sourceHandle === 'yes' ? 'Ya' : c.sourceHandle === 'no' ? 'Tidak' : '' }] })
  }, [flow.id, flow.edges, setFlowGraph])

  const onNodeDragStart = useCallback(() => { pushHistory(); holdHistory(true) }, [pushHistory, holdHistory])
  // saat diseret: sorot lane tujuan bila node akan berpindah aktor, supaya perpindahan tidak mengejutkan
  const onNodeDrag = useCallback((_: unknown, n: Node) => {
    if (n.type !== 'step') return
    const li = laneIndexAt(n.position.y)
    const a = laneActors[li]
    const next = a && a.id !== (n.data as StepNode['data']).actorId ? li : null
    setHotLane((h) => (h === next ? h : next))
  }, [laneActors, laneIndexAt])
  // lepas node -> pindah ke lane terdekat (otomatis ganti aktor) & snap Y. Berlaku untuk semua node yang ikut terseret (multi-pilih).
  const onNodeDragStop = useCallback((_: unknown, n: Node, dragged: Node[]) => {
    setHotLane(null)
    const moved = (dragged?.length ? dragged : [n]).filter((x) => x.type === 'step')
    const place = new Map<string, { x: number; y: number }>()
    const toActor: [string, string][] = []
    for (const m of moved) {
      const li = laneIndexAt(m.position.y)
      const a = laneActors[li]
      if (!a) continue
      place.set(m.id, { x: m.position.x, y: laneY(li) })
      if (a.id !== (m.data as StepNode['data']).actorId) toActor.push([m.id, a.id])
    }
    if (place.size) setFlowGraph(flow.id, { nodes: flow.nodes.map((x) => (place.has(x.id) ? { ...x, position: place.get(x.id)! } : x)) })
    toActor.forEach(([id, actorId]) => patchStep(id, { actorId }))
    holdHistory(false)
  }, [laneActors, laneIndexAt, flow.id, flow.nodes, setFlowGraph, patchStep, holdHistory])

  const add = (k: StepKind, actorId: string) => {
    const prev = selectedNode
    const pn = flow.nodes.find((n) => n.id === prev)
    const id = addStep(k, actorId, pn ? pn.position.x + 180 : undefined)
    if (prev && pn) {
      const { projects, projectId, flowId } = useStore.getState()
      const fl = projects.find((x) => x.id === projectId)!.flows.find((x) => x.id === flowId)!
      const outs = fl.edges.filter((e) => e.source === prev).length
      const dec = pn.data.kind === 'decision'
      const handle = dec ? (outs === 0 ? 'yes' : 'no') : 'r'
      const label = dec ? (outs === 0 ? 'Ya' : outs === 1 ? 'Tidak' : '') : ''
      setFlowGraph(flow.id, { edges: [...fl.edges, { id: Math.random().toString(36).slice(2, 10), source: prev, target: id, sourceHandle: handle, targetHandle: 'l', label }] })
    }
    select(id, null)
    setPicker(false)
  }

  return (
    <div className={`editor ${showSide ? 'with-side' : ''}`}>
      <div className="canvas" ref={canvasRef}>
        <div className="tools">
          <HelpButton topic="flow" />
          <button title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>Undo</button>
          <button title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>Redo</button>
          <button title="Rapikan posisi node" onClick={() => { autoLayout(); setTimeout(resetView, 50) }}>Rapikan</button>
          <button title="Duplikat step terpilih (Ctrl+D). Salin: Ctrl+C, tempel: Ctrl+V. Pilih beberapa dengan Ctrl+klik atau Shift+seret." disabled={!hasSelection} onClick={() => { const ids = selectedIds(); if (ids.length) duplicateSteps(ids) }}>Duplikat</button>
          <button title="Aktor, flow, project" onClick={() => { select(null, null); setPicker(false); setSide(true) }}>Pengaturan</button>
          <button className="fab" title="Tambah step" onClick={() => { setSide(false); setPicker(true) }}>+</button>
        </div>
        <ReactFlow
          nodes={nodes} edges={edges} nodeTypes={nodeTypes}
          onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onNodeDragStart={onNodeDragStart} onNodeDrag={onNodeDrag} onNodeDragStop={onNodeDragStop}
          snapToGrid snapGrid={[20, 20]}
          onNodeClick={(_, n) => { if (n.type === 'step') { select(n.id, null); setPicker(false) } }}
          onEdgeClick={(_, e) => { select(null, e.id); setPicker(false) }}
          onPaneClick={() => select(null, null)}
          onInit={resetView} minZoom={0.2} deleteKeyCode={['Delete', 'Backspace']}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable nodeStrokeWidth={0}
            nodeColor={(n) => (n.type === 'lane' ? 'transparent' : KIND_COLOR[(n.data as StepNode['data']).kind])} />
        </ReactFlow>
      </div>
      {showSide && (picker ? <Picker onAdd={add} onClose={closeAll} /> : <Inspector onClose={closeAll} />)}
    </div>
  )
}

export default function FlowEditor() {
  const p = useProject()
  const { flowId, setFlow, addFlow, deleteFlow, addFromTemplate, customTemplates } = useStore()
  const mine = customTemplates.map(toTemplate)
  const allTpl = [...mine, ...TEMPLATES]
  const flow = useFlow()
  return (
    <div className="flows-wrap">
      <div className="flowtabs">
        {p.flows.map((f) => (
          <div key={f.id} className={`ftab ${f.id === (flow?.id ?? flowId) ? 'on' : ''}`}>
            <button title={f.name} onClick={() => setFlow(f.id)}>{f.name}</button>
            {p.flows.length > 1 && (
              <button className="x" title="Tutup / hapus flow ini" onClick={() => confirm(`Hapus flow "${f.name}"?`) && deleteFlow(f.id)}>×</button>
            )}
          </div>
        ))}
        <button className="ghost" onClick={addFlow}>+ Flow</button>
        <select className="tpl" value="" onChange={(e) => { const t = allTpl.find((x) => x.id === e.target.value); if (t) addFromTemplate(t) }}>
          <option value="">Dari template…</option>
          {[...new Set(allTpl.map((t) => t.group))].map((g) => (
            <optgroup key={g} label={g}>
              {allTpl.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id} title={t.desc}>{t.name}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      {flow ? <ReactFlowProvider key={`${p.id}-${flow.id}`}><Canvas /></ReactFlowProvider> : <p className="empty">Belum ada flow.</p>}
    </div>
  )
}
