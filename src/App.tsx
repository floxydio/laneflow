import { useEffect, useRef } from 'react'
import ExportPanel from './components/ExportPanel'
import FlowEditor from './components/FlowEditor'
import StackPanel from './components/StackPanel'
import ArchPanel from './components/ArchPanel'
import { useStore } from './store'
import { downloadProject, parseProject } from './exporter'
import type { Tab } from './types'

const TABS: { id: Tab; label: string }[] = [
  { id: 'flows', label: 'Flow' },
  { id: 'arch', label: 'Arsitektur' },
  { id: 'stack', label: 'Stack' },
  { id: 'export', label: 'Export' },
]

export default function App() {
  const { projects, projectId, tab, setTab, setProject, addProject, deleteProject, importProject } = useStore()
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); useStore.getState().undo() }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); useStore.getState().redo() }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  return (
    <div className="app">
      <header>
        <div className="h-left">
          <div className="logo" aria-hidden /><span className="wordmark">Laneflow</span>
          <select className="proj" value={projectId} onChange={(e) => setProject(e.target.value)}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="ghost small" onClick={addProject}>Baru</button>
          <select className="tpl" value="" onChange={(e) => {
            const v = e.target.value
            const cur = projects.find((x) => x.id === projectId)
            if (v === 'open') file.current?.click()
            else if (cur && (v === 'yaml' || v === 'json')) downloadProject(cur, v)
          }}>
            <option value="">File…</option>
            <option value="yaml">Simpan sebagai YAML</option>
            <option value="json">Simpan sebagai JSON</option>
            <option value="open">Buka file (.yaml / .json)…</option>
          </select>
          <button className="ghost small danger" onClick={() => confirm('Hapus project ini?') && deleteProject(projectId)}>Hapus</button>
          <input ref={file} type="file" accept=".json,.yaml,.yml" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try { importProject(parseProject(await f.text())) } catch (err) { alert('File tidak valid: ' + (err as Error).message) }
            e.target.value = ''
          }} />
        </div>
        <nav className="seg">
          {TABS.map((t) => <button key={t.id} className={(tab === t.id || (t.id === 'flows' && tab === 'project')) ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </nav>
        <div className="h-right"><button className="primary" onClick={() => setTab('export')}>Export ke ai/</button></div>
      </header>
      <main>
        {(tab === 'flows' || tab === 'project') && <FlowEditor />}
        {tab === 'arch' && <ArchPanel />}
        {tab === 'stack' && <StackPanel />}
        {tab === 'export' && <ExportPanel />}
      </main>
    </div>
  )
}
