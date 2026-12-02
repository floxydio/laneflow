import JSZip from 'jszip'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import type { Actor, Flow, Project, StepData } from './types'
import { EXTRAS, STACKS, CATEGORY_LABEL, getStack, resolveOpts, choiceSummary, type Category } from './catalog'
import { analyze } from './lint'
import { permissionMatrixMd } from './apispec'
import { screensMd } from './screens'
import { generatedFiles } from './generated'
import { normalizeProject } from './normalize'

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'untitled'
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const bullets = (s: string, empty = '-') => (lines(s).length ? lines(s).map((l) => `- ${l}`).join('\n') : empty)
const esc = (s: string) => s.replace(/"/g, '#quot;').replace(/\n/g, ' ')
const cell = (s: string) => (s.trim() ? s.trim().replace(/\|/g, '\\|').replace(/\n/g, '<br>') : '-')

const KIND_LABEL: Record<StepData['kind'], string> = {
  start: 'Start', action: 'Aksi manual', decision: 'Decision', system: 'Proses sistem', data: 'Data/DB', external: 'Eksternal', end: 'End',
}

function mermaid(p: Project, f: Flow): string {
  const out = ['```mermaid', 'flowchart LR']
  const nid = new Map(f.nodes.map((n, i) => [n.id, `N${i + 1}`]))
  const shape = (d: StepData, id: string) => {
    const t = esc(d.title)
    switch (d.kind) {
      case 'start': return `${id}(["${t}"])`
      case 'end': return `${id}(["${t}"]):::endNode`
      case 'decision': return `${id}{"${t}"}`
      case 'system': return `${id}[["${t}"]]`
      case 'data': return `${id}[("${t}")]`
      case 'external': return `${id}[/"${t}"/]`
      default: return `${id}["${t}"]`
    }
  }
  p.actors.forEach((a, i) => {
    const mine = f.nodes.filter((n) => n.data.actorId === a.id)
    if (!mine.length) return
    out.push(`  subgraph L${i}["${esc(a.name)}"]`)
    mine.sort((x, y) => x.position.x - y.position.x).forEach((n) => out.push(`    ${shape(n.data, nid.get(n.id)!)}`))
    out.push('  end')
  })
  f.edges.forEach((e) => {
    const a = nid.get(e.source), b = nid.get(e.target)
    if (!a || !b) return
    const l = String(e.label ?? '').trim()
    out.push(l ? `  ${a} -->|"${esc(l)}"| ${b}` : `  ${a} --> ${b}`)
  })
  out.push('  classDef endNode stroke-width:3px', '```')
  return out.join('\n')
}

/** Urutan langkah via traversal dari Start (BFS), sisanya diurutkan menurut x. */
function ordered(f: Flow) {
  const byId = new Map(f.nodes.map((n) => [n.id, n]))
  const seen = new Set<string>(), res: typeof f.nodes = []
  const q = f.nodes.filter((n) => n.data.kind === 'start').sort((a, b) => a.position.x - b.position.x).map((n) => n.id)
  while (q.length) {
    const c = q.shift()!
    if (seen.has(c)) continue
    seen.add(c)
    const n = byId.get(c)
    if (n) res.push(n)
    f.edges.filter((e) => e.source === c).forEach((e) => q.push(e.target))
  }
  f.nodes.filter((n) => !seen.has(n.id)).sort((a, b) => a.position.x - b.position.x).forEach((n) => res.push(n))
  return res
}

function flowMd(p: Project, f: Flow): string {
  const actor = (id: string) => p.actors.find((a) => a.id === id)?.name ?? '?'
  const steps = ordered(f)
  const num = new Map(steps.map((n, i) => [n.id, i + 1]))
  const md: string[] = [`# Flow: ${f.name}`, '']
  if (f.description) md.push(f.description, '')
  md.push(`**Trigger:** ${f.trigger || '-'}`, '', ...(f.references?.trim() ? ['## Referensi integrasi', '', bullets(f.references), ''] : []), `**Aktor terlibat:** ${[...new Set(steps.map((n) => actor(n.data.actorId)))].join(', ')}`, '', '## Diagram', '', mermaid(p, f), '', '## Ringkasan langkah', '')
  md.push('| # | Aktor | Tipe | Langkah | Next |', '|---|-------|------|---------|------|')
  steps.forEach((n) => {
    const nxt = f.edges.filter((e) => e.source === n.id).map((e) => `${e.label ? `[${e.label}] ` : ''}→ #${num.get(e.target)}`).join(', ')
    md.push(`| ${num.get(n.id)} | ${actor(n.data.actorId)} | ${KIND_LABEL[n.data.kind]} | ${cell(n.data.title)} | ${nxt || '(selesai)'} |`)
  })
  md.push('', '## Detail per langkah', '')
  steps.forEach((n) => {
    const d = n.data
    md.push(`### ${num.get(n.id)}. ${d.title}`, '', `- **Aktor:** ${actor(d.actorId)}`, `- **Tipe:** ${KIND_LABEL[d.kind]}`)
    if (d.techRef) md.push(`- **Referensi teknis:** \`${d.techRef}\``)
    if (d.sla) md.push(`- **SLA/Timeout:** ${d.sla}`)
    if (d.description) md.push('', d.description)
    if (d.input) md.push('', '**Input:**', bullets(d.input))
    if (d.output) md.push('', '**Output:**', bullets(d.output))
    if (d.rules) md.push('', '**Aturan bisnis / validasi:**', bullets(d.rules))
    if (d.errors) md.push('', '**Error handling / edge case:**', bullets(d.errors))
    const outs = f.edges.filter((e) => e.source === n.id)
    if (outs.length) md.push('', '**Selanjutnya:**', ...outs.map((e) => `- ${e.label ? `Jika _${e.label}_ → ` : ''}#${num.get(e.target)} ${byId(f, e.target)}`))
    md.push('')
  })
  return md.join('\n')
}
const byId = (f: Flow, id: string) => f.nodes.find((n) => n.id === id)?.data.title ?? '?'

function actorsMd(p: Project): string {
  const md = ['# Aktor & Role', '', 'Setiap aktor di bawah ini adalah **lane** di diagram dan menjadi **role** di sistem (RBAC) bila bertipe human.', '']
  p.actors.forEach((a: Actor) => {
    md.push(`## ${a.name}`, '', `- **Tipe:** ${a.kind}`, `- **Job desc:** ${a.jobdesc || '-'}`, '', '**Tanggung jawab:**', bullets(a.responsibilities), '', '**Boleh (permissions):**', bullets(a.can), '', '**Tidak boleh:**', bullets(a.cannot), '')
  })
  md.push('## Matriks Aktor × Flow', '', `| Aktor | ${p.flows.map((f) => f.name).join(' | ')} |`, `|---|${p.flows.map(() => '---').join('|')}|`)
  p.actors.forEach((a) => md.push(`| ${a.name} | ${p.flows.map((f) => { const c = f.nodes.filter((n) => n.data.actorId === a.id).length; return c ? `${c} langkah` : '-' }).join(' | ')} |`))
  return md.join('\n')
}

function stackMd(p: Project): string {
  const s = p.stack
  const md = ['# Tech Stack', '', '> **Aturan versi:** selalu gunakan versi **latest stable** saat scaffolding. Jangan pin versi dari ingatan/training data — jalankan perintah `@latest` di bawah, lalu cek `npm view <pkg> version` / `go list -m -u all` / `flutter pub outdated` dan biarkan lockfile yang mengunci versi.', '']
  const cats: Category[] = ['web', 'mobile', 'backend', 'database', 'infra']
  cats.forEach((c) => {
    const o = getStack(s[c])
    if (!o) return
    const op = resolveOpts(o, s.opts)
    const sum = choiceSummary(o, op)
    const sc = o.scaffold(op), nt = o.notes(op)
    md.push(`## ${CATEGORY_LABEL[c]}: ${o.label}`, '', o.desc, '')
    if (sum.length) md.push('**Pilihan:**', ...sum.map((x) => `- ${x}`), '')
    if (sc.length) md.push('**Scaffold:**', '```bash', ...sc, '```', '')
    if (nt.length) md.push('**Catatan:**', ...nt.map((n) => `- ${n}`), '')
  })
  const ex = EXTRAS.filter((e) => s.extras.includes(e.id))
  if (ex.length) md.push('## Kapabilitas tambahan', '', ...ex.map((e) => `- **${e.label}** — ${e.desc}`), '')
  return md.join('\n')
}

function foldersMd(p: Project): string {
  const s = p.stack
  const md = ['# Struktur Folder', '', 'Struktur disarankan. Nama `<feature>` / `<domain>` diisi dari nama flow di `flows/`:', '', ...p.flows.map((f) => `- \`${slug(f.name)}\` ← flow "${f.name}"`), '']
  md.push('## Monorepo root', '```', `${slug(p.name)}/`, ...(['web', 'mobile', 'backend', 'infra'] as const).filter((k) => (k === 'web' ? s.web : k === 'mobile' ? s.mobile : k === 'backend' ? s.backend : s.infra || s.database)).map((k) => `├─ ${k === 'web' ? 'web' : k === 'mobile' ? 'app' : k === 'backend' ? 'api' : 'infra'}/`), '├─ ai/                      # dokumen ini (konteks untuk AI)', '├─ docs/', '└─ README.md', '```', '')
  ;(['web', 'mobile', 'backend', 'database', 'infra'] as Category[]).forEach((c) => {
    const o = getStack(s[c])
    if (o) md.push(`## ${CATEGORY_LABEL[c]} — ${o.label}`, '', '```', o.folders(resolveOpts(o, s.opts)), '```', '')
  })
  return md.join('\n')
}

function suggestionsMd(p: Project): string {
  const sg = analyze(p)
  const icon = { error: '🔴', warn: '🟡', tip: '💡' } as const
  const md = ['# Saran & Temuan Otomatis', '', sg.length ? 'Selesaikan temuan 🔴 sebelum implementasi.' : 'Tidak ada temuan. 🎉', '']
  ;(['error', 'warn', 'tip'] as const).forEach((lv) => {
    const g = sg.filter((x) => x.level === lv)
    if (g.length) md.push(`## ${icon[lv]} ${lv === 'error' ? 'Wajib diperbaiki' : lv === 'warn' ? 'Perlu perhatian' : 'Saran'}`, '', ...g.map((x) => `- **${x.scope}:** ${x.text}`), '')
  })
  return md.join('\n')
}

const archOf = (p: Project) => ({ tables: [], redis: [], kafka: [], dashboards: [], ...(p.architecture ?? {}) })
const parseCols = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const [name = '', type = '', ...rest] = l.split('|').map((x) => x.trim())
  return { name, type, note: rest.join(' | ') }
})
const erType = (t: string) => (t.toLowerCase().match(/[a-z0-9_]+/)?.[0] ?? 'text')

