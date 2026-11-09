# ARCHITECTURE — Ledger (the app) and the course platform that teaches it

## 1. Ledger: the application the learner builds

```
 Browser ──► Angular 22 app (apps/ledger-web, :4200 dev)
              │  /api/**   ──proxy──►  Spring Boot 4.1 API (apps/ledger-api, :8080)
              │  /notify/** ─proxy──►  Express 5 notifications (apps/notifications, :3001)
              │                                 ▲
              │                                 │ POST /notifications after a transfer COMMITS
              │                                 │ (ApplicationEvent → @TransactionalEventListener → HTTP interface client)
              └── generated client (libs/api-client) ◄── libs/api-contract/openapi/ledger-api.yaml ──► generated Spring interfaces (ledger-contract)
```

### 1.1 Nx workspace layout (final state, lesson 37)
```
ledger/                               Nx 24 workspace (integrated style: project.json per project, tsconfig.base.json path aliases)
├── nx.json · package.json · tsconfig.base.json · eslint.config.mjs · openapitools.json · pom.xml (root aggregator, L36)
├── apps/
│   ├── ledger-web/                   Angular 22, zoneless, standalone, Vitest; thin shell + routes
│   ├── ledger-web-e2e/               Playwright (L40)
│   ├── notifications/                Express 5 + TypeScript (esbuild via @nx/express) (L37–L39)
│   └── ledger-api/                   Maven reactor (parent POM) — run-commands targets in project.json
│       ├── pom.xml                   parent: spring-boot-starter-parent 4.1.2, java.version 21, modules below
│       ├── ledger-contract/          openapi-generator-maven-plugin → dev.ledger.api.* interfaces + models (L24)
│       ├── ledger-core/              domain, JPA entities, repositories, services, Flyway migrations, properties
│       └── ledger-app/               LedgerApplication, controllers (implement generated interfaces), security, springdoc, SPA static
└── libs/
    ├── api-contract/                 ledger-api.yaml + `validate` target (L23)
    ├── api-client/                   `generate` target → src/generated (typescript-angular) (L26)
    └── web/                          (L33–L34) ui · data-access · feature-accounts · feature-auth
```

### 1.2 Backend (Spring Boot 4.1.2, Java 21)
- **Modules & dependency direction:** `ledger-app → ledger-core`, `ledger-app → ledger-contract`. `ledger-core` has no web dependency (domain + persistence only). Reactor order: contract, core, app.
- **Packages (`dev.ledger`), flat feature packages:** `account` (entity, repository, service, controller, DTOs until L25), `transaction`, `transfer`, `money`, `user`, `security`, `notifications`, `bank`, `admin`, `config`, `support` (ReferenceGenerator), `web` (exception handler, SPA forward). Core vs app placement is given per lesson in CURRICULUM.md.
- **Persistence:** H2 2.4 in PostgreSQL compatibility mode. Dev/test: `jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH`. Prod profile: `jdbc:h2:file:./data/ledger;…`. Hibernate 7.4 with `ddl-auto=validate` once Flyway arrives (L10). Flyway 12.4 migrations `V1…V7` in `ledger-core/src/main/resources/db/migration`: V1 accounts, V2 seed, V3 transactions, V4 account version, V5 transactions index, V6 users (with roles), V7 accounts.owner_user_id.
- **Data model:**
  - `users(id, username UNIQUE, password_hash, display_name, roles)` — roles comma-separated (`USER`, `ADMIN`).
  - `accounts(id, owner_name, owner_user_id FK→users, balance NUMERIC(19,4), opened_at, version)`.
  - `transactions(id, account_id FK, type ENUM-as-VARCHAR [DEPOSIT, TRANSFER_IN, TRANSFER_OUT], amount NUMERIC(19,4), balance_after NUMERIC(19,4), occurred_at, reference)` + index `(account_id, occurred_at DESC)`.
