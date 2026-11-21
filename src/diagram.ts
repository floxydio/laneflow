import { flowLanes, layoutColumns } from './layout'
import type { Flow, Project, StepKind } from './types'

/* Diagram swimlane ringkas (SVG) untuk dokumen: node diberi nomor, keterangan ada di tabel legenda. */

const COLOR: Record<StepKind, string> = { start: '#ff6d5a', action: '#5b8def', decision: '#2fb8a6', system: '#a77bf0', data: '#e0a63b', external: '#8a94a8', end: '#e5534b' }
const COLW = 74, LANEH = 92, LABELW = 150, PADX = 14, BW = 46, BH = 32

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Urutan nomor langkah (sama dengan yang dipakai tabel legenda & kode FR). */
export function stepOrder(f: Flow) {
  const byId = new Map(f.nodes.map((n) => [n.id, n]))
  const seen = new Set<string>(); const res: typeof f.nodes = []
  const q = f.nodes.filter((n) => n.data.kind === 'start').sort((a, b) => a.position.x - b.position.x).map((n) => n.id)
  while (q.length) {
    const c = q.shift()!
    if (seen.has(c)) continue
    seen.add(c)
    const n = byId.get(c); if (n) res.push(n)
    f.edges.filter((e) => e.source === c).forEach((e) => q.push(e.target))
  }
  f.nodes.filter((n) => !seen.has(n.id)).sort((a, b) => a.position.x - b.position.x).forEach((n) => res.push(n))
  return res
}

export function flowSvg(p: Project, f: Flow): { svg: string; width: number; height: number } {
  const order = stepOrder(f)
  const num = new Map(order.map((n, i) => [n.id, i + 1]))
  const lanes = flowLanes(p.actors.map((a) => a.id), f.nodes)
  const laneIdx = new Map(lanes.map((id, i) => [id, i]))
  const cols = layoutColumns(f.nodes.map((n) => ({ id: n.id, actorId: n.data.actorId, start: n.data.kind === 'start' })), f.edges)
  const maxCol = Math.max(0, ...[...cols.values()])
  const W = LABELW + (maxCol + 1) * COLW + PADX * 2
  const H = Math.max(1, lanes.length) * LANEH + 8
  const pos = new Map(f.nodes.map((n) => [n.id, { x: LABELW + PADX + (cols.get(n.id) ?? 0) * COLW + COLW / 2, y: (laneIdx.get(n.data.actorId) ?? 0) * LANEH + LANEH / 2 + 4 }]))
  const o: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif">`,
    '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#667085"/></marker></defs>',
    `<rect width="${W}" height="${H}" fill="#ffffff"/>`,
  ]
  lanes.forEach((id, i) => {
    const a = p.actors.find((x) => x.id === id)!
    const y = i * LANEH + 4
    o.push(`<rect x="0" y="${y}" width="${W}" height="${LANEH}" fill="${i % 2 ? '#f6f7f9' : '#ffffff'}" stroke="#d9dde5"/>`)
    o.push(`<rect x="0" y="${y}" width="5" height="${LANEH}" fill="${esc(a.color)}"/>`)
    o.push(`<text x="14" y="${y + LANEH / 2 - 2}" font-size="12" font-weight="700" fill="#1f2430">${esc(a.name.length > 20 ? a.name.slice(0, 19) + '…' : a.name)}</text>`)
    o.push(`<text x="14" y="${y + LANEH / 2 + 13}" font-size="10" fill="#6b7280">${a.kind === 'human' ? 'role' : a.kind === 'system' ? 'sistem' : 'eksternal'}</text>`)
    o.push(`<line x1="${LABELW}" y1="${y}" x2="${LABELW}" y2="${y + LANEH}" stroke="#d9dde5"/>`)
  })
  const labels: string[] = []
  for (const e of f.edges) {
    const s = pos.get(e.source), t = pos.get(e.target)
    if (!s || !t) continue
    const x1 = s.x + BW / 2, y1 = s.y, x2 = t.x - BW / 2, y2 = t.y
    const d = x2 > x1 ? `M${x1},${y1} C${x1 + (x2 - x1) / 2},${y1} ${x1 + (x2 - x1) / 2},${y2} ${x2},${y2}` : `M${x1},${y1} C${x1 + 34},${y1 - 38} ${x2 - 34},${y2 - 38} ${x2},${y2}`
    o.push(`<path d="${d}" fill="none" stroke="#667085" stroke-width="1.4" marker-end="url(#a)"/>`)
    const label = String(e.label ?? '').trim()
    if (label) {
      const span = Math.abs(x2 - x1)
      const maxChars = span < 40 ? (label.length <= 5 ? 5 : 0) : Math.max(3, Math.floor((span - 12) / 5.6))
      if (maxChars > 0) {
        const txt = label.length > maxChars ? label.slice(0, Math.max(1, maxChars - 1)) + '…' : label
        const lx = x2 > x1 ? x1 + (x2 - x1) * 0.5 : (x1 + x2) / 2, ly = (y1 + y2) / 2 - 2
        const w = Math.min(96, txt.length * 5.6 + 8)
        labels.push(`<rect x="${lx - w / 2}" y="${ly - 8}" width="${w}" height="14" rx="3" fill="#ffffff" stroke="#d9dde5"/>`, `<text x="${lx}" y="${ly + 3}" font-size="9" text-anchor="middle" fill="#1f2430">${esc(txt)}</text>`)
      }
    }
  }
  for (const n of f.nodes) {
    const { x, y } = pos.get(n.id)!
    const k = n.data.kind, c = COLOR[k], txt = String(num.get(n.id))
    const hw = BW / 2, hh = BH / 2
    let shape: string
    if (k === 'decision') shape = `<polygon points="${x},${y - hh - 3} ${x + hw + 3},${y} ${x},${y + hh + 3} ${x - hw - 3},${y}" fill="#ffffff" stroke="${c}" stroke-width="2"/>`
    else if (k === 'start') shape = `<rect x="${x - hw}" y="${y - hh}" width="${BW}" height="${BH}" rx="${hh}" fill="#ffffff" stroke="${c}" stroke-width="2"/>`
    else if (k === 'end') shape = `<rect x="${x - hw}" y="${y - hh}" width="${BW}" height="${BH}" rx="${hh}" fill="#ffffff" stroke="${c}" stroke-width="3.5"/>`
    else if (k === 'external') shape = `<rect x="${x - hw}" y="${y - hh}" width="${BW}" height="${BH}" rx="4" fill="#ffffff" stroke="${c}" stroke-width="2" stroke-dasharray="4 3"/>`
    else shape = `<rect x="${x - hw}" y="${y - hh}" width="${BW}" height="${BH}" rx="${k === 'system' ? 3 : 7}" fill="#ffffff" stroke="${c}" stroke-width="2"/>`
    o.push(shape, `<text x="${x}" y="${y + 4}" font-size="12" font-weight="700" text-anchor="middle" fill="#1f2430">${txt}</text>`)
  }
  o.push(...labels, '</svg>')
  return { svg: o.join(''), width: W, height: H }
}

/** Render SVG ke PNG (browser). */
export async function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<Uint8Array> {
  const img = new Image()
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Gagal merender diagram')); img.src = url })
    const c = document.createElement('canvas')
    c.width = Math.round(w * scale); c.height = Math.round(h * scale)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob gagal'))), 'image/png'))
    return new Uint8Array(await blob.arrayBuffer())
  } finally { URL.revokeObjectURL(url) }
}
