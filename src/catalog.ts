export type Category = 'web' | 'mobile' | 'backend' | 'database' | 'infra'
export type Opts = Record<string, string>

export interface ChoiceOption { id: string; label: string; desc?: string }
/** Pilihan turunan dari sebuah stack, mis. state management, router, ORM, atau CSS. */
export interface Choice { key: string; label: string; options: ChoiceOption[]; default: string }

export interface StackOption {
  id: string
  label: string
  category: Category
  desc: string
  choices: Choice[]
  scaffold: (o: Opts) => string[]
  folders: (o: Opts) => string
  notes: (o: Opts) => string[]
}
export interface Extra { id: string; label: string; desc: string }

export const CATEGORY_LABEL: Record<Category, string> = {
  web: 'Frontend Web', mobile: 'Mobile', backend: 'Backend', database: 'Database', infra: 'Infrastruktur',
}

const co = (id: string, label: string, desc?: string): ChoiceOption => ({ id, label, desc })
const ch = (key: string, label: string, options: ChoiceOption[], def?: string): Choice => ({ key, label, options, default: def ?? options[0].id })
const label = (c: Choice, o: Opts) => c.options.find((x) => x.id === o[c.key])?.label ?? ''
const lines = (...l: (string | false | undefined | null)[]) => l.filter((x): x is string => typeof x === 'string').join('\n')
const list = (...l: (string | false | undefined | null)[]) => l.filter((x): x is string => typeof x === 'string')

// ---------- pilihan yang dipakai bersama ----------
const ORM_NODE = ch('backend.orm', 'ORM', [co('prisma', 'Prisma', 'Schema-first, type-safe, migrasi bawaan'), co('typeorm', 'TypeORM', 'Decorator-based, cocok dengan gaya NestJS')], 'prisma')
const CSS_NEXT = ch('web.css', 'CSS / UI library', [co('tailwind', 'Tailwind CSS'), co('mui', 'Material UI (MUI)'), co('shadcn', 'shadcn/ui', 'Komponen di atas Tailwind + Radix, kode disalin ke project'), co('antd', 'Ant Design'), co('bootstrap', 'Bootstrap')], 'tailwind')
const CSS_NUXT = ch('web.css', 'CSS / UI library', [co('vuetify', 'Vuetify', 'Material Design untuk Vue / Nuxt'), co('tailwind', 'Tailwind CSS'), co('shadcn', 'shadcn-vue'), co('antd', 'Ant Design Vue'), co('bootstrap', 'Bootstrap (bootstrap-vue-next)')], 'vuetify')
const CSS_NG = ch('web.css', 'CSS / UI library', [co('tailwind', 'Tailwind CSS'), co('mui', 'Angular Material', 'Material Design resmi untuk Angular'), co('antd', 'Ant Design (ng-zorro-antd)'), co('bootstrap', 'Bootstrap')], 'tailwind')

