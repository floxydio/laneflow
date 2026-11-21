import PageClose from './PageClose'
import { CATEGORY_LABEL, EXTRAS, getStack, optionsFor, type Category } from '../catalog'
import { useProject, useStore } from '../store'

const CATS: Category[] = ['web', 'mobile', 'backend', 'database', 'infra']

export default function StackPanel() {
  const p = useProject()
  const patchStack = useStore((s) => s.patchStack)
  return (
    <div className="page">
      <PageClose title="Stack & folder" />
      <p className="muted">Semua scaffold memakai <code>@latest</code>. Tidak ada nomor versi yang dikunci di sini — lockfile project yang menguncinya saat dibuat.</p>
      {CATS.map((c) => {
        const sel = p.stack[c]
        const opt = getStack(sel)
        return (
          <section className="card" key={c}>
            <h2>{CATEGORY_LABEL[c]}</h2>
            <div className="chips">
              <button className={!sel ? 'chip on' : 'chip'} onClick={() => patchStack({ [c]: '' })}>Tidak dipakai</button>
              {optionsFor(c).map((o) => (
                <button key={o.id} className={sel === o.id ? 'chip on' : 'chip'} title={o.desc} onClick={() => patchStack({ [c]: o.id })}>{o.label}</button>
              ))}
            </div>
            {opt && (
              <div className="stack-detail">
                <p>{opt.desc}</p>
                {opt.scaffold.length > 0 && <pre>{opt.scaffold.join('\n')}</pre>}
                <b>Struktur folder disarankan</b>
                <pre>{opt.folders}</pre>
                {opt.notes.map((n) => <p key={n} className="muted">• {n}</p>)}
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
