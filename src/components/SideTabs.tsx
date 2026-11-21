import { useState } from 'react'
import { useProject, useStore } from '../store'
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