- **Money:** `BigDecimal`, scale 4, `HALF_EVEN`; on the wire a JSON **string** (`"100.00"`) via a Jackson 3 `@JacksonComponent` `ValueSerializer<BigDecimal>` (L11); the contract declares `type: string, format: number` so openapi-generator emits `BigDecimal` (Java) and `string` (TS).
- **Transactions & locking:** service methods are `@Transactional`; transfers lock both accounts `PESSIMISTIC_WRITE` in ascending id order; `@Version` on accounts for optimistic detection elsewhere.
- **API surface (all under `/api`, JSON, ProblemDetail errors):**
  | Method & path | Lesson | Auth |
  |---|---|---|
  | `GET /api/bank` | L05 | public (in the permit list) |
  | `GET /api/accounts` · `POST /api/accounts` · `GET /api/accounts/{id}` | L04 (L31 scopes to owner) | bearer |
  | `POST /api/accounts/{id}/deposits` | L11 | bearer, owner |
  | `GET /api/accounts/{id}/transactions?page&size&from&to` | L14 | bearer, owner |
  | `POST /api/transfers` | L12 (L13 adds locking) | bearer, owner of source |
  | `POST /api/auth/login` | L29 | public |
  | `GET /api/admin/accounts` | L31 | `ROLE_ADMIN` |
  | `GET /swagger-ui.html`, `/v3/api-docs`, `/openapi/ledger-api.yaml` | L27 | public |
- **Errors:** `spring.mvc.problemdetails.enabled=true`; `ApiExceptionHandler extends ResponseEntityExceptionHandler`; problem `type` URIs under `https://ledger.dev/problems/<slug>`; validation problems carry `errors: [{field, message}]`.
- **Security:** stateless; `SecurityFilterChain` (lambda DSL) with `httpBasic()` in L28 (so anonymous → 401), replaced by the JWT resource server in L29; password login → HS256 JWT minted with `NimbusJwtEncoder.withSecretKey` (secret from `ledger.security.jwt-secret`, TTL 1h); resource server validates with `NimbusJwtDecoder.withSecretKey`; `roles` claim → `ROLE_*` authorities; `@EnableMethodSecurity`.
- **Outbound:** `TransferCompletedEvent` → `@TransactionalEventListener(AFTER_COMMIT)` → `NotificationsClient` (`@HttpExchange` interface registered with `@ImportHttpServices(group = "notifications")`, base URL `spring.http.serviceclient.notifications.base-url`, `spring-boot-starter-restclient`) → Express. Failures are logged, never propagated.
- **Testing:** JUnit 6 (Jupiter) via `spring-boot-starter-test`; slices `@WebMvcTest` (`spring-boot-starter-webmvc-test`), `@DataJpaTest` (`spring-boot-starter-data-jpa-test`, `@AutoConfigureTestDatabase(replace = NONE)` to keep PostgreSQL mode; `ledger-core` has a test-only `CoreTestApplication`), `@RestClientTest` (`spring-boot-starter-restclient-test`); `@SpringBootTest(RANDOM_PORT)` + `@AutoConfigureRestTestClient` + `RestTestClient` for flows; `spring-security-test` for `@WithMockUser` / `jwt()`. Test contexts use `jdbc:h2:mem:ledger-${random.uuid}` for isolation. Every lesson's tests carry `@Tag("lesson-NN")`; Surefire runs them with `-Dgroups=lesson-NN` followed by `scripts/surefire-ran.mjs`.

### 1.3 Frontend (Angular 22.2, zoneless, signals)
- **Bootstrap:** `bootstrapApplication(App, appConfig)` with `provideRouter(routes, withComponentInputBinding())`, `provideHttpClient(withFetch(), withInterceptors([authInterceptor]))`, generated API providers with base path `''` (proxied).
- **State:** small signal stores (`AccountsStore`, `AuthStore`) in `libs/web/data-access`; server data via generated services (Observables) and `httpResource` for read views.
- **Routes:** `/login`, `/accounts`, `/accounts/:id` (detail + deposit form + notifications panel), `/accounts/:id/transactions`, `/transfer`, `**`. `authGuard` on every route except `/login` (L30).
- **Libraries (L33–L34, buildable, `vitest-angular`):** `web-ui` (AccountCard, money formatting), `web-data-access` (stores, auth interceptor/guard, API adapters over the generated client), `web-feature-accounts` (pages, deposit/transfer forms, transactions, notifications panel), `web-feature-auth` (login page). Tags: `type:ui|data-access|feature`, `scope:web`. `AccountsApi`/`TransfersApi` stay as adapters delegating to generated services (so earlier specs survive).
- **Dev proxy:** `apps/ledger-web/proxy.conf.json`: `/api → http://localhost:8080`, `/notify → http://localhost:3001` (path rewrite `^/notify` → ``).
- **Testing:** Vitest + jsdom (`@angular/build:unit-test`), `TestBed`, `provideHttpClientTesting`, `RouterTestingHarness`. Lesson check specs are `*.lesson-NN.spec.ts`.