function dbMd(p: Project): string {
  const a = archOf(p)
  const md = ['# Skema Database', '', 'Konvensi: id UUID (disarankan UUIDv7), `created_at`/`updated_at` timestamptz, uang dalam satuan terkecil (integer) atau `numeric` — **bukan float**, soft delete hanya bila diperlukan, dan tabel `outbox_events` untuk event ke Kafka.', '']
  if (!a.tables.length) return md.concat('_Belum ada tabel didefinisikan._').join('\n')
  const names = new Set(a.tables.map((t) => t.name))
  const er = ['```mermaid', 'erDiagram']
  const rels: string[] = []
  a.tables.forEach((t) => {
    er.push(`  ${t.name} {`)
    parseCols(t.columns).forEach((c) => {
      const keys = [/\bPK\b/i.test(c.note) ? 'PK' : '', /\bFK\b/i.test(c.note) ? 'FK' : '', /\bUNIQUE\b/i.test(c.note) ? 'UK' : ''].filter(Boolean).join(',')
      er.push(`    ${erType(c.type)} ${c.name.replace(/[^a-z0-9_]/gi, '_')}${keys ? ' ' + keys : ''}`)
      const m = c.note.match(/FK\s+([a-z0-9_]+)\.([a-z0-9_]+)/i)
      if (m && names.has(m[1])) rels.push(`  ${m[1]} ||--o{ ${t.name} : "${c.name}"`)
    })
    er.push('  }')
  })
  md.push('## Diagram ER', '', ...er, ...rels, '```', '')
  a.tables.forEach((t) => {
    md.push(`## ${t.name}`, '', t.purpose || '', '', '| Kolom | Tipe | Constraint / catatan |', '|---|---|---|', ...parseCols(t.columns).map((c) => `| \`${c.name}\` | ${cell(c.type)} | ${cell(c.note)} |`), '')
    if (t.indexes.trim()) md.push('**Index / catatan:**', bullets(t.indexes), '')
  })
  return md.join('\n')
}

