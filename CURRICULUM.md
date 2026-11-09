# CURRICULUM — Ledger: full-stack web development by building one bank

37 lessons in 8 phases. Every lesson adds exactly one step to the same app and is structured NeetCode-style:
**1–2 pages of explanation → one implementation step → automated checks → 3–5 quiz questions.**
Lesson IDs are stable (`NN`), git tags in `reference/` are `lesson-NN-start` and `lesson-NN-solution`.
Doc links were verified live on 2026-11-08 (Angular 22.2 · Nx 24.0 · Spring Boot 4.1.2 · Spring Framework 7.0 ·
Spring Security 7.1 · Maven 3.9.15 · openapi-generator 7.27 · springdoc 3.2 · Express 5.3).

Legend for each lesson: **Concepts** (with official docs) · **Step** (what the learner implements) · **Files** · **Checks** · **Prereqs**.
A "check file" is a test the start tag already contains (JUnit `@Tag("lesson-NN")`, Vitest `*.lesson-NN.spec.ts`, or a small Node script).

---

## Phase 1 — Backend foundations: Maven and Spring Boot core (L01–L07)
*Goal: a running Spring Boot API with accounts in memory, properly configured, validated, and split into a Maven reactor.*

### L01 · The POM: your project's contract with Maven
- **Concepts:** what Maven is (build tool + dependency manager; Python analogy: `pyproject.toml` + `pip` + a lifecycle runner), POM anatomy (`modelVersion`, coordinates `groupId:artifactId:version`, `packaging`), inheriting `spring-boot-starter-parent`, `<modules>` and aggregator vs parent, `<properties>` (`java.version`), the Maven Wrapper (`mvnw`, `.mvn/wrapper/maven-wrapper.properties`, why pin Maven), the local repo `~/.m2/repository`, `help:effective-pom`. Minimal Nx orientation: this repo is an Nx workspace; `apps/`, `libs/`, `project.json` targets wrap `./mvnw` so `nx run ledger-api:build` works.
  Docs: https://maven.apache.org/guides/introduction/introduction-to-the-pom.html · https://maven.apache.org/pom.html · https://maven.apache.org/guides/getting-started/index.html · https://maven.apache.org/wrapper/ · https://docs.spring.io/spring-boot/maven-plugin/using.html · https://docs.spring.io/spring-boot/reference/using/build-systems.html · https://nx.dev/docs/getting-started/how-nx-works
- **Step:** create the parent POM `apps/ledger-api/pom.xml` (packaging `pom`, parent `spring-boot-starter-parent:4.1.2`, `dev.ledger:ledger-api:0.1.0-SNAPSHOT`, `<java.version>21</java.version>`, module `ledger-app`) and the module POM `apps/ledger-api/ledger-app/pom.xml` (jar, parent `ledger-api` via `relativePath`). No Java yet. Run `./mvnw validate` and `./mvnw help:effective-pom`.
- **Files:** `apps/ledger-api/pom.xml`, `apps/ledger-api/ledger-app/pom.xml` (wrapper files `mvnw`, `.mvn/wrapper/*` and `apps/ledger-api/project.json` are provided at start).
- **Checks:** `./mvnw -q validate` exits 0 · effective POM contains `spring-boot-dependencies` import and `maven.compiler.release=21` · parent POM lists module `ledger-app` · module POM's parent is `dev.ledger:ledger-api` (Node check script parses XML).
- **Prereqs:** none.

### L02 · Your first Spring Boot application
- **Concepts:** what Spring Boot adds to Spring (opinionated auto-configuration, starters, embedded server, executable jar), starters in Boot 4 (`spring-boot-starter-webmvc`; `-web` is deprecated — *Boot 3→4 change*), `@SpringBootApplication`, `SpringApplication.run`, the Maven **build lifecycle** (`validate → compile → test → package → verify → install → deploy`; plugins bind goals to phases), `spring-boot-maven-plugin` `repackage`, `-DskipTests`, `application.yaml`.
  Docs: https://docs.spring.io/spring-boot/reference/using/build-systems.html · https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html · https://docs.spring.io/spring-boot/reference/using/auto-configuration.html · https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html · https://docs.spring.io/spring-boot/maven-plugin/packaging.html · https://docs.spring.io/spring-boot/maven-plugin/run.html · https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide
- **Step:** add `spring-boot-starter-webmvc` and `spring-boot-starter-test` (test scope) to `ledger-app`; create `dev.ledger.LedgerApplication`; `src/main/resources/application.yaml` with `spring.application.name: ledger`; run `./mvnw -pl ledger-app spring-boot:run`, then `./mvnw package` and `java -jar`.
- **Files:** `ledger-app/pom.xml`, `ledger-app/src/main/java/dev/ledger/LedgerApplication.java`, `ledger-app/src/main/resources/application.yaml`.
- **Checks:** check file `LedgerApplicationTests` (`@SpringBootTest`, `@Tag("lesson-02")`) passes · `./mvnw -q -DskipTests package` produces `ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar` containing `BOOT-INF/classes/dev/ledger/LedgerApplication.class`.
- **Prereqs:** L01.

### L03 · Inversion of Control: beans, the ApplicationContext and dependency injection
- **Concepts:** IoC and the container, `ApplicationContext`, what a bean is, stereotype annotations (`@Component`, `@Service`, `@Repository`), component scanning from the main class's package, **constructor injection** (and why field injection is discouraged), `@Configuration` + `@Bean`, **bean scopes** (singleton default, prototype, request/session), **lifecycle** (`@PostConstruct`/`@PreDestroy`, `InitializingBean`, order of callbacks), `ApplicationRunner`, testing without Spring (plain `new` with fakes) vs `@SpringBootTest`. Python comparison: FastAPI `Depends`, manual composition roots.
  Docs: https://docs.spring.io/spring-framework/reference/core/beans/introduction.html · https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html · https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html · https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html · https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html · https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html · https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html · https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html
- **Step:** create `dev.ledger.account.Account` (id, ownerName, balance `BigDecimal`, openedAt), `AccountRepository` interface, `InMemoryAccountRepository` (`@Repository`, `ConcurrentHashMap`), `AccountService` (`@Service`, constructor-injected repo + `Clock`), `LedgerConfig` (`@Configuration`, `@Bean Clock clock()`), `DemoDataLoader` (`ApplicationRunner`, seeds two accounts, `@PostConstruct` log line).
- **Files:** `ledger-app/src/main/java/dev/ledger/account/{Account,AccountRepository,InMemoryAccountRepository,AccountService}.java`, `dev/ledger/config/LedgerConfig.java`, `dev/ledger/DemoDataLoader.java`.
- **Checks:** `AccountServiceTest` (pure unit test with a fake repo, `@Tag("lesson-03")`) · `BeanWiringTest` (`@SpringBootTest`: beans exist, `Clock` bean present, `AccountService` is a singleton — same instance twice from the context, demo data seeded).
- **Prereqs:** L02.

### L04 · REST controllers: exposing accounts over HTTP
- **Concepts:** REST resource design (nouns, plural, status codes, `Location` header), `@RestController`, `@RequestMapping`/`@GetMapping`/`@PostMapping`, `@PathVariable`, `@RequestBody`, `ResponseEntity`, DTO records vs domain objects, JSON with **Jackson 3** (`tools.jackson.*`, *Boot 3→4 change*), `@WebMvcTest` slice (module `spring-boot-webmvc-test`, *Boot 4 module split*), `MockMvcTester`, `@MockitoBean` (replaces `@MockBean`). Python comparison: FastAPI path operations and Pydantic models.
  Docs: https://docs.spring.io/spring-boot/reference/web/servlet.html · https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html · https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html · https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html · https://docs.spring.io/spring-boot/reference/features/json.html
- **Step:** `AccountController` under `/api/accounts`: `GET /api/accounts`, `GET /api/accounts/{id}`, `POST /api/accounts` (201 + Location) with `OpenAccountRequest` and `AccountResponse` records and a small mapper.
- **Files:** `dev/ledger/account/web/{AccountController,AccountResponse,OpenAccountRequest}.java`.
- **Checks:** `AccountControllerTest` (`@WebMvcTest` + `@MockitoBean AccountService`, `@Tag("lesson-04")`): list returns JSON array, get returns fields, post returns 201 with Location.
- **Prereqs:** L03.

