import { stringify } from 'yaml'
import type { Flow, Project, StepNode } from './types'

/* =========================================================================
   Endpoint internal diturunkan dari "Referensi teknis" tiap step, mis.
   "POST /orders", "PATCH /requests/:id/approve", "GET /products/:slug".
   Endpoint eksternal (URL http...) dan non-HTTP (job, topic, tabel) diabaikan.
   ========================================================================= */

export interface Endpoint {
  method: string
  path: string // gaya OpenAPI: /products/{slug}
  summaries: string[]
  flows: Set<string>
  roles: Set<string> // aktor manusia yang memicu
  desc: string[]
  input: string[]
  output: string[]
  errors: Map<string, string>
  rules: string[]
  webhook: boolean
  publicAuth: boolean
}

const METHOD_RE = /\b(GET|POST|PUT|PATCH|DELETE)\s+(\/[^\s·()]*)/g
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const PUBLIC_AUTH = /^\/auth\/(login|register|otp|verify|refresh|forgot|reset)/i

const toOas = (p: string) => p.split('?')[0].replace(/:([A-Za-z0-9_]+)/g, '{$1}').replace(/\/+$/, '') || '/'

/** Nama properti dari baris input/output; abaikan baris header & penjelasan panjang. */
export function fieldNames(text: string): string[] {
  const out: string[] = []
  for (const l of lines(text)) {
    if (/^header\s*:/i.test(l)) continue
    const body = l.replace(/^(body|query|path)\s*:\s*/i, '')
    for (const part of body.split(/[,\n]/)) {
      const name = part.trim().replace(/\s*\(.*?\)\s*$/, '').replace(/\[\]$/, '').replace(/:.*$/, '').trim()
      if (/^[A-Za-z_][A-Za-z0-9_.\[\]]{0,60}$/.test(name) && !out.includes(name)) out.push(name)
    }
  }
  return out
}

/** Aktor manusia terdekat yang memicu step ini (dirinya sendiri bila manusia, atau pendahulu terdekat). */
function triggerRoles(p: Project, f: Flow, n: StepNode): string[] {
  const actor = (id: string) => p.actors.find((a) => a.id === id)
  const a0 = actor(n.data.actorId)
  if (a0?.kind === 'human') return [a0.name]
  const preds = new Map<string, string[]>()
  f.edges.forEach((e) => preds.set(e.target, [...(preds.get(e.target) ?? []), e.source]))
  const byId = new Map(f.nodes.map((x) => [x.id, x]))
  const found = new Set<string>(); const seen = new Set<string>([n.id]); let frontier = [n.id]
  for (let depth = 0; depth < 8 && frontier.length && !found.size; depth++) {
    const next: string[] = []
    for (const id of frontier) for (const pr of preds.get(id) ?? []) {
      if (seen.has(pr)) continue
      seen.add(pr); next.push(pr)
      const a = actor(byId.get(pr)?.data.actorId ?? '')
      if (a?.kind === 'human') found.add(a.name)
    }
    frontier = next
  }
  return [...found]
}

export function collectEndpoints(p: Project): Endpoint[] {
  const map = new Map<string, Endpoint>()
  for (const f of p.flows) for (const n of f.nodes) {
    const ref = n.data.techRef
    if (!ref) continue
    for (const m of ref.matchAll(METHOD_RE)) {
      const method = m[1]; const path = toOas(m[2]); const key = `${method} ${path}`
      const e: Endpoint = map.get(key) ?? { method, path, summaries: [], flows: new Set(), roles: new Set(), desc: [], input: [], output: [], errors: new Map(), rules: [], webhook: /\/webhooks?\//i.test(path), publicAuth: PUBLIC_AUTH.test(path) }
      if (!e.summaries.includes(n.data.title)) e.summaries.push(n.data.title)
      e.flows.add(f.name)
      if (!e.webhook) triggerRoles(p, f, n).forEach((r) => e.roles.add(r)) // webhook dipicu pihak eksternal, bukan role
      if (n.data.description.trim()) e.desc.push(n.data.description.trim())
      e.input.push(n.data.input); e.output.push(n.data.output)
      lines(n.data.rules).forEach((r) => !e.rules.includes(r) && e.rules.push(r))
      for (const l of lines(n.data.errors)) {
        const code = l.match(/\b([1-5]\d\d)\b/)?.[1]
        if (code && !e.errors.has(code)) e.errors.set(code, l)
      }
      map.set(key, e)
    }
  }
  return [...map.values()].sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method))
}

