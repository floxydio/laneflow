import type { Project } from './types'

/* =========================================================================
   Parser skema (dari tab Arsitektur > Database) + generator SQL / ORM.
   Format kolom: "nama | tipe | constraint / catatan"
   ========================================================================= */

export type Base = 'uuid' | 'varchar' | 'text' | 'bigint' | 'int' | 'numeric' | 'timestamptz' | 'jsonb' | 'boolean' | 'date'
export interface Col {
  name: string
  base: Base
  len?: number
  p?: number
  s?: number
  pk: boolean
  fk?: { table: string; col: string }
  unique: boolean
  notNull: boolean
  def?: string
  note: string
}
export interface Idx { unique: boolean; cols: string[]; where?: string }
export interface Tbl { name: string; purpose: string; cols: Col[]; idx: Idx[]; pkCols: string[]; notes: string[] }

const ident = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^(\d)/, '_$1')

function parseBase(raw: string): Pick<Col, 'base' | 'len' | 'p' | 's'> {
  const m = raw.trim().toLowerCase().match(/^([a-z ]+?)\s*(?:\(([^)]*)\))?\s*$/)
  const w = (m?.[1] ?? 'text').trim()
  const args = (m?.[2] ?? '').split(',').map((x) => parseInt(x.trim(), 10)).filter((n) => !Number.isNaN(n))
  if (w === 'uuid') return { base: 'uuid' }
  if (['varchar', 'string', 'char', 'character varying'].includes(w)) return { base: 'varchar', len: args[0] ?? 255 }
  if (['text', 'longtext'].includes(w)) return { base: 'text' }
  if (['bigint', 'int8', 'bigserial'].includes(w)) return { base: 'bigint' }
  if (['int', 'integer', 'int4', 'smallint', 'serial'].includes(w)) return { base: 'int' }
  if (['numeric', 'decimal', 'money'].includes(w)) return { base: 'numeric', p: args[0] ?? 38, s: args[1] ?? 0 }
  if (['timestamptz', 'timestamp', 'datetime', 'timestamp with time zone'].includes(w)) return { base: 'timestamptz' }
  if (['jsonb', 'json'].includes(w)) return { base: 'jsonb' }
  if (['boolean', 'bool'].includes(w)) return { base: 'boolean' }
  if (w === 'date') return { base: 'date' }
  return { base: 'text' }
}

