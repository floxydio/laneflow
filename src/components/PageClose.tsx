import { useEffect } from 'react'
import { useStore } from '../store'

/** Tutup halaman penuh (Stack / Export) dan kembali ke kanvas Flow. Esc juga bisa. */
export default function PageClose({ title }: { title: string }) {
  const setTab = useStore((s) => s.setTab)
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) setTab('flows') }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [setTab])
  return (
    <div className="pagebar">
      <h2>{title}</h2>
      <button onClick={() => setTab('flows')}>Tutup</button>
    </div>
  )
}