function cacheMsgMd(p: Project): string {
  const a = archOf(p)
  const md = ['# Redis & Kafka', '']
  md.push('## Redis', '', 'Redis dipakai untuk cache, koordinasi, dan rate limit — **bukan sumber kebenaran**. Semua data penting harus bisa dibangun ulang dari database. Beri namespace key dan TTL pada setiap key.', '')
  if (a.redis.length) md.push('| Key | Tipe | TTL | Fungsi |', '|---|---|---|---|', ...a.redis.map((r) => `| \`${r.key}\` | ${cell(r.type)} | ${cell(r.ttl)} | ${cell(r.purpose)} |`), '')
  else md.push('_Belum ada._', '')
  md.push('## Kafka', '', 'Konvensi: nama topic `domain.event` (lampau), skema event berversi, key partisi = id agregat agar urutan per entitas terjaga, producer memakai **transactional outbox**, consumer **idempotent** (simpan `processed_event_id`), retry dengan backoff lalu **dead letter topic** (`<topic>.dlq`) + alert.', '')
  if (a.kafka.length) {
    md.push('| Topic | Producer | Consumer | Key |', '|---|---|---|---|', ...a.kafka.map((k) => `| \`${k.name}\` | ${cell(k.producer)} | ${cell(k.consumers)} | ${cell(k.key)} |`), '')
    a.kafka.forEach((k) => { md.push(`### ${k.name}`, '', `- **Producer:** ${k.producer || '-'}`, `- **Key partisi:** ${k.key || '-'}`, '- **Consumer:**', ...lines(k.consumers).map((c) => `  - ${c}`)); if (k.payload.trim()) md.push('', '```json', k.payload.trim(), '```'); if (k.notes.trim()) md.push('', k.notes.trim()); md.push('') })
  } else md.push('_Belum ada._', '')
  return md.join('\n')
}

