export const COL = 200

interface N { id: string; actorId: string; start?: boolean }
interface E { source: string; target: string }

/**
 * Tentukan kolom tiap node: jalur terpanjang dari Start (loop/back-edge diabaikan),
 * lalu geser ke kanan bila bertabrakan dengan node lain di lane yang sama.
 */
export function layoutColumns(nodes: N[], edges: E[]): Map<string, number> {
  const ids = nodes.map((n) => n.id)
  const out = new Map<string, string[]>()
  ids.forEach((i) => out.set(i, []))
  edges.forEach((e) => { if (out.has(e.source) && out.has(e.target)) out.get(e.source)!.push(e.target) })

  // buang back-edge lewat DFS dari root
  const hasIn = new Set(edges.map((e) => e.target))
  const roots = [...nodes.filter((n) => n.start).map((n) => n.id), ...ids.filter((i) => !hasIn.has(i))]
  const state = new Map<string, 0 | 1 | 2>()
  const back = new Set<string>()
  const dfs = (u: string) => {
    state.set(u, 1)
    for (const v of out.get(u)!) {
      const s = state.get(v) ?? 0
      if (s === 1) back.add(`${u}>${v}`)
      else if (s === 0) dfs(v)
    }
    state.set(u, 2)
  }
  ;[...roots, ...ids].forEach((r) => { if (!state.get(r)) dfs(r) })

  const fwd = edges.filter((e) => out.has(e.source) && out.has(e.target) && !back.has(`${e.source}>${e.target}`))
  const preds = new Map<string, string[]>()
  const indeg = new Map<string, number>()
  ids.forEach((i) => { preds.set(i, []); indeg.set(i, 0) })
  fwd.forEach((e) => { preds.get(e.target)!.push(e.source); indeg.set(e.target, indeg.get(e.target)! + 1) })
  const succ = new Map<string, string[]>()
  ids.forEach((i) => succ.set(i, []))
  fwd.forEach((e) => succ.get(e.source)!.push(e.target))

  // Kahn (urutan stabil)
  const queue = ids.filter((i) => indeg.get(i) === 0)
  const order: string[] = []
  while (queue.length) {
    const u = queue.shift()!
    order.push(u)
    for (const v of succ.get(u)!) {
      indeg.set(v, indeg.get(v)! - 1)
      if (indeg.get(v) === 0) queue.push(v)
    }
  }
  ids.forEach((i) => { if (!order.includes(i)) order.push(i) })

  const lane = new Map(nodes.map((n) => [n.id, n.actorId]))
  const taken = new Map<string, Set<number>>()
  const col = new Map<string, number>()
  for (const u of order) {
    let c = 0
    for (const p of preds.get(u)!) if (col.has(p)) c = Math.max(c, col.get(p)! + 1)
    const l = lane.get(u)!
    const set = taken.get(l) ?? new Set<number>()
    while (set.has(c)) c++
    set.add(c)
    taken.set(l, set)
    col.set(u, c)
  }
  return col
}

/** Lane yang tampil di sebuah flow = aktor yang dipakai flow itu, berurutan sesuai urutan aktor project. */
export function flowLanes(actorIds: string[], nodes: { data: { actorId: string } }[]): string[] {
  const used = new Set(nodes.map((n) => n.data.actorId))
  return actorIds.filter((id) => used.has(id))
}
