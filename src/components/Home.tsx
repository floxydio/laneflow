import { useMemo, useState } from 'react'
import { flowLanes, layoutColumns } from '../layout'
import { seedProject } from '../seed'
import { toTemplate } from '../savedTemplates'
import { useStore } from '../store'
import { TEMPLATES } from '../templates'
import type { StepKind } from '../types'
import { KIND_COLOR, KindIcon } from './icons'

const STEPS = [
  { href: '#/flow', name: 'Flow', text: 'Gambar siapa melakukan apa, termasuk aturan dan kasus gagalnya.' },
  { href: '#/arsitektur', name: 'Arsitektur', text: 'Catat tabel, cache, event, dan dashboard yang menopang alurnya.' },
  { href: '#/stack', name: 'Stack', text: 'Pilih teknologi, lihat perintah scaffold dan struktur foldernya.' },
  { href: '#/export', name: 'Export', text: 'Ambil dokumen untuk AI agent, kode turunan, dan BRD.' },
]

const KIND_NAME: Record<StepKind, string> = { start: 'pemicu', action: 'aksi manual', decision: 'keputusan', system: 'proses sistem', data: 'data', external: 'layanan eksternal', end: 'hasil akhir' }

const wrap = (s: string, n = 13): string[] => {
  const w = s.split(' '); const out: string[] = []; let cur = ''
  for (const x of w) { if ((cur + ' ' + x).trim().length > n && cur) { out.push(cur); cur = x } else cur = (cur + ' ' + x).trim() }
  if (cur) out.push(cur)
  return out.slice(0, 2)
}

/** Diagram swimlane sungguhan dari flow contoh; arahkan kursor ke langkah untuk melihat isinya. */
function Sketch() {
  const p = useMemo(() => seedProject(), [])
  const f = p.flows[0]
  const [hover, setHover] = useState<string | null>(null)
  const LW = 104, CW = 80, LH = 84
  const lanes = flowLanes(p.actors.map((a) => a.id), f.nodes)
  const cols = layoutColumns(f.nodes.map((n) => ({ id: n.id, actorId: n.data.actorId, start: n.data.kind === 'start' })), f.edges)
  const maxCol = Math.max(...cols.values())
  const W = LW + (maxCol + 1) * CW + 6, H = lanes.length * LH + 4
  const pos = new Map(f.nodes.map((n) => [n.id, { x: LW + (cols.get(n.id) ?? 0) * CW + CW / 2, y: lanes.indexOf(n.data.actorId) * LH + 34 }]))
  const cur = f.nodes.find((n) => n.id === hover)
  const actor = (id: string) => p.actors.find((a) => a.id === id)

  return (
    <figure className="hm-sketch">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Contoh diagram alur checkout toko online dengan empat aktor">
        <defs><marker id="hm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor" opacity=".55" /></marker></defs>
        {lanes.map((id, i) => {
          const a = actor(id)!
          return (
            <g key={id}>
              <line x1="0" x2={W} y1={i * LH + 2} y2={i * LH + 2} stroke="var(--border)" />
              <rect x="0" y={i * LH + 6} width="3" height={LH - 8} fill={a.color} />
              <text x="12" y={i * LH + 30} className="hm-lane-name">{a.name}</text>
              <text x="12" y={i * LH + 44} className="hm-lane-kind">{a.kind === 'human' ? 'role' : a.kind === 'system' ? 'sistem' : 'eksternal'}</text>
            </g>
          )
        })}
        {f.edges.map((e) => {
          const s = pos.get(e.source)!, t = pos.get(e.target)!
          const x1 = s.x + 17, x2 = t.x - 17, mx = (x1 + x2) / 2
          const label = String(e.label ?? '')
          return (
            <g key={e.id} className={hover && hover !== e.source && hover !== e.target ? 'dim' : ''}>
              <path d={`M${x1},${s.y} C${mx},${s.y} ${mx},${t.y} ${x2},${t.y}`} fill="none" stroke="currentColor" strokeOpacity=".4" strokeWidth="1.5" markerEnd="url(#hm-arrow)" />
              {label && <text x={mx} y={(s.y + t.y) / 2 - 4} className="hm-edge">{label}</text>}
            </g>
          )
        })}
        {f.nodes.map((n) => {
          const { x, y } = pos.get(n.id)!
          const k = n.data.kind
          return (
            <g key={n.id} className={`hm-node ${hover === n.id ? 'on' : hover ? 'dim' : ''}`} tabIndex={0}
              onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}>
              <rect x={x - 17} y={y - 17} width="34" height="34" rx={k === 'start' ? 17 : 8} fill="var(--node)" stroke={hover === n.id ? KIND_COLOR[k] : 'var(--border2)'} strokeWidth={hover === n.id ? 2 : 1.5} strokeDasharray={k === 'external' ? '3 3' : undefined} />
              <g transform={`translate(${x - 9},${y - 9})`}><KindIcon kind={k} size={18} /></g>
              {wrap(n.data.title).map((l, i) => <text key={i} x={x} y={y + 31 + i * 12} className="hm-node-label">{l}</text>)}
            </g>
          )
        })}
      </svg>
      <figcaption>
        {cur ? (
          <div className="hm-cap">
            <div className="hm-cap-head"><b>{cur.data.title}</b><code>{actor(cur.data.actorId)?.name} · {KIND_NAME[cur.data.kind]}</code></div>
            {cur.data.description && <p>{cur.data.description}</p>}
            {cur.data.rules && <ul>{cur.data.rules.split('\n').map((r) => <li key={r}>{r}</li>)}</ul>}
            {cur.data.errors && <p className="hm-err">Gagal: {cur.data.errors.split('\n')[0]}</p>}
            {cur.data.techRef && <code className="hm-ref">{cur.data.techRef}</code>}
          </div>
        ) : (
          <p className="hm-hint">Contoh: checkout toko online. Arahkan kursor ke sebuah langkah untuk melihat isinya: deskripsi, aturan bisnis, kasus gagal, dan referensi teknis.</p>
        )}
      </figcaption>
    </figure>
  )
}

