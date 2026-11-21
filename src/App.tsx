import { useEffect, useRef, useState } from 'react'
import ExportPanel from './components/ExportPanel'
import FlowEditor from './components/FlowEditor'
import StackPanel from './components/StackPanel'
import ArchPanel from './components/ArchPanel'
import Home from './components/Home'
import { NameDialog } from './components/Dialogs'
import { useStore } from './store'
import { downloadProject, parseProject } from './exporter'
import type { Tab } from './types'

const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'flows', label: 'Flow' },
  { id: 'arch', label: 'Arsitektur' },
  { id: 'stack', label: 'Stack' },
  { id: 'export', label: 'Export' },
]

/** Alamat per fitur (hash, agar jalan di hosting statis): #/ #/flow #/arsitektur #/stack #/export */
const PATH: Record<Tab, string> = { home: '/', project: '/flow', flows: '/flow', arch: '/arsitektur', stack: '/stack', export: '/export' }
const fromHash = (h: string): Tab => {
  const p = h.replace(/^#/, '').split('?')[0].replace(/\/+$/, '') || '/'
  return (Object.entries(PATH).find(([, v]) => v === p)?.[0] as Tab | undefined) ?? 'home'
}

// tab awal ditentukan dari alamat SEBELUM render pertama (bukan dari tab yang tersimpan di browser)
useStore.setState({ tab: fromHash(typeof window === 'undefined' ? '' : window.location.hash) })

type Dlg = { kind: 'new' } | { kind: 'rename'; id: string } | null

export default function App() {
  const { projects, projectId, tab, setTab, setProject, addProject, renameProject, deleteProject, importProject } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [dlg, setDlg] = useState<Dlg>(null)

  // sinkron tab <-> alamat; tombol back/forward browser ikut bekerja
  useEffect(() => {
    const onHash = () => setTab(fromHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [setTab])
  useEffect(() => {
    const want = '#' + PATH[tab]
    if (window.location.hash !== want) window.location.hash = want
  }, [tab])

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

  const renaming = dlg?.kind === 'rename' ? projects.find((p) => p.id === dlg.id) : undefined
  return (
    <div className="app">
      {tab !== 'home' && (
      <header>
        <div className="h-left">
          <a className="brand" href="#/" title="Ke halaman Home"><div className="logo" aria-hidden /><span className="wordmark">Laneflow</span></a>
          <select className="proj" value={projectId} onChange={(e) => setProject(e.target.value)} aria-label="Project aktif">
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="ghost small" title="Ubah nama project ini" onClick={() => setDlg({ kind: 'rename', id: projectId })}>Ubah nama</button>
          <button className="ghost small" onClick={() => setDlg({ kind: 'new' })}>Baru</button>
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
        </div>
        <nav className="seg">
          {TABS.map((t) => <button key={t.id} className={(tab === t.id || (t.id === 'flows' && tab === 'project')) ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </nav>
        <div className="h-right"><button className="primary" onClick={() => setTab('export')}>Export ke ai/</button></div>
      </header>
      )}
      <input ref={file} type="file" accept=".json,.yaml,.yml" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        if (!f) return
        try { importProject(parseProject(await f.text())); setTab('flows') } catch (err) { alert('File tidak valid: ' + (err as Error).message) }
        e.target.value = ''
      }} />
      <main>
        {tab === 'home' && <Home onNew={() => setDlg({ kind: 'new' })} onOpenFile={() => file.current?.click()} onRename={(id) => setDlg({ kind: 'rename', id })} />}
        {(tab === 'flows' || tab === 'project') && <FlowEditor />}
        {tab === 'arch' && <ArchPanel />}
        {tab === 'stack' && <StackPanel />}
        {tab === 'export' && <ExportPanel />}
      </main>
      {dlg?.kind === 'new' && (
        <NameDialog title="Project baru" withDesc confirmLabel="Buat project" onClose={() => setDlg(null)}
          onSubmit={(name, desc) => { addProject(name, desc); setDlg(null) }} />
      )}
      {renaming && (
        <NameDialog title="Ubah nama project" initial={renaming.name} confirmLabel="Simpan" onClose={() => setDlg(null)}
          onSubmit={(name) => { renameProject(renaming.id, name); setDlg(null) }} />
      )}
    </div>
  )
}