function dashboardsMd(p: Project): string {
  const a = archOf(p)
  const md = ['# Dashboard per Role', '', 'Dashboard hanya membaca data (read-only) kecuali disebutkan lain. Akses dibatasi di server per role, dan setiap akses data sensitif dicatat di audit log.', '']
  if (!a.dashboards.length) return md.concat('_Belum ada._').join('\n')
  const roles = [...new Set(a.dashboards.flatMap((d) => d.role.split(',').map((r) => r.trim()).filter(Boolean)))]
  md.push('## Matriks akses', '', `| Dashboard | ${roles.join(' | ')} |`, `|---|${roles.map(() => '---').join('|')}|`, ...a.dashboards.map((d) => { const rs = d.role.split(',').map((r) => r.trim().toLowerCase()); return `| ${d.name} | ${roles.map((r) => (rs.includes(r.toLowerCase()) ? 'ya' : '-')).join(' | ')} |` }), '')
  a.dashboards.forEach((d) => {
    md.push(`## ${d.name}`, '', `- **Role:** ${d.role || '-'}`, `- **Tujuan:** ${d.purpose || '-'}`, `- **Sumber data:** ${d.source || '-'}`, '', '**Widget / fitur:**', bullets(d.widgets), '')
  })
  return md.join('\n')
}