const opId = (e: Endpoint) => {
  const words = e.path.split('/').filter(Boolean).map((w) => (w.startsWith('{') ? 'By' + w.slice(1, -1) : w)).join('-')
  return e.method.toLowerCase() + words.split(/[-_.]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')
}

export function genOpenApi(p: Project): string {
  const eps = collectEndpoints(p)
  const paths: Record<string, Record<string, unknown>> = {}
  const tags = new Set<string>()
  for (const e of eps) {
    const params = [...e.path.matchAll(/\{([^}]+)\}/g)].map((x) => ({ name: x[1], in: 'path', required: true, schema: { type: 'string' } }))
    const op: Record<string, unknown> = {
      operationId: opId(e),
      summary: e.summaries.join(' / '),
      tags: [...e.flows],
    }
    const desc = [...new Set(e.desc)].join('\n\n') + (e.rules.length ? '\n\n**Aturan:**\n' + e.rules.map((r) => `- ${r}`).join('\n') : '')
    if (desc.trim()) op.description = desc.trim()
    e.flows.forEach((t) => tags.add(t))
    if (params.length) op.parameters = params
    const inputs = [...new Set(e.input.flatMap(fieldNames))]
    if (['POST', 'PUT', 'PATCH'].includes(e.method) && !e.webhook) {
      op.requestBody = { content: { 'application/json': { schema: inputs.length ? { type: 'object', properties: Object.fromEntries(inputs.map((i) => [i, { type: 'string' }])) } : { type: 'object' } } } }
    }
    if (e.webhook) op.requestBody = { description: 'Payload mentah dari pihak ketiga. Verifikasi signature / token / IP sebelum diproses.', content: { 'application/json': { schema: { type: 'object' } } } }
    const outs = [...new Set(e.output.flatMap(fieldNames))]
    const responses: Record<string, unknown> = {
      '200': { description: 'Berhasil', ...(outs.length ? { content: { 'application/json': { schema: { type: 'object', properties: Object.fromEntries(outs.map((o) => [o, { type: 'string' }])) } } } } : {}) },
    }
    for (const [code, text] of e.errors) responses[code] = { description: text, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } }
    const secured = !e.webhook && !e.publicAuth
    if (secured && !responses['401']) responses['401'] = { description: 'Tidak terautentikasi' }
    if (secured && e.roles.size && !responses['403']) responses['403'] = { description: 'Role tidak diizinkan' }
    op.responses = responses
    op.security = secured ? [{ bearerAuth: [] }] : []
    if (e.roles.size) op['x-roles'] = [...e.roles]
    if (e.webhook) op['x-webhook'] = true
    ;(paths[e.path] ??= {})[e.method.toLowerCase()] = op
  }
  const doc = {
    openapi: '3.1.0',
    info: { title: `${p.name} API`, version: '0.1.0', description: `${p.businessContext || p.description || ''}\n\nDihasilkan Laneflow dari referensi teknis tiap step. Ini kerangka awal: lengkapi tipe, validasi, dan contoh.`.trim() },
    servers: [{ url: 'http://localhost:8080' }],
    tags: [...tags].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: { Error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' } } } },
    },
  }
  return stringify(doc, { lineWidth: 0 })
}

/* ------------------------- matriks izin ------------------------- */
export function permissionMatrixMd(p: Project): string {
  const eps = collectEndpoints(p)
  const humans = p.actors.filter((a) => a.kind === 'human')
  const md = [
    '# Matriks Izin (Role × Endpoint)', '',
    'Diturunkan otomatis: sebuah role diberi akses ke endpoint bila ia (atau langkah manusia terdekat sebelumnya di flow) yang memicu endpoint itu. **Tinjau dan lengkapi** — terapkan di server (guard / policy), bukan hanya di UI.', '',
  ]
  if (!eps.length) return md.concat('_Belum ada endpoint. Isi "Referensi teknis" di step (mis. `POST /orders`)._').join('\n')
  const rows = eps.map((e) => {
    const cells = humans.map((h) => (e.roles.has(h.name) ? 'ya' : '-'))
    const kind = e.webhook ? 'webhook (verifikasi signature, tanpa login)' : e.publicAuth ? 'publik (autentikasi)' : e.roles.size ? '' : 'tanpa role pemicu (cek manual)'
    return `| \`${e.method} ${e.path}\` | ${cells.join(' | ')} | ${kind || '-'} |`
  })
  md.push(`| Endpoint | ${humans.map((h) => h.name).join(' | ')} | Catatan |`, `|---|${humans.map(() => '---').join('|')}|---|`, ...rows, '')
  md.push('## Aturan per role (dari definisi aktor)', '')
  humans.forEach((a) => {
    md.push(`### ${a.name}`, '', `- **Boleh:** ${a.can.split('\n').map((x) => x.trim()).filter(Boolean).join('; ') || '-'}`, `- **Tidak boleh:** ${a.cannot.split('\n').map((x) => x.trim()).filter(Boolean).join('; ') || '-'}`, '')
  })
  md.push('## Prinsip penerapan', '', '- Default tolak: endpoint tanpa aturan eksplisit tidak boleh dapat diakses.', '- Cek kepemilikan data (mis. customer hanya boleh melihat order miliknya), bukan hanya role.', '- Aksi sensitif (approve, refund, payout) memakai maker-checker dan tercatat di audit log.', '- Webhook: verifikasi signature / token / IP, bukan JWT pengguna.')
  return md.join('\n')
}

/** Data matriks untuk dokumen lain (BRD). */
export function permissionRows(p: Project): { roles: string[]; rows: { endpoint: string; cells: string[]; note: string }[] } {
  const eps = collectEndpoints(p)
  const roles = p.actors.filter((a) => a.kind === 'human').map((a) => a.name)
  return {
    roles,
    rows: eps.map((e) => ({
      endpoint: `${e.method} ${e.path}`,
      cells: roles.map((r) => (e.roles.has(r) ? 'ya' : '-')),
      note: e.webhook ? 'webhook' : e.publicAuth ? 'publik' : e.roles.size ? '-' : 'cek manual',
    })),
  }
}
