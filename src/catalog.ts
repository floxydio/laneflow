export type Category = 'web' | 'mobile' | 'backend' | 'database' | 'infra'
export interface StackOption {
  id: string
  label: string
  category: Category
  desc: string
  scaffold: string[]
  folders: string
  notes: string[]
}
export interface Extra { id: string; label: string; desc: string }

export const CATEGORY_LABEL: Record<Category, string> = {
  web: 'Frontend Web', mobile: 'Mobile', backend: 'Backend', database: 'Database', infra: 'Infrastruktur',
}

export const STACKS: StackOption[] = [
  // ---------- WEB ----------
  { id: 'nextjs', label: 'Next.js (App Router)', category: 'web', desc: 'React full-stack, SSR/RSC, cocok untuk dashboard & landing.',
    scaffold: ['npx create-next-app@latest web --ts --eslint --app --src-dir --import-alias "@/*"', 'cd web && npm i @tanstack/react-query zod react-hook-form @hookform/resolvers', 'npx shadcn@latest init'],
    folders: `web/
├─ src/
│  ├─ app/                  # routes (App Router)
│  │  ├─ (auth)/login/page.tsx
│  │  ├─ (dashboard)/layout.tsx
│  │  └─ api/               # route handlers (BFF) bila perlu
│  ├─ features/             # per domain/flow: <feature>/{components,hooks,api,schemas,types}
│  ├─ components/ui/        # shadcn primitives
│  ├─ components/shared/
│  ├─ lib/                  # api client, auth, utils, env.ts (zod)
│  ├─ hooks/
│  └─ styles/
├─ public/
├─ tests/                   # unit + e2e (playwright)
└─ .env.example`,
    notes: ['Mapping 1 flow = 1 folder di features/.', 'Validasi env dengan zod di lib/env.ts.', 'Role-based guard di middleware.ts.'] },
  { id: 'react-vite', label: 'React + Vite (SPA)', category: 'web', desc: 'SPA ringan, cocok untuk admin panel di belakang login.',
    scaffold: ['npm create vite@latest web -- --template react-ts', 'cd web && npm i react-router @tanstack/react-query zustand zod'],
    folders: `web/
├─ src/
│  ├─ app/                  # router, providers, layout
│  ├─ features/<feature>/{components,hooks,api,schemas,types}
│  ├─ components/{ui,shared}/
│  ├─ lib/                  # http client, auth, env
│  ├─ routes/
│  └─ main.tsx
├─ tests/
└─ .env.example`,
    notes: ['Gunakan route guard per role/actor.'] },
  { id: 'nuxt', label: 'Nuxt', category: 'web', desc: 'Vue full-stack.',
    scaffold: ['npm create nuxt@latest web'],
    folders: `web/
├─ app/{pages,components,composables,layouts,middleware,stores}
├─ server/{api,utils}
├─ shared/
└─ public/`, notes: [] },
  { id: 'sveltekit', label: 'SvelteKit', category: 'web', desc: 'Ringan & cepat.',
    scaffold: ['npx sv create web'],
    folders: `web/
├─ src/
│  ├─ routes/
│  ├─ lib/{components,server,stores,utils}
│  └─ hooks.server.ts
└─ static/`, notes: [] },
  { id: 'angular', label: 'Angular', category: 'web', desc: 'Enterprise, opinionated.',
    scaffold: ['npx @angular/cli@latest new web --style=scss --routing'],
    folders: `web/src/app/
├─ core/        # guards, interceptors, auth
├─ shared/      # ui, pipes, directives
└─ features/<feature>/{pages,components,services,state}`, notes: [] },

  // ---------- MOBILE ----------
  { id: 'flutter', label: 'Flutter', category: 'mobile', desc: 'Satu codebase iOS/Android, performa native.',
    scaffold: ['flutter upgrade', 'flutter create --org com.example --platforms=android,ios app', 'cd app && flutter pub add flutter_riverpod go_router dio freezed_annotation json_annotation flutter_secure_storage', 'flutter pub add --dev build_runner freezed json_serializable riverpod_generator very_good_analysis'],
    folders: `app/
├─ lib/
│  ├─ main.dart
│  ├─ app/                  # app.dart, router.dart, theme/
│  ├─ core/                 # network (dio), error, storage, utils, constants
│  ├─ features/<feature>/
│  │  ├─ data/              # datasource, models (freezed), repository_impl
│  │  ├─ domain/            # entities, repository (abstract), usecases
│  │  └─ presentation/      # pages, widgets, providers (riverpod)
│  └─ shared/widgets/
├─ test/
├─ integration_test/
└─ pubspec.yaml`,
    notes: ['Feature-first + clean architecture, 1 flow = 1 feature.', 'Token disimpan di flutter_secure_storage.'] },
  { id: 'expo', label: 'React Native (Expo)', category: 'mobile', desc: 'React untuk mobile, OTA update.',
    scaffold: ['npx create-expo-app@latest app', 'cd app && npx expo install expo-secure-store expo-router && npm i @tanstack/react-query zustand zod'],
    folders: `app/
├─ app/                     # expo-router (file-based)
├─ src/
│  ├─ features/<feature>/{components,hooks,api,types}
│  ├─ components/
│  ├─ lib/
│  └─ store/
└─ assets/`, notes: [] },

  // ---------- BACKEND ----------
  { id: 'nestjs', label: 'NestJS (TypeScript)', category: 'backend', desc: 'Modular, DI, cocok untuk REST/GraphQL enterprise.',
    scaffold: ['npm i -g @nestjs/cli@latest', 'nest new api --package-manager npm --strict', 'cd api && npm i @nestjs/config @nestjs/swagger @nestjs/jwt @nestjs/passport passport passport-jwt class-validator class-transformer @prisma/client', 'npm i -D prisma && npx prisma init'],
    folders: `api/
├─ src/
│  ├─ main.ts
│  ├─ app.module.ts
│  ├─ common/               # guards (roles), interceptors, filters, decorators, pipes
│  ├─ config/               # env validation
│  ├─ database/             # prisma service / migrations
│  └─ modules/<domain>/
│     ├─ <domain>.module.ts
│     ├─ <domain>.controller.ts
│     ├─ <domain>.service.ts
│     ├─ dto/
│     ├─ entities/
│     └─ <domain>.repository.ts
├─ prisma/{schema.prisma,migrations}
├─ test/                    # e2e
└─ .env.example`,
    notes: ['1 aktor = 1 role di RolesGuard.', '1 flow = 1 module atau use-case di modul domain.'] },
  { id: 'go', label: 'Go (chi + clean architecture)', category: 'backend', desc: 'Performa tinggi, binary tunggal, mudah di-deploy.',
    scaffold: ['mkdir api && cd api && go mod init github.com/<org>/api', 'go get github.com/go-chi/chi/v5@latest github.com/jackc/pgx/v5@latest github.com/golang-jwt/jwt/v5@latest github.com/go-playground/validator/v10@latest', 'go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest', 'go install github.com/golang-migrate/migrate/v4/cmd/migrate@latest'],
    folders: `api/
├─ cmd/api/main.go
├─ internal/
│  ├─ config/
│  ├─ platform/{db,logger,httpx,auth}/
│  └─ <domain>/
│     ├─ handler.go         # transport (HTTP)
│     ├─ service.go         # business logic / usecase
│     ├─ repository.go      # interface + impl (sqlc)
│     ├─ model.go
│     └─ dto.go
├─ db/{migrations,queries}/
├─ api/openapi.yaml
├─ sqlc.yaml
├─ Makefile
└─ Dockerfile`,
    notes: ['Dependency mengarah ke dalam: handler → service → repository.', 'Gunakan context.Context di semua layer.'] },
  { id: 'laravel', label: 'Laravel (PHP)', category: 'backend', desc: 'Produktif, ekosistem lengkap.',
    scaffold: ['composer create-project laravel/laravel api', 'cd api && composer require laravel/sanctum spatie/laravel-permission'],
    folders: `api/app/
├─ Http/{Controllers,Requests,Resources,Middleware}
├─ Actions/<Domain>/          # use-case class per flow step
├─ Models/
├─ Policies/
└─ Services/`, notes: [] },
  { id: 'fastapi', label: 'FastAPI (Python)', category: 'backend', desc: 'Async, auto OpenAPI, cocok untuk AI/data.',
    scaffold: ['uv init api && cd api', 'uv add "fastapi[standard]" "sqlalchemy[asyncio]" asyncpg alembic pydantic-settings pyjwt'],
    folders: `api/
├─ app/
│  ├─ main.py
│  ├─ core/{config,security,deps}.py
│  ├─ db/{session.py,base.py}
│  └─ modules/<domain>/{router,schemas,service,repository,models}.py
├─ alembic/
└─ tests/`, notes: [] },
  { id: 'hono', label: 'Hono (Bun/Node)', category: 'backend', desc: 'Sangat ringan, edge-ready.',
    scaffold: ['npm create hono@latest api', 'cd api && npm i zod drizzle-orm postgres @hono/zod-validator'],
    folders: `api/src/
├─ index.ts
├─ routes/<domain>.ts
├─ services/
├─ db/{schema.ts,client.ts}
└─ middleware/`, notes: [] },
  { id: 'springboot', label: 'Spring Boot (Kotlin/Java)', category: 'backend', desc: 'Enterprise JVM.',
    scaffold: ['Generate di https://start.spring.io (Boot latest, Kotlin, Gradle, Web, Security, JPA, Flyway, PostgreSQL)'],
    folders: `api/src/main/kotlin/com/example/
├─ config/
├─ common/
└─ <domain>/{web,application,domain,infra}`, notes: [] },

  // ---------- DATABASE ----------
  { id: 'postgres', label: 'PostgreSQL', category: 'database', desc: 'Default terbaik untuk data relasional.', scaffold: ['docker run -d --name pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:latest'], folders: 'db/{migrations,seeds}/', notes: ['Gunakan UUIDv7/identity, created_at/updated_at, soft delete bila perlu.', 'Index di FK & kolom filter.'] },
  { id: 'mysql', label: 'MySQL', category: 'database', desc: 'Relasional populer.', scaffold: ['docker run -d --name mysql -e MYSQL_ROOT_PASSWORD=root -p 3306:3306 mysql:latest'], folders: 'db/{migrations,seeds}/', notes: [] },
  { id: 'mongodb', label: 'MongoDB', category: 'database', desc: 'Dokumen fleksibel.', scaffold: ['docker run -d --name mongo -p 27017:27017 mongo:latest'], folders: 'db/{migrations,seeds}/', notes: [] },
  { id: 'sqlite', label: 'SQLite', category: 'database', desc: 'Embedded, untuk MVP/lokal.', scaffold: [], folders: 'db/', notes: [] },

  // ---------- INFRA ----------
  { id: 'docker', label: 'Docker Compose', category: 'infra', desc: 'Dev & single-host deployment.', scaffold: ['docker compose up -d'],
    folders: `infra/
├─ docker/{api.Dockerfile,web.Dockerfile}
├─ compose.yaml
├─ compose.prod.yaml
└─ .env.example`, notes: ['Multi-stage build, non-root user, healthcheck.'] },
  { id: 'terraform-aws', label: 'Terraform + AWS', category: 'infra', desc: 'IaC di AWS (ECS Fargate/RDS/S3/CloudFront).', scaffold: ['terraform init'],
    folders: `infra/terraform/
├─ modules/{network,ecs-service,rds,s3,cloudfront,iam}/
├─ envs/{dev,staging,prod}/{main.tf,variables.tf,backend.tf}
└─ README.md`, notes: ['Remote state (S3 + lock), least-privilege IAM, secret di SSM/Secrets Manager.'] },
  { id: 'k8s', label: 'Kubernetes + Helm', category: 'infra', desc: 'Orkestrasi skala besar.', scaffold: ['helm create chart'],
    folders: `infra/k8s/
├─ charts/<service>/{templates,values.yaml}
└─ overlays/{dev,staging,prod}/`, notes: [] },
  { id: 'vps', label: 'VPS + Nginx/Caddy', category: 'infra', desc: 'Sederhana & murah untuk klien kecil.', scaffold: [],
    folders: `infra/
├─ caddy/Caddyfile
├─ scripts/{deploy.sh,backup.sh}
└─ systemd/`, notes: [] },
]

