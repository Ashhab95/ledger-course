# ARCHITECTURE — Ledger (the app) and the course platform that teaches it

Final state as built. Part 1 describes the application at `reference@lesson-46-solution` (the answer key); part 2
describes the course platform in this repository.

> **Part 1 stops at lesson 46.** The lessons read after it (47 to <!--n:lastTask-->51<!--/n-->) add to the application and are
> not folded into part 1 yet: a shared parent POM published from `platform/ledger-parent` into the file repository
> `platform/repo` (lesson 47); a fourth program, `apps/rates-service` (Spring, port 8081), with its own contract in
> `libs/rates-contract` (lesson 48); the overview endpoint that composes the server's own data with the rates and
> notifications services (lesson 49); token relay, with every service checking the token itself (lesson 50); and one
> feature carried from the contract to the browser (lesson 51). Until part 1 is extended, those lessons' `NOTES.md`
> and the answer key at `lesson-<!--n:lastTask-->51<!--/n-->-solution` are the reference for them. The `services` view of the standing map
> (`course/content/_shared/map.json`) shows the programs and their contracts. Sources: the answer key itself, the lessons' `NOTES.md`
(`course/content/lessons/NN-*/NOTES.md`), DECISIONS.md (D-P2M-01…06 for lessons 40–43) and `course/P3-NOTES.md`.

## 1. Ledger: the application the learner builds

### 1.0 Runtime picture

Development (three processes, `npx nx serve notifications | ledger-api | ledger-web`):

```
 Browser ──► Angular 22 dev server (apps/ledger-web, :4200)
              │  /api/**    ──proxy──►  Spring Boot 4.1 API (apps/ledger-api, :8080)
              │  /notify/** ──proxy──►  Express 5 notifications (apps/notifications, :3001)   (pathRewrite ^/notify → "")
              │                                   ▲
              │                                   │ POST /notifications ×2, after the transfer COMMITS
              │                                   │ TransferService publishes TransferCompletedEvent
              │                                   │ → @TransactionalEventListener(AFTER_COMMIT) TransferNotifier
              │                                   │ → generated Java client (NotificationsApi over RestClient)
              │                                   │ X-Request-Id forwarded from the MDC
              └── X-Request-Id on every request (correlationInterceptor), echoed by Spring and Express
```

Packaged (two processes, lesson 45):

```
 Browser ──► java -jar ledger-app-1.1.0-SNAPSHOT.jar (:8080, Spring profile "prod", file H2 under ./data)
              ├─ /, /login, /accounts/**, /transfer  → static Angular bundle (SpaForwardController → index.html)
              ├─ /api/**                             → controllers
              └─ /notify/** (GET)                    → NotifyGatewayController ──► node dist/apps/notifications/main.mjs (:3001)
```

Two OpenAPI contracts are the single source of truth; everything under `generated/`, `src/generated/` or `target/`
is produced from them and never committed:

```
libs/api-contract/openapi/ledger-api.yaml                   (browser ↔ Spring)
   ├─ Maven execution generate-ledger-api      → Spring server interfaces + models  (dev.ledger.api.*)          L27
   └─ nx run api-client:generate               → Angular client (typescript-angular, libs/api-client)           L29
libs/notifications-contract/openapi/notifications-api.yaml  (Spring ↔ Express, browser ↔ Express)
   ├─ nx run notifications-contract:generate-ts → TypeScript model interfaces for Express (typescript-fetch)     L40
   ├─ Maven execution generate-notifications-client → Java client (java + restclient, dev.ledger.notifications.*) L41
   └─ nx run notifications-client:generate      → second Angular client (typescript-angular)                    L42
```

### 1.1 Nx workspace layout (final state)
```
ledger/                               Nx 24.0.5 workspace (project.json per project, tsconfig.base.json path aliases)
├── nx.json                           plugins: @nx/eslint/plugin (lint), @nx/maven (targetNamePrefix "mvn-", L39),
│                                     @nx/playwright/plugin (e2e, L44); namedInputs incl. "maven"
├── package.json · tsconfig.base.json · eslint.config.mjs (depConstraints) · openapitools.json · .nvmrc (24)
├── pom.xml                           root aggregator "ledger-workspace" (module apps/ledger-api) so @nx/maven sees the reactor (L39)
├── README.md                         run / test / package / release manual (L46)
├── apps/
│   ├── ledger-web/                   Angular 22 shell: routes, app.config, proxy.conf.json, proxy.e2e.conf.json
│   ├── ledger-web-e2e/               Playwright: playwright.config.mts, src/transfer.spec.ts, src/pages/*.page.ts (L44)
│   ├── notifications/                Express 5 + TypeScript (ESM), hand-written run-commands targets (L40–L42, L43)
│   └── ledger-api/                   Maven reactor + run-commands targets in project.json
│       ├── pom.xml                   parent: spring-boot-starter-parent 4.1.2, java.version 21, version 1.1.0-SNAPSHOT,
│       │                             maven.install.skip=true (L46)
│       ├── .mvn/                     wrapper (Maven 3.9.15), maven.config (--no-transfer-progress, -s .mvn/settings.xml),
│       │                             settings.xml (mirror "ledger-central-mirror" of central, L46)
│       ├── ledger-contract/          openapi-generator-maven-plugin, TWO executions (L27, L41)
│       ├── ledger-core/              domain, JPA entities, repositories, services, events, Flyway migrations, properties
│       └── ledger-app/               LedgerApplication, controllers, security, notifications wiring, SPA + gateway, config
└── libs/
    ├── api-contract/                 ledger-api.yaml + validate target (L26)
    ├── api-client/                   generated Angular client for the Ledger API, buildable (L29, L36)
    ├── notifications-contract/       notifications-api.yaml + validate, generate-ts (L40)
    ├── notifications-client/         generated Angular client for the notifications service, buildable (L42)
    └── web/                          ui · data-access · feature-accounts · feature-auth (L36–L37)
```