function planMd(p: Project): string {
  const actor = (id: string) => p.actors.find((a) => a.id === id)?.name ?? '?'
  const md = ['# Implementation Plan', '', 'Dihasilkan otomatis dari flow. Kerjakan per flow, urut dari atas. Centang saat selesai.', '']
  const roles = p.actors.filter((a) => a.kind === 'human')
  if (roles.length) md.push('## 0. Fondasi', '', '- [ ] Scaffold project & struktur folder (`03-folder-structure.md`)', `- [ ] Auth + RBAC dengan role: ${roles.map((r) => `\`${slug(r.name)}\``).join(', ')}`, '- [ ] CI minimal: lint + test + build', '')
  p.flows.forEach((f, i) => {
    const steps = ordered(f)
    const pick = (re: RegExp) => [...new Set(steps.map((n) => n.data.techRef).filter((t) => re.test(t)))]
    const api = pick(/^(GET|POST|PUT|PATCH|DELETE)\s/i), jobs = pick(/job|queue|topic|cron/i), tables = pick(/table|tabel/i), screens = pick(/screen|page|halaman/i)
    md.push(`## ${i + 1}. ${f.name}`, '', `Spesifikasi: \`flows/${String(i + 1).padStart(2, '0')}-${slug(f.name)}.md\``, '')
    if (tables.length) md.push('**Database**', ...tables.map((t) => `- [ ] ${t}`), '')
    if (api.length) md.push('**Endpoint**', ...api.map((t) => `- [ ] \`${t}\` (+ OpenAPI, validasi, otorisasi)`), '')
    if (jobs.length) md.push('**Job / async**', ...jobs.map((t) => `- [ ] ${t} (retry + idempotent)`), '')
    const ui = steps.filter((n) => n.data.kind === 'action' || n.data.kind === 'start')
    if (ui.length || screens.length) md.push('**UI (web/mobile)**', ...screens.map((t) => `- [ ] ${t}`), ...ui.map((n) => `- [ ] Layar/aksi "${n.data.title}" untuk ${actor(n.data.actorId)}`), '')
    const errs = steps.filter((n) => n.data.errors.trim())
    if (errs.length) md.push('**Test kasus gagal**', ...errs.flatMap((n) => lines(n.data.errors).map((e) => `- [ ] ${n.data.title}: ${e}`)), '')
    md.push('**Test**', '- [ ] Unit test aturan bisnis', `- [ ] E2E: jalur sukses "${f.name}"`, '')
  })
  return md.join('\n')
}