export default function Home({ onNew, onOpenFile, onRename }: { onNew: () => void; onOpenFile: () => void; onRename: (id: string) => void }) {
  const { projects, projectId, setProject, setTab, customTemplates, importProject } = useStore()
  const groups = useMemo(() => {
    const all = [...customTemplates.map(toTemplate), ...TEMPLATES]
    return [...new Set(all.map((t) => t.group))].map((g) => ({ group: g, items: all.filter((t) => t.group === g) }))
  }, [customTemplates])
  const open = (id: string) => { setProject(id); setTab('flows') }
  const tryExample = () => { importProject(seedProject()); setTab('flows') }

  return (
    <div className="hm">
      <div className="hm-top">
        <a className="brand" href="#/" aria-label="Laneflow"><div className="logo lg" aria-hidden /><span className="wordmark lg">Laneflow</span></a>
        <nav>
          <a href="https://github.com/floxydio/laneflow/blob/main/docs/FORMAT.md" target="_blank" rel="noreferrer">Format file</a>
          <a href="https://github.com/floxydio/laneflow" target="_blank" rel="noreferrer">GitHub</a>
        </nav>
      </div>
      <div className="hm-grid">
        <div className="hm-main">
          <h1>Gambar alur bisnis project per aktor. Dari gambar yang sama keluar spesifikasi untuk AI agent, kerangka kode, dan dokumen BRD.</h1>

          <h2 className="hm-eyebrow">Project</h2>
          <div className="hm-list">
            {projects.map((p) => (
              <div key={p.id} className={`hm-row proj-row ${p.id === projectId ? 'cur' : ''}`}>
                <button className="hm-link grow" onClick={() => open(p.id)}>
                  <span className="hm-name">{p.name}</span>
                  <span className="hm-meta">{p.flows.filter((f) => f.nodes.length).length} flow · {p.actors.length} aktor{p.id === projectId ? ' · terakhir dibuka' : ''}</span>
                </button>
                <button className="hm-tiny" onClick={() => onRename(p.id)}>ubah nama</button>
              </div>
            ))}
          </div>

          <h2 className="hm-eyebrow">Mulai</h2>
          <div className="hm-list">
            <button className="hm-row hm-act" onClick={onNew}><span>Project baru</span><span className="hm-meta">kosong, atau pilih template di dalam</span></button>
            <button className="hm-row hm-act" onClick={onOpenFile}><span>Buka file…</span><span className="hm-meta">.yaml / .json dari Laneflow</span></button>
            <button className="hm-row hm-act" onClick={tryExample}><span>Salin contoh checkout</span><span className="hm-meta">yang digambar di samping</span></button>
            <a className="hm-row hm-act" href="https://github.com/floxydio/laneflow/blob/main/docs/FORMAT.md" target="_blank" rel="noreferrer"><span>Tulis file sendiri</span><span className="hm-meta">format ringkas + prompt AI ↗</span></a>
          </div>

          <h2 className="hm-eyebrow">Urutan kerja</h2>
          <ol className="hm-steps">
            {STEPS.map((s) => (
              <li key={s.href}><a href={s.href}><b>{s.name}</b><span>{s.text}</span><code>{s.href}</code></a></li>
            ))}
          </ol>
        </div>

        <aside className="hm-aside">
          <Sketch />
          <div className="hm-out">
            <h2 className="hm-eyebrow">Yang keluar dari satu flow</h2>
            <pre>{`ai/
  AGENTS.md              aturan kerja untuk agent
  flows/*.md             diagram + detail tiap langkah
  07-database.md         skema + diagram ER
  10-permission-matrix.md
generated/
  db/001_init.sql        migrasi awal
  orm/…                  Prisma / GORM / Django / …
  openapi.yaml           dari "referensi teknis"
brd-<project>.docx       kebutuhan + estimasi`}</pre>
          </div>
        </aside>
      </div>

      <section className="hm-prose">
        <h2 className="hm-eyebrow">Kenapa dibuat</h2>
        <p>Alur bisnis tiap project berbeda, dan biasanya tersebar di chat, dokumen, dan kepala beberapa orang. Backend, mobile, web, dan infra membaca alur yang sama dari sudut pandang masing-masing, jadi satu lane mewakili satu aktor.</p>
        <p>AI agent bekerja lebih baik kalau aturan dan kasus gagalnya ditulis eksplisit. Laneflow meminta itu di tiap langkah, lalu mengubahnya menjadi Markdown yang siap dibaca, plus kerangka SQL, ORM, dan OpenAPI dari data yang sama.</p>
      </section>

      <section>
        <h2 className="hm-eyebrow">Template</h2>
        <dl className="tpl-index">
          {groups.map((g) => (
            <div key={g.group}>
              <dt>{g.group}<span>{g.items.length}</span></dt>
              <dd>{g.items.map((t, i) => <span key={t.id} title={t.desc}>{t.name}{i < g.items.length - 1 ? ' · ' : ''}</span>)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="hm-foot">
        <span><kbd>Ctrl</kbd> <kbd>Z</kbd> undo</span>
        <span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> redo</span>
        <span><kbd>Esc</kbd> tutup panel</span>
        <span><kbd>Del</kbd> hapus yang terpilih</span>
        <span className="hm-priv">Data tersimpan di browser ini saja, tidak dikirim ke server.</span>
      </footer>
    </div>
  )
}
