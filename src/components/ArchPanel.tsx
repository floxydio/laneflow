import { useState } from 'react'
import { useProject, useStore } from '../store'
import { emptyArch, type Architecture } from '../types'
import PageClose from './PageClose'

type Section = keyof Architecture
interface Field<T> { key: keyof T & string; label: string; rows?: number; ph?: string; mono?: boolean }

const uid = () => Math.random().toString(36).slice(2, 10)

function ListEditor<T extends { id: string }>({ items, onChange, fields, blank, addLabel, hint }: {
  items: T[]; onChange: (v: T[]) => void; fields: Field<T>[]; blank: () => T; addLabel: string; hint: string
}) {
  const [open, setOpen] = useState<string | null>(null)
  const set = (id: string, patch: Partial<T>) => onChange(items.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const [head, ...rest] = fields
  return (
    <>
      <p className="muted small">{hint}</p>
      {items.map((it) => {
        const isOpen = open === it.id
        return (
          <section key={it.id} className="card arch-item">
            <div className="row">
              <input className="grow" value={String(it[head.key] ?? '')} placeholder={head.label} onChange={(e) => set(it.id, { [head.key]: e.target.value } as Partial<T>)} />
              <button className="ghost small" onClick={() => setOpen(isOpen ? null : it.id)}>{isOpen ? 'Ringkas' : 'Detail'}</button>
              <button className="ghost small danger" onClick={() => confirm('Hapus item ini?') && onChange(items.filter((x) => x.id !== it.id))}>Hapus</button>
            </div>
            {!isOpen && <p className="muted small arch-sum">{String(it[rest[0]?.key] ?? '').split('\n')[0]}</p>}
            {isOpen && rest.map((f) => (
              <label key={f.key}>{f.label}
                {f.rows ? <textarea className={f.mono ? 'mono' : ''} rows={f.rows} value={String(it[f.key] ?? '')} placeholder={f.ph} onChange={(e) => set(it.id, { [f.key]: e.target.value } as Partial<T>)} />
                  : <input value={String(it[f.key] ?? '')} placeholder={f.ph} onChange={(e) => set(it.id, { [f.key]: e.target.value } as Partial<T>)} />}
              </label>
            ))}
          </section>
        )
      })}
      <button onClick={() => { const b = blank(); onChange([...items, b]); setOpen(b.id) }}>{addLabel}</button>
    </>
  )
}

const TABS: { id: Section; label: string }[] = [
  { id: 'dashboards', label: 'Dashboard' },
  { id: 'tables', label: 'Database' },
  { id: 'redis', label: 'Redis' },
  { id: 'kafka', label: 'Kafka' },
]

export default function ArchPanel() {
  const p = useProject()
  const patch = useStore((s) => s.patchArch)
  const a = { ...emptyArch(), ...(p.architecture ?? {}) }
  const [sec, setSec] = useState<Section>('dashboards')
  return (
    <div className="page">
      <PageClose title="Arsitektur data & dashboard" help="arch" />
      <nav className="seg" style={{ marginBottom: 14, width: 'fit-content' }}>
        {TABS.map((t) => <button key={t.id} className={sec === t.id ? 'on' : ''} onClick={() => setSec(t.id)}>{t.label} <small>{a[t.id].length}</small></button>)}
      </nav>

      {sec === 'dashboards' && (
        <ListEditor items={a.dashboards} onChange={(v) => patch({ dashboards: v })} addLabel="+ Dashboard"
          hint="Layar monitoring per role: apa yang dilihat, widget apa saja, dan datanya dari mana. Termasuk tempat melihat transaksi."
          blank={() => ({ id: uid(), name: 'Dashboard baru', role: '', purpose: '', widgets: '', source: '' })}
          fields={[
            { key: 'name', label: 'Nama dashboard' },
            { key: 'purpose', label: 'Tujuan', rows: 2 },
            { key: 'role', label: 'Role yang boleh melihat', ph: 'Finance, Admin' },
            { key: 'widgets', label: 'Widget / fitur (satu per baris)', rows: 6, ph: 'Daftar transaksi (filter status, tanggal, gateway)\nDetail timeline per order' },
            { key: 'source', label: 'Sumber data', rows: 2, ph: 'tabel payments + orders, read replica, cache Redis 30 detik' },
          ]} />
      )}
      {sec === 'tables' && (
        <ListEditor items={a.tables} onChange={(v) => patch({ tables: v })} addLabel="+ Tabel"
          hint="Satu kolom per baris dengan format: nama | tipe | constraint. Tulis FK dengan 'FK tabel.kolom' agar diagram ER terbentuk otomatis di export."
          blank={() => ({ id: uid(), name: 'nama_tabel', purpose: '', columns: 'id|uuid|PK\ncreated_at|timestamptz|NOT NULL', indexes: '' })}
          fields={[
            { key: 'name', label: 'Nama tabel' },
            { key: 'purpose', label: 'Fungsi', rows: 2 },
            { key: 'columns', label: 'Kolom', rows: 10, mono: true, ph: 'user_id|uuid|FK users.id NOT NULL' },
            { key: 'indexes', label: 'Index / catatan', rows: 3, mono: true, ph: 'UNIQUE(user_id, course_id)' },
          ]} />
      )}
      {sec === 'redis' && (
        <ListEditor items={a.redis} onChange={(v) => patch({ redis: v })} addLabel="+ Key Redis"
          hint="Pola key, tipe data, TTL, dan fungsinya. Redis adalah cache / koordinasi, bukan sumber kebenaran data."
          blank={() => ({ id: uid(), key: 'prefix:{id}', type: 'string', ttl: '', purpose: '' })}
          fields={[
            { key: 'key', label: 'Pola key' },
            { key: 'purpose', label: 'Fungsi', rows: 2 },
            { key: 'type', label: 'Tipe data', ph: 'string / hash / set / zset / counter' },
            { key: 'ttl', label: 'TTL', ph: '5 menit' },
          ]} />
      )}
      {sec === 'kafka' && (
        <ListEditor items={a.kafka} onChange={(v) => patch({ kafka: v })} addLabel="+ Topic Kafka"
          hint="Event antar service: siapa yang publish, siapa yang consume, key partisi, dan isi payload."
          blank={() => ({ id: uid(), name: 'domain.event', producer: '', consumers: '', key: '', payload: '', notes: '' })}
          fields={[
            { key: 'name', label: 'Nama topic' },
            { key: 'producer', label: 'Producer' },
            { key: 'consumers', label: 'Consumer (satu per baris)', rows: 3 },
            { key: 'key', label: 'Key partisi', ph: 'order_id' },
            { key: 'payload', label: 'Payload', rows: 3, mono: true, ph: '{ order_id, user_id, amount, occurred_at }' },
            { key: 'notes', label: 'Catatan (retry, DLQ, retensi)', rows: 2 },
          ]} />
      )}
    </div>
  )
}