function agentsMd(p: Project): string {
  const s = p.stack
  const picked = (['web', 'mobile', 'backend', 'database', 'infra'] as Category[]).map((c) => { const o = getStack(s[c]); if (!o) return ''; const sum = choiceSummary(o, resolveOpts(o, s.opts)); return `${CATEGORY_LABEL[c]}: ${o.label}${sum.length ? ' (' + sum.join('; ') + ')' : ''}` }).filter(Boolean)
  return `# AGENTS.md — ${p.name}

Dokumen ini adalah **sumber kebenaran** untuk AI coding agent. Baca seluruh folder \`ai/\` sebelum menulis kode.

## Konteks
${p.businessContext || p.description || '-'}

## Stack
${picked.map((x) => `- ${x}`).join('\n') || '- (belum dipilih)'}
${s.extras.length ? '\nKapabilitas: ' + EXTRAS.filter((e) => s.extras.includes(e.id)).map((e) => e.label).join('; ') : ''}

## Urutan baca
1. \`00-overview.md\` — tujuan & ringkasan
2. \`01-actors.md\` — aktor, job desc, hak akses
3. \`flows/*.md\` — alur bisnis detail (diagram + langkah)
4. \`02-tech-stack.md\` dan \`03-folder-structure.md\`
5. \`05-suggestions.md\` — celah yang masih terbuka
6. \`06-implementation-plan.md\` — checklist kerja per flow
7. \`07-database.md\`, \`08-redis-kafka.md\`, \`09-dashboards.md\` — skema data, cache/event, dan layar per role
8. \`10-permission-matrix.md\` — role × endpoint (terapkan di server, bukan hanya di UI)
9. \`11-screens.md\` — daftar layar, field, state, dan navigasi (turunan flow; jadikan acuan UI)
10. \`../generated/\` (bila ada) — kerangka SQL, ORM, dan OpenAPI hasil turunan; tinjau sebelum dipakai

## Aturan kerja
- **Versi:** selalu pakai versi latest stable via perintah scaffold \`@latest\`; jangan menebak nomor versi. Biarkan lockfile mengunci.
- **Flow adalah spesifikasi.** Jangan menambah/menghapus langkah, aktor, atau aturan bisnis tanpa konfirmasi. Bila flow ambigu, tanyakan.
- **Satu flow = satu fitur/modul** (lihat \`03-folder-structure.md\`). Tiap langkah bertipe *Proses sistem/Data/Eksternal* harus punya endpoint/job/tabel sesuai kolom "Referensi teknis".
- **Otorisasi:** setiap aktor human = role. Terapkan hak "Boleh/Tidak boleh" di server (bukan hanya UI).
- **Decision** = percabangan eksplisit; implementasikan semua cabang termasuk jalur gagal.
- **Error handling & edge case** pada tiap langkah wajib diimplementasikan dan dites.
- **Integrasi eksternal:** idempotent, retry dengan backoff, verifikasi signature webhook, timeout eksplisit.
- Validasi input di server; harga/nominal tidak pernah dipercaya dari client.
- Tulis test untuk jalur sukses dan tiap cabang gagal di setiap flow.
- Commit kecil per langkah flow; ikuti konvensi folder yang disarankan.

## Definition of Done per flow
- [ ] Semua langkah & cabang terimplementasi
- [ ] Role/permission diterapkan
- [ ] Error handling sesuai spesifikasi
- [ ] Test (unit + minimal 1 skenario E2E)
- [ ] Dokumentasi API (OpenAPI) diperbarui
`
}

function overviewMd(p: Project): string {
  return `# ${p.name}

${p.description || ''}

## Business context
${p.businessContext || '-'}

## Daftar aktor
${p.actors.map((a) => `- **${a.name}** (${a.kind}) — ${a.jobdesc || '-'}`).join('\n')}

## Daftar flow
${p.flows.map((f, i) => `- [${f.name}](flows/${String(i + 1).padStart(2, "0")}-${slug(f.name)}.md) — ${f.description || f.trigger || '-'}`).join('\n')}
`
}

function promptMd(p: Project): string {
  return `# Prompt Awal untuk AI Agent

Salin prompt ini ke Claude Code / Cursor / Codex di folder kosong repo project.

\`\`\`text
Kamu adalah Tech Lead + engineer senior. Proyek: "${p.name}".

1. Baca SEMUA file di folder ai/ (mulai dari AGENTS.md).
2. Scaffold project sesuai ai/02-tech-stack.md memakai perintah @latest (jangan menebak versi).
3. Susun struktur folder sesuai ai/03-folder-structure.md.
4. Kerjakan flow satu per satu sesuai urutan dependensinya. Untuk tiap flow:
   a. Ringkas ulang langkah & aktornya, sebutkan asumsi/pertanyaan terbuka dulu.
   b. Implementasikan backend (endpoint/job/tabel) -> lalu UI (web/mobile) -> lalu test.
   c. Terapkan role/permission sesuai ai/01-actors.md.
5. Tutup temuan di ai/05-suggestions.md atau minta keputusan saya.

Jangan mengubah alur bisnis tanpa persetujuan. Mulai dengan rencana dan daftar pertanyaan.
\`\`\`
`
}