### 1.4 Contract & codegen flow
```
libs/api-contract/openapi/ledger-api.yaml
   ├─ nx run api-contract:validate        (openapi-generator-cli validate)
   ├─ ./mvnw -pl ledger-contract generate-sources
   │      openapi-generator-maven-plugin, generator=spring, interfaceOnly, useSpringBoot4, useTags, skipDefaultInterface,
   │      openApiNullable=false, documentationProvider=none → dev.ledger.api.*Api, dev.ledger.api.model.*
   └─ nx run api-client:generate          (run-commands, cached; inputs = the spec; outputs = libs/api-client/src/generated)
          openapi-generator-cli generate -g typescript-angular, ngVersion=22.2.5, providedIn=root, withInterfaces, fileNaming=kebab-case
```
`ledger-web` targets `dependsOn: [{"projects": ["api-client"], "target": "generate"}]`; `api-client` and `ledger-api` declare `implicitDependencies: ["api-contract"]` so `nx affected` sees the polyglot edges. The `generate` target has `cache: true`, `inputs: ["{workspaceRoot}/libs/api-contract/openapi/**/*"]`, `outputs: ["{projectRoot}/src/generated"]`.

### 1.5 Notifications service (Express 5, TypeScript)
- `apps/notifications/src/main.ts` (listen 3001) · `app.ts` (JSON body parsing, routers, 404 + error middleware emitting `application/problem+json`) · `routes/notifications.ts` (`POST /notifications`, `GET /notifications?accountId=`) · `routes/statements.ts` (`GET /statements/:accountId?month=`) · `store.ts` (in-memory array, id counter).
- Tests: Vitest + supertest against the exported `app`.

### 1.6 Runtime ports
| Service | Port |
|---|---|
| Course UI + helper server | 4300 |
| code-server (embedded IDE) | 4310 |
| Angular dev server (learner) | 4200 |
| Spring Boot API (learner) | 8080 |
| Express notifications (learner) | 3001 |

---

## 2. The course platform

```
 npm start (root)  ──►  scripts/start.mjs
                         ├─ guards: Node ≥22.22 (re-exec via nvm Node 24), JAVA_HOME (JDK 25), practice/ exists (else create from reference@lesson-01-start)
                         ├─ spawns code-server  --auth none --bind-addr 127.0.0.1:4310  (user-data/extensions in ~/.local/share/ledger-course/ide)  on practice/
                         ├─ starts course/server (Express 5, :4300): serves built course UI + JSON API + SSE check streams + IDE health
                         └─ opens http://localhost:4300 (lesson 1 or "Continue")
```

### 2.1 Repos and state
- `reference/` — answer key, independent git repo; tags `lesson-NN-start` / `lesson-NN-solution` (42 × 2). `scripts/verify-all.sh` walks the tags in git worktrees and asserts fail@start / pass@solution / earlier lessons still pass.
- `practice/` — learner's repo, created on first start as a copy of `reference@lesson-01-start` with fresh history (`lesson-01-start` tag). The helper server never rewrites learner commits; it adds tags and check files.
- `.course-state/progress.json` — `{ currentLesson, lessons: { "NN": { status: "not-started|started|passed", startedAt, passedAt, quiz: { score, answers } , hintsUsed: n } } }`.