export function parseSchema(p: Project): Tbl[] {
  const raw = p.architecture?.tables ?? []
  const seen = new Set<string>()
  const out: Tbl[] = []
  for (const t of raw) {
    const name = ident(t.name)
    if (!name || seen.has(name)) continue
    seen.add(name)
    const cols: Col[] = []
    for (const line of t.columns.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [n = '', ty = '', ...rest] = line.split('|').map((x) => x.trim())
      const note = rest.join(' | ')
      const cname = ident(n)
      if (!cname || cols.some((c) => c.name === cname)) continue
      const pk = /\bPK\b/i.test(note)
      const fm = note.match(/\bFK\s+([a-z0-9_]+)\.([a-z0-9_]+)/i)
      const dm = note.match(/\bdefault\s+([^\s,;()]+(?:\(\))?)/i)
      const c: Col = {
        name: cname, ...parseBase(ty), pk, unique: /\bUNIQUE\b/i.test(note) && !/UNIQUE\s*\(/i.test(note), notNull: pk || /\bNOT NULL\b/i.test(note), note,
        fk: fm ? { table: ident(fm[1]), col: ident(fm[2]) } : undefined, def: dm?.[1],
      }
      if (cname === 'created_at' && !c.def) c.def = 'now()'
      cols.push(c)
    }
    const idx: Idx[] = []; const notes: string[] = []
    for (const l of t.indexes.split('\n').map((x) => x.trim()).filter(Boolean)) {
      const m = l.match(/^(UNIQUE|INDEX)\s*\(([^)]*)\)(?:\s+WHERE\s+(.+))?$/i)
      if (m) idx.push({ unique: m[1].toUpperCase() === 'UNIQUE', cols: m[2].split(',').map(ident).filter(Boolean), where: m[3]?.trim() })
      else notes.push(l)
    }
    const seenIdx = new Set<string>()
    const cleanIdx = idx.filter((i) => {
      if (!i.cols.length || !i.cols.every((c) => cols.some((x) => x.name === c))) return false
      if (i.unique && i.cols.length === 1 && (cols.find((x) => x.name === i.cols[0])?.unique || cols.find((x) => x.name === i.cols[0])?.pk)) return false
      const k = `${i.unique}|${i.cols.join(',')}|${i.where ?? ''}`
      if (seenIdx.has(k)) return false
      seenIdx.add(k); return true
    })
    out.push({ name, purpose: t.purpose, cols, idx: cleanIdx, pkCols: cols.filter((c) => c.pk).map((c) => c.name), notes })
  }
  return out
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').replace(/\*\//g, '* /').trim()
const sqlStr = (s: string) => `'${s.replace(/'/g, "''")}'`
const idxName = (prefix: string, table: string, cols: string[]) => `${prefix}_${table}_${cols.join('_')}`.slice(0, 60)
const header = (what: string) => `Dihasilkan Laneflow dari Arsitektur > Database (${what}). Tinjau sebelum dipakai: tipe, default, dan constraint diturunkan dari teks kolom.`

/* ------------------------------ SQL ------------------------------ */
export type Dialect = 'postgres' | 'mysql'

export function genSql(tables: Tbl[], d: Dialect): string {
  const q = (s: string) => (d === 'postgres' ? `"${s}"` : `\`${s}\``)
  const ty = (c: Col) => {
    switch (c.base) {
      case 'uuid': return d === 'postgres' ? 'uuid' : 'char(36)'
      case 'varchar': return `varchar(${c.len ?? 255})`
      case 'text': return 'text'
      case 'bigint': return 'bigint'
      case 'int': return d === 'postgres' ? 'integer' : 'int'
      case 'numeric': return `${d === 'postgres' ? 'numeric' : 'decimal'}(${c.p ?? 38},${c.s ?? 0})`
      case 'timestamptz': return d === 'postgres' ? 'timestamptz' : 'datetime(6)'
      case 'jsonb': return d === 'postgres' ? 'jsonb' : 'json'
      case 'boolean': return d === 'postgres' ? 'boolean' : 'tinyint(1)'
      case 'date': return 'date'
    }
  }
  const dflt = (c: Col) => {
    if (c.def) {
      const v = c.def
      if (/^(now\(\)|current_timestamp)$/i.test(v)) return d === 'postgres' ? 'now()' : 'CURRENT_TIMESTAMP(6)'
      if (/^(true|false)$/i.test(v)) return v.toLowerCase()
      if (/^-?\d+(\.\d+)?$/.test(v)) return v
      return sqlStr(v)
    }
    if (c.pk && c.base === 'uuid') return d === 'postgres' ? 'gen_random_uuid()' : '(UUID())'
    return undefined
  }
  const out = [`-- ${header(d === 'postgres' ? 'PostgreSQL' : 'MySQL')}`, '']
  const names = new Set(tables.map((t) => t.name))
  for (const t of tables) {
    out.push(`-- ${oneLine(t.purpose) || t.name}`, `CREATE TABLE ${q(t.name)} (`)
    const body = t.cols.map((c, i) => {
      const df = dflt(c)
      const comment = oneLine(c.note)
      const last = i === t.cols.length - 1 && !t.pkCols.length
      return `  ${q(c.name)} ${ty(c)}${c.notNull ? ' NOT NULL' : ''}${df !== undefined ? ` DEFAULT ${df}` : ''}${c.unique ? ' UNIQUE' : ''}${last ? '' : ','}${comment ? ` -- ${comment}` : ''}`
    })
    if (t.pkCols.length) body.push(`  PRIMARY KEY (${t.pkCols.map(q).join(', ')})`)
    out.push(...body, ');', '')
  }
  const fks: string[] = []
  for (const t of tables) for (const c of t.cols) {
    if (!c.fk) continue
    const ref = tables.find((x) => x.name === c.fk!.table)
    if (!names.has(c.fk.table) || !ref?.cols.some((x) => x.name === c.fk!.col)) { fks.push(`-- FK dilewati: ${t.name}.${c.name} -> ${c.fk.table}.${c.fk.col} (tabel/kolom tujuan tidak ada)`); continue }
    fks.push(`ALTER TABLE ${q(t.name)} ADD CONSTRAINT ${q(idxName('fk', t.name, [c.name]))} FOREIGN KEY (${q(c.name)}) REFERENCES ${q(c.fk.table)} (${q(c.fk.col)});`)
  }
  if (fks.length) out.push('-- Foreign key', ...fks, '')
  const ix: string[] = []
  for (const t of tables) for (const i of t.idx) {
    if (i.where && d === 'mysql') { ix.push(`-- dilewati (MySQL tidak mendukung partial index): ${t.name}(${i.cols.join(', ')}) WHERE ${i.where}`); continue }
    ix.push(`CREATE ${i.unique ? 'UNIQUE ' : ''}INDEX ${q(idxName(i.unique ? 'ux' : 'ix', t.name, i.cols))} ON ${q(t.name)} (${i.cols.map(q).join(', ')})${i.where ? ` WHERE ${i.where}` : ''};`)
  }
  for (const t of tables) for (const n of t.notes) ix.push(`-- catatan ${t.name}: ${oneLine(n)}`)
  if (ix.length) out.push('-- Index', ...ix, '')
  return out.join('\n')
}

/* ------------------------------ penamaan ------------------------------ */
const pascal = (s: string) => s.split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')
const camel = (s: string) => { const p = pascal(s); return p ? p[0].toLowerCase() + p.slice(1) : p }
const singular = (w: string) => {
  if (/ies$/.test(w)) return w.replace(/ies$/, 'y')
  if (/(sses|xes|ches|shes)$/.test(w)) return w.replace(/es$/, '')
  if (/ss$/.test(w)) return w
  if (/s$/.test(w)) return w.replace(/s$/, '')
  return w
}
function modelNames(tables: Tbl[]): Map<string, string> {
  const m = new Map<string, string>(); const used = new Set<string>()
  for (const t of tables) {
    const parts = t.name.split('_'); parts[parts.length - 1] = singular(parts[parts.length - 1])
    let n = pascal(parts.join('_')) || 'Model'
    while (used.has(n)) n += 'Model'
    used.add(n); m.set(t.name, n)
  }
  return m
}
const relName = (col: string) => camel(col.replace(/_id$/, '')) || camel(col)
const pk1 = (t: Tbl) => (t.pkCols.length === 1 ? t.cols.find((c) => c.name === t.pkCols[0]) : undefined)
const refOk = (tables: Tbl[], c: Col) => {
  if (!c.fk) return undefined
  const ref = tables.find((t) => t.name === c.fk!.table)
  const rc = ref?.cols.find((x) => x.name === c.fk!.col)
  return ref && rc && (rc.pk && ref.pkCols.length === 1 || rc.unique) ? { ref, rc } : undefined
}

/* ------------------------------ Prisma ------------------------------ */
export function genPrisma(tables: Tbl[], d: Dialect): string {
  const M = modelNames(tables)
  const out = [`// ${header('Prisma')}`, '', 'generator client {', '  provider = "prisma-client"', '  output   = "../generated/prisma"', '}', '', 'datasource db {', `  provider = "${d === 'postgres' ? 'postgresql' : 'mysql'}"`, '  // URL koneksi diatur di prisma.config.ts (Prisma 7+), bukan di sini', '}', '']
  const native = (c: Col) => {
    switch (c.base) {
      case 'uuid': return { t: 'String', a: d === 'postgres' ? ' @db.Uuid' : ' @db.Char(36)' }
      case 'varchar': return { t: 'String', a: ` @db.VarChar(${c.len ?? 255})` }
      case 'text': return { t: 'String', a: '' }
      case 'bigint': return { t: 'BigInt', a: '' }
      case 'int': return { t: 'Int', a: '' }
      case 'numeric': return { t: 'Decimal', a: ` @db.Decimal(${c.p ?? 38}, ${c.s ?? 0})` }
      case 'timestamptz': return { t: 'DateTime', a: d === 'postgres' ? ' @db.Timestamptz(6)' : ' @db.DateTime(6)' }
      case 'jsonb': return { t: 'Json', a: '' }
      case 'boolean': return { t: 'Boolean', a: '' }
      case 'date': return { t: 'DateTime', a: ' @db.Date' }
    }
  }
  // hitung relasi balik per (child,parent) agar nama unik
  const pairCount = new Map<string, number>()
  for (const t of tables) for (const c of t.cols) { const r = refOk(tables, c); if (r) pairCount.set(`${t.name}>${r.ref.name}`, (pairCount.get(`${t.name}>${r.ref.name}`) ?? 0) + 1) }
  const backs = new Map<string, string[]>()
  for (const t of tables) for (const c of t.cols) {
    const r = refOk(tables, c); if (!r) continue
    const multi = (pairCount.get(`${t.name}>${r.ref.name}`) ?? 0) > 1
    const field = multi ? `${camel(M.get(t.name)!)}By${pascal(relName(c.name))}` : `${camel(M.get(t.name)!)}s`
    const list = backs.get(r.ref.name) ?? []
    list.push(`  ${field} ${M.get(t.name)}[] @relation("${t.name}_${c.name}")`)
    backs.set(r.ref.name, list)
  }
  for (const t of tables) {
    out.push(`// ${oneLine(t.purpose) || t.name}`, `model ${M.get(t.name)} {`)
    const taken = new Set(t.cols.map((c) => camel(c.name)))
    const rels: string[] = []
    for (const c of t.cols) {
      const n = native(c)
      const fname = camel(c.name)
      const opt = c.notNull ? '' : '?'
      const attrs: string[] = []
      if (c.pk && t.pkCols.length === 1) attrs.push('@id')
      if (c.unique && !c.pk) attrs.push('@unique')
      if (c.def) {
        if (/^(now\(\)|current_timestamp)$/i.test(c.def)) attrs.push('@default(now())')
        else if (/^(true|false)$/i.test(c.def)) attrs.push(`@default(${c.def.toLowerCase()})`)
        else if (/^-?\d+(\.\d+)?$/.test(c.def)) attrs.push(`@default(${c.def})`)
        else attrs.push(`@default("${c.def.replace(/"/g, '')}")`)
      } else if (c.pk && c.base === 'uuid' && t.pkCols.length === 1) attrs.push('@default(uuid())')
      if (fname !== c.name) attrs.push(`@map("${c.name}")`)
      out.push(`  ${fname} ${n.t}${opt}${attrs.length ? ' ' + attrs.join(' ') : ''}${n.a}`)
      const r = refOk(tables, c)
      if (r) {
        let rn = relName(c.name); while (taken.has(rn)) rn += 'Rel'
        taken.add(rn)
        rels.push(`  ${rn} ${M.get(r.ref.name)}${opt} @relation("${t.name}_${c.name}", fields: [${fname}], references: [${camel(r.rc.name)}])`)
      }
    }
    out.push(...rels, ...(backs.get(t.name) ?? []))
    if (t.pkCols.length > 1) out.push(`  @@id([${t.pkCols.map(camel).join(', ')}])`)
    for (const i of t.idx) {
      if (i.where) { out.push(`  // dilewati (partial index): ${i.cols.join(', ')} WHERE ${i.where}`); continue }
      out.push(`  @@${i.unique ? 'unique' : 'index'}([${i.cols.map(camel).join(', ')}])`)
    }
    if (!t.pkCols.length) out.push('  // PERHATIAN: tabel tanpa PK, Prisma membutuhkan @id / @@unique', '  @@ignore')
    out.push(`  @@map("${t.name}")`, '}', '')
  }
  return out.join('\n')
}

/* ------------------------------ TypeORM ------------------------------ */
export function genTypeorm(tables: Tbl[], d: Dialect): string {
  const M = modelNames(tables)
  const uses = new Set<string>(['Entity', 'Column'])
  const body: string[] = []
  const tsType = (c: Col) => ({ uuid: 'string', varchar: 'string', text: 'string', bigint: 'string', int: 'number', numeric: 'string', timestamptz: 'Date', jsonb: 'Record<string, unknown>', boolean: 'boolean', date: 'string' } as const)[c.base]
  const colType = (c: Col) => {
    switch (c.base) {
      case 'uuid': return d === 'postgres' ? "type: 'uuid'" : "type: 'char', length: 36"
      case 'varchar': return `type: 'varchar', length: ${c.len ?? 255}`
      case 'text': return "type: 'text'"
      case 'bigint': return "type: 'bigint'"
      case 'int': return "type: 'int'"
      case 'numeric': return `type: 'numeric', precision: ${c.p ?? 38}, scale: ${c.s ?? 0}`
      case 'timestamptz': return d === 'postgres' ? "type: 'timestamptz'" : "type: 'datetime', precision: 6"
      case 'jsonb': return d === 'postgres' ? "type: 'jsonb'" : "type: 'json'"
      case 'boolean': return "type: 'boolean'"
      case 'date': return "type: 'date'"
    }
  }
  for (const t of tables) {
    const taken = new Set(t.cols.map((c) => camel(c.name)))
    const decos: string[] = []
    for (const i of t.idx) {
      uses.add('Index')
      decos.push(`@Index([${i.cols.map((c) => `'${camel(c)}'`).join(', ')}], { ${i.unique ? 'unique: true' : ''}${i.unique && i.where ? ', ' : ''}${i.where ? `where: '${i.where.replace(/'/g, "\\'")}'` : ''} })`)
    }
    body.push(`/** ${oneLine(t.purpose) || t.name} */`, ...decos, `@Entity('${t.name}')`, `export class ${M.get(t.name)} {`)
    for (const c of t.cols) {
      const f = camel(c.name)
      const opts = [colType(c), `name: '${c.name}'`]
      if (!c.notNull) opts.push('nullable: true')
      if (c.unique) opts.push('unique: true')
      if (c.def && /^(true|false)$/i.test(c.def)) opts.push(`default: ${c.def.toLowerCase()}`)
      else if (c.def && /^-?\d+(\.\d+)?$/.test(c.def)) opts.push(`default: ${c.def}`)
      if (c.pk && c.base === 'uuid' && t.pkCols.length === 1) {
        uses.add('PrimaryGeneratedColumn'); body.push(`  @PrimaryGeneratedColumn('uuid', { name: '${c.name}' })`, `  ${f}!: string`, '')
      } else if (c.pk) {
        uses.add('PrimaryColumn'); body.push(`  @PrimaryColumn({ ${opts.join(', ')} })`, `  ${f}!: ${tsType(c)}`, '')
      } else if (c.name === 'created_at') {
        uses.add('CreateDateColumn'); body.push(`  @CreateDateColumn({ ${opts.filter((x) => !x.startsWith('nullable') && !x.startsWith('default')).join(', ')} })`, `  ${f}!: Date`, '')
      } else {
        body.push(`  @Column({ ${opts.join(', ')} })`, `  ${f}${c.notNull ? '!' : '?'}: ${tsType(c)}${c.notNull ? '' : ' | null'}`, '')
      }
      const r = refOk(tables, c)
      if (r) {
        uses.add('ManyToOne'); uses.add('JoinColumn')
        let rn = relName(c.name); while (taken.has(rn)) rn += 'Rel'; taken.add(rn)
        body.push(`  @ManyToOne(() => ${M.get(r.ref.name)}${c.notNull ? '' : ', { nullable: true }'})`, `  @JoinColumn({ name: '${c.name}', referencedColumnName: '${r.rc.name}' })`, `  ${rn}?: ${M.get(r.ref.name)}`, '')
      }
    }
    body.push('}', '')
  }
  return [`// ${header('TypeORM')}`, `import { ${[...uses].sort().join(', ')} } from 'typeorm'`, '', ...body].join('\n')
}