### L05 · Configuration and profiles
- **Concepts:** externalized configuration and its precedence order, `application.yaml`, **profiles** and `application-{profile}.yaml`, `spring.profiles.active`, type-safe `@ConfigurationProperties` records (constructor binding, `@DefaultValue`), `@ConfigurationPropertiesScan`, relaxed binding and env vars (`LEDGER_BANK_NAME`), `@Value` vs properties classes, `--debug` conditions report (seeing auto-configuration decide), `spring-boot.run.profiles`.
  Docs: https://docs.spring.io/spring-boot/reference/features/external-config.html · https://docs.spring.io/spring-boot/reference/features/profiles.html · https://docs.spring.io/spring-boot/reference/using/auto-configuration.html · https://docs.spring.io/spring-boot/maven-plugin/run.html
- **Step:** `LedgerProperties` record (`ledger.bank-name`, `ledger.currency`, `ledger.limits.daily-transfer`), register via `@ConfigurationPropertiesScan`, `GET /api/bank` returning bank info, `application-dev.yaml` overriding the bank name, default profile set to `dev` for `spring-boot:run` via the plugin's `<profiles>`.
- **Files:** `dev/ledger/config/LedgerProperties.java`, `dev/ledger/bank/BankController.java`, `application.yaml`, `application-dev.yaml`, `ledger-app/pom.xml`.
- **Checks:** `LedgerPropertiesTest` (`@SpringBootTest(properties="ledger.bank-name=Test Bank")` binds; nested limits bound; `@ActiveProfiles("dev")` picks dev value) · `BankControllerTest` (`@Tag("lesson-05")`).
- **Prereqs:** L04.

### L06 · Validation and error handling with ProblemDetail
- **Concepts:** Bean Validation (`jakarta.validation`: `@NotBlank`, `@DecimalMin`, `@Valid`; Pydantic analogy), `spring-boot-starter-validation`, RFC 9457 Problem Details, `spring.mvc.problemdetails.enabled`, `@RestControllerAdvice` extending `ResponseEntityExceptionHandler`, domain exceptions → status codes (404, 422), `ProblemDetail` properties (`type`, `errors`), why not leak stack traces.
  Docs: https://docs.spring.io/spring-boot/reference/web/servlet.html (Error Handling) · https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html · https://docs.spring.io/spring-boot/reference/io/validation.html · https://jakarta.ee/specifications/bean-validation/3.1/ · https://www.rfc-editor.org/rfc/rfc9457
- **Step:** add `spring-boot-starter-validation`; annotate `OpenAccountRequest`; `@Valid` in the controller; `AccountNotFoundException`; `ApiExceptionHandler` (`@RestControllerAdvice extends ResponseEntityExceptionHandler`) producing `ProblemDetail` for 404 and for validation failures (`errors` list of `field: message`); enable `spring.mvc.problemdetails.enabled`.
- **Files:** `dev/ledger/account/web/OpenAccountRequest.java`, `dev/ledger/account/AccountNotFoundException.java`, `dev/ledger/web/ApiExceptionHandler.java`, `application.yaml`, `ledger-app/pom.xml`.
- **Checks:** `ApiErrorsTest` (`@WebMvcTest`, `@Tag("lesson-06")`): blank owner → 400 `application/problem+json` with `errors[0].field == "ownerName"`; unknown id → 404 problem with `title`; malformed JSON → 400 problem.
- **Prereqs:** L04, L05.

### L07 · The Maven reactor: multi-module builds, scopes and dependency conflicts
- **Concepts:** why split modules (compile-time boundaries, reuse, faster partial builds), the **reactor** (module build order from inter-module dependencies), `${project.version}` and `<dependencyManagement>` for internal artifacts, **dependency scopes** (`compile`, `provided`, `runtime`, `test`), **transitive dependencies**, mediation ("nearest wins") and `dependency:tree -Dverbose`, fixing conflicts with `dependencyManagement`/exclusions, BOMs (`spring-boot-dependencies` is one), `-pl`, `-am`, `-amd`, `-Dtest=Class#method`, `-o` offline, `install` and why the reactor avoids it.
  Docs: https://maven.apache.org/guides/mini/guide-multiple-modules.html · https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html · https://maven.apache.org/guides/introduction/introduction-to-optional-and-excludes-dependencies.html · https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html · https://maven.apache.org/surefire/maven-surefire-plugin/examples/single-test.html
- **Step:** create module `ledger-core` (domain: `Account`, `AccountRepository`, `AccountService`, `AccountNotFoundException`, `LedgerProperties`) and make `ledger-app` depend on it; manage the internal version in the parent's `dependencyManagement`; add `org.apache.commons:commons-text` to both modules with different versions and resolve the conflict by pinning it in `dependencyManagement` (then use `WordUtils.capitalizeFully` for owner names); run `./mvnw -pl ledger-app -am test` and `./mvnw -pl ledger-app dependency:tree`.
- **Files:** `apps/ledger-api/pom.xml`, `ledger-core/pom.xml`, `ledger-core/src/main/java/dev/ledger/...` (moved), `ledger-app/pom.xml`.
- **Checks:** reactor has modules `ledger-core, ledger-app` · `ledger-app` depends on `ledger-core` · `./mvnw -q -pl ledger-app -am test -Dgroups=lesson-07` passes (`ReactorSmokeTest` in ledger-app, `AccountServiceTest` moved to ledger-core) · `dependency:tree` for `ledger-app` shows exactly one `commons-text` version equal to the parent's managed version (Node script parses output).
- **Prereqs:** L03, L06.

---

## Phase 2 — Persistence: JPA, Flyway, transactions and money (L08–L12)
*Goal: accounts and a transaction ledger in H2 (PostgreSQL mode), migrated by Flyway, with safe deposits and transfers.*

### L08 · Spring Data JPA and H2
- **Concepts:** ORM and JPA vs Hibernate, `@Entity`/`@Id`/`@GeneratedValue`, `@Column(precision, scale)` for money, repositories (`JpaRepository`), **derived queries**, `@DataJpaTest` (module `spring-boot-data-jpa-test`, rollback per test), H2 in-memory with `MODE=PostgreSQL`, `spring.jpa.open-in-view=false`, `spring.jpa.show-sql`, `ddl-auto` (temporary `create-drop`), Boot's embedded-DB auto-configuration backing off when you set a URL. Python comparison: SQLAlchemy models/sessions.
  Docs: https://docs.spring.io/spring-boot/reference/data/sql.html · https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html · https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html · https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html · https://www.h2database.com/html/features.html
- **Step:** add `spring-boot-starter-data-jpa` and `com.h2database:h2` (runtime) to `ledger-core`; turn `Account` into an entity; `AccountRepository extends JpaRepository<Account, Long>` with `findByOwnerNameIgnoreCase`; delete `InMemoryAccountRepository`; datasource URL `jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH`; `open-in-view=false`.
- **Files:** `ledger-core/pom.xml`, `dev/ledger/account/{Account,AccountRepository}.java`, `ledger-app/src/main/resources/application.yaml`, `ledger-core/src/test/resources/application.yaml`.
- **Checks:** `AccountRepositoryTest` (`@DataJpaTest`, `@Tag("lesson-08")`): save/find round-trip keeps 4-decimal scale, derived query ignores case · `BeanWiringTest` still passes · `InMemoryAccountRepository` no longer exists.
- **Prereqs:** L07.

### L09 · Schema migrations with Flyway
- **Concepts:** why migrations beat `ddl-auto` (deterministic, reviewable, versioned), `spring-boot-starter-flyway` (*Boot 4: Flyway now needs its own starter*), `V<version>__<name>.sql` naming and `classpath:db/migration`, `flyway_schema_history`, `ddl-auto=validate`, `{vendor}` locations, test-only migrations in `src/test/resources`, baseline for existing DBs, immutability of applied migrations.
  Docs: https://docs.spring.io/spring-boot/how-to/data-initialization.html · https://documentation.red-gate.com/flyway/flyway-concepts/migrations · https://documentation.red-gate.com/flyway/flyway-concepts/migrations/migration-command-naming-patterns
- **Step:** add `spring-boot-starter-flyway`; `V1__create_accounts.sql`, `V2__seed_demo_accounts.sql`; set `spring.jpa.hibernate.ddl-auto: validate`; delete `DemoDataLoader`.
- **Files:** `ledger-core/pom.xml`, `ledger-core/src/main/resources/db/migration/V1__create_accounts.sql`, `V2__seed_demo_accounts.sql`, `application.yaml`.
- **Checks:** `FlywayMigrationTest` (`@SpringBootTest`, `@Tag("lesson-09")`): `Flyway.info().applied().length == 2`, table `accounts` has columns `id, owner_name, balance(19,4), opened_at`, two seeded rows · `ddl-auto` is `validate` (property assertion) · `DemoDataLoader` removed.
- **Prereqs:** L08.

