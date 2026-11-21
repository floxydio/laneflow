import PageClose from './PageClose'
import { useMemo, useState } from 'react'
import { buildFiles, downloadProject, downloadZip } from '../exporter'
import { analyze } from '../lint'
import ClientDocs from './ClientDocs'
import { useProject } from '../store'

export default function ExportPanel() {
  const p = useProject()
  const files = useMemo(() => buildFiles(p), [p])
  const sg = useMemo(() => analyze(p), [p])
  const [sel, setSel] = useState(0)
  const cur = files[Math.min(sel, files.length - 1)]
  const [copied, setCopied] = useState(false)
  const count = (l: string) => sg.filter((s) => s.level === l).length
  const icon = { error: 'Wajib', warn: 'Cek', tip: 'Saran' } as const

  return (
    <div className="page export">
      <PageClose title="Saran & export" help="export" />
      <section className="card">
        <div className="page-head">
          <h2>Ringkasan &amp; saran <small className="muted">{count('error')} wajib · {count('warn')} perhatian · {count('tip')} saran</small></h2>
          <div className="row">
            <button onClick={() => downloadZip(p)}>Download folder ai/ (.zip)</button>
            <button className="ghost" onClick={() => downloadProject(p, 'yaml')}>Simpan .yaml</button>
            <button className="ghost" onClick={() => downloadProject(p, 'json')}>Simpan .json</button>
          </div>
        </div>
        {sg.length === 0 && <p>Tidak ada temuan.</p>}
        <ul className="sg">
          {sg.map((s, i) => <li key={i} className={s.level}><span className="tag">{icon[s.level]}</span><b>{s.scope}</b> {s.text}</li>)}
        </ul>
      </section>

      <ClientDocs />

      <section className="card preview">
        <div className="filelist">
          {files.map((f, i) => <button key={f.path} className={i === sel ? 'on' : ''} onClick={() => setSel(i)}>{f.path.replace(/^ai\//, '')}</button>)}
        </div>
        <div className="filebody">
          <div className="row">
            <code className="grow">{cur.path}</code>
            <button className="ghost" onClick={async () => { await navigator.clipboard.writeText(cur.content); setCopied(true); setTimeout(() => setCopied(false), 1200) }}>{copied ? 'Tersalin ✓' : 'Salin'}</button>
          </div>
          <pre>{cur.content}</pre>
        </div>
      </section>
    </div>
  )
}
