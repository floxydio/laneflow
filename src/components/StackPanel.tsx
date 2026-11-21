import PageClose from './PageClose'
import { CATEGORY_LABEL, EXTRAS, choiceSummary, getStack, optionsFor, resolveOpts, type Category } from '../catalog'
import { useProject, useStore } from '../store'

const CATS: Category[] = ['web', 'mobile', 'backend', 'database', 'infra']

export default function StackPanel() {
  const p = useProject()
  const patchStack = useStore((s) => s.patchStack)
  const opts = p.stack.opts ?? {}

  // ganti stack di sebuah kategori: buang pilihan turunan kategori itu, lalu isi default stack baru
  const choose = (c: Category, id: string) => {
    const kept = Object.fromEntries(Object.entries(opts).filter(([k]) => !k.startsWith(c + '.')))
    patchStack({ [c]: id, opts: { ...kept, ...resolveOpts(getStack(id), {}) } })
  }

  return (
    <div className="page">
      <PageClose title="Stack & folder" help="stack" />
      <p className="muted">Semua scaffold memakai <code>@latest</code>. Tidak ada nomor versi yang dikunci di sini — lockfile project yang menguncinya saat dibuat.</p>
      {CATS.map((c) => {
        const sel = p.stack[c]
        const opt = getStack(sel)
        const o = resolveOpts(opt, opts)
        const sc = opt?.scaffold(o) ?? []
        const nt = opt?.notes(o) ?? []
        return (
          <section className="card" key={c}>
            <h2>{CATEGORY_LABEL[c]}</h2>
            <div className="chips">
              <button className={!opt ? 'chip on' : 'chip'} onClick={() => choose(c, '')}>Tidak dipakai</button>
              {optionsFor(c).map((x) => (
                <button key={x.id} className={sel === x.id ? 'chip on' : 'chip'} title={x.desc} onClick={() => choose(c, x.id)}>{x.label}</button>
              ))}
            </div>
            {opt && opt.choices.length > 0 && (
              <div className="choices">
                {opt.choices.map((ch) => (
                  <div key={ch.key} className="choice">
                    <span className="choice-label">{ch.label}</span>
                    <div className="chips">
                      {ch.options.map((x) => (
                        <button key={x.id} className={o[ch.key] === x.id ? 'chip sm on' : 'chip sm'} title={x.desc} onClick={() => patchStack({ opts: { ...opts, [ch.key]: x.id } })}>{x.label}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {opt && (
              <div className="stack-detail">
                <p>{opt.desc}</p>
                {choiceSummary(opt, o).length > 0 && <p className="muted small">{choiceSummary(opt, o).join(' · ')}</p>}
                {sc.length > 0 && <pre>{sc.join('\n')}</pre>}
                <b>Struktur folder disarankan</b>
                <pre>{opt.folders(o)}</pre>
                {nt.map((n) => <p key={n} className="muted">• {n}</p>)}
              </div>
            )}
          </section>
        )
      })}
      <section className="card">
        <h2>Kapabilitas tambahan</h2>
        <div className="checks">
          {EXTRAS.map((e) => (
            <label key={e.id} className="check">
              <input type="checkbox" checked={p.stack.extras.includes(e.id)}
                onChange={(ev) => patchStack({ extras: ev.target.checked ? [...p.stack.extras, e.id] : p.stack.extras.filter((x) => x !== e.id) })} />
              <span><b>{e.label}</b><small>{e.desc}</small></span>
            </label>
          ))}
        </div>
      </section>
    </div>
  )
}
