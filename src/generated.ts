import { collectEndpoints, genOpenApi } from './apispec'
import { getStack, resolveOpts } from './catalog'
import { genDjango, genGorm, genLaravel, genPrisma, genPrismaConfig, genSql, genTypeorm, parseSchema } from './generate'
import type { Project } from './types'

export interface GenFile { path: string; content: string }

/** Kerangka kode turunan: SQL, schema ORM sesuai pilihan backend, dan OpenAPI. */
export function generatedFiles(p: Project): GenFile[] {
  const out: GenFile[] = []
  const tables = parseSchema(p)
  const note: string[] = []
  const b = p.stack.backend
  const opts = resolveOpts(getStack(b), p.stack.opts)
  const db = p.stack.database
  const dialect = db === 'mysql' ? 'mysql' : 'postgres'

  if (tables.length && db !== 'mongodb') {
    out.push({ path: 'generated/db/001_init.sql', content: genSql(tables, dialect) })
    note.push(`- \`db/001_init.sql\` — migrasi awal (${dialect === 'mysql' ? 'MySQL' : 'PostgreSQL'}), ${tables.length} tabel.`)
    if ((b === 'nestjs' || b === 'express') && opts['backend.orm'] === 'typeorm') {
      out.push({ path: 'generated/orm/entities.ts', content: genTypeorm(tables, dialect) })
      note.push('- `orm/entities.ts` — entity TypeORM.')
    } else if (b === 'nestjs' || b === 'express') {
      out.push({ path: 'generated/orm/prisma/schema.prisma', content: genPrisma(tables, dialect) }, { path: 'generated/orm/prisma.config.ts', content: genPrismaConfig() })
      note.push('- `orm/prisma/schema.prisma` dan `orm/prisma.config.ts` — Prisma 7+ (URL koneksi ada di prisma.config.ts, bukan di schema).')
    } else if (b === 'go') {
      out.push({ path: 'generated/orm/models.go', content: genGorm(tables) })
      note.push('- `orm/models.go` — model GORM (butuh `github.com/google/uuid`, `github.com/shopspring/decimal`, `gorm.io/datatypes`).')
    } else if (b === 'django') {
      out.push({ path: 'generated/orm/models.py', content: genDjango(tables) })
      note.push('- `orm/models.py` — model Django 5.2+ (pecah per app sesuai domain).')
    } else if (b === 'laravel') {
      out.push({ path: 'generated/orm/create_laneflow_tables.php', content: genLaravel(tables) })
      note.push('- `orm/create_laneflow_tables.php` — migrasi Laravel.')
    }
  } else if (db === 'mongodb' && tables.length) {
    note.push('- Skema relasional tidak dihasilkan karena database yang dipilih MongoDB; rancang koleksi dari tabel di `ai/07-database.md`.')
  }

  const eps = collectEndpoints(p)
  if (eps.length) {
    out.push({ path: 'generated/openapi.yaml', content: genOpenApi(p) })
    note.push(`- \`openapi.yaml\` — OpenAPI 3.1, ${eps.length} endpoint dari "Referensi teknis" tiap step.`)
  }

  if (out.length) {
    out.unshift({
      path: 'generated/README.md',
      content: [
        '# Kode turunan', '',
        'Dihasilkan otomatis dari tab Arsitektur dan Referensi teknis. Ini **kerangka awal**, bukan hasil akhir: tinjau tipe data, default, constraint, dan validasi sebelum dipakai, lalu salin ke project.', '',
        ...note, '',
        'Tipe, default, dan constraint diturunkan dari teks kolom; hal yang tidak bisa diturunkan diberi komentar atau dilewati. Bila skema masih berubah, ubah di Laneflow lalu ekspor ulang, jangan mengedit file ini langsung.', '',
      ].join('\n'),
    })
  }
  return out
}
