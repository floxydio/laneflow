import { useEffect } from 'react'
import { useStore } from '../store'
import type { HelpTopic } from '../help'
import { HelpButton } from './Dialogs'

/** Tutup halaman penuh (Stack / Export) dan kembali ke kanvas Flow. Esc juga bisa. */
export default function PageClose({ title, help }: { title: string; help?: HelpTopic }) {
  const setTab = useStore((s) => s.setTab)
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) setTab('flows') }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [setTab])
  return (
    <div className="pagebar">
      <h2>{title}</h2>
      <div className="row">{help && <HelpButton topic={help} />}<button onClick={() => setTab('flows')}>Tutup</button></div>
    </div>
  )
}