/* ------------------------------ GORM ------------------------------ */
export function genGorm(tables: Tbl[]): string {
  const M = modelNames(tables)
  const acr = new Set(['id', 'url', 'uuid', 'ip', 'api', 'sku', 'awb', 'otp', 'pin', 'kyc', 'aml', 'va'])
  const goName = (s: string) => s.split('_').filter(Boolean).map((w) => (acr.has(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join('')
  const imports = new Set<string>()
  const goType = (c: Col) => {
    const nul = !c.notNull
    switch (c.base) {
      case 'uuid': imports.add('"github.com/google/uuid"'); return nul ? '*uuid.UUID' : 'uuid.UUID'
      case 'varchar': case 'text': return nul ? '*string' : 'string'
      case 'bigint': return nul ? '*int64' : 'int64'
      case 'int': return nul ? '*int' : 'int'
      case 'numeric': imports.add('"github.com/shopspring/decimal"'); return nul ? '*decimal.Decimal' : 'decimal.Decimal'
      case 'timestamptz': case 'date': imports.add('"time"'); return nul ? '*time.Time' : 'time.Time'
      case 'jsonb': imports.add('"gorm.io/datatypes"'); return 'datatypes.JSON'
      case 'boolean': return nul ? '*bool' : 'bool'
    }
  }
  const sqlType = (c: Col) => ({ uuid: 'uuid', varchar: `varchar(${c.len ?? 255})`, text: 'text', bigint: 'bigint', int: 'integer', numeric: `numeric(${c.p ?? 38},${c.s ?? 0})`, timestamptz: 'timestamptz', jsonb: 'jsonb', boolean: 'boolean', date: 'date' } as const)[c.base]
  const body: string[] = []
  for (const t of tables) {
    const tags = new Map<string, string[]>()
    const addTag = (col: string, tag: string) => tags.set(col, [...(tags.get(col) ?? []), tag])
    t.idx.forEach((i, n) => {
      if (i.where) return
      const nm = idxName(i.unique ? 'ux' : 'ix', t.name, i.cols)
      i.cols.forEach((c, k) => addTag(c, `${i.unique ? 'uniqueIndex' : 'index'}:${nm},priority:${k + 1}`))
      void n
    })
    const taken = new Set(t.cols.map((c) => goName(c.name)))
    body.push(`// ${M.get(t.name)} — ${oneLine(t.purpose) || t.name}`, `type ${M.get(t.name)} struct {`)
    const fields: { n: string; ty: string; tag: string }[] = []
    const rels: { n: string; ty: string; tag: string }[] = []
    for (const c of t.cols) {
      const parts = [`column:${c.name}`, `type:${sqlType(c)}`]
      if (c.pk) parts.push('primaryKey')
      if (c.notNull && !c.pk) parts.push('not null')
      if (c.unique) parts.push('uniqueIndex')
      if (c.pk && c.base === 'uuid' && t.pkCols.length === 1) parts.push('default:gen_random_uuid()')
      else if (c.def) parts.push(/^now\(\)$/i.test(c.def) ? 'default:now()' : `default:${c.def}`)
      parts.push(...(tags.get(c.name) ?? []))
      const fn = goName(c.name)
      fields.push({ n: fn, ty: goType(c), tag: `\`gorm:"${parts.join(';')}" json:"${c.name}"\`` })
      const r = refOk(tables, c)
      if (r) {
        let rn = goName(c.name.replace(/_id$/, '')); while (taken.has(rn)) rn += 'Rel'; taken.add(rn)
        rels.push({ n: rn, ty: '*' + M.get(r.ref.name), tag: `\`gorm:"foreignKey:${fn};references:${goName(r.rc.name)}" json:"-"\`` })
      }
    }
    const all = [...fields, ...rels]
    const wn = Math.max(...all.map((f) => f.n.length)), wt = Math.max(...all.map((f) => f.ty.length))
    body.push(...all.map((f) => `\t${f.n.padEnd(wn)} ${f.ty.padEnd(wt)} ${f.tag}`), '}', '', `func (${M.get(t.name)}) TableName() string { return "${t.name}" }`, '')
  }
  const imp = [...imports].sort()
  return [`// ${header('GORM')}`, 'package models', '', ...(imp.length ? ['import (', ...imp.map((i) => `\t${i}`), ')', ''] : []), ...body].join('\n')
}

/* ------------------------------ Django ------------------------------ */
export function genDjango(tables: Tbl[]): string {
  const M = modelNames(tables)
  const out = [`# ${header('Django')}`, '# Django 5.2+ (CompositePrimaryKey). Pecah per app (apps/<domain>/models.py) sesuai domain.', 'import uuid', 'from django.db import models', '', '']
  for (const t of tables) {
    out.push(`class ${M.get(t.name)}(models.Model):`, `    """${oneLine(t.purpose).replace(/"""/g, "'''") || t.name}"""`)
    for (const c of t.cols) {
      const null_ = c.notNull ? '' : ', null=True, blank=True'
      const uq = c.unique ? ', unique=True' : ''
      const r = refOk(tables, c)
      let field: string, fname = c.name
      if (r) {
        fname = c.name.replace(/_id$/, '') || c.name
        const dbc = fname + '_id' === c.name ? '' : `, db_column='${c.name}'`
        field = `models.ForeignKey('${M.get(r.ref.name)}', on_delete=models.PROTECT, related_name='+'${dbc}${null_}${uq})`
      } else if (c.pk && t.pkCols.length === 1) {
        field = c.base === 'uuid' ? 'models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)' : c.base === 'bigint' ? 'models.BigAutoField(primary_key=True)' : c.base === 'int' ? 'models.AutoField(primary_key=True)' : 'models.CharField(max_length=255, primary_key=True)'
      } else {
        const d = c.def
        const dv = d ? (/^(true|false)$/i.test(d) ? `, default=${d[0].toUpperCase()}${d.slice(1).toLowerCase()}` : /^-?\d+(\.\d+)?$/.test(d) ? `, default=${d}` : '') : ''
        switch (c.base) {
          case 'uuid': field = `models.UUIDField(${(null_ + uq).replace(/^, /, '')})`; break
          case 'varchar': field = `models.CharField(max_length=${c.len ?? 255}${null_}${uq})`; break
          case 'text': field = `models.TextField(${(null_ + uq).replace(/^, /, '')})`; break
          case 'bigint': field = `models.BigIntegerField(${(dv + null_ + uq).replace(/^, /, '')})`; break
          case 'int': field = `models.IntegerField(${(dv + null_ + uq).replace(/^, /, '')})`; break
          case 'numeric': field = `models.DecimalField(max_digits=${c.p ?? 38}, decimal_places=${c.s ?? 0}${dv}${null_}${uq})`; break
          case 'timestamptz': field = c.name === 'created_at' ? 'models.DateTimeField(auto_now_add=True)' : `models.DateTimeField(${(null_ + uq).replace(/^, /, '')})`; break
          case 'jsonb': field = `models.JSONField(${(null_).replace(/^, /, '')})`; break
          case 'boolean': field = `models.BooleanField(${(dv + null_).replace(/^, /, '')})`; break
          case 'date': field = `models.DateField(${(null_ + uq).replace(/^, /, '')})`; break
        }
      }
      out.push(`    ${fname} = ${field}`)
    }
    if (t.pkCols.length > 1) out.push(`    pk = models.CompositePrimaryKey(${t.pkCols.map((c) => `'${c}'`).join(', ')})`)
    out.push('', '    class Meta:', `        db_table = '${t.name}'`)
    const ix: string[] = []; const ct: string[] = []
    t.idx.forEach((i, n) => {
      if (i.where) { out.push(`        # dilewati (partial index): ${i.cols.join(', ')} WHERE ${i.where}`); return }
      const fields = i.cols.map((c) => { const col = t.cols.find((x) => x.name === c)!; const r = refOk(tables, col); return `'${r ? c.replace(/_id$/, '') || c : c}'` }).join(', ')
      const name = `${i.unique ? 'ux' : 'ix'}_${t.name.slice(0, 14)}_${n}`.slice(0, 30)
      if (i.unique) ct.push(`models.UniqueConstraint(fields=[${fields}], name='${name}')`)
      else ix.push(`models.Index(fields=[${fields}], name='${name}')`)
    })
    if (ix.length) out.push(`        indexes = [${ix.join(', ')}]`)
    if (ct.length) out.push(`        constraints = [${ct.join(', ')}]`)
    out.push('', '')
  }
  return out.join('\n')
}

/* ------------------------------ Laravel ------------------------------ */
export function genLaravel(tables: Tbl[]): string {
  const colDef = (c: Col, t: Tbl) => {
    const n = `'${c.name}'`
    let e: string
    switch (c.base) {
      case 'uuid': e = `$table->uuid(${n})`; break
      case 'varchar': e = `$table->string(${n}, ${c.len ?? 255})`; break
      case 'text': e = `$table->text(${n})`; break
      case 'bigint': e = `$table->bigInteger(${n})`; break
      case 'int': e = `$table->integer(${n})`; break
      case 'numeric': e = `$table->decimal(${n}, ${c.p ?? 38}, ${c.s ?? 0})`; break
      case 'timestamptz': e = `$table->timestampTz(${n})`; break
      case 'jsonb': e = `$table->jsonb(${n})`; break
      case 'boolean': e = `$table->boolean(${n})`; break
      case 'date': e = `$table->date(${n})`; break
    }
    if (c.pk && t.pkCols.length === 1) e += '->primary()'
    if (!c.notNull) e += '->nullable()'
    if (c.unique) e += '->unique()'
    if (c.def) e += /^now\(\)$/i.test(c.def) ? '->useCurrent()' : /^(true|false)$/i.test(c.def) ? `->default(${c.def.toLowerCase()})` : /^-?\d+(\.\d+)?$/.test(c.def) ? `->default(${c.def})` : `->default('${c.def.replace(/'/g, '')}')`
    return `            ${e};`
  }
  const up: string[] = []; const fk: string[] = []
  for (const t of tables) {
    up.push(`        // ${oneLine(t.purpose) || t.name}`, `        Schema::create('${t.name}', function (Blueprint $table) {`, ...t.cols.map((c) => colDef(c, t)))
    if (t.pkCols.length > 1) up.push(`            $table->primary([${t.pkCols.map((c) => `'${c}'`).join(', ')}]);`)
    for (const i of t.idx) {
      if (i.where) { up.push(`            // dilewati (partial index): ${i.cols.join(', ')} WHERE ${i.where}`); continue }
      up.push(`            $table->${i.unique ? 'unique' : 'index'}([${i.cols.map((c) => `'${c}'`).join(', ')}]);`)
    }
    up.push('        });', '')
    const f = t.cols.map((c) => ({ c, r: refOk(tables, c) })).filter((x) => x.r)
    if (f.length) fk.push(`        Schema::table('${t.name}', function (Blueprint $table) {`, ...f.map((x) => `            $table->foreign('${x.c.name}')->references('${x.r!.rc.name}')->on('${x.r!.ref.name}');`), '        });')
  }
  return [
    '<?php', `// ${header('Laravel migration')}`, '// Simpan sebagai database/migrations/<timestamp>_create_laneflow_tables.php', '',
    'use Illuminate\\Database\\Migrations\\Migration;', 'use Illuminate\\Database\\Schema\\Blueprint;', 'use Illuminate\\Support\\Facades\\Schema;', '',
    'return new class extends Migration', '{', '    public function up(): void', '    {', ...up, '        // Foreign key (setelah semua tabel dibuat)', ...fk, '    }', '',
    '    public function down(): void', '    {', ...[...tables].reverse().map((t) => `        Schema::dropIfExists('${t.name}');`), '    }', '};', '',
  ].join('\n')
}

export const genPrismaConfig = () => [
  '// Dihasilkan Laneflow. Prisma 7+: URL koneksi ada di sini, bukan di schema.prisma.',
  '// Cek dokumentasi Prisma versi yang kamu pakai bila API config berubah.',
  "import { defineConfig, env } from 'prisma/config'",
  '',
  'export default defineConfig({',
  "  schema: 'prisma/schema.prisma',",
  "  migrations: { path: 'prisma/migrations' },",
  "  datasource: { url: env('DATABASE_URL') },",
  '})',
  '',
].join('\n')