export const STACKS: StackOption[] = [
  // ===================== FRONTEND WEB =====================
  {
    id: 'nextjs', label: 'Next.js (App Router)', category: 'web', desc: 'React full-stack dengan Server Components, cocok untuk dashboard, landing, dan aplikasi produksi.',
    choices: [
      ch('web.state', 'State management (client)', [co('zustand', 'Zustand', 'Ringan, minim boilerplate'), co('redux', 'Redux Toolkit', 'Terstruktur, cocok untuk tim besar & state kompleks')], 'zustand'),
      ch('web.query', 'React Query (TanStack Query)', [co('yes', 'Ya', 'Server state: cache, retry, invalidasi'), co('no', 'Tidak')], 'yes'),
      CSS_NEXT,
    ],
    scaffold: (o) => list(
      `npx create-next-app@latest web --ts --eslint --app --src-dir --import-alias "@/*" ${o['web.css'] === 'tailwind' || o['web.css'] === 'shadcn' ? '--tailwind' : '--no-tailwind'}`,
      'cd web',
      o['web.state'] === 'redux' ? 'npm i @reduxjs/toolkit react-redux' : 'npm i zustand',
      o['web.query'] === 'yes' && 'npm i @tanstack/react-query && npm i -D @tanstack/react-query-devtools',
      o['web.css'] === 'shadcn' && 'npx shadcn@latest init',
      o['web.css'] === 'mui' && 'npm i @mui/material @mui/material-nextjs @emotion/react @emotion/styled @emotion/cache',
      o['web.css'] === 'antd' && 'npm i antd @ant-design/nextjs-registry',
      o['web.css'] === 'bootstrap' && 'npm i bootstrap',
      'npm i zod react-hook-form @hookform/resolvers',
    ),
    folders: (o) => lines(
      'web/',
      '├─ src/',
      '│  ├─ app/                  # routes (App Router), Server Components secara default',
      '│  │  ├─ (auth)/login/page.tsx',
      '│  │  ├─ (dashboard)/layout.tsx',
      '│  │  └─ api/               # route handlers (BFF) bila perlu',
      '│  ├─ features/             # 1 flow = 1 folder: <feature>/{components,hooks,api,schemas,types}',
      o['web.css'] === 'shadcn' && '│  ├─ components/ui/        # shadcn primitives',
      '│  ├─ components/shared/',
      '│  ├─ providers/            # ' + [o['web.query'] === 'yes' && 'QueryProvider', o['web.state'] === 'redux' && 'StoreProvider', o['web.css'] === 'mui' && 'ThemeRegistry', o['web.css'] === 'antd' && 'AntdRegistry'].filter(Boolean).join(', ') || 'providers global',
      o['web.state'] === 'redux' ? '│  ├─ store/                # configureStore, slices/<feature>Slice.ts, hooks.ts (typed useAppDispatch/Selector)' : '│  ├─ store/                # <feature>.store.ts (Zustand)',
      '│  ├─ lib/                  # api client, auth, utils, env.ts (zod)' + (o['web.query'] === 'yes' ? ', query-client.ts' : ''),
      '│  ├─ hooks/',
      '│  └─ styles/',
      '├─ public/',
      '├─ tests/                   # unit + e2e (playwright)',
      '└─ .env.example',
    ),
    notes: (o) => list(
      'Mapping 1 flow = 1 folder di features/.',
      'Server Components secara default; pakai "use client" hanya di komponen interaktif.',
      o['web.query'] === 'yes' ? 'Pemisahan: server state (data API) di React Query, client/UI state (modal, filter, wizard) di ' + (o['web.state'] === 'redux' ? 'Redux Toolkit' : 'Zustand') + '.' : 'Tanpa React Query: ambil data di Server Components / route handlers, simpan state UI di ' + (o['web.state'] === 'redux' ? 'Redux Toolkit' : 'Zustand') + '.',
      o['web.state'] === 'redux' && 'Redux di App Router: buat store per request (makeStore) dan bungkus di Client Component provider; hindari store singleton di server.',
      o['web.state'] === 'zustand' && 'Zustand: store hanya dipakai di Client Component; jangan simpan data sensitif per user di store global server.',
      o['web.css'] === 'shadcn' && 'shadcn/ui membutuhkan Tailwind; komponen disalin ke components/ui sehingga bisa diubah bebas.',
      o['web.css'] === 'mui' && 'MUI di App Router: gunakan @mui/material-nextjs (AppRouterCacheProvider) agar tidak flicker di SSR.',
      o['web.css'] === 'antd' && 'Ant Design di App Router: gunakan @ant-design/nextjs-registry untuk SSR style.',
      'Validasi env dengan zod di lib/env.ts. Role-based guard di middleware.ts.',
    ),
  },
  {
    id: 'nuxt', label: 'Nuxt.js (Pinia)', category: 'web', desc: 'Vue full-stack dengan Pinia sebagai state management resmi.',
    choices: [CSS_NUXT],
    scaffold: (o) => list(
      'npm create nuxt@latest web',
      'cd web',
      'npx nuxt module add pinia',
      o['web.css'] === 'vuetify' && 'npx nuxt module add vuetify-nuxt-module',
      o['web.css'] === 'tailwind' && 'npm i tailwindcss @tailwindcss/vite   # daftarkan plugin di nuxt.config (vite.plugins)',
      o['web.css'] === 'shadcn' && 'npx shadcn-vue@latest init',
      o['web.css'] === 'antd' && 'npm i ant-design-vue',
      o['web.css'] === 'bootstrap' && 'npm i bootstrap bootstrap-vue-next',
      'npm i zod',
    ),
    folders: () => lines(
      'web/',
      '├─ app/',
      '│  ├─ pages/                # file-based routing',
      '│  ├─ components/',
      '│  ├─ composables/          # useXxx (data fetching dengan useFetch / useAsyncData)',
      '│  ├─ stores/               # Pinia: <feature>.ts (defineStore)',
      '│  ├─ layouts/',
      '│  ├─ middleware/           # route guard per role',
      '│  └─ plugins/',
      '├─ server/{api,utils}/      # Nitro server routes (BFF)',
      '├─ shared/',
      '└─ public/',
    ),
    notes: (o) => list(
      'State: Pinia (setup stores). Data server: useFetch / useAsyncData bawaan Nuxt.',
      o['web.css'] === 'vuetify' && 'Vuetify hanya untuk Vue / Nuxt. Pakai vuetify-nuxt-module agar tree-shaking & SSR terurus.',
      'Mapping 1 flow = 1 store + 1 composable.',
    ),
  },
  {
    id: 'angular', label: 'Angular', category: 'web', desc: 'Framework opinionated untuk aplikasi enterprise (standalone components + signals).',
    choices: [CSS_NG],
    scaffold: (o) => list(
      'npx @angular/cli@latest new web --style=scss --routing',
      'cd web',
      o['web.css'] === 'tailwind' && 'npm i tailwindcss @tailwindcss/postcss postcss',
      o['web.css'] === 'mui' && 'ng add @angular/material',
      o['web.css'] === 'antd' && 'ng add ng-zorro-antd',
      o['web.css'] === 'bootstrap' && 'npm i bootstrap',
    ),
    folders: () => lines(
      'web/src/app/',
      '├─ core/        # guards, interceptors, auth, config',
      '├─ shared/      # ui, pipes, directives',
      '└─ features/<feature>/{pages,components,services,state}',
    ),
    notes: () => ['Standalone components + signals. State sederhana di service + signals; NgRx hanya bila state sangat kompleks.', 'Mapping 1 flow = 1 feature (lazy-loaded route).'],
  },

  // ===================== MOBILE =====================
  {
    id: 'flutter', label: 'Flutter', category: 'mobile', desc: 'Satu codebase iOS/Android. Pilih arsitektur: MVVM atau Repository Pattern.',
    choices: [
      ch('mobile.arch', 'Arsitektur', [co('mvvm', 'MVVM', 'View ↔ ViewModel ↔ Repository ↔ Service'), co('repository', 'Repository Pattern', 'Presentation ↔ Repository (abstrak) ↔ Data source, feature-first')], 'mvvm'),
      ch('mobile.state', 'State management', [co('riverpod', 'Riverpod'), co('bloc', 'Bloc / Cubit'), co('provider', 'Provider')], 'riverpod'),
      ch('mobile.router', 'Router', [co('go_router', 'go_router'), co('auto_route', 'auto_route', 'Type-safe, code generation')], 'go_router'),
    ],
    scaffold: (o) => list(
      'flutter upgrade',
      'flutter create --org com.example --platforms=android,ios app',
      'cd app',
      'flutter pub add dio freezed_annotation json_annotation flutter_secure_storage',
      o['mobile.state'] === 'bloc' && 'flutter pub add flutter_bloc equatable',
      o['mobile.state'] === 'provider' && 'flutter pub add provider',
      o['mobile.state'] === 'riverpod' && 'flutter pub add flutter_riverpod riverpod_annotation',
      o['mobile.router'] === 'go_router' ? 'flutter pub add go_router' : 'flutter pub add auto_route',
      'flutter pub add --dev build_runner freezed json_serializable very_good_analysis' + (o['mobile.state'] === 'riverpod' ? ' riverpod_generator custom_lint riverpod_lint' : '') + (o['mobile.router'] === 'auto_route' ? ' auto_route_generator' : ''),
      'dart run build_runner build --delete-conflicting-outputs',
    ),
    folders: (o) => {
      const router = o['mobile.router'] === 'auto_route' ? 'router/app_router.dart            # @AutoRouterConfig (+ app_router.gr.dart hasil generate)' : 'router.dart                       # GoRouter + redirect (auth guard)'
      const st = o['mobile.state']
      if (o['mobile.arch'] === 'repository') {
        const ctl = st === 'bloc' ? 'bloc/<feature>_cubit.dart + <feature>_state.dart   # Cubit / Bloc' : st === 'provider' ? 'providers/<feature>_provider.dart      # ChangeNotifier' : 'providers/<feature>_notifier.dart      # Notifier / AsyncNotifier'
        return lines(
          'app/lib/',
          '├─ main.dart',
          '├─ app/',
          '│  ├─ app.dart',
          '│  ├─ ' + router,
          '│  └─ theme/',
          '├─ core/                      # network (dio), error / Result, storage, utils, constants',
          '├─ shared/widgets/',
          '└─ features/<feature>/        # 1 flow = 1 feature',
          '   ├─ data/',
          '   │  ├─ datasources/         # <feature>_remote_data_source.dart, <feature>_local_data_source.dart',
          '   │  ├─ models/              # DTO (freezed + json_serializable), fromJson/toJson',
          '   │  └─ repositories/        # <feature>_repository_impl.dart',
          '   ├─ domain/',
          '   │  ├─ entities/            # model murni tanpa dependensi framework',
          '   │  ├─ repositories/        # <feature>_repository.dart (abstract)',
          '   │  └─ usecases/            # opsional, untuk logika bisnis kompleks',
          '   └─ presentation/',
          '      ├─ ' + ctl,
          '      ├─ pages/               # <feature>_page.dart',
          '      └─ widgets/',
          'app/test/  integration_test/  pubspec.yaml',
        )
      }
      const vm = st === 'bloc' ? '<feature>_cubit.dart + <feature>_state.dart   # Cubit/Bloc = ViewModel' : st === 'provider' ? '<feature>_view_model.dart            # ChangeNotifier = ViewModel' : '<feature>_view_model.dart            # Notifier / AsyncNotifier = ViewModel'
      return lines(
        'app/lib/',
        '├─ main.dart',
        '├─ app/',
        '│  ├─ app.dart',
        '│  ├─ ' + router,
        '│  └─ theme/',
        '├─ core/                      # network (dio), error, storage, utils, constants',
        '├─ data/                      # DATA LAYER',
        '│  ├─ services/               # API client / local DB (satu sumber akses eksternal)',
        '│  ├─ repositories/           # menggabungkan service, mengembalikan domain model',
        '│  └─ models/                 # DTO (freezed + json_serializable)',
        '├─ domain/                    # entity / use case (opsional, untuk logika bisnis kompleks)',
        '└─ ui/                        # UI LAYER',
        '   ├─ core/                   # widget bersama, tema komponen',
        '   └─ <feature>/              # 1 flow = 1 feature',
        '      ├─ view_models/',
        '      │  └─ ' + vm,
        '      └─ views/',
        '         ├─ <feature>_screen.dart',
        '         └─ widgets/',
        'app/test/  integration_test/  pubspec.yaml',
      )
    },
    notes: (o) => list(
      o['mobile.arch'] === 'repository'
        ? 'Repository Pattern: layar / state (presentation) hanya mengenal interface repository di domain; implementasinya di data layer memutuskan sumber data (remote, local cache) dan memetakan DTO menjadi entity.'
        : 'MVVM: View (widget) hanya menampilkan state & memanggil aksi ViewModel; ViewModel memegang state UI; Repository satu-satunya pintu data; Service membungkus API / DB.',
      o['mobile.arch'] === 'repository'
        ? 'Dependensi searah ke dalam: presentation → domain (interface) ← data (implementasi). Daftarkan binding interface → implementasi lewat DI (provider / get_it).'
        : 'Dependensi searah: View → ViewModel → Repository → Service. View tidak boleh memanggil Repository / Service langsung.',
      o['mobile.arch'] === 'repository' && 'Kembalikan hasil repository sebagai Result / Either (sukses atau Failure) agar error ditangani eksplisit di presentation; jangan lempar exception mentah dari data source.',
      o['mobile.arch'] === 'repository' && 'Use case hanya ditambahkan bila ada logika bisnis lintas repository; untuk CRUD sederhana, panggil repository langsung dari state holder.',
      o['mobile.state'] === 'riverpod' && (o['mobile.arch'] === 'repository' ? 'Riverpod: repository & data source disediakan lewat provider; state holder berupa Notifier / AsyncNotifier (riverpod_generator).' : 'Riverpod: ViewModel sebagai Notifier / AsyncNotifier (code generation lewat riverpod_generator); repository & service di-inject lewat provider.'),
      o['mobile.state'] === 'bloc' && 'Bloc: gunakan Cubit untuk kasus sederhana, Bloc (event-driven) bila alur kompleks; state immutable (freezed / equatable).',
      o['mobile.state'] === 'provider' && 'Provider: state holder sebagai ChangeNotifier; panggil notifyListeners() hanya setelah state berubah; scope Provider sedekat mungkin dengan layar.',
      o['mobile.router'] === 'go_router' ? 'go_router: deklaratif, redirect untuk auth guard, ShellRoute untuk bottom navigation.' : 'auto_route: route type-safe via code generation; jalankan build_runner setelah mengubah route; AutoRouteGuard untuk auth.',
      'Token disimpan di flutter_secure_storage.',
    ),
  },
  {
    id: 'expo', label: 'React Native (Expo)', category: 'mobile', desc: 'React untuk mobile dengan Expo Router dan OTA update.', choices: [],
    scaffold: () => ['npx create-expo-app@latest app', 'cd app', 'npx expo install expo-router expo-secure-store expo-constants', 'npm i zustand @tanstack/react-query zod'],
    folders: () => lines('app/', '├─ app/                     # Expo Router (file-based)', '├─ src/', '│  ├─ features/<feature>/{components,hooks,api,types}', '│  ├─ components/', '│  ├─ lib/                  # api client, auth, env', '│  └─ store/                # Zustand', '└─ assets/'),
    notes: () => ['Expo Router untuk navigasi; build & rilis lewat EAS.', 'Server state: TanStack Query; UI state: Zustand; token di expo-secure-store.'],
  },
  {
    id: 'compose', label: 'Jetpack Compose (Kotlin)', category: 'mobile', desc: 'Android native dengan Compose, arsitektur MVVM + unidirectional data flow.', choices: [],
    scaffold: () => [
      'Android Studio > New Project > Empty Activity (Jetpack Compose, Material 3, Kotlin)',
      '# Dependensi lewat version catalog (gradle/libs.versions.toml), gunakan versi stabil terbaru:',
      '#   Hilt (DI), Navigation Compose, Retrofit + OkHttp (atau Ktor), Kotlinx Serialization,',
      '#   Room (database lokal), Coroutines + Flow, DataStore, Coil (gambar)',
    ],
    folders: () => lines(
      'app/src/main/java/com/example/app/',
      '├─ App.kt                     # @HiltAndroidApp',
      '├─ MainActivity.kt',
      '├─ core/                      # di, network, util',
      '├─ data/                      # remote (Retrofit), local (Room), repository impl',
      '├─ domain/                    # model, repository interface, use case',
      '└─ ui/',
      '   ├─ theme/  navigation/',
      '   └─ <feature>/              # 1 flow = 1 feature',
      '      ├─ <Feature>Screen.kt     # Composable (stateless)',
      '      ├─ <Feature>ViewModel.kt  # @HiltViewModel, StateFlow<UiState>',
      '      └─ <Feature>UiState.kt',
    ),
    notes: () => ['MVVM + UDF: ViewModel mengekspos StateFlow<UiState>, Composable mengirim event ke ViewModel.', 'State hoisting: Composable stateless, state di ViewModel.', 'Navigasi: Navigation Compose (type-safe routes).'],
  },

  // ===================== BACKEND =====================
  {
    id: 'nestjs', label: 'NestJS (TypeScript)', category: 'backend', desc: 'Modular + dependency injection, cocok untuk REST/GraphQL skala menengah-besar.',
    choices: [ch('backend.http', 'HTTP adapter', [co('fastify', 'Fastify', 'Lebih cepat, overhead lebih kecil'), co('express', 'Express', 'Default NestJS, ekosistem middleware terbesar')], 'fastify'), ORM_NODE],
    scaffold: (o) => list(
      'npm i -g @nestjs/cli@latest',
      'nest new api --package-manager npm --strict',
      'cd api',
      o['backend.http'] === 'fastify' && 'npm i @nestjs/platform-fastify && npm rm @nestjs/platform-express',
      'npm i @nestjs/config @nestjs/swagger @nestjs/jwt @nestjs/passport passport passport-jwt class-validator class-transformer',
      'npm i -D @types/passport-jwt',
      o['backend.orm'] === 'typeorm' ? 'npm i @nestjs/typeorm typeorm pg' : 'npm i @prisma/client && npm i -D prisma && npx prisma init',
    ),
    folders: (o) => lines(
      'api/',
      '├─ src/',
      '│  ├─ main.ts' + (o['backend.http'] === 'fastify' ? '               # NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter())' : ''),
      '│  ├─ app.module.ts',
      '│  ├─ common/               # guards (roles), interceptors, filters, decorators, pipes',
      '│  ├─ config/               # env validation',
      '│  ├─ database/' + (o['backend.orm'] === 'typeorm' ? '             # data-source.ts, migrations/' : '             # prisma.service.ts'),
      '│  └─ modules/<domain>/',
      '│     ├─ <domain>.module.ts',
      '│     ├─ <domain>.controller.ts',
      '│     ├─ <domain>.service.ts',
      '│     ├─ dto/',
      o['backend.orm'] === 'typeorm' ? '│     ├─ entities/          # @Entity' : '│     ├─ <domain>.repository.ts   # membungkus PrismaClient',
      '│     └─ <domain>.spec.ts',
      o['backend.orm'] === 'prisma' && '├─ prisma/{schema.prisma,migrations}',
      '├─ test/                    # e2e',
      '└─ .env.example',
    ),
    notes: (o) => list(
      '1 aktor = 1 role di RolesGuard. 1 flow = 1 module / use-case di modul domain.',
      o['backend.http'] === 'fastify' ? 'Fastify: gunakan plugin Fastify (helmet, cors, multipart) bukan middleware Express; pastikan library pihak ketiga kompatibel dengan Fastify.' : 'Express: ekosistem middleware paling lengkap; performa sedikit di bawah Fastify.',
      o['backend.orm'] === 'prisma' ? 'Prisma: migrasi lewat prisma migrate; jalankan prisma generate di CI.' : 'TypeORM: nonaktifkan synchronize di produksi, gunakan migrasi.',
    ),
  },
  {
    id: 'express', label: 'Express (TypeScript)', category: 'backend', desc: 'Minimalis dan fleksibel, komunitas terbesar di ekosistem Node.js.',
    choices: [ORM_NODE],
    scaffold: (o) => list(
      'mkdir api && cd api && npm init -y',
      'npm i express zod helmet cors pino pino-http jsonwebtoken bcrypt',
      'npm i -D typescript tsx @types/node @types/express @types/cors @types/jsonwebtoken @types/bcrypt',
      'npx tsc --init',
      o['backend.orm'] === 'typeorm' ? 'npm i typeorm reflect-metadata pg' : 'npm i @prisma/client && npm i -D prisma && npx prisma init',
    ),
    folders: (o) => lines(
      'api/',
      '├─ src/',
      '│  ├─ server.ts             # bootstrap & graceful shutdown',
      '│  ├─ app.ts                # express app, middleware, routes',
      '│  ├─ config/               # env (zod)',
      '│  ├─ middlewares/          # auth, rbac, error handler, rate limit',
      '│  ├─ db/' + (o['backend.orm'] === 'typeorm' ? '                  # data-source.ts, migrations/' : '                  # prisma client'),
      '│  └─ modules/<domain>/',
      '│     ├─ <domain>.routes.ts',
      '│     ├─ <domain>.controller.ts',
      '│     ├─ <domain>.service.ts',
      '│     ├─ <domain>.repository.ts',
      '│     └─ <domain>.schemas.ts   # zod',
      o['backend.orm'] === 'prisma' && '├─ prisma/{schema.prisma,migrations}',
      '├─ tests/',
      '└─ .env.example',
    ),
    notes: () => ['Pisahkan controller (HTTP) – service (logika bisnis) – repository (akses data).', 'Validasi semua input dengan zod; error handler terpusat; helmet + rate limit.'],
  },
  {
    id: 'go', label: 'Golang (Fiber / Echo)', category: 'backend', desc: 'Performa tinggi, binary tunggal, mudah di-deploy. ORM: GORM.',
    choices: [ch('backend.http', 'HTTP framework', [co('fiber', 'Fiber', 'API mirip Express, sangat cepat (fasthttp)'), co('echo', 'Echo', 'Berbasis net/http standar, middleware matang')], 'fiber')],
    scaffold: (o) => list(
      'mkdir api && cd api && go mod init github.com/<org>/api',
      o['backend.http'] === 'echo' ? 'go get github.com/labstack/echo/v4@latest   # cek mayor terbaru: go list -m -u all' : 'go get github.com/gofiber/fiber/v2@latest   # cek mayor terbaru (v3 bila tersedia): go list -m -u all',
      'go get gorm.io/gorm@latest gorm.io/driver/postgres@latest',
      'go get github.com/golang-jwt/jwt/v5@latest github.com/go-playground/validator/v10@latest',
      'go install github.com/golang-migrate/migrate/v4/cmd/migrate@latest',
    ),
    folders: () => lines(
      'api/',
      '├─ cmd/api/main.go',
      '├─ internal/',
      '│  ├─ config/',
      '│  ├─ platform/{db,logger,httpx,auth}/',
      '│  └─ <domain>/',
      '│     ├─ handler.go         # transport (HTTP)',
      '│     ├─ service.go         # logika bisnis',
      '│     ├─ repository.go      # interface + implementasi GORM',
      '│     ├─ model.go           # GORM model',
      '│     └─ dto.go',
      '├─ migrations/              # SQL migrations (golang-migrate)',
      '├─ api/openapi.yaml',
      '├─ Makefile',
      '└─ Dockerfile',
    ),
    notes: (o) => list(
      'Dependensi mengarah ke dalam: handler → service → repository. Gunakan context.Context di semua layer.',
      'GORM: pakai migrasi SQL (golang-migrate) untuk produksi; AutoMigrate hanya untuk dev. Hindari N+1 dengan Preload / Joins.',
      o['backend.http'] === 'fiber' ? 'Fiber memakai fasthttp: jangan menyimpan fiber.Ctx / byte slice di goroutine setelah handler selesai.' : 'Echo: gunakan middleware bawaan (Recover, RequestID, CORS) dan HTTPErrorHandler terpusat.',
    ),
  },
  {
    id: 'laravel', label: 'Laravel (PHP)', category: 'backend', desc: 'Produktif, ekosistem lengkap. ORM: Eloquent.', choices: [],
    scaffold: () => ['composer create-project laravel/laravel api', 'cd api', 'composer require laravel/sanctum spatie/laravel-permission', 'php artisan install:api'],
    folders: () => lines(
      'api/app/',
      '├─ Http/{Controllers,Requests,Resources,Middleware}/',
      '├─ Actions/<Domain>/        # 1 use-case per kelas (per langkah flow)',
      '├─ Models/                  # Eloquent',
      '├─ Policies/                # otorisasi per role',
      '├─ Services/',
      '└─ Jobs/ Listeners/ Events/ # async & event',
      'api/database/{migrations,seeders,factories}/',
    ),
    notes: () => ['Autentikasi API: Sanctum; role & permission: spatie/laravel-permission.', 'Tarik logika bisnis keluar dari Controller ke Action / Service; gunakan Form Request untuk validasi.', 'Antrian: Redis + Horizon; hindari N+1 dengan eager loading (with).'],
  },
  {
    id: 'django', label: 'Django (Python)', category: 'backend', desc: 'Batteries-included dengan admin bawaan. ORM: Django ORM + Django REST Framework.', choices: [],
    scaffold: () => [
      'uv init api && cd api',
      'uv add django djangorestframework djangorestframework-simplejwt drf-spectacular django-cors-headers django-environ "psycopg[binary]"',
      'uv run django-admin startproject config .',
      'uv run python manage.py startapp <domain>   # satu app per domain / flow',
    ],
    folders: () => lines(
      'api/',
      '├─ config/{settings/{base,dev,prod}.py,urls.py,asgi.py,wsgi.py}',
      '├─ apps/<domain>/',
      '│  ├─ models.py',
      '│  ├─ serializers.py',
      '│  ├─ views.py            # ViewSet / APIView tipis',
      '│  ├─ services.py         # logika bisnis',
      '│  ├─ permissions.py',
      '│  ├─ urls.py',
      '│  └─ tests/',
      '├─ manage.py',
      '└─ pyproject.toml',
    ),
    notes: () => ['DRF untuk API, SimpleJWT untuk autentikasi, drf-spectacular untuk OpenAPI.', 'Letakkan logika bisnis di services.py (bukan di view / serializer); gunakan select_related / prefetch_related untuk mencegah N+1.', 'Pisahkan settings per environment; migrasi lewat manage.py makemigrations / migrate.'],
  },

  // ===================== DATABASE =====================
  { id: 'postgres', label: 'PostgreSQL', category: 'database', desc: 'Default terbaik untuk data relasional.', choices: [], scaffold: () => ['docker run -d --name pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:latest'], folders: () => 'db/{migrations,seeds}/', notes: () => ['Gunakan UUID (v7) / identity, created_at/updated_at, soft delete bila perlu.', 'Index di FK & kolom filter.'] },
  { id: 'mysql', label: 'MySQL', category: 'database', desc: 'Relasional populer.', choices: [], scaffold: () => ['docker run -d --name mysql -e MYSQL_ROOT_PASSWORD=root -p 3306:3306 mysql:latest'], folders: () => 'db/{migrations,seeds}/', notes: () => [] },
  { id: 'mongodb', label: 'MongoDB', category: 'database', desc: 'Dokumen fleksibel.', choices: [], scaffold: () => ['docker run -d --name mongo -p 27017:27017 mongo:latest'], folders: () => 'db/{migrations,seeds}/', notes: () => [] },

  // ===================== INFRA =====================
  { id: 'docker', label: 'Docker Compose', category: 'infra', desc: 'Dev & single-host deployment.', choices: [], scaffold: () => ['docker compose up -d'], folders: () => lines('infra/', '├─ docker/{api.Dockerfile,web.Dockerfile}', '├─ compose.yaml', '├─ compose.prod.yaml', '└─ .env.example'), notes: () => ['Multi-stage build, non-root user, healthcheck.'] },
  { id: 'terraform-aws', label: 'Terraform + AWS', category: 'infra', desc: 'IaC di AWS (ECS Fargate/RDS/S3/CloudFront).', choices: [], scaffold: () => ['terraform init'], folders: () => lines('infra/terraform/', '├─ modules/{network,ecs-service,rds,s3,cloudfront,iam}/', '├─ envs/{dev,staging,prod}/{main.tf,variables.tf,backend.tf}', '└─ README.md'), notes: () => ['Remote state (S3 + lock), least-privilege IAM, secret di SSM/Secrets Manager.'] },
  { id: 'k8s', label: 'Kubernetes + Helm', category: 'infra', desc: 'Orkestrasi skala besar.', choices: [], scaffold: () => ['helm create chart'], folders: () => lines('infra/k8s/', '├─ charts/<service>/{templates,values.yaml}', '└─ overlays/{dev,staging,prod}/'), notes: () => [] },
  { id: 'vps', label: 'VPS + Nginx/Caddy', category: 'infra', desc: 'Sederhana & murah untuk klien kecil.', choices: [], scaffold: () => [], folders: () => lines('infra/', '├─ caddy/Caddyfile', '├─ scripts/{deploy.sh,backup.sh}', '└─ systemd/'), notes: () => [] },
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

/** Gabungkan pilihan user dengan default; pilihan yang tidak valid untuk stack tersebut diganti default. */
export function resolveOpts(stack: StackOption | undefined, o: Opts = {}): Opts {
  const out: Opts = {}
  for (const c of stack?.choices ?? []) out[c.key] = c.options.some((x) => x.id === o[c.key]) ? o[c.key] : c.default
  return out
}

/** Opts lengkap untuk seluruh stack terpilih. */
export function allOpts(sel: { web: string; mobile: string; backend: string; database: string; infra: string; opts?: Opts }): Opts {
  return (['web', 'mobile', 'backend', 'database', 'infra'] as Category[]).reduce((acc, c) => ({ ...acc, ...resolveOpts(getStack(sel[c]), sel.opts) }), {} as Opts)
}

/** Ringkasan pilihan, mis. "State management (client): Zustand". */
export function choiceSummary(stack: StackOption | undefined, o: Opts): string[] {
  return (stack?.choices ?? []).map((c) => `${c.label}: ${label(c, o)}`)
}
