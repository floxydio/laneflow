import { useRef, useState } from 'react'
import { useFlow, useProject, useStore } from '../store'
import { flowToSaved, parseTemplates, serializeTemplates } from '../savedTemplates'
import type { ActorKind } from '../types'

export function ActorsSide() {
  const p = useProject()
  const { addActor, patchActor, moveActor, deleteActor } = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const usage = new Map(p.actors.map((a) => [a.id, p.flows.reduce((n, f) => n + f.nodes.filter((x) => x.data.actorId === a.id).length, 0)]))
  const unused = p.actors.filter((a) => !usage.get(a.id))
  return (
    <>
      <p className="muted small">Lane di kanvas hanya menampilkan aktor yang dipakai flow tersebut. Urutan di sini = urutan lane.</p>
      {unused.length > 0 && (
        <button className="ghost small danger" onClick={() => confirm(`Hapus ${unused.length} aktor yang belum dipakai (${unused.map((a) => a.name).join(", ")})?`) && unused.forEach((a) => deleteActor(a.id))}>Hapus {unused.length} aktor yang belum dipakai</button>
      )}
      {p.actors.map((a, i) => (
        <div key={a.id} className={`actor-mini ${usage.get(a.id) ? "" : "idle"}`} style={{ borderLeftColor: a.color }}>
          <div className="row">
            <input className="grow" value={a.name} onChange={(e) => patchActor(a.id, { name: e.target.value })} />
            <input type="color" value={a.color} onChange={(e) => patchActor(a.id, { color: e.target.value })} />
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <select value={a.kind} onChange={(e) => patchActor(a.id, { kind: e.target.value as ActorKind })}>
              <option value="human">Manusia / role</option>
              <option value="system">Sistem internal</option>
              <option value="external">Layanan eksternal</option>
            </select>
            <button className="ghost small" disabled={i === 0} onClick={() => moveActor(a.id, -1)}>↑</button>
            <button className="ghost small" disabled={i === p.actors.length - 1} onClick={() => moveActor(a.id, 1)}>↓</button>
          </div>
          <div className="row"><button className="ghost small" onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? "Sembunyikan detail" : "Job desc & hak akses"}</button><span className="use muted small">{usage.get(a.id) ? `${usage.get(a.id)} step` : "belum dipakai"}</span></div>
          {open === a.id && (
            <div>
              <label>Job desc<textarea rows={2} value={a.jobdesc} onChange={(e) => patchActor(a.id, { jobdesc: e.target.value })} /></label>
              <label>Tanggung jawab (satu per baris)<textarea rows={3} value={a.responsibilities} onChange={(e) => patchActor(a.id, { responsibilities: e.target.value })} /></label>
              <label>Boleh<textarea rows={3} value={a.can} onChange={(e) => patchActor(a.id, { can: e.target.value })} /></label>
              <label>Tidak boleh<textarea rows={3} value={a.cannot} onChange={(e) => patchActor(a.id, { cannot: e.target.value })} /></label>
              <button className="danger small" onClick={() => confirm(`Hapus aktor "${a.name}" beserta semua step-nya?`) && deleteActor(a.id)}>Hapus aktor</button>
            </div>
          )}
        </div>
      ))}
      <button onClick={addActor}>+ Aktor</button>
    </>
  )
}

export function ProjectSide() {
  const p = useProject()
  const patchProject = useStore((s) => s.patchProject)
  return (
    <>
      <label>Nama project<input value={p.name} onChange={(e) => patchProject({ name: e.target.value })} /></label>
      <label>Deskripsi singkat<input value={p.description} onChange={(e) => patchProject({ description: e.target.value })} /></label>
      <label>Business context
        <textarea rows={9} value={p.businessContext} placeholder="Siapa kliennya, masalah yang diselesaikan, istilah domain, aturan bisnis global, batasan (budget, deadline, regulasi)…" onChange={(e) => patchProject({ businessContext: e.target.value })} />
      </label>
    </>
  )
}

export function TemplatesSide() {
  const p = useProject()
  const flow = useFlow()
  const { customTemplates, addCustomTemplate, removeCustomTemplate, importCustomTemplates } = useStore()
  const [name, setName] = useState('')
  const [roles, setRoles] = useState(true)
  const [arch, setArch] = useState(false)
  const [stack, setStack] = useState(false)
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const hasArch = !!(p.architecture && (p.architecture.tables.length || p.architecture.kafka.length || p.architecture.redis.length || p.architecture.dashboards.length))
  const save = () => {
    if (!flow || !flow.nodes.length) { setMsg('Flow masih kosong.'); return }
    addCustomTemplate(flowToSaved(p, flow, { name: name || flow.name, roles, arch: arch && hasArch, stack }))
    setName(''); setMsg(`Tersimpan. Pilih lewat "Dari template…" di grup "Template saya".`)
  }
  const download = (list: typeof customTemplates, fname: string) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([serializeTemplates(list)], { type: 'text/yaml' }))
    a.download = fname
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <p className="muted small">Simpan flow yang sering dipakai ulang antar klien, lalu tambahkan ke project lain dari menu "Dari template…".</p>
      <label>Nama template<input value={name} placeholder={flow?.name ?? ''} onChange={(e) => setName(e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={roles} onChange={(e) => setRoles(e.target.checked)} /><span><b>Sertakan role aktor</b><small>Job desc, tanggung jawab, hak akses</small></span></label>
      <label className="check"><input type="checkbox" checked={arch && hasArch} disabled={!hasArch} onChange={(e) => setArch(e.target.checked)} /><span><b>Sertakan arsitektur project</b><small>{hasArch ? 'Tabel, Redis, Kafka, dashboard (semuanya, bukan hanya milik flow ini)' : 'Belum ada data arsitektur'}</small></span></label>
      <label className="check"><input type="checkbox" checked={stack} onChange={(e) => setStack(e.target.checked)} /><span><b>Sertakan saran stack</b><small>Hanya mengisi pilihan yang masih kosong</small></span></label>
      <button className="primary" style={{ marginTop: 8 }} onClick={save}>Simpan flow "{flow?.name}" sebagai template</button>
      {msg && <p className="muted small">{msg}</p>}

      <h4 className="side-h">Template saya ({customTemplates.length})</h4>
      {customTemplates.length === 0 && <p className="muted small">Belum ada.</p>}
      {customTemplates.map((t) => (
        <div key={t.id} className="actor-mini" style={{ borderLeftColor: 'var(--accent)' }}>
          <div className="row"><b className="grow">{t.name}</b>
            <button className="ghost small" onClick={() => download([t], `${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.template.yaml`)}>Ekspor</button>
            <button className="ghost small danger" onClick={() => confirm(`Hapus template "${t.name}"?`) && removeCustomTemplate(t.id)}>Hapus</button>
          </div>
          <span className="muted small">{t.steps.length} step · {t.actors.length} aktor{t.roles ? ' · role' : ''}{t.archData ? ' · arsitektur' : ''}{t.stackData ? ' · stack' : ''}</span>
        </div>
      ))}
      <div className="row" style={{ marginTop: 8 }}>
        <button onClick={() => file.current?.click()}>Impor template…</button>
        {customTemplates.length > 1 && <button className="ghost" onClick={() => download(customTemplates, 'template-saya.yaml')}>Ekspor semua</button>}
      </div>
      <input ref={file} type="file" accept=".yaml,.yml,.json" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        if (!f) return
        try { const l = parseTemplates(await f.text()); importCustomTemplates(l); setMsg(`${l.length} template diimpor.`) } catch (err) { setMsg('Gagal: ' + (err as Error).message) }
        e.target.value = ''
      }} />
    </>
  )
}