### L10 · Deposits, `@Transactional` and money as BigDecimal
- **Concepts:** ACID in one method, `@Transactional` via proxies (self-invocation gotcha, public methods, rollback on `RuntimeException` by default, `rollbackFor`), propagation (REQUIRED vs REQUIRES_NEW), read-only transactions, the **double-entry-ish ledger** (balance + transaction rows written atomically), `BigDecimal` scale/rounding (`RoundingMode.HALF_EVEN`), why never `double` for money, `@MockitoSpyBean` to force a failure in a test.
  Docs: https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html · https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html · https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html · https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html
- **Step:** `Transaction` entity (`id, account_id, type [DEPOSIT, TRANSFER_IN, TRANSFER_OUT], amount, balance_after, occurred_at, reference`), `V3__create_transactions.sql`, `TransactionRepository`, `Money` helper (scale 4, HALF_EVEN), `AccountService.deposit(accountId, amount)` annotated `@Transactional`, `POST /api/accounts/{id}/deposits` → 201 `TransactionResponse`, validation `@DecimalMin("0.01")`.
- **Files:** `dev/ledger/transaction/{Transaction,TransactionType,TransactionRepository}.java`, `dev/ledger/money/Money.java`, `AccountService.java`, `db/migration/V3__create_transactions.sql`, `dev/ledger/account/web/{DepositRequest,TransactionResponse}.java`, `AccountController.java`.
- **Checks:** `DepositServiceTest` (`@SpringBootTest`, `@Tag("lesson-10")`): deposit raises balance and writes one `DEPOSIT` row with `balance_after`; with a spied `TransactionRepository` throwing on save the balance is unchanged (rollback) · `DepositControllerTest`: 201 and 400 for `0.00`.
- **Prereqs:** L09.

### L11 · Transfers and locking
- **Concepts:** lost updates and race conditions, isolation levels, **optimistic locking** (`@Version`, `OptimisticLockingFailureException`) vs **pessimistic locking** (`@Lock(PESSIMISTIC_WRITE)`, `SELECT … FOR UPDATE`), deadlocks and consistent lock ordering, invariants (no negative balance), 422 for business-rule violations, idempotency keys (concept only), testing concurrency with an `ExecutorService`.
  Docs: https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html · https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html · https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2#locking-and-concurrency
- **Step:** `V4__add_account_version.sql` + `@Version` on `Account`; `AccountRepository.findByIdForUpdate` with `@Lock(PESSIMISTIC_WRITE)`; `TransferService.transfer(from, to, amount, reference)` locking accounts in ascending id order, throwing `InsufficientFundsException` (→ 422 problem) and `SameAccountTransferException` (→ 400); writes `TRANSFER_OUT` + `TRANSFER_IN` rows; `POST /api/transfers` → 201 `TransferResponse`.
- **Files:** `dev/ledger/transfer/{TransferService,TransferRequest,TransferResponse,TransferController,InsufficientFundsException,SameAccountTransferException}.java`, `Account.java`, `AccountRepository.java`, `ApiExceptionHandler.java`, `V4__add_account_version.sql`.
- **Checks:** `TransferServiceTest` (`@Tag("lesson-11")`): 40 concurrent transfers in both directions preserve the total and never go negative; insufficient funds leaves both balances unchanged · `TransferControllerTest`: 201, 422 problem with `type` ending in `insufficient-funds`, 400 for same account.
- **Prereqs:** L10.

### L12 · Transaction history with paging and queries
- **Concepts:** `Pageable`/`Page`/`Sort`, page DTOs (never expose `Page` directly), derived query with `OrderBy`, JPQL `@Query` with parameters and optional filters, indexes for query paths (migration adds an index), N+1 awareness, `@WebMvcTest` with query params.
  Docs: https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html · https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html#jpa.query-methods.at-query · https://docs.spring.io/spring-data/commons/reference/repositories/core-concepts.html
- **Step:** `TransactionRepository.findByAccountIdOrderByOccurredAtDesc(Long, Pageable)` and a JPQL `@Query` range filter (`from`/`to`); `GET /api/accounts/{id}/transactions?page=&size=&from=&to=` → `PageResponse<TransactionResponse>`; `V5__index_transactions.sql`.
- **Files:** `TransactionRepository.java`, `dev/ledger/transaction/web/{TransactionController,PageResponse}.java`, `V5__index_transactions.sql`.
- **Checks:** `TransactionRepositoryTest` (`@DataJpaTest`, `@Tag("lesson-12")`): paging returns newest first with correct `totalElements`; range query filters · `TransactionControllerTest`: `?page=1&size=2` → `page.number == 1`, 404 for unknown account.
- **Prereqs:** L11.

---

## Phase 3 — The Angular frontend (L13–L20)
*Goal: a signals-based Angular 22 app that lists accounts, deposits, transfers and shows history against the real API.*
The Angular app `apps/ledger-web` (zoneless, Vitest, ESLint) is scaffolded in the start state so lessons focus on concepts.

### L13 · Standalone components and templates
- **Concepts:** what Angular is (component framework + compiler + CLI), **standalone components** (NgModules only "in older code"), the `@Component` decorator (Python decorators analogy), templates vs JSX, interpolation and property binding, **built-in control flow** `@if`/`@for` (with `track`) — `*ngIf`/`*ngFor` only in older code —, signal **inputs** (`input.required<T>()`), pipes (`currency`), component styles and encapsulation, the Angular style guide naming (`account-card.ts`, class `AccountCard`), zoneless change detection in one paragraph.
  Docs: https://angular.dev/essentials/components · https://angular.dev/guide/components · https://angular.dev/guide/components/inputs · https://angular.dev/guide/templates · https://angular.dev/guide/templates/control-flow · https://angular.dev/guide/templates/binding · https://angular.dev/style-guide · https://angular.dev/guide/zoneless
- **Step:** `Account` interface; `AccountCard` component with `account = input.required<Account>()`, `@if` low-balance badge, currency pipe; render a hard-coded list in `App` with `@for (a of accounts(); track a.id)`.
- **Files:** `apps/ledger-web/src/app/accounts/account.ts`, `apps/ledger-web/src/app/accounts/account-card.ts|.html|.css`, `apps/ledger-web/src/app/app.ts|.html`.
- **Checks:** `account-card.lesson-13.spec.ts` (renders owner + formatted balance; shows badge when balance < 10) · `app.lesson-13.spec.ts` (renders one card per account) via `nx test ledger-web`.
- **Prereqs:** L01 (workspace orientation only).