**Projects and tags** (lesson 38's boundaries; `nx lint` enforces them):

| Project | Tags | May depend on (type rule) |
|---|---|---|
| `ledger-web` | `type:app`, `scope:web` | feature, ui, data-access, client |
| `web-feature-accounts`, `web-feature-auth` | `type:feature`, `scope:web` | ui, data-access, client |
| `web-data-access` | `type:data-access`, `scope:web` | data-access, client |
| `web-ui` | `type:ui`, `scope:web` | ui |
| `api-client`, `notifications-client` | `type:client`, `scope:web` | contract |
| `api-contract`, `notifications-contract` | `type:contract`, `scope:shared` | nothing |
| `ledger-api` | `type:api`, `scope:api` | contract |
| `notifications` | `type:service`, `scope:notifications` | contract |
| `ledger-web-e2e` | `type:e2e`, `scope:web` | nothing (implicit dependencies on the three apps) |

Scope rules: each scope may depend on itself and `scope:shared`. The `@nx/maven` plugin also infers one project per
POM (`dev.ledger:ledger-api`, `dev.ledger:ledger-app`, …, plus the root aggregator) with ~100 `mvn-*` targets each; they
carry `maven:*` tags, are exempt from the tag rule, and are never run by the course (see 1.7).

### 1.2 Backend (Spring Boot 4.1.2, Java 21)
- **Modules & dependency direction:** `ledger-app → ledger-core`, `ledger-app → ledger-contract`. `ledger-core` has no
  web dependency and does not depend on `ledger-contract`. Reactor order: contract, core, app. Run with
  `./mvnw -pl ledger-app -am spring-boot:run` (the parent's pluginManagement skips the Boot plugin elsewhere).
- **Packages (`dev.ledger`), flat feature packages:**
  - `ledger-core`: `account` (Account, AccountRepository, AccountService, exceptions), `transaction` (Transaction,
    TransactionType, TransactionRepository, TransactionQueryService), `transfer` (TransferService, TransferResult,
    TransferCompletedEvent, InsufficientFunds/SameAccount exceptions), `money` (Money), `user` (User, UserRepository),
    `config` (LedgerProperties), `support` (ReferenceGenerator).
  - `ledger-app`: `account`, `transaction`, `transfer`, `bank`, `admin` (controllers implementing the generated
    interfaces), `security` (SecurityConfig, JwtConfig, TokenService, AuthController, JpaUserDetailsService,
    CurrentUser), `notifications` (NotificationsClientConfig, TransferNotifier, NotifyGatewayController), `web`
    (ApiExceptionHandler, ApiMapper, CorrelationIdFilter, SpaForwardController), `config` (LedgerConfig,
    MoneySerializer).
- **Persistence:** H2 2.4 in PostgreSQL compatibility mode. Default/dev/test:
  `jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000`; test
  contexts use a random database name for isolation. Prod profile: `jdbc:h2:file:${ledger.data-dir:./data}/ledger;…`.
  Hibernate with `ddl-auto=validate`; Flyway migrations `V1…V7` in `ledger-core/src/main/resources/db/migration`:
  V1 accounts, V2 seed demo accounts, V3 transactions, V4 account version, V5 transactions index, V6 users, V7
  accounts.owner_user_id.
- **Data model:**
  - `users(id, username UNIQUE, password_hash, display_name, roles)` — roles comma-separated (`USER`, `ADMIN`).
    Demo users `alice` (account 1, admin) and `bob` (account 2), password `password`.
  - `accounts(id, owner_name, owner_user_id FK→users, balance NUMERIC(19,4), opened_at, version)`.
  - `transactions(id, account_id FK, type [DEPOSIT, TRANSFER_IN, TRANSFER_OUT], amount NUMERIC(19,4),
    balance_after NUMERIC(19,4), occurred_at, reference)` + index `(account_id, occurred_at DESC)`.
- **Money:** `BigDecimal`, scale 4, `HALF_EVEN`; on the wire a JSON **string** (`"100.00"`) written by a Jackson 3
  `@JacksonComponent` `MoneySerializer` (L13); both contracts declare `type: string, format: number`, so the
  generators emit `BigDecimal` (Java) and `string` (TypeScript).
- **Transactions & locking:** service methods are `@Transactional`; transfers lock both accounts `PESSIMISTIC_WRITE`
  in ascending id order; `@Version` on accounts.
- **API surface** (all under `/api`, JSON, `application/problem+json` errors; declared in `ledger-api.yaml`):

  | Method & path | Lesson | Auth |
  |---|---|---|
  | `GET /api/bank` | L06 | public |
  | `POST /api/auth/login` | L32 | public |
  | `GET /api/accounts` · `POST /api/accounts` · `GET /api/accounts/{id}` | L05 (L34 scopes to owner) | bearer |
  | `POST /api/accounts/{id}/deposits` | L13 | bearer, owner |
  | `GET /api/accounts/{id}/transactions?page&size&from&to` | L17 | bearer, owner |
  | `POST /api/transfers` | L15 (L16 locking) | bearer, owner of source; 422 on insufficient funds |
  | `GET /api/admin/accounts` | L34 | `ROLE_ADMIN` |
  | `GET /swagger-ui.html`, `/v3/api-docs`, `/openapi/ledger-api.yaml` | L30 | public |
  | `GET /notify/**` (gateway to the notifications service) | L45 | public, GET only |
  | `GET /`, `/login`, `/accounts/**`, `/transfer` + bundle files | L45 | public, forwarded to the SPA |

  Everything else falls through to `anyRequest().authenticated()` (deny by default, L31), so an unknown URL answers 401
  rather than Angular's NotFound page.
- **Errors:** `spring.mvc.problemdetails.enabled=true`; `ApiExceptionHandler extends ResponseEntityExceptionHandler`;
  problem `type` URIs under `https://ledger.dev/problems/<slug>`; validation problems carry `errors: [{field, message}]`.
- **Security:** stateless `SecurityFilterChain`; password login → HS256 JWT minted with
  `NimbusJwtEncoder.withSecretKey` (secret `ledger.security.jwt-secret`, TTL `PT1H`); resource server validates with
  `NimbusJwtDecoder.withSecretKey`; `roles` claim → `ROLE_*` authorities; `@EnableMethodSecurity` for ownership checks.
  The dev secret is in `application.yaml`; `application-prod.yaml` reads `${LEDGER_SECURITY_JWT_SECRET}` with no
  default, so the prod jar refuses to start without it.
- **Profiles and packaging (L45):** `application.yaml` sets `spring.profiles.default: '@activated.profile@'`, filled
  by Maven resource filtering (`@…@` delimiters from the Boot parent). The `ledger-app` property `activated.profile` is
  `default`; the Maven profile `-Pprod` sets it to `prod` and copies `dist/apps/ledger-web/browser` into
  `target/classes/static` (`maven-resources-plugin` execution `copy-spa`, phase `prepare-package`). Result: tests run in
  `default`, `spring-boot:run` in `dev` (`application-dev.yaml`: bank name "(dev)", DEBUG logging), the `-Pprod` jar in
  `prod` with no flag.
- **Outbound to the notifications service (L41, L45, L43):**
  - `TransferService` (ledger-core) calls `events.publishEvent(new TransferCompletedEvent(reference, from, to, amount,
    occurredAt))` inside the transaction; it imports nothing from the client.
  - `TransferNotifier` (`@TransactionalEventListener(phase = AFTER_COMMIT)`) logs one INFO line and sends two
    `NewNotification`s (`TRANSFER_SENT` for the source, `TRANSFER_RECEIVED` for the destination), each in its own
    `try/catch (RestClientException)` that logs a WARN. A rolled-back transfer notifies nobody; a down or failing
    service never fails a transfer. The listener runs synchronously on the request thread, after the commit and before
    the HTTP response is written.
  - The client is **generated**, not hand-written: the second execution of `openapi-generator-maven-plugin` in
    `ledger-contract` (`generate-notifications-client`: generator `java`, library `restclient`, `useSpringBoot4`,
    `useJackson3`, own output folder `target/generated-sources/notifications-client`, packages
    `dev.ledger.notifications.{api,model,client}`). The first execution (`generate-ledger-api`: generator `spring`,
    `interfaceOnly`, `useSpringBoot4`, `useTags`, `skipDefaultInterface`) produces the server interfaces.
  - `NotificationsClientConfig` builds ONE `RestClient notificationsRestClient` from Boot's auto-configured
    `RestClient.Builder` plus a request interceptor that copies the MDC `requestId` into `X-Request-Id`; the generated
    `ApiClient` wraps that `RestClient` with `setBasePath(ledger.notifications.base-url)` (default
    `http://localhost:3001`), and `NotificationsApi` wraps the `ApiClient`. Building from the Boot builder is what makes
    Ledger's `MoneySerializer` write `"amount": "40.00"`, applies `spring.http.clients.connect-timeout: 1s` /
    `read-timeout: 2s`, and lets `MockRestServiceServer` bind in tests. (An `@HttpExchange` interface is discussed in
    lesson 41's prose only; it is not part of the build.)
  - `NotifyGatewayController` (`@Hidden`, `GET /notify/**`) uses the same `RestClient`: strips `/notify`, keeps the
    query string, passes status, `Content-Type`, `Content-Disposition` and body through, answers 502 when the service is
    unreachable. It is the packaged jar's twin of the dev-server proxy rule.
- **Correlation id (L43):** `CorrelationIdFilter` (`@Order(HIGHEST_PRECEDENCE)`, `OncePerRequestFilter`, so it runs
  before Spring Security and even a 401 carries the id) accepts `X-Request-Id` if it matches `[A-Za-z0-9._-]{1,64}`,
  otherwise generates a UUID, puts it in the MDC as `requestId`, sets the response header, and removes the MDC entry in
  `finally`. `logging.pattern.correlation: "[%X{requestId:-}] "` prints it on every log line of the request. The
  contracts declare `X-Request-Id` as a response header (`components.headers.RequestId`), not as a request parameter,
  so no generated method signature changes.
- **Testing:** JUnit Jupiter via `spring-boot-starter-test`; slices `@WebMvcTest` (`spring-boot-starter-webmvc-test`),
  `@DataJpaTest` (`spring-boot-starter-data-jpa-test`), `@RestClientTest` + `@AutoConfigureMockRestServiceServer`
  (`spring-boot-starter-restclient-test`); `@SpringBootTest` flows; `spring-security-test` for `@WithMockUser` /
  `jwt()`. Every lesson's tests carry `@Tag("lesson-NN")`; checks run them with `-Dgroups=lesson-NN` followed by
  `scripts/surefire-ran.mjs`. `@SpringBootTest`s that make real transfers attempt `http://localhost:3001` and log a WARN
  when nothing listens (failure isolation at work).

### 1.3 Frontend (Angular 22.2, zoneless, signals)
- **Bootstrap (`apps/ledger-web/src/app/app.config.ts`):** `provideRouter(appRoutes, withComponentInputBinding())`,
  `provideHttpClient(withInterceptors([correlationInterceptor, authInterceptor]))`, `provideApi('')` (Ledger API client,
  relative URLs through the proxy) and `provideNotificationsApi('/notify')` (the second client; each generated library
  has its own `BASE_PATH` token, so the two base paths cannot collide).
- **Routes (thin shell, L37):** `''` → `accounts`; `login` (lazy `feature-auth`, unguarded); `accounts` and
  `transfer` (lazy `feature-accounts`, `canActivate: [authGuard]` on the mount); `**` NotFoundPage (guarded).
  Inside `feature-accounts`: `/accounts`, `/accounts/:id` (detail + deposit form + notifications panel),
  `/accounts/:id/transactions`, `/transfer`.
- **Libraries (buildable, `vitest-angular`):** `web-ui` (AccountCard, AccountList, MoneyPipe, its own `Account` render
  shape), `web-data-access` (AccountsStore, AuthStore, `authInterceptor`, `authGuard`, `correlationInterceptor`,
  AccountsApi/TransfersApi adapters over the generated client), `web-feature-accounts` (pages, deposit form (reactive
  forms), transfer form (Signal Forms), transactions page (`httpResource`), `NotificationsPanel` (`rxResource` over the
  generated `NotificationsService`, Refresh, statement download link)), `web-feature-auth` (login page).
- **Dev proxy:** `proxy.conf.json`: `/api → http://localhost:8080`; `/notify → http://localhost:3001` with
  `pathRewrite ^/notify → ""`. `proxy.e2e.conf.json` points the same prefixes at 18080 / 13001 for the `e2e` serve
  configuration (port 14200).
- **Testing:** Vitest + jsdom (`@angular/build:unit-test` / `@nx/angular:unit-test`), `TestBed`,
  `provideHttpClientTesting`, `RouterTestingHarness`. Lesson check specs are `*.lesson-NN.spec.ts`.

### 1.4 Contract and codegen targets
| Target | What it runs | Cache / inputs / outputs |
|---|---|---|
| `api-contract:validate` | `openapi-generator-cli validate -i libs/api-contract/openapi/ledger-api.yaml` | |
| `api-client:generate` | `openapi-generator-cli generate -g typescript-angular` (ngVersion 22.x, `providedIn root`, kebab-case files) | cached; inputs = the contract; outputs `{projectRoot}/src/generated` |
| `api-client:build` | ng-packagr (buildable library) | `dependsOn: ["generate"]` |
| `notifications-contract:validate` | `openapi-generator-cli validate -i …/notifications-api.yaml` | |
| `notifications-contract:generate-ts` | `-g typescript-fetch --global-property models,modelDocs=false,supportingFiles=index.ts --additional-properties=withoutRuntimeChecks=true`, then deletes the broken root `index.ts` | cached; outputs `{projectRoot}/generated/ts` (one `models/index.ts` of plain interfaces) |
| `notifications-client:generate` / `build` | same options as `api-client`, other contract | cached |
| Maven `ledger-contract` `generate-sources` | the two executions in 1.2 | via `ledger-api`'s Nx inputs |

`ledger-web`'s targets depend on `generate` of `api-client` and `notifications-client`; `targetDefaults` make
`@nx/angular:unit-test` depend on `^generate`. `ledger-api` declares `implicitDependencies: ["api-contract",
"notifications-contract"]` so caching and `nx affected` follow the contracts into the Maven build; its cacheable
targets hash the `maven` named input (POMs, sources, `.mvn/**`, `mvnw`, `JAVA_HOME`) plus `^production`.

### 1.5 Notifications service (Express 5, TypeScript, L40–L42, L43)
- **Contract-first:** `libs/notifications-contract/openapi/notifications-api.yaml` (OpenAPI 3.0.3): `GET /health`,
  `POST /notifications` (201 `Notification`, 400 problem), `GET /notifications?accountId=`, `GET
  /statements/{accountId}?month=YYYY-MM` (`text/plain` + `Content-Disposition`). Express imports the generated model
  types with `import type` only (`NewNotification`, `Notification`, `NotificationType`), so they are erased before Node
  resolves anything; a `satisfies` line ties the runtime list of types to the generated union.
- **Code:** `src/main.ts` (`createApp().listen(PORT ?? 3001)`, SIGINT/SIGTERM → `server.close`), `src/app.ts`
  (`createApp(store)`: `x-powered-by` off, `correlation` middleware FIRST, `express.json()`, `/health`,
  `/notifications` router, `/statements` router, `notFound`, `errorHandler` last), `src/routes/notifications.ts`
  (hand validation → 400 problem with `errors[]`), `src/routes/statements.ts` (money summed in integer cents with
  `BigInt`; `res.attachment(…)`), `src/middleware/errors.ts` (`ValidationError`, `notFound`, 4-argument
  `errorHandler` emitting `application/problem+json`), `src/middleware/correlation.ts` (validates or generates
  `X-Request-Id`, echoes it, logs `[id] METHOD url -> status` on `finish`), `src/store.ts` (in-memory
  `NotificationStore`). No authentication (deliberate scope limit, stated in the lessons).
- **Nx project (`apps/notifications/project.json`), hand-written `nx:run-commands` targets** (no Nx Node/Express
  generator: it forces webpack or adds dependencies, see D-P2M-01 and B-P2M-01):
  - `build` (cached, `dependsOn: ["^generate-ts"]`): `tsc -p apps/notifications/tsconfig.app.json` (type-check only,
    `noEmit`), then the preinstalled `esbuild` → one ESM bundle `dist/apps/notifications/main.mjs`
    (`--packages=external`).
  - `serve` (continuous): `node --watch apps/notifications/src/main.ts`. Node 24 runs TypeScript directly (type
    stripping), hence `.ts` import extensions, `erasableSyntaxOnly`, `verbatimModuleSyntax`.
  - `test` (cached): `vitest run --config apps/notifications/vitest.config.mts` (supertest against `createApp()`).
  - `lint`: inferred by `@nx/eslint/plugin`.

### 1.6 End-to-end tests (Playwright, L44)
- `apps/ledger-web-e2e` has a `project.json` with tags and `implicitDependencies` on `ledger-web`, `ledger-api`,
  `notifications`, and **no targets**: `@nx/playwright/plugin` infers a cached `e2e` target (`playwright test`) from
  `playwright.config.mts`. The config must be `.mts` (with `.ts`, Nx 24 loads it as ESM under type stripping and fails
  on `__dirname`).
- Config: `nxE2EPreset(import.meta.dirname, …)`, one worker, Chromium only, `baseURL http://localhost:14200`, and
  **three `webServer` entries**, all `reuseExistingServer: false`: Express `node apps/notifications/src/main.ts` on
  13001; `./mvnw -pl ledger-app -am spring-boot:run` on 18080 with
  `--ledger.notifications.base-url=http://localhost:13001`; `nx serve ledger-web --configuration=e2e` on 14200.
- `src/transfer.spec.ts` (5 serial tests through page objects `LoginPage`, `TransferPage`, `AccountPage`): guard
  redirect, wrong password, alice sends 40.00 to bob (201, same `X-Request-Id` on request and response, receipt),
  balances and notifications on both sides, and a 5000 transfer bob cannot afford that shows an alert and changes nothing. Real run: `5 passed (12.8s)`.

### 1.7 Maven-side settings and release (L39, L46)
- `apps/ledger-api/.mvn/maven.config` (one argument per line): `--no-transfer-progress`, `-s`, `.mvn/settings.xml`.
  Paths resolve against the directory Maven is started in; every course command runs from `apps/ledger-api` (Nx
  targets set `cwd`).
- `apps/ledger-api/.mvn/settings.xml`: one mirror, id `ledger-central-mirror`, `mirrorOf central`, URL Central's own
  `https://repo.maven.apache.org/maven2` (the mechanism is real; no other repository is reachable here). `-s` replaces
  the user settings file for these builds.
- Release as taught: `versions:set -DnewVersion=1.0.0` → `deploy -DaltDeploymentRepository=local::file:target/staging-repo`
  → `versions:set -DnewVersion=1.1.0-SNAPSHOT` → deploy again (timestamped snapshot files). The parent POM sets
  `maven.install.skip=true`, so `deploy` never installs Ledger into `~/.m2`; Maven still writes 24 small bookkeeping
  files (`maven-metadata-local.xml`, `.sha1`, `resolver-status.properties`) under `~/.m2/repository/dev/ledger`, with no
  jar or POM.
- `@nx/maven` (experimental) stays registered after L39 with `targetNamePrefix: "mvn-"`. Its analyzer uses the system
  `mvn` (no wrapper at the workspace root) and does not read `apps/ledger-api/.mvn/`. Its inferred phase targets depend
  on `mvn-install`, which would install Ledger into `~/.m2`, so the course never runs them (B-P2N-01).

### 1.8 Ledger targets at a glance
| Command | Effect |
|---|---|
| `npx nx serve notifications` / `ledger-api` / `ledger-web` | the three dev processes (3001 / 8080 / 4200) |
| `npx nx run-many -t lint test --exclude=ledger-api` | ESLint + Vitest for every TypeScript project |
| `npx nx test ledger-api` | `./mvnw -B -ntp test` (whole reactor) |
| `npx nx e2e ledger-web-e2e` | Playwright, three servers on 13001 / 18080 / 14200 |
| `npx nx build notifications` | `dist/apps/notifications/main.mjs` |
| `npx nx run ledger-api:package-prod` | builds `ledger-web`, then `./mvnw -Pprod -DskipTests package` → one jar with the SPA (not cached) |

### 1.9 Runtime ports
| Service | Port |
|---|---|
| Course UI + helper server | 4300 |
| code-server (embedded IDE) | 4310 |
| Angular dev server | 4200 (e2e: 14200) |
| Spring Boot API | 8080 (e2e: 18080) |
| Express notifications | 3001 (e2e: 13001) |

---

## 2. The course platform

```
 npm start (root)  ──►  scripts/start.mjs
                         ├─ Node guard: re-exec under nvm Node 24 if the running Node is unsupported (Homebrew 23)
                         ├─ env: JAVA_HOME (Homebrew JDK 25 → 21 → java_home), nvm Node first on PATH, CI=true, NX_DAEMON=false
                         ├─ first run: npm install (root), npm install + ng build (course/ui → course/ui/dist)
                         ├─ starts course/server (Express 5 via tsx, 127.0.0.1:4300): course UI + JSON API + SSE check streams
                         │    ├─ creates practice/ from reference@lesson-01-start if missing (git archive, git init, tag, npm install)
                         │    └─ spawns code-server --auth none on 127.0.0.1:4310, folder practice/
                         │       (binary + user data + extensions in ~/.local/share/ledger-course/ide)
                         └─ opens http://localhost:4300/lesson/01 (first run) or the dashboard
```

### 2.1 Repos and state
- `reference/` — the answer key, an independent git repo (git-ignored by the course repo); tags `lesson-NN-start` /
  `lesson-NN-solution` for all <!--n:tasks-->51<!--/n--> lessons with a task (<!--n:tags-->102<!--/n--> tags; reading-only lessons have none); lesson 10's tags on branch `maven-lab` (from `lesson-09-solution`).
  `scripts/verify-all.sh` walks the tags in git worktrees under `.course-state/verify/` and asserts fail@start /
  pass@solution / earlier lessons still pass. Lesson order (and so the "previous lesson" of every start delta) comes
  from `course/content/curriculum.json` (<!--n:lessons-->52<!--/n--> lessons in <!--n:phases-->8<!--/n--> phases; since the 2026-12-22 renumbering the lesson numbers follow that order). `startBaseRef()` in `course/server/src/curriculum.ts` skips
  reading-only lessons when it looks for the previous solution.
- `practice/` — the learner's repo: a copy of `reference@lesson-01-start` with fresh history. The helper server never
  rewrites learner commits; it commits (author "Ledger Course") only on start-lesson and apply-solution, and tags
  `lesson-NN-start`.
- `.course-state/` (git-ignored): `progress.json` (`{ currentLesson, lessons: { "NN": { status, startedAt, passedAt,
  lastCheck: { at, passed, total }, hintsUsed, quiz: { score, total, answers, at }, revealedAt } } }`),
  `settings.json`, `highlights/<NN>.json`, `logs/code-server.log`, plus build-time artefacts (verify worktrees, review
  and fact-check reports, link-check cache).
- Remotes: course → `github.com/Ashhab95/ledger-course`; answer key → `github.com/Ashhab95/ledger-course-answer-key`
  (both private; `scripts/push.sh`).

### 2.2 Helper server API (`course/server`, Express 5, TypeScript via tsx)
| Endpoint | Purpose |
|---|---|
| `GET /api/health` · `GET /api/curriculum` · `GET /api/progress` · `GET /api/map` | health; phases + lessons + status (incl. `revealed`, `unaided`); aggregate progress; Ledger map with built parts |
| `GET /api/setup/status` · `POST /api/setup/prepare` · `GET /api/repo/status` | practice/ creation state; create it; repo state |
| `GET /api/lessons/:id` | rendered lesson HTML, frontmatter, files, quiz (without answers); sets the current lesson unless `?track=0` |
| `POST /api/lessons/:id/start` | applies the delta `lesson-<prev in order>-solution → lesson-NN-start` to practice/: check files (`src/test/**`, `*.spec.*`, `checks/**`) always taken from the course, new files copied, modified files `git apply --3way` (fallback: overwrite, learner copy kept as `.orig`); commit + tag |
| `GET /api/lessons/:id/check` (SSE) | runs `checks.json` in practice/ after `source scripts/env.sh`; streams per-check results; records `lastCheck` and marks the lesson passed |
| `GET /api/lessons/:id/hints/:level` | hint 1–3 (records usage) |
| `GET /api/lessons/:id/compare` | per-file verdicts practice/ vs `lesson-NN-solution` (solution delta + frontmatter `files`; check, generated and git-ignored files excluded; whitespace-insensitive): matches / valid alternative / differs and a check fails / missing / extra |
| `POST /api/lessons/:id/reveal` `{confirm}` | both versions + `git diff --no-index` per file; records `revealedAt` |
| `GET /api/lessons/:id/diff` | `git diff lesson-NN-start lesson-NN-solution` in reference/ as structured hunks |
| `POST /api/lessons/:id/solution/apply` `{confirm}` · `POST …/solution/apply-file` `{confirm, path}` | copy the solution (whole lesson, or one file) into practice/; records `revealedAt` |
| `POST /api/lessons/:id/reset` `{confirm}` | `git reset --hard lesson-NN-start && git clean -fd` in practice/ |
| `POST /api/quiz/:id` | grades answers, returns per-option explanations |
| `GET /api/highlights` · `GET/PUT/DELETE /api/lessons/:id/highlights` | highlights and notes per lesson |
| `GET/PUT /api/settings` · `POST /api/settings/reset` | Settings page values (sanitised, clamped); PUT also applies the IDE font size |
| `GET /api/ide/status` · `POST /api/ide/start` · `POST /api/ide/open` · `POST /api/ide/theme` · `POST /api/ide/open-desktop` | code-server health and restart; open a file (CLI first, iframe URL fallback); switch Dark Modern (OLED overrides) / Light Modern; open practice/ in desktop VS Code |

CLI twins: `npm run check -- NN [--repo practice] [--only id] [--json]` (`scripts/check.mjs`, same check runner;
defaults to `--repo reference`) and `npm run compare -- NN` (`course/server/src/compare-cli.ts`, same comparison as the
UI, text output, uses the last recorded check result). Env overrides: `LEDGER_PORT`, `LEDGER_IDE_PORT`,
`LEDGER_NO_IDE=1`, `LEDGER_REFERENCE_DIR`, `LEDGER_PRACTICE_DIR`, `LEDGER_STATE_DIR`, `LEDGER_IDE_HOME`.

### 2.3 Course UI (`course/ui`, Angular 22 standalone, zoneless)
- **Design:** modelled on the angular.dev docs layout, without its brand. Flat and typographic: solid surfaces,
  hairline borders, small radii, no translucency or backdrop blur (the only translucent colour is the scrim behind
  modal dialogs). Two first-class themes with the same structure: dark (the default) is **true black** — page, rail,
  sidebar, reading column, code blocks and the IDE's editor and side bar are `#000000`, separated by `#262626`
  hairlines — and light is white with ink text. Accent colours from the learner's notes (crimson / blue). System font
  stacks only. Contrast is AA in both themes (token pairs ≥ 4.5:1; light code-token colours darkened server-side).
  The screenshot tool asserts `rgb(0, 0, 0)` on the large dark surfaces.
- **Routes:** `/` dashboard (phases, passed, "Solved unaided", Continue, the Ledger architecture map drawn with the
  diagram kit and lit by progress), `/lesson/:id`, `/settings`.
- **Chrome:** slim rail (Course, Lessons, Settings; shortcuts and the theme toggle dark → light → match system at the
  bottom); collapsible phases → lessons sidebar; main column.
- **Lesson page:** header (number, title, accent rule, status chips, Highlighter toggle, **Check my work**); three
  right-pane modes as pill tabs (`?pane=toc|build|ide`): *On this page* (wide column + scroll-tracking contents +
  Highlights & notes), *Build* (build drawer docked: Task / Hints / Checks / Solution), *IDE* (resizable split, width
  remembered; build tools as a sheet over the editor; the lesson list folds away below 1800px so the lesson keeps
  ~700px on a 14-inch screen). The code-server iframe stays mounted when hidden. Theme and font size reach a running editor through the `course/ide-bridge` extension (the web workbench does not re-read `settings.json` from disk).
- **Check my work → Reveal solution:** streamed checks, then the file-by-file comparison with no solution code; a
  separate confirmed **Reveal solution…** shows per-file diffs with *Apply solution to this file*, *Apply whole
  solution*, *Reset to lesson start*. Revealed lessons are marked on the dashboard.
- **Settings (`/settings`):** theme, reduce motion; reading font (system sans / serif / a locally installed
  dyslexia-friendly font), reading size, code size, line height, column width, "Your turn" solutions expanded;
  highlights (default colour, show/hide, clear a lesson); IDE open by default, IDE follows the course theme, IDE font
  size; reset. Applied as CSS custom properties / data attributes on `<html>`, cached in `localStorage`
  (`ledger-course.settings`, read by an inline script before first paint) and saved through the server. Sizes left at
  "Auto" follow the viewport: text 17px (≤ 1700px wide) / 18px / 22px (≥ 2200px), code 15/16px, text measure
  1100/1200px, with a 1440px wide track for code, tables and question cards on a 27-inch screen.
- **Motion:** route changes use `withViewTransitions()` (rail and sidebar stay; the main column fades out ~170 ms and
  rises in ~300 ms, `cubic-bezier(0.32, 0.72, 0, 1)`), with a CSS fallback; pane switches, sheets, dialogs, toasts,
  the highlight popover, the reveal list and Your-turn solutions animate with transform/opacity only; the pill and rail
  indicators slide. Scroll position is restored on back/forward. `prefers-reduced-motion` and Settings → Reduce motion
  turn it off.
- **Highlighting:** select text → popover (yellow / green / blue / pink, Add note, Copy); click a highlight to
  recolour, edit the note or remove; `⌥H` highlights with the last colour; a Highlighter mode. Anchors are text quote +
  32-character prefix/suffix + block index/offset (`highlights/anchoring.ts`), so highlights survive reloads and lesson
  edits; unresolvable ones are listed as orphans. Works in prose, lists, tables and boxes, not in figures or code
  blocks. Stored per lesson by the server (`.course-state/highlights/`), cached in `localStorage`; export as Markdown.
- **Shortcuts:** `⌘/Ctrl+Enter` check, `⌘/Ctrl+⇧+→/←` next/previous lesson, `⌘/Ctrl+⇧+H` next hint, `⌥H` highlight,
  `⌘/Ctrl+⇧+B` build drawer, `⌘/Ctrl+⇧+S` sidebar, `?` list, `Esc` closes the list or popover. They cannot be caught
  while the cross-origin IDE iframe has focus; the pane says so.
- **Target screens:** 2560×1440 (27-inch) and 1512×982 (14-inch MacBook Pro), sanity-checked at 1280×800.

### 2.4 Diagram kit (`course/diagrams`) — shared by lessons and the dashboard
- TypeScript, zero runtime deps: `renderDiagram(spec)`, `validateDiagram(spec)`, `renderDiagramSafe`. Types: `boxes`,
  `stack`, `timeline`, `panels`, `tree`, `compare`, `sequence` (lifelines, messages, activation bars). Extras: numbered
  step badges, curved edges and self-loops, links between panels, `sub` lines, compact size, one accent per figure /
  panel / compare side, backtick spans as monospace. Auto-corrections (widen nodes, lift pills, shift instead of clip)
  are reported as validator warnings. Writer reference: `course/diagrams/README.md`.
- Colours are CSS variables in `course/diagrams/palette.css` for both themes, with the course-wide role fills (pale
  blue frontend, pale green backend, pale violet build tooling, pale grey infra, pale red failure, crimson for the one
  thing taught, slate for annotations). The SVG scales with the reading text size (viewBox scaling) and shrinks to fit
  the column; nothing scrolls sideways.
- Used in two places: the helper server turns ```` ```diagram ```` fences into inline SVG + "Figure N.M — caption" +
  the "Look at …" paragraph; the dashboard renders the `architecture` view of the standing map with built parts
  highlighted.
- **The standing map** (`course/content/_shared/map.json`, drawn by `type: "map"`): one shared description of Ledger
  in five views. `stack` (what sits on what), `click-path` (the path of one click), `workspace` (what lives where on
  disk) and `services` (the programs and the contract between each pair) are lesson-width; `architecture` is the
  dashboard's wide map. A lesson figure only names a view, the ONE part to highlight and `builtThrough`; parts built by
  later lessons are drawn dashed, and parts marked `optional` (or arrows with `lessons`) are left out entirely until
  their lesson, so the map can grow without changing an earlier lesson's figure. `course/content/_shared/MAP-CHANGES.md`
  lists the parts per view; `npx tsx course/tools/map-preview.mjs --out <dir>` draws every view at each step.

### 2.5 Lesson content package (`course/content`)
```
course/content/curriculum.json         phases[] (ordered lesson ids = THE reading order) + lessons{ id → slug, title, code? }
course/content/_shared/map.json        the standing map (views × parts); MAP-CHANGES.md lists the part ids
course/content/lessons/NN-slug/
  lesson.md      frontmatter {id, slug, title, phase, minutes, concepts:[{name,url}], files:[], prereqs:[], figures}
                 + format: 3, optional task: none, deferred:[{what, where: "lesson NN" | "lookup"}].
                 Body in format 3 (CLAUDE.md "INTUITION FIRST"): a lead paragraph (where the app stands, what this lesson
                 adds) → the standing map with this lesson's part highlighted → plain ## sections, one idea each, with
                 figures, :::keyidea, :::worked, :::yourturn (question --- solution, collapsed), :::trap, :::tryit
                 (Predict first / Where to look) → "## Your task" with one :::recipe (absent when task: none)
                 → ## Takeaways (3) → ## Suggested reading. The server appends "Parked for later" from `deferred`:
                 each item links to the lesson that picks it up, or reads "look it up when needed" for `where: lookup`.
                 Also :::jargon :::definition :::docs <url> :::intuition. Figures and boxes are numbered per lesson (17.3).
                 A reading-only lesson (curriculum entry `"code": false`, or `task: none`) has no tags, checks or reveal.
  quiz.json      3–5 questions, an explanation for every option
  hints.json     levels 1–3, progressive
  checks.json    { checks: [{ id, title, cwd, cmd, timeoutSec }] }   cwd relative to the repo root; run after scripts/env.sh
  checks/        course-owned check scripts (structural checks in Node)
  NOTES.md       the answer-key builder's and writer's notes: deltas, real output, deviations, unverified claims
```
- Checks are course-owned files: JUnit tests tagged `@Tag("lesson-NN")` (run reactor-wide from `apps/ledger-api`,
  ending with `scripts/surefire-ran.mjs` so a `-Dgroups` filter cannot pass vacuously), Angular specs
  `*.lesson-NN.spec.ts` (workspace-wide `nx run-many -t test`), and Node scripts in `checks/`.
- Tools (`course/tools`): `validate-content.mjs` (`npm run validate`: frontmatter, directives, quiz/hints/checks
  schema, diagram specs, links, answer-key files), `render-check.mjs` (`npm run render-check`: every figure on the real
  lesson page at 2560×1440 and 1512×982, IDE pane open and closed, both themes, min/max column widths; fails on
  clipping, overlap or sideways scroll), `screenshots.mjs`, `motion-check.mjs`.