export const EXTRAS: Extra[] = [
  { id: 'auth-jwt', label: 'Auth JWT + Refresh + RBAC', desc: 'Login, refresh token rotation, role guard per aktor' },
  { id: 'redis', label: 'Redis (cache/queue/rate-limit)', desc: 'Cache, session, rate limit, job queue' },
  { id: 'queue', label: 'Message broker (RabbitMQ/Kafka/SQS)', desc: 'Proses async antar sistem' },
  { id: 's3', label: 'Object storage (S3/MinIO)', desc: 'Upload file via presigned URL' },
  { id: 'openapi', label: 'OpenAPI / Swagger contract', desc: 'Kontrak API sebagai source of truth' },
  { id: 'cicd', label: 'CI/CD (GitHub Actions)', desc: 'Lint, test, build, deploy otomatis' },
  { id: 'observability', label: 'Observability (OpenTelemetry + Grafana + Sentry)', desc: 'Log, metric, trace, error tracking' },
  { id: 'e2e', label: 'E2E testing (Playwright/Maestro)', desc: 'Test per flow utama' },
  { id: 'audit', label: 'Audit log', desc: 'Catat siapa melakukan apa & kapan' },
  { id: 'notif', label: 'Notifikasi (email/push/WA)', desc: 'Notifikasi event flow' },
  { id: 'search', label: 'Search engine (OpenSearch / Meilisearch)', desc: 'Pencarian produk / konten dengan relevansi dan filter' },
  { id: 'kafka', label: 'Apache Kafka (event streaming)', desc: 'Event antar service, replay, consumer group, DLQ' },
  { id: 'webhook', label: 'Webhook inbox (verify, simpan mentah, ack cepat, proses async)', desc: 'Untuk callback payment gateway dan pihak ketiga' },
  { id: 'ledger', label: 'Ledger double-entry', desc: 'Pencatatan saldo immutable untuk pembayaran / kripto' },
  { id: 'outbox', label: 'Transactional outbox + idempotent consumer', desc: 'Konsistensi event antar microservice' },
]

export const optionsFor = (c: Category) => STACKS.filter((s) => s.category === c)
export const getStack = (id: string) => STACKS.find((s) => s.id === id)