### L14 · Signals, services and Angular DI
- **Concepts:** **signals** (`signal`, `computed`, `effect`, `linkedSignal` mention) as the reactivity model, immutability with `update()`, **services** and `@Injectable({providedIn:'root'})`, `inject()` (constructor injection only in older code), injectors and providers (compare with Spring's container), `provide*` functions in `app.config.ts`, keeping state in a store service.
  Docs: https://angular.dev/essentials/signals · https://angular.dev/guide/signals · https://angular.dev/guide/signals/linked-signal · https://angular.dev/essentials/dependency-injection · https://angular.dev/guide/di · https://angular.dev/guide/di/creating-and-using-services · https://angular.dev/guide/di/dependency-injection-context
- **Step:** `AccountsStore` service (`accounts` signal, `total` computed, `setAccounts`, `upsert`), `AccountsPage` component that injects the store and renders cards and the total; `effect` logging count changes (dev only).
- **Files:** `apps/ledger-web/src/app/accounts/accounts-store.ts`, `accounts-page.ts|.html`, `app.ts`.
- **Checks:** `accounts-store.lesson-14.spec.ts` (computed total updates; upsert replaces by id) · `accounts-page.lesson-14.spec.ts` (renders store contents, total).
- **Prereqs:** L13.

### L15 · HttpClient and the dev-server proxy
- **Concepts:** `provideHttpClient(withFetch())`, `HttpClient` returns **Observables** (just enough RxJS: `subscribe`, `pipe`, `map`, `catchError`), typed responses, `toSignal`, error handling, the **dev proxy** (`proxy.conf.json` → `http://localhost:8080`) vs CORS, environment-specific base URLs, `HttpTestingController`.
  Docs: https://angular.dev/guide/http · https://angular.dev/guide/http/setup · https://angular.dev/guide/http/making-requests · https://angular.dev/guide/http/testing · https://angular.dev/ecosystem/rxjs-interop · https://angular.dev/tools/cli/serve (proxy section)
- **Step:** `AccountsApi` service (`list()`, `get(id)`, `open(req)`), `provideHttpClient(withFetch())`, `proxy.conf.json` wired into the `serve` target, `AccountsPage` loads from the API into the store on init.
- **Files:** `apps/ledger-web/src/app/accounts/accounts-api.ts`, `apps/ledger-web/src/app/app.config.ts`, `apps/ledger-web/proxy.conf.json`, `apps/ledger-web/project.json`, `accounts-page.ts`.
- **Checks:** `accounts-api.lesson-15.spec.ts` (`HttpTestingController`: GET `/api/accounts`, POST body) · `accounts-page.lesson-15.spec.ts` (loads on init) · proxy config present and referenced by the serve target (Node check).
- **Prereqs:** L14, L04.

### L16 · Routing
- **Concepts:** SPA routing, `provideRouter`, route definitions, `RouterOutlet`, `routerLink`/`routerLinkActive`, route params as **component inputs** (`withComponentInputBinding()`), **lazy loading** with `loadComponent`, redirects and wildcard routes, `RouterTestingHarness`, guards preview.
  Docs: https://angular.dev/guide/routing · https://angular.dev/guide/routing/define-routes · https://angular.dev/guide/routing/show-routes-with-outlets · https://angular.dev/guide/routing/navigate-to-routes · https://angular.dev/guide/routing/read-route-state · https://angular.dev/guide/routing/loading-strategies
- **Step:** routes `''→/accounts`, `/accounts` (eager), `/accounts/:id` (lazy `AccountDetailPage` with `id = input.required<string>()`), `**` not-found; nav shell with `routerLink`s; `withComponentInputBinding()`.
- **Files:** `apps/ledger-web/src/app/app.routes.ts`, `app.config.ts`, `app.html`, `accounts/account-detail-page.ts|.html`, `not-found-page.ts`.
- **Checks:** `app.routes.lesson-16.spec.ts` (`RouterTestingHarness`: `/accounts/2` renders detail with id 2; unknown path renders not-found; `/` redirects) · lazy route uses `loadComponent` (Node check).
- **Prereqs:** L15.

### L17 · Reactive forms: the deposit form
- **Concepts:** the three form approaches (template-driven, reactive, signal forms), **typed reactive forms** (`FormBuilder.nonNullable.group`), validators and error state, `touched/dirty`, submitting and resetting, disabling while pending, showing server-side ProblemDetail errors.
  Docs: https://angular.dev/guide/forms · https://angular.dev/guide/forms/reactive-forms · https://angular.dev/guide/forms/typed-forms · https://angular.dev/guide/forms/form-validation
- **Step:** `DepositForm` component on the account detail page: amount field (`required`, `min(0.01)`), submit → `AccountsApi.deposit(id, amount)` → store update; error banner from ProblemDetail.
- **Files:** `apps/ledger-web/src/app/accounts/deposit-form.ts|.html`, `accounts-api.ts`, `account-detail-page.*`.
- **Checks:** `deposit-form.lesson-17.spec.ts`: invalid when empty/zero; valid submit posts `{amount}`; shows problem `detail` on 400.
- **Prereqs:** L16.

### L18 · Signal Forms: the transfer form
- **Concepts:** **Signal Forms** (`@angular/forms/signals`, stable in v22): `form()`, `FormField`, schema validators (`required`, `min`), cross-field validation, field state (`value()`, `valid()`, `errors()`, `touched()`), `submit()`; when to pick them over reactive forms.
  Docs: https://angular.dev/guide/forms/signals/overview · https://angular.dev/guide/forms/signals/models · https://angular.dev/guide/forms/signals/validation · https://angular.dev/guide/forms/signals/field-state-management · https://angular.dev/guide/forms/signals/form-submission · https://angular.dev/guide/forms/signals/comparison
- **Step:** `TransferForm` (from account, to account, amount) with signal form schema, custom "accounts must differ" validation, submit → `POST /api/transfers` via `TransfersApi`, success toast, store refresh.
- **Files:** `apps/ledger-web/src/app/transfers/transfer-form.ts|.html`, `transfers-api.ts`, routes (`/transfer`).
- **Checks:** `transfer-form.lesson-18.spec.ts`: same-account invalid; amount ≤ 0 invalid; valid submit posts request body.
- **Prereqs:** L17.

### L19 · `httpResource` and the transaction history view
- **Concepts:** declarative data loading with `resource`/`httpResource` (signals in → request; `value()`, `isLoading()`, `error()`, `hasValue()`, `reload()`), request objects with `params`, pagination state as signals, loading/empty/error UI states, `@defer` mention.
  Docs: https://angular.dev/guide/http/http-resource · https://angular.dev/guide/signals/resource · https://angular.dev/guide/templates/defer
- **Step:** `TransactionsPage` (`/accounts/:id/transactions`) with `page` signal and `httpResource(() => ({url, params:{page, size}}))`; prev/next buttons; date pipe; empty state.
- **Files:** `apps/ledger-web/src/app/transactions/transactions-page.ts|.html`, `app.routes.ts`.
- **Checks:** `transactions-page.lesson-19.spec.ts`: requests `/api/accounts/1/transactions?page=0&size=20`; next bumps page param; renders rows and empty state.
- **Prereqs:** L16, L12.

### L20 · Testing Angular: TestBed, fixtures, harnesses
- **Concepts:** the Vitest runner (default since v21; Karma/Jasmine in older projects), `TestBed`, `ComponentFixture`, `fixture.componentRef.setInput`, `await fixture.whenStable()` in zoneless (avoid `detectChanges` reflexes), testing services with `HttpTestingController`, stubbing with `provide`, component harnesses overview, what to test (behaviour not implementation).
  Docs: https://angular.dev/guide/testing · https://angular.dev/guide/testing/components-basics · https://angular.dev/guide/testing/components-scenarios · https://angular.dev/guide/testing/services · https://angular.dev/guide/testing/utility-apis · https://angular.dev/guide/testing/component-harnesses-overview
- **Step:** the learner writes `account-card.spec.ts` (3 cases), `accounts-store.spec.ts` (2 cases) and `deposit-form.spec.ts` (2 cases) following given behaviour descriptions.
- **Files:** `apps/ledger-web/src/app/accounts/{account-card,accounts-store,deposit-form}.spec.ts`.
- **Checks:** a Node check parses the three spec files for the required `it(` titles (7 total), then `nx test ledger-web` passes; a "sabotage" check copies `account-card.ts` with the badge threshold flipped into a temp project and asserts the learner's spec fails (proves the tests have teeth), then restores.
- **Prereqs:** L17.

---

## Phase 4 — OpenAPI contract-first (L21–L24)
*Goal: one YAML contract generates the Spring server interfaces and the Angular client, with Swagger UI for exploration.*

### L21 · Writing the OpenAPI contract
- **Concepts:** code-first vs **contract-first**, OpenAPI 3 document structure (`info`, `servers`, `paths`, `components/schemas`, `responses`, `parameters`), `$ref` reuse, `operationId` as the generated method name, tags → generated classes, modelling ProblemDetail and paging, `format: decimal` strings for money, validating a spec, a Nx `run-commands` target for validation.
  Docs: https://spec.openapis.org/oas/v3.0.3 · https://learn.openapis.org/ · https://openapi-generator.tech/docs/usage#validate · https://openapi-generator.tech/docs/installation · https://nx.dev/docs/reference/project-configuration
- **Step:** `libs/api-contract/openapi/ledger-api.yaml` describing accounts, deposits, transfers, transactions (paged), bank info, with schemas and `ProblemDetail`; `libs/api-contract/project.json` with a `validate` target (`openapi-generator-cli validate -i …`).
- **Files:** `libs/api-contract/openapi/ledger-api.yaml`, `libs/api-contract/project.json`.
- **Checks:** `nx run api-contract:validate` exits 0 · Node check: required operationIds exist (`listAccounts, openAccount, getAccount, deposit, listTransactions, transfer, getBankInfo`), every 4xx response references `ProblemDetail`, `Account.balance` is `type: string, format: decimal`.
- **Prereqs:** L12.

### L22 · Generating Spring server interfaces with the Maven plugin
- **Concepts:** **Maven plugins and executions** (goal bound to `generate-sources`, `<executions>/<execution>/<goals>`, plugin `<configuration>` vs execution-level), `openapi-generator-maven-plugin` for the `spring` generator (`interfaceOnly`, `useSpringBoot4`, `useTags`, `skipDefaultInterface`, `openApiNullable=false`, `documentationProvider=none`, `useResponseEntity`, `requestMappingMode`), generated sources as compile roots, `target/` is disposable (`mvn clean`), implementing generated interfaces so compile errors enforce the contract, reactor ordering (`ledger-contract` before `ledger-app`), `-X` to debug plugin configuration.
  Docs: https://openapi-generator.tech/docs/plugins · https://openapi-generator.tech/docs/generators/spring · https://github.com/OpenAPITools/openapi-generator/blob/master/modules/openapi-generator-maven-plugin/README.md · https://maven.apache.org/guides/mini/guide-configuring-plugins.html · https://maven.apache.org/guides/introduction/introduction-to-plugins.html · https://maven.apache.org/guides/mini/guide-generating-sources.html
- **Step:** new module `ledger-contract` with the plugin generating `dev.ledger.api.{AccountsApi,TransfersApi,TransactionsApi,BankApi}` and models `dev.ledger.api.model.*` from `../../../libs/api-contract/openapi/ledger-api.yaml`; `ledger-app` controllers implement the interfaces (hand-written DTOs replaced by generated models or mapped).
- **Files:** `apps/ledger-api/pom.xml`, `ledger-contract/pom.xml`, `ledger-app/pom.xml`, `AccountController.java`, `TransferController.java`, `TransactionController.java`, `BankController.java`.
- **Checks:** `./mvnw -q -pl ledger-contract generate-sources` creates `target/generated-sources/openapi/src/main/java/dev/ledger/api/AccountsApi.java` · Node check: controllers `implements` generated interfaces · `ContractConformanceTest` (`@Tag("lesson-22")`): all `@WebMvcTest` tests still pass against generated models · full `./mvnw -q test -Dgroups=lesson-22` passes.
- **Prereqs:** L21, L07.

### L23 · Generating the Angular client as a cached Nx target
- **Concepts:** the `typescript-angular` generator (`ngVersion`, `providedIn`, `withInterfaces`, `fileNaming`, `useSingleRequestParameter`, `stringEnums`), the **`nx:run-commands` executor**, **`inputs`/`outputs`** so codegen is cached and re-run only when the spec changes, **`dependsOn`** (`ledger-web` build/serve/test depend on `api-client:generate`), `implicitDependencies`, git-ignoring generated code, replacing hand-written API services with generated ones.
  Docs: https://openapi-generator.tech/docs/generators/typescript-angular · https://nx.dev/docs/reference/project-configuration · https://nx.dev/docs/features/run-tasks · https://nx.dev/docs/features/cache-task-results · https://nx.dev/docs/getting-started/tutorials/configuring-tasks
- **Step:** `libs/api-client/project.json` with `generate` target (run-commands → `libs/api-client/src/generated`), `inputs: [{"input":"{workspaceRoot}/libs/api-contract/openapi/**"}]`, `outputs`, `.gitignore`; `ledger-web` `dependsOn: ["api-client:generate"]`; replace `AccountsApi`/`TransfersApi` with generated `AccountsService`/`TransfersService` and provide the base path.
- **Files:** `libs/api-client/project.json`, `libs/api-client/src/index.ts`, `apps/ledger-web/project.json`, `app.config.ts`, components using the client, `tsconfig.base.json` (path alias `@ledger/api-client`).
- **Checks:** `nx run api-client:generate` produces `src/generated/api/accounts.service.ts` · second run reports cache hit (`Nx read the output from the cache`) · hand-written `accounts-api.ts` removed · `nx test ledger-web` and `nx build ledger-web` pass.
- **Prereqs:** L21, L15.

### L24 · Swagger UI with springdoc and drift detection
- **Concepts:** `springdoc-openapi-starter-webmvc-ui` (3.x line for Boot 4), `/swagger-ui.html` and `/v3/api-docs`, serving the **contract** as the UI's source (`springdoc.swagger-ui.url`) versus letting springdoc introspect code, keeping the two in sync with a **drift test**, copying the spec into the jar with `maven-resources-plugin` (resource `directory` outside the module).
  Docs: https://springdoc.org/ · https://docs.spring.io/spring-boot/reference/web/servlet.html (static content) · https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html
- **Step:** add springdoc to `ledger-app`; copy `ledger-api.yaml` into `static/openapi/` at build time; `springdoc.swagger-ui.url=/openapi/ledger-api.yaml`; `ContractDriftTest` asserting every contract path exists in `/v3/api-docs`.
- **Files:** `ledger-app/pom.xml`, `application.yaml`, `ledger-app/src/test/java/dev/ledger/ContractDriftTest.java` (learner writes it from a skeleton).
- **Checks:** `SwaggerUiTest` (`@SpringBootTest(RANDOM_PORT)`, `@Tag("lesson-24")`): `/swagger-ui/index.html` 200, `/openapi/ledger-api.yaml` 200, `/v3/api-docs` lists `/api/accounts` · `ContractDriftTest` present and passing.
- **Prereqs:** L22.

---

## Phase 5 — Security: Spring Security, JWT and Angular auth (L25–L28)
*Goal: users log in, get a JWT, and only see their own accounts; the Angular app handles login, guards and tokens.*

### L25 · Spring Security fundamentals and users
- **Concepts:** the **filter chain** and `SecurityFilterChain` bean, authentication vs authorization, Spring Security 7's lambda-only DSL (the `.and()` style is gone — *Security 6→7 change*), `requestMatchers` with path patterns, stateless APIs (`SessionCreationPolicy.STATELESS`, CSRF off for token APIs), `PasswordEncoder` (BCrypt via `DelegatingPasswordEncoder`), `UserDetailsService`, `spring-security-test` and `@WithMockUser`, `spring-boot-starter-security`.
  Docs: https://docs.spring.io/spring-security/reference/servlet/architecture.html · https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html · https://docs.spring.io/spring-security/reference/servlet/authentication/passwords/password-encoder.html · https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/setup.html · https://docs.spring.io/spring-boot/reference/web/spring-security.html · https://docs.spring.io/spring-security/reference/migration/index.html
- **Step:** `V6__create_users.sql` (+ seeded `alice`/`bob` with BCrypt hashes) and `V7__accounts_owner_user.sql` (FK `owner_user_id`, backfill); `User` entity + `UserRepository`; `JpaUserDetailsService`; `SecurityConfig` permitting `/api/auth/**`, `/swagger-ui/**`, `/v3/api-docs/**`, `/openapi/**`, `/actuator/health`, authenticating everything else; `PasswordEncoder` bean; `spring-security-test` in test scope.
- **Files:** `ledger-core/.../db/migration/V6__create_users.sql`, `V7__accounts_owner_user.sql`, `dev/ledger/user/{User,UserRepository}.java`, `dev/ledger/security/{SecurityConfig,JpaUserDetailsService}.java`, POMs.
- **Checks:** `SecurityBaselineTest` (`@Tag("lesson-25")`): anonymous `GET /api/accounts` → 401; `@WithMockUser` → 200; `/swagger-ui/index.html` anonymous → 200 · `JpaUserDetailsServiceTest`: loads `alice`, password matches via encoder.
- **Prereqs:** L24.

### L26 · Issuing and validating JWTs
- **Concepts:** JWT anatomy (header.payload.signature), HS256 vs RS256, claims (`sub`, `exp`, `iat`, custom `roles`), `spring-boot-starter-security-oauth2-resource-server` (*Boot 4 name*), `NimbusJwtEncoder.withSecretKey` (Security 7.0+) and `NimbusJwtDecoder.withSecretKey`, `oauth2ResourceServer(o -> o.jwt(withDefaults()))`, `AuthenticationManager` for password login, secrets in configuration (never in git for prod), token expiry and clock skew.
  Docs: https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html · https://docs.spring.io/spring-security/site/docs/current/api/org/springframework/security/oauth2/jwt/NimbusJwtEncoder.html · https://docs.spring.io/spring-boot/reference/security/oauth2.html · https://www.rfc-editor.org/rfc/rfc7519
- **Step:** `ledger.security.jwt-secret` + `token-ttl` properties; `JwtConfig` (`JwtEncoder`, `JwtDecoder` beans); `AuthController POST /api/auth/login` returning `{accessToken, expiresAt}`; resource-server JWT in `SecurityConfig`; contract gains `/api/auth/login` and `bearerAuth` security scheme (regenerate both clients).
- **Files:** `dev/ledger/security/{JwtConfig,AuthController,LoginRequest,TokenResponse,TokenService}.java`, `SecurityConfig.java`, `application.yaml`, `libs/api-contract/openapi/ledger-api.yaml`.
- **Checks:** `AuthFlowTest` (`@SpringBootTest(RANDOM_PORT)`, `@Tag("lesson-26")`): login with `alice` → token; bad password → 401; token on `GET /api/accounts` → 200; tampered token → 401 · contract has `bearerAuth` (Node check).
- **Prereqs:** L25.

### L27 · Angular authentication: login, interceptor, guard
- **Concepts:** **functional HTTP interceptors** (`HttpInterceptorFn`, `withInterceptors`), attaching `Authorization: Bearer`, handling 401 globally, **route guards** (`CanActivateFn`), `inject(Router)` redirects with `returnUrl`, token storage trade-offs (memory vs `sessionStorage` vs cookies; XSS/CSRF), an `AuthStore` with `isAuthenticated` computed, logout.
  Docs: https://angular.dev/guide/http/interceptors · https://angular.dev/guide/routing/common-router-tasks (guards) · https://angular.dev/api/router/CanActivateFn · https://angular.dev/best-practices/security
- **Step:** `LoginPage` (signal form) calling the generated `AuthService.login`; `AuthStore` (token signal persisted to `sessionStorage`); `authInterceptor`; `authGuard` on `/accounts/**` and `/transfer`; nav shows user + logout.
- **Files:** `apps/ledger-web/src/app/auth/{login-page.ts|.html,auth-store.ts,auth-interceptor.ts,auth-guard.ts}`, `app.config.ts`, `app.routes.ts`, `app.html`.
- **Checks:** `auth-interceptor.lesson-27.spec.ts` (adds header when token set; clears token + navigates on 401) · `auth-guard.lesson-27.spec.ts` (redirects to `/login?returnUrl=`) · `login-page.lesson-27.spec.ts` (posts credentials, stores token).
- **Prereqs:** L26, L18.

### L28 · Authorization: ownership and method security
- **Concepts:** authorization models (ownership checks vs roles), `@AuthenticationPrincipal Jwt`, mapping a `roles` claim to `ROLE_` authorities with `JwtAuthenticationConverter`, `@EnableMethodSecurity` + `@PreAuthorize`, 403 vs 404 (don't leak existence), security in `@WebMvcTest` (`jwt()` request post-processor), admin-only endpoints.
  Docs: https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html · https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html#oauth2resourceserver-jwt-authorization · https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/oauth2.html#testing-jwt
- **Step:** accounts endpoints scoped to the current user (`listAccounts` returns only owned accounts; `getAccount` of another user → 404); transfers only from owned accounts (403 problem); `roles` claim → authorities; `GET /api/admin/accounts` with `@PreAuthorize("hasRole('ADMIN')")`; `alice` is `ADMIN` in `V8__user_roles.sql`.
- **Files:** `AccountController.java`, `TransferService.java`, `dev/ledger/admin/AdminAccountsController.java`, `SecurityConfig.java` (converter, `@EnableMethodSecurity`), `V8__user_roles.sql`, contract update.
- **Checks:** `OwnershipTest` (`@Tag("lesson-28")`): bob cannot see alice's account (404); transfer from a non-owned account → 403 problem; `/api/admin/accounts` → 403 for bob, 200 for alice (via `jwt().authorities(...)` and a real token).
- **Prereqs:** L26.

---

## Phase 6 — Nx deep-dive: tasks, caching, libraries and boundaries (L29–L32)
*Goal: understand the monorepo you've been using, then refactor the frontend into libraries with enforced boundaries.*

### L29 · The project graph, tasks, caching and `affected`
- **Concepts:** Nx mental model (project graph → task graph), `nx.json` (`namedInputs`, `targetDefaults`, `plugins`), `project.json` targets/executors/configurations, **inputs and outputs** and the computation hash, local cache (`.nx/cache`), `nx affected` with a git base, `dependsOn` (`^build`), `implicitDependencies` for the polyglot edge (Maven backend depends on the contract), `nx graph`, `nx show project`, `nx reset`, why Maven targets wrapped in `run-commands` can still be cached.
  Docs: https://nx.dev/docs/getting-started/how-nx-works · https://nx.dev/docs/features/explore-graph · https://nx.dev/docs/features/cache-task-results · https://nx.dev/docs/features/ci-features/affected · https://nx.dev/docs/reference/nx-json · https://nx.dev/docs/reference/project-configuration · https://nx.dev/docs/getting-started/tutorials/configuring-tasks · https://nx.dev/docs/technologies/java/maven/introduction
- **Step:** define `namedInputs` (`default`, `production`, `maven`) in `nx.json`; give `ledger-api` targets `inputs`/`outputs`/`cache:true`; add `implicitDependencies: ["api-contract"]` to `ledger-api`; `targetDefaults.build.dependsOn = ["^build"]`; run `nx affected -t test --base=HEAD~1` after touching the contract.
- **Files:** `nx.json`, `apps/ledger-api/project.json`, `libs/api-contract/project.json`.
- **Checks:** `nx show project ledger-api --json`: `targets.test.cache === true`, outputs include `target`, `implicitDependencies` includes `api-contract` · `nx graph --file=…json`: edges `ledger-api→api-contract`, `ledger-web→api-client→api-contract` · second `nx run ledger-api:build` is a cache hit.
- **Prereqs:** L23.

### L30 · Libraries and generators: refactoring the frontend
- **Concepts:** why libraries (encapsulation, parallel builds, clearer graph), library categories (`feature`, `ui`, `data-access`, `util`), **generators** (`nx g @nx/angular:library`, dry-run, options), how code is imported across projects (TypeScript path aliases / project references as set up by Nx 24), `index.ts` public API, moving code with `@nx/workspace:move`, buildable vs non-buildable libs.
  Docs: https://nx.dev/docs/features/generate-code · https://nx.dev/docs/technologies/angular/generators · https://nx.dev/docs/concepts/decisions/project-size · https://nx.dev/docs/concepts/decisions/project-dependency-rules · https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace
- **Step:** generate `libs/web/ui`, `libs/web/data-access`, `libs/web/feature-accounts`, `libs/web/feature-auth`; move components, stores and api wiring; `apps/ledger-web` becomes a thin shell importing `@ledger/web/*`.
- **Files:** `libs/web/**`, `apps/ledger-web/src/app/**` (slimmed), `tsconfig.base.json` or per-project `package.json`/`tsconfig` references as generated.
- **Checks:** four libraries exist with project configuration · no deep relative imports from the app into `libs/` (Node check) · `nx run-many -t test -p web-ui,web-data-access,web-feature-accounts,web-feature-auth,ledger-web` passes · `nx build ledger-web` passes.
- **Prereqs:** L29.

### L31 · Module boundaries
- **Concepts:** architectural rules as lint (`@nx/enforce-module-boundaries`), **tags** (`type:*`, `scope:*`), `depConstraints` (`onlyDependOnLibsWithTags`, `notDependOnLibsWithTags`, `allow`), banning external imports, circular dependencies, running `nx lint` and reading violations.
  Docs: https://nx.dev/docs/features/enforce-module-boundaries · https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions · https://nx.dev/docs/guides/enforce-module-boundaries/ban-dependencies-with-tags · https://nx.dev/docs/guides/enforce-module-boundaries/tags-allow-list
- **Step:** tag every project (`type:app|feature|ui|data-access|contract|client|api|service`, `scope:web|api|shared`); configure `depConstraints` (ui → ui/util only; data-access → client/util; feature → anything web; app → anything); fix any violations surfaced by `nx lint`.
- **Files:** `eslint.config.mjs`, all `project.json` files (tags).
- **Checks:** every project has `type:` and `scope:` tags · ESLint config has ≥ 5 `depConstraints` · `nx run-many -t lint` passes · negative probe: a temporary file importing `@ledger/web/feature-accounts` from `libs/web/ui` makes `nx lint web-ui` fail (restored afterwards).
- **Prereqs:** L30.

### L32 · Plugins and inferred tasks (incl. the experimental `@nx/maven`)
- **Concepts:** **inferred tasks** from plugins (`@nx/vite/plugin`, `@nx/eslint/plugin`, `@nx/playwright/plugin` already infer `test`/`lint`/`e2e`), plugin options in `nx.json`, `nx show project --web` to see where a target comes from, the official but **experimental** `@nx/maven` (requires a root `pom.xml`; infers phase targets), when to prefer explicit `run-commands` (stability, custom flags), `targetNamePrefix` to avoid collisions.
  Docs: https://nx.dev/docs/features/nx-plugins · https://nx.dev/docs/getting-started/tutorials/reducing-configuration-boilerplate · https://nx.dev/docs/technologies/java/maven/introduction · https://nx.dev/docs/technologies/java/maven/executors
- **Step:** inspect inferred targets for `ledger-web`; add a thin root aggregator `pom.xml` (`<modules><module>apps/ledger-api</module></modules>`), `nx add @nx/maven` with `targetNamePrefix: "mvn-"`; compare `nx mvn-test ledger-app` with `nx test ledger-api`; keep explicit targets as the course default. *(If the experimental plugin fails on the learner's machine, the checks accept the documented fallback: root pom present + plugin entry present; the comparison is read-only.)*
- **Files:** `pom.xml` (root aggregator), `nx.json`, `package.json`.
- **Checks:** root `pom.xml` aggregates `apps/ledger-api` · `nx.json` plugins include `@nx/maven` with `targetNamePrefix` · `nx show project ledger-web --json` has an inferred `test` target from `@nx/vite/plugin` · (soft) `nx show project ledger-app --json` has `mvn-test`.
- **Prereqs:** L29.

---

## Phase 7 — Node.js and Express: the notifications service (L33–L35)
*Goal: a second backend in TypeScript that the Spring API calls after transfers; statements and a notifications panel.*

### L33 · An Express 5 service
- **Concepts:** Node's event loop and single-threaded async model vs Tomcat's thread pool, ESM + TypeScript with esbuild (`@nx/express`/`@nx/node`), **Express 5** (`express.json()`, routers, middleware order, async handlers forward rejections, path syntax changes), error-handling middleware, 404 handler, JSON validation by hand (and when to reach for zod), ports and `process.env`, testing with Vitest + `supertest`.
  Docs: https://expressjs.com/en/5x/api.html · https://expressjs.com/en/guide/routing.html · https://expressjs.com/en/guide/using-middleware.html · https://expressjs.com/en/guide/error-handling.html · https://expressjs.com/en/guide/migrating-5.html · https://nodejs.org/docs/latest-v24.x/api/ · https://nx.dev/docs/technologies/node/express/introduction
- **Step:** `apps/notifications` (generated) with `src/app.ts` (routes: `GET /health`, `POST /notifications`, `GET /notifications?accountId=`), in-memory `NotificationStore`, error + 404 middleware, `main.ts` listening on 3001.
- **Files:** `apps/notifications/src/{main.ts,app.ts,routes/notifications.ts,store.ts,middleware/errors.ts}`, `apps/notifications/project.json`.
- **Checks:** `app.lesson-33.spec.ts` (supertest): POST valid → 201 with id; POST missing fields → 400 JSON problem; GET filters by accountId; unknown route → 404 JSON · `nx build notifications` passes.
- **Prereqs:** L01 (Nx basics), L23 (run-commands/targets familiarity).

### L34 · Calling the service from Spring: RestClient, HTTP interfaces and after-commit events
- **Concepts:** HTTP clients in Boot 4 (`spring-boot-starter-restclient`; `RestClient` vs `RestTemplate` vs declarative `@HttpExchange` **HTTP interface clients**, auto-configured in Boot 4), base URLs from properties, **application events** (`ApplicationEventPublisher`, `@TransactionalEventListener(phase = AFTER_COMMIT)`) to decouple side effects from transactions, failure isolation (a down notifications service must not fail a transfer), timeouts, `@RestClientTest` + `MockRestServiceServer`.
  Docs: https://docs.spring.io/spring-boot/reference/io/rest-client.html · https://docs.spring.io/spring-framework/reference/integration/rest-clients.html · https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html#context-functionality-events · https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html · https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html (RestClientTest)
- **Step:** `TransferCompletedEvent` published by `TransferService`; `NotificationsClient` (HTTP interface `@PostExchange("/notifications")`) with base URL `ledger.notifications.base-url`; `TransferNotifier` `@TransactionalEventListener(AFTER_COMMIT)` catching and logging client failures; `spring-boot-starter-restclient`.
- **Files:** `dev/ledger/notifications/{NotificationsClient,NotificationRequest,TransferNotifier,NotificationsConfig}.java`, `dev/ledger/transfer/TransferCompletedEvent.java`, `TransferService.java`, `application.yaml`, `ledger-app/pom.xml`.
- **Checks:** `NotificationsClientTest` (`@RestClientTest`, `@Tag("lesson-34")`): posts expected JSON · `TransferNotificationTest` (`@SpringBootTest`): after a transfer two notification requests are sent (mock server); when the mock returns 500 the transfer still returns 201 and balances change.
- **Prereqs:** L33, L11.

### L35 · Statements and a notifications panel
- **Concepts:** multiple backends behind one origin (dev proxy `/notify → :3001`), text responses and `Content-Disposition` downloads, `httpResource` with `reload()`, polling vs push (WebSocket/SSE mentioned), composing a statement from events, aligning money formatting across stacks.
  Docs: https://expressjs.com/en/5x/api.html#res.attachment · https://angular.dev/guide/http/http-resource · https://angular.dev/tools/cli/serve
- **Step:** Express `GET /statements/:accountId?month=YYYY-MM` builds a text statement; Angular `NotificationsPanel` in `libs/web/feature-accounts` using `httpResource` on `/notify/notifications?accountId=` with a refresh button and a "Download statement" link; proxy rule for `/notify`.
- **Files:** `apps/notifications/src/routes/statements.ts`, `app.ts`, `libs/web/feature-accounts/src/lib/notifications-panel.ts|.html`, `apps/ledger-web/proxy.conf.json`.
- **Checks:** `statements.lesson-35.spec.ts` (text/plain, lines per notification, attachment header) · `notifications-panel.lesson-35.spec.ts` (requests `/notify/notifications?accountId=1`; refresh re-requests) · proxy has `/notify` rule.
- **Prereqs:** L34, L30.

---

## Phase 8 — Ship it: end-to-end tests, profiles and packaging (L36–L37)

### L36 · End-to-end tests with Playwright
- **Concepts:** the test pyramid, Playwright basics (`test`, `expect`, locators by role/label, `webServer` to boot the stack, traces), `@nx/playwright` project and inferred `e2e` target, test data strategy (seeded users), flakiness and auto-waiting.
  Docs: https://playwright.dev/docs/intro · https://playwright.dev/docs/test-webserver · https://playwright.dev/docs/locators · https://nx.dev/docs/technologies/test-tools/playwright/introduction
- **Step:** `apps/ledger-web-e2e` with `playwright.config.ts` starting backend (`./mvnw spring-boot:run`) and frontend (`nx serve`); test `transfer.spec.ts`: login as alice → see accounts → deposit 25 → balance updates → transfer to bob → history shows row.
- **Files:** `apps/ledger-web-e2e/playwright.config.ts`, `apps/ledger-web-e2e/src/transfer.spec.ts`.
- **Checks:** `nx e2e ledger-web-e2e` passes (Chromium headless).
- **Prereqs:** L35.

### L37 · Profiles, packaging and release: one jar that serves the SPA
- **Concepts:** **Maven profiles** (`<profiles>`, activation by `-P`, property, file, OS), **properties and resource filtering** (`@…@` delimiters in Boot), `maven-resources-plugin` copying the Angular `dist/` into `static/`, SPA fallback routing in Spring, Spring profile `prod` with file-based H2 (`jdbc:h2:file:./data/ledger;MODE=PostgreSQL;…`), **repositories and `settings.xml`** (mirrors, `servers`, `~/.m2/settings.xml` vs `.mvn/maven.config -s`, offline `-o`), **SNAPSHOT vs release** versions and `versions:set`, `install`/`deploy` phases, reproducible builds note.
  Docs: https://maven.apache.org/guides/introduction/introduction-to-profiles.html · https://maven.apache.org/guides/mini/guide-building-for-different-environments.html · https://maven.apache.org/settings.html · https://maven.apache.org/guides/introduction/introduction-to-repositories.html · https://maven.apache.org/guides/mini/guide-mirror-settings.html · https://maven.apache.org/pom.html#Version_Order_Specification · https://www.mojohaus.org/versions/versions-maven-plugin/set-mojo.html · https://docs.spring.io/spring-boot/how-to/properties-and-configuration.html
- **Step:** `application-prod.yaml` (file H2, `show-sql=false`, strict CORS); Maven `prod` profile in `ledger-app` copying `../../../dist/apps/ledger-web/browser` to `target/classes/static` and setting `spring.profiles.active` via filtered `application.yaml` (`@activated.profile@`); `SpaForwardController` forwarding non-API routes to `index.html`; `apps/ledger-api/.mvn/maven.config` (`--no-transfer-progress -s .mvn/settings.xml`) and `.mvn/settings.xml` with a Central mirror and an `offline-friendly` profile; bump the version to `1.0.0` with `versions:set`, then to `1.1.0-SNAPSHOT`.
- **Files:** `ledger-app/src/main/resources/application-prod.yaml`, `ledger-app/pom.xml`, `dev/ledger/web/SpaForwardController.java`, `apps/ledger-api/.mvn/maven.config`, `.mvn/settings.xml`, all `pom.xml` versions.
- **Checks:** `./mvnw -q -Pprod -DskipTests package` (after `nx build ledger-web`) → jar contains `BOOT-INF/classes/static/index.html` and `application-prod.yaml` · `help:active-profiles -Pprod` lists `prod` · `help:effective-settings` shows the mirror · versions are `1.1.0-SNAPSHOT` in all modules · `ProdProfileTest` (`@ActiveProfiles("prod")`, `@Tag("lesson-37")`) boots with the file datasource URL (temp dir).
- **Prereqs:** L36, L07.

---

## Topic coverage map (WHAT TO TEACH → lessons)
| Topic | Lessons |
|---|---|
| Angular standalone components, templates, @if/@for | L13 |
| Angular signals | L14, L19 |
| Angular inject()/DI | L14 |
| Angular routing | L16, L27 (guards) |
| Angular forms (reactive + signal) | L17, L18 |
| Angular HttpClient / interceptors | L15, L19, L27 |
| Angular testing | L20 (+ every Angular lesson's checks) |
| Spring IoC, context, beans, DI, scopes, lifecycle | L03 |
| Spring Boot auto-configuration, starters | L02, L05 (`--debug`), L08 (backing off) |
| Spring Boot configuration, profiles | L05, L37 |
| Boot 3→4 changes | L02 (starters), L04 (Jackson 3, test modules), L06, L09 (Flyway starter), L25/L26 (security starter names), L34 (restclient), tests (`@MockitoBean`) |
| Maven POM anatomy, coordinates, parent vs starter-parent, wrapper | L01 |
| Maven lifecycle & phases, plugins & executions | L02, L22 |
| Maven dependencies, scopes, transitive conflicts, BOM/dependencyManagement, reactor, -pl/-am/-Dtest | L07, L08 (runtime scope) |
| Maven properties, profiles, repositories, settings.xml, SNAPSHOT vs release | L37 (+ L01, L07) |
| REST design, controllers, validation, ProblemDetail | L04, L06 |
| OpenAPI contract-first, generator (Spring + Angular), springdoc | L21, L22, L23, L24 |
| JPA, Flyway, transactions, locking, BigDecimal | L08, L09, L10, L11, L12 |
| Spring Security + JWT, Angular auth | L25, L26, L27, L28 |
| Nx workspace, projects, targets, generators, libraries, boundaries, graph, affected, caching, codegen target | L01 (orientation), L23, L29, L30, L31, L32 |
| Node.js and Express | L33, L34 (consumer), L35 |

## Estimated time
Phase 1 ≈ 4h · Phase 2 ≈ 3.5h · Phase 3 ≈ 5h · Phase 4 ≈ 3h · Phase 5 ≈ 3.5h · Phase 6 ≈ 3h · Phase 7 ≈ 2.5h · Phase 8 ≈ 2h → ≈ 26–30 hours of learner time.

---

## Lesson template (binding — see TEACHING STYLE / LESSON STYLE / DIAGRAM STYLE in CLAUDE.md)
1. **The one thing to remember** (one paragraph, no "in this lesson" intro) + one KEY IDEA box.
2. **Questions this lesson answers** (2–3 lines), answered at the end.
3. For each concept: the question it answers → `:::intuition` (bold takeaway, then the everyday analogy, tied to Ledger) → how it works step by step → a `diagram` → annotated code (small runnable example first, then the real Ledger code from the diff) → `:::gotcha`.
4. **Your task** as a `:::recipe` (numbered steps, exact files, exact commands) with "Checked: …" one-liners showing the real expected output.
5. **Where this fits** — for the first lesson of a phase: a refresher paragraph linking back, and the Ledger map figure with this phase highlighted.
6. Quiz: 3–5 questions written out in full; every option gets an explanation.
Fixed callouts: KEY IDEA (≤2/lesson), INTUITION, JARGON (define from zero), DEFINITION, GOTCHA, RECIPE, WORKED EXAMPLE, FROM THE DOCS (short verbatim quote + link).

## Diagram plan (at least one per lesson; `type` refers to the kit in course/diagrams)
| Lesson | Figure(s) |
|---|---|
| L01 | tree: POM inheritance (starter-parent → ledger-api → ledger-app) · boxes: wrapper → ~/.m2 → Central ("downloads once, caches") · Ledger map (phase 1 highlighted) |
| L02 | timeline: Maven lifecycle phases with plugin goals bound (compile/test/package/repackage) · stack: your code → starters → auto-config → embedded Tomcat |
| L03 | panels: the container at t=1 (scan), t=2 (instantiate + inject), t=3 (ready) · boxes: constructor injection "handed your tools" vs `new` |
| L04 | stack: HTTP request → DispatcherServlet → controller → service → repository (request lifecycle) · boxes: DTO vs entity boundary |
| L05 | stack: property source precedence (command line on top … defaults at bottom) · boxes: profile files overriding |
| L06 | boxes: exception → handler → ProblemDetail JSON (failure path in pale red) · compare: validation error vs not-found |
| L07 | tree: reactor modules and dependency direction · tree: dependency mediation "nearest wins" with the conflict in crimson · timeline: `-pl -am` which modules build |
| L08 | stack: service → repository interface → Spring Data proxy → Hibernate → JDBC → H2 · boxes: entity ↔ row mapping |
| L09 | timeline: V1, V2 applied; schema history table · compare: ddl-auto vs migrations |
| L10 | panels: deposit at t=0, t=1 (balance updated), t=2 (ledger row) with rollback path in pale red · boxes: proxy wrapping the service (self-invocation gotcha) |
| L11 | timeline: two concurrent transfers with locks (who waits) · boxes: lock ordering preventing deadlock (the deadlock in crimson) |
| L12 | boxes: Pageable → query → Page → PageResponse · timeline: pages over a sorted list |
| L13 | tree: component tree (App → AccountsList → AccountCard) · boxes: template ↔ class data flow (inputs) · Ledger map (phase 3) |
| L14 | boxes: signal graph (accounts → total computed → template) · compare: Angular injector vs Spring container |
| L15 | stack: component → service → HttpClient → dev proxy → :8080 ("why no CORS") · timeline: Observable subscribe → response |
| L16 | tree: route tree with lazy chunk marked · stack: URL → Router → outlet → component (params as inputs) |
| L17 | boxes: FormGroup/FormControl ↔ inputs, validity states · timeline: touched/dirty/valid over keystrokes |
| L18 | compare: reactive form vs signal form for the same transfer form · boxes: field state signals |
| L19 | timeline: httpResource states (idle → loading → resolved → reloading) · boxes: signal params → request |
| L20 | stack: TestBed → fixture → DOM; panels: whenStable before/after · compare: unit vs e2e scope |
| L21 | tree: OpenAPI document structure (paths/components) · boxes: one contract → two generators · Ledger map (phase 4) |
| L22 | timeline: generate-sources → compile → test in the reactor; boxes: generated interface ↔ controller implements (compile error path in red) |
| L23 | boxes: Nx task graph `generate → build` with cache hit/miss · timeline: first run vs cached run |
| L24 | boxes: Swagger UI ← contract vs springdoc ← code; drift test comparing both |
| L25 | stack: the security filter chain (request passing filters) · boxes: authentication vs authorization · Ledger map (phase 5) |
| L26 | timeline: login → token minted → request with Bearer → decoder validates · boxes: JWT anatomy header.payload.signature (signature in crimson) |
| L27 | stack: component → interceptor adds header → HttpClient; boxes: guard decision tree (redirect path) |
| L28 | compare: 403 vs 404 decision · boxes: claim → authorities → @PreAuthorize |
| L29 | tree: the Ledger project graph (polyglot edge in crimson) · timeline: affected tasks after a contract change · boxes: inputs → hash → cache · Ledger map (phase 6) |
| L30 | compare: before (one app) vs after (app + 4 libs) · tree: library import graph |
| L31 | boxes: tags and allowed edges; the forbidden edge in crimson |
| L32 | boxes: plugin → inferred targets vs project.json explicit targets · compare: `nx test` sources |
| L33 | compare: Node event loop (one thread, queue) vs Tomcat thread pool · stack: Express middleware chain · Ledger map (phase 7) |
| L34 | timeline: transfer tx → COMMIT → AFTER_COMMIT listener → POST /notifications (failure isolated in red) · boxes: HTTP interface client proxy |
| L35 | boxes: browser → dev proxy → two backends · timeline: resource reload |
| L36 | stack: Playwright → browser → Angular → API → DB (what e2e covers) · Ledger map (phase 8) |
| L37 | timeline: profile activation at build vs run · boxes: jar layout with static SPA inside · tree: repositories (local → mirror → Central) · compare: SNAPSHOT vs release |