export interface ExportFile { path: string; content: string }

const rootStub = `# AGENTS.md

Spesifikasi project ada di folder \`ai/\`. Baca \`ai/AGENTS.md\` dulu (aturan kerja dan urutan baca), lalu ikuti urutannya sebelum menulis kode.
`

export function buildFiles(p: Project): ExportFile[] {
  const files: ExportFile[] = [
    { path: 'AGENTS.md', content: rootStub },
    { path: 'CLAUDE.md', content: `@ai/AGENTS.md\n` },
    { path: 'ai/AGENTS.md', content: agentsMd(p) },
    { path: 'ai/CLAUDE.md', content: `@AGENTS.md\n` },
    { path: 'ai/00-overview.md', content: overviewMd(p) },
    { path: 'ai/01-actors.md', content: actorsMd(p) },
    ...p.flows.map((f, i) => ({ path: `ai/flows/${String(i + 1).padStart(2, '0')}-${slug(f.name)}.md`, content: flowMd(p, f) })),
    { path: 'ai/02-tech-stack.md', content: stackMd(p) },
    { path: 'ai/03-folder-structure.md', content: foldersMd(p) },
    { path: 'ai/04-starter-prompt.md', content: promptMd(p) },
    { path: 'ai/05-suggestions.md', content: suggestionsMd(p) },
    { path: 'ai/06-implementation-plan.md', content: planMd(p) },
    { path: 'ai/07-database.md', content: dbMd(p) },
    { path: 'ai/08-redis-kafka.md', content: cacheMsgMd(p) },
    { path: 'ai/09-dashboards.md', content: dashboardsMd(p) },
    { path: 'ai/10-permission-matrix.md', content: permissionMatrixMd(p) },
    { path: 'ai/11-screens.md', content: screensMd(p) },
  ]
  files.push(...generatedFiles(p))
  return files
}

export async function downloadZip(p: Project) {
  const zip = new JSZip()
  buildFiles(p).forEach((f) => zip.file(f.path, f.content))
  zip.file('laneflow.project.yaml', serializeProject(p, 'yaml'))
  const blob = await zip.generateAsync({ type: 'blob' })
  save(blob, `${slug(p.name)}-ai.zip`)
}

/** Bentuk file simpanan: bersih dari field internal React Flow. */
function clean(p: Project) {
  return {
    laneflow: 1,
    ...p,
    flows: p.flows.map((f) => ({
      ...f,
      nodes: f.nodes.map((n) => ({ id: n.id, type: n.type, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) }, data: n.data })),
      edges: f.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? 'r', targetHandle: e.targetHandle ?? 'l', label: e.label ?? '' })),
    })),
  }
}

export const serializeProject = (p: Project, fmt: 'json' | 'yaml') =>
  fmt === 'json' ? JSON.stringify(clean(p), null, 2) : stringifyYaml(clean(p), { lineWidth: 0 })

/** Terima JSON atau YAML (otomatis dikenali). */
export function parseProject(text: string): Project {
  let raw: unknown
  try { raw = text.trim().startsWith('{') ? JSON.parse(text) : parseYaml(text) } catch (e) { throw new Error('Sintaks YAML/JSON tidak valid: ' + (e as Error).message.split('\n')[0]) }
  return normalizeProject(raw)
}

export function downloadProject(p: Project, fmt: 'json' | 'yaml') {
  save(new Blob([serializeProject(p, fmt)], { type: fmt === 'json' ? 'application/json' : 'text/yaml' }), `${slug(p.name)}.flow.${fmt === 'json' ? 'json' : 'yaml'}`)
}

export const saveBlob = (blob: Blob, name: string) => save(blob, name)
function save(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export { STACKS }
