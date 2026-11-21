import { useMemo } from 'react'
import { toTemplate } from '../savedTemplates'
import { useStore } from '../store'
import { TEMPLATES } from '../templates'

const FEATURES = [
  { href: '#/flow', title: 'Flow', what: 'Memetakan alur bisnis per aktor dalam bentuk swimlane. Tiap langkah punya aturan bisnis, penanganan kesalahan, dan referensi teknis.', when: 'Mulai di sini. Pakai template bila alurnya umum (login, pembayaran, retur).' },
  { href: '#/arsitektur', title: 'Arsitektur', what: 'Mencatat dashboard per role, skema database, pola Redis, dan topic Kafka yang menopang flow.', when: 'Setelah flow utama jelas, sebelum memilih stack atau menulis migrasi.' },
  { href: '#/stack', title: 'Stack', what: 'Memilih framework dan pustaka, lalu melihat perintah scaffold dan struktur folder yang cocok.', when: 'Saat teknologi mulai diputuskan, bersama klien atau tim.' },
  { href: '#/export', title: 'Export', what: 'Menghasilkan folder ai/ untuk AI agent, kode turunan (SQL, ORM, OpenAPI), BRD untuk klien, dan berkas project.', when: 'Saat spesifikasi siap dipakai untuk implementasi atau penawaran.' },
]

const WHY = [
  ['Alur bisnis tiap project berbeda.', 'Spesifikasi yang tercecer di chat, dokumen, dan kepala orang cepat basi. Laneflow menjadikannya satu peta yang bisa dibaca semua orang.'],
  ['Role berbeda butuh detail berbeda.', 'Backend, mobile, web, dan infrastruktur membaca alur yang sama dari sudut pandang masing-masing. Karena itu satu lane mewakili satu aktor.'],
  ['AI agent butuh konteks yang eksplisit.', 'Siapa aktornya, apa aturannya, dan apa yang terjadi saat gagal. Semua itu ditulis sekali lalu diekspor sebagai Markdown yang bisa langsung dibaca agent.'],
  ['Satu sumber, banyak keluaran.', 'Dari flow yang sama keluar dokumen AI, skema SQL dan ORM, OpenAPI, matriks izin, dan BRD berikut estimasi untuk klien.'],
]

export default function Home({ onNew, onOpenFile, onRename }: { onNew: () => void; onOpenFile: () => void; onRename: (id: string) => void }) {
  const { projects, projectId, setProject, setTab, customTemplates } = useStore()
  const groups = useMemo(() => {
    const all = [...customTemplates.map(toTemplate), ...TEMPLATES]
    return [...new Set(all.map((t) => t.group))].map((g) => ({ group: g, items: all.filter((t) => t.group === g) }))
  }, [customTemplates])
  const open = (id: string) => { setProject(id); setTab('flows') }
  const cur = projects.find((p) => p.id === projectId)

  return (
    <div className="home">
      <section className="hero">
        <h1>Petakan alur bisnis per aktor, ubah menjadi spesifikasi.</h1>
        <p>Laneflow membantu merancang alur kerja project (siapa melakukan apa, aturannya, dan apa yang terjadi saat gagal), lalu mengekspornya menjadi dokumen untuk AI agent dan klien.</p>
        <div className="hero-actions">
          <button className="primary big" onClick={onNew}>Project baru</button>
          <button className="big" onClick={onOpenFile}>Buka file…</button>
          {cur && <button className="ghost big" onClick={() => open(cur.id)}>Lanjutkan: {cur.name}</button>}
        </div>
      </section>

      <section>
        <h2>Kenapa dibuat</h2>
        <div className="why-grid">
          {WHY.map(([t, d]) => <div key={t} className="why"><b>{t}</b><p>{d}</p></div>)}
        </div>
      </section>

      <section>
        <h2>Fitur dan kapan memakainya</h2>
        <p className="muted">Tiap fitur punya alamat sendiri, jadi bisa disimpan sebagai bookmark. Tombol ? di tiap halaman menjelaskan cara pakainya.</p>
        <div className="feat-grid">
          {FEATURES.map((f, i) => (
            <a key={f.href} className="feat" href={f.href}>
              <span className="feat-n">{i + 1}</span>
              <b>{f.title}</b>
              <p>{f.what}</p>
              <small><em>Kapan:</em> {f.when}</small>
              <code>{f.href}</code>
            </a>
          ))}
        </div>
      </section>

      <section>
        <h2>Project kamu</h2>
        <div className="proj-list">
          {projects.map((p) => (
            <div key={p.id} className={`proj-row ${p.id === projectId ? 'cur' : ''}`}>
              <div className="grow">
                <b>{p.name}</b>{p.id === projectId && <span className="pill">aktif</span>}
                <small>{p.flows.filter((f) => f.nodes.length).length} flow · {p.actors.length} aktor{p.description ? ` · ${p.description}` : ''}</small>
              </div>
              <button className="ghost small" onClick={() => onRename(p.id)}>Ubah nama</button>
              <button className="small" onClick={() => open(p.id)}>Buka</button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>Template flow</h2>
        <p className="muted">Pilih lewat "Dari template…" di halaman Flow. Template juga membawa role, tabel, dan saran stack yang relevan.</p>
        <div className="tpl-groups">
          {groups.map((g) => (
            <details key={g.group}>
              <summary>{g.group} <span className="muted">({g.items.length})</span></summary>
              <ul>{g.items.map((t) => <li key={t.id}><b>{t.name}</b><span>{t.desc}</span></li>)}</ul>
            </details>
          ))}
        </div>
      </section>

      <section className="home-foot">
        <div>
          <h2>Pintasan</h2>
          <ul className="keys">
            <li><kbd>Ctrl</kbd>+<kbd>Z</kbd> Undo</li>
            <li><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> Redo</li>
            <li><kbd>Esc</kbd> Tutup panel</li>
            <li><kbd>Del</kbd> Hapus node / koneksi terpilih</li>
          </ul>
        </div>
        <div>
          <h2>Data kamu</h2>
          <p className="muted">Semua data disimpan di browser dan tidak dikirim ke server. Simpan sebagai YAML atau JSON lewat menu File untuk cadangan atau git. Format file: <a href="https://github.com/floxydio/laneflow/blob/main/docs/FORMAT.md" target="_blank" rel="noreferrer">docs/FORMAT.md</a>.</p>
        </div>
      </section>
    </div>
  )
}