### 2.2 Helper server API (course/server, Express 5, TypeScript via tsx)
| Endpoint | Purpose |
|---|---|
| `GET /api/curriculum` | phases, lessons, titles, status |
| `GET /api/lessons/:id` | rendered lesson HTML (marked + shiki, dark/light themes), frontmatter, files, quiz (without answers) |
| `POST /api/lessons/:id/start` | applies the `lesson-(NN-1)-solution → lesson-NN-start` delta from reference into practice/: check files (tests, specs, `checks/`) are overwritten, other files 3-way merged; commits, tags `lesson-NN-start`, sets status |
| `GET /api/lessons/:id/check` (SSE) | runs `checks.json` sequentially in practice/ with `scripts/env.sh`; streams `{check, status, output}`; marks lesson passed |
| `GET /api/lessons/:id/hints/:level` | progressive hints 1–3 (records usage) |
| `GET /api/lessons/:id/diff` | `git diff lesson-NN-start lesson-NN-solution` from reference, as structured hunks |
| `POST /api/lessons/:id/solution/apply` | copies solution files for the lesson into practice/ (after confirmation) |
| `POST /api/lessons/:id/reset` | `git reset --hard lesson-NN-start && git clean -fd` in practice/ (confirmation required) |
| `POST /api/quiz/:id` | grades answers, returns per-option explanations |
| `GET /api/ide/status` · `POST /api/ide/open` | code-server health; open a file in the embedded IDE |
| `GET /api/progress` | aggregate progress for dashboard + architecture highlight map |

### 2.3 Course UI (course/ui, Angular 22)
- Routes: `/` dashboard (phases, % complete, Continue, architecture diagram with built parts highlighted), `/lesson/:id` (split pane).
- Lesson view: left column (~70ch) with rendered lesson, callouts, code blocks with copy buttons, quiz; right pane: `<iframe src="http://127.0.0.1:4310/?folder=<practice>">` + toggleable build drawer (task, files to touch → opens in IDE, hints, "Check my work" streaming results, solution diff). Resizable split (pointer events, persisted width).
- Chrome: collapsible curriculum sidebar with checkmarks; top bar with breadcrumb, progress, prev/next; theme toggle (dark default, `prefers-color-scheme` aware); shortcuts `⌘/Ctrl+Enter` check, `⌘/Ctrl+→` next, `⌘/Ctrl+H` hint (and `?` to show them).
- Design: original dark-first developer-docs aesthetic (near-black `#0b0d12` surfaces, restrained indigo→teal gradient accent, Inter + JetBrains Mono via local fonts or system fallbacks, 150ms transitions). No Angular branding.

### 2.4 Diagram kit (course/diagrams) — shared by lessons and the dashboard
- TypeScript module with zero runtime deps: `renderDiagram(spec): string` (SVG) + `validateDiagram(spec)`. Six spec types (`boxes`, `stack`, `timeline`, `panels`, `tree`, `compare`) built from primitives (node with role fill, labelled edge with pill label, group, note, legend, numbered caption). Colours come from CSS variables declared in `course/diagrams/palette.css` for light (`[data-theme="light"]`) and dark (default) themes, using the learner's note palettes (see CLAUDE.md).
- Used in two places: the helper server's Markdown pipeline turns ```` ```diagram ```` fences into inline SVG + caption + "Look at …" paragraph; the Angular dashboard renders `course/content/ledger-map.json` with the same module and sets `built: true` on nodes whose lessons are passed (highlight fill, others muted).
- Validator + render-check: `course/tools/validate-content.ts` checks each spec (figure, caption, look, legend-when-coloured, ≤1 accent) and `course/tools/render-check.ts` screenshots every diagram in both themes at 70ch width with Playwright, failing on text overflow.

### 2.5 Lesson content package (course/content)
```
course/content/curriculum.json
course/content/lessons/NN-slug/
  lesson.md      frontmatter {id, slug, title, phase, minutes, concepts:[{name,url}], files:[], prereqs:[], figures:n} + body
                 body follows LESSON STYLE (CLAUDE.md): "The one thing to remember" → per-concept flow (question → :::intuition → steps → ```diagram → code → :::gotcha)
                 → "Your task" (RECIPE) → quiz; callouts are Markdown directives :::keyidea :::intuition :::jargon :::definition :::gotcha :::recipe :::worked :::docs
  quiz.json      [{ id, question, options: [{ text, correct, explanation }], multiple:false }]  (3–5 questions)
  hints.json     [{ level:1, text }, { level:2, text }, { level:3, text }]
  checks.json    { checks: [{ id, title, cwd, cmd, timeoutSec }] }   // cwd relative to practice root
```
The P4 content validator enforces: schema; ≥3 quiz questions each with exactly one correct option and explanations for ALL options; no `TODO`/`TBD`/`lorem`; every `url` returns 2xx/3xx; every file in `files` exists in `reference@lesson-NN-solution`; checks.json ids match the reference's check files.
