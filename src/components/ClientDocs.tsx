import { useMemo, useState } from 'react'
import { estimate, fmt, rupiah } from '../estimate'
import { saveBlob } from '../exporter'
import { useProject, useStore } from '../store'

const EMPTY = { client: '', author: '', version: '1.0', dayRate: '', factor: '1' }

export default function ClientDocs() {
  const p = useProject()
  const patchProject = useStore((s) => s.patchProject)
  const meta = { ...EMPTY, ...(p.meta ?? {}) }
  const set = (k: keyof typeof EMPTY, v: string) => patchProject({ meta: { ...meta, [k]: v } })
  const est = useMemo(() => estimate(p), [p])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)

  const download = async () => {
    setBusy(true); setErr('')
    try {
      const { buildBrd, brdFileName } = await import('../brd')
      saveBlob(await buildBrd(p), brdFileName(p))
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <section className="card">
      <div className="page-head">
        <h2>Dokumen untuk klien <small className="muted">BRD + estimasi effort</small></h2>
        <button className="primary" disabled={busy || !p.flows.length} onClick={download}>{busy ? 'Menyusun dokumen…' : 'Download BRD (.docx)'}</button>
      </div>
      {err && <p className="danger-text">Gagal: {err}</p>}
      <div className="grid2">
        <label>Nama klien<input value={meta.client} onChange={(e) => set('client', e.target.value)} /></label>
        <label>Penyusun<input value={meta.author} onChange={(e) => set('author', e.target.value)} /></label>
        <label>Versi dokumen<input value={meta.version} onChange={(e) => set('version', e.target.value)} /></label>
        <label>Tarif per hari (opsional, Rp)<input value={meta.dayRate} placeholder="mis. 1500000" onChange={(e) => set('dayRate', e.target.value)} /></label>
        <label>Faktor produktivitas<input value={meta.factor} placeholder="1" onChange={(e) => set('factor', e.target.value)} /></label>
      </div>
      <p className="muted small">Faktor 1,0 = tim menengah. Isi 0,8 bila kamu lebih cepat, 1,3 bila butuh waktu lebih. Mengubahnya langsung menggeser seluruh estimasi.</p>

      <div className="est-sum">
        <div><span>Estimasi tengah</span><b>{fmt(est.total)} hari</b></div>
        <div><span>Rentang</span><b>{fmt(est.min)} – {fmt(est.max)}</b></div>
        {est.cost && <div><span>Biaya indikatif</span><b>{rupiah(est.cost.min)} – {rupiah(est.cost.max)}</b></div>}
      </div>
      <button className="ghost small" onClick={() => setOpen(!open)}>{open ? 'Sembunyikan rincian' : 'Lihat rincian per flow'}</button>
      {open && (
        <table className="est">
          <thead><tr><th>Flow</th><th>Langkah</th><th>BE</th><th>Web</th><th>Mobile</th><th>QA</th><th>Total</th><th>Level</th></tr></thead>
          <tbody>
            {est.flows.map((r) => <tr key={r.flow}><td>{r.flow}</td><td>{r.steps}</td><td>{fmt(r.be)}</td><td>{fmt(r.fe)}</td><td>{fmt(r.mobile)}</td><td>{fmt(r.qa)}</td><td><b>{fmt(r.total)}</b></td><td>{r.level}</td></tr>)}
            {est.foundation.map((r) => <tr key={r.item} className="muted"><td colSpan={6}>{r.item}</td><td>{fmt(r.days)}</td><td>fondasi</td></tr>)}
            <tr><td colSpan={6}>Buffer 15%</td><td>{fmt(est.buffer)}</td><td /></tr>
            <tr className="tot"><td colSpan={6}><b>Total</b></td><td><b>{fmt(est.total)}</b></td><td /></tr>
          </tbody>
        </table>
      )}
      <p className="muted small">Estimasi ini heuristik (jenis dan jumlah langkah, aturan, integrasi). Gunakan sebagai titik awal diskusi, bukan janji.</p>
    </section>
  )
}
