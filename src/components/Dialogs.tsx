import { useEffect, useRef, useState, type ReactNode } from 'react'
import { HELP, type HelpTopic } from '../help'

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [onClose])
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h3>{title}</h3><button className="ghost small" onClick={onClose}>Tutup</button></div>
        {children}
      </div>
    </div>
  )
}

/** Dialog nama project (baru / ubah nama), pengganti window.prompt. */
export function NameDialog({ title, initial = '', initialDesc = '', withDesc, confirmLabel, onSubmit, onClose }: {
  title: string; initial?: string; initialDesc?: string; withDesc?: boolean; confirmLabel: string
  onSubmit: (name: string, desc: string) => void; onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [desc, setDesc] = useState(initialDesc)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  const submit = () => { if (name.trim()) onSubmit(name.trim(), desc.trim()) }
  return (
    <Modal title={title} onClose={onClose}>
      <label>Nama project
        <input ref={ref} value={name} placeholder="mis. Marketplace Sepatu, LMS Kampus X" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      </label>
      {withDesc && <label>Deskripsi singkat (opsional)<input value={desc} placeholder="Satu kalimat tentang project ini" onChange={(e) => setDesc(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} /></label>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="ghost" onClick={onClose}>Batal</button>
        <button className="primary" disabled={!name.trim()} onClick={submit}>{confirmLabel}</button>
      </div>
    </Modal>
  )
}

/** Penjelasan singkat sebuah halaman: untuk apa, cara pakai, dan tips. */
export function HelpDialog({ topic, onClose }: { topic: HelpTopic; onClose: () => void }) {
  const h = HELP[topic]
  return (
    <Modal title={`Bantuan: ${h.title}`} onClose={onClose} wide>
      <p className="help-purpose">{h.purpose}</p>
      <h4>Cara pakai</h4>
      <ol className="help-list">{h.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      {h.legend && (
        <>
          <h4>Jenis langkah</h4>
          <div className="help-legend">{h.legend.map((l) => <div key={l.name}><b>{l.name}</b><span>{l.text}</span></div>)}</div>
        </>
      )}
      <h4>Tips</h4>
      <ul className="help-list">{h.tips.map((s) => <li key={s}>{s}</li>)}</ul>
    </Modal>
  )
}

/** Tombol "?" yang membuka bantuan halaman. */
export function HelpButton({ topic }: { topic: HelpTopic }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="help-btn" title="Bantuan halaman ini" aria-label="Bantuan" onClick={() => setOpen(true)}>?</button>
      {open && <HelpDialog topic={topic} onClose={() => setOpen(false)} />}
    </>
  )
}
