# CURRICULUM — Ledger: full-stack web development by building one bank (v3)

44 lessons in 8 phases. **Order is defined by `course/content/curriculum.json`, not by lesson number** (lesson 43 sits after 08; lesson 44 after 39). Every lesson adds exactly one step to the same app and is structured NeetCode-style:
**1–2 pages of explanation → one implementation step → automated checks → 3–5 quiz questions.**
Lesson IDs are stable (`NN`); git tags in `reference/` are `lesson-NN-start` and `lesson-NN-solution`.
Doc links verified live on 2026-11-08 (Angular 22.2 · Nx 24.0 · Spring Boot 4.1.2 · Spring Framework 7.0 · Spring Security 7.1 ·
Maven 3.9.15 · openapi-generator 7.27 · springdoc 3.2 · Express 5.3). v2 applies the opus critic's review (see DECISIONS.md D-013).

Legend: **Concepts** (with official docs) · **Step** (what the learner implements) · **Files** (module in brackets) · **Checks** · **Prereqs**.
A "check file" is a test the start tag already contains (JUnit `@Tag("lesson-NN")`, Vitest `*.lesson-NN.spec.ts`, or a Node script).

## Check-file policy (binding)
- Check files are **course-owned**: the learner never edits them, and a later `lesson-NN-start` delta may overwrite or move an earlier lesson's check file (e.g. adding `@WithMockUser` to controller tests when security arrives). The course app overwrites check files on "start lesson" and 3-way-merges everything else.
- Backend check commands run **reactor-wide** from `apps/ledger-api` (`./mvnw -q -B test -Dgroups=lesson-NN -Dsurefire.failIfNoSpecifiedTests=false`) followed by `node $LEDGER_ROOT/scripts/surefire-ran.mjs . 1`, which fails if no test with that tag actually ran (`-Dgroups` passes vacuously otherwise).
- Angular check commands run **workspace-wide** (`npx nx run-many -t test`), so specs keep working after they move into libraries. Lesson-specific specs are named `*.lesson-NN.spec.ts`.
- Controller tests assert **JSON only** (never construct DTO classes) so they survive the contract-first swap in L25.
- Money travels as a **JSON string** (`"100.00"`), decided in L50 (split from L11) and declared `type: string, format: number` in the contract (L23) so both generators produce `BigDecimal` / `string`.

---

## Phase 1 — Backend foundations: Maven and Spring Boot core (L01–L08, then L43)
*Goal: a running Spring Boot API with accounts in memory, configured, validated, and split into a Maven reactor with a clean dependency story.*

> **Restructured 2026-12-20 (INTUITION FIRST pilot, D-P2M-11).** Order at the start of the course: **00 → 01 → 02 → 49 → 03 …** (order comes from `curriculum.json`; lesson 49 is new and sits after 02; no existing number was changed). The trees of `lesson-03-start` and every later tag are byte-identical to before.

### L00 · The map: what you are going to build and what sits on what (reading lesson — `"code": false`, no tags)
- **Ideas:** what Ledger is; the stack (JVM → libraries → Spring Framework → Spring Boot → your code, with Maven beside it; browser → Angular → your components, with Nx/npm beside it); the path of one click (browser → Angular → HTTP → controller → service → repository → database) with the lesson where each hop is built.
- **Step:** none. **Checks:** the environment only (`java` ≥ 21, Node 24, `./mvnw -v` = 3.9.15, `npx nx --version`).

### L01 · A running web server: your first Spring Boot application
- **Ideas:** what a web server / the application is; a Spring Boot application = one main class + one starter dependency (you declare that you want a web server, you do not write one); reading the start-up log and a 404 answer. Maven is used and explicitly parked ("how, next lesson").
- **Start state (given, not written by the learner):** the parent POM, the `ledger-app` POM, the Maven wrapper.
- **Step:** add `spring-boot-starter-webmvc` to `ledger-app/pom.xml`; write `dev.ledger.LedgerApplication`; `./mvnw -pl ledger-app spring-boot:run`; `curl -i localhost:8080/` → `404` with a JSON body.
- **Files:** `apps/ledger-api/ledger-app/pom.xml`, `ledger-app/src/main/java/dev/ledger/LedgerApplication.java`.
- **Checks:** `web-starter` · `main-class` · `server-answers` (really starts it on a free port, reads the answer, stops it).

### L02 · What Maven did: the POM, where jars come from, the lifecycle and a jar you can run
- **Ideas:** what a build tool is and why; a POM says what (coordinates, dependencies), jars are fetched once from Maven Central into `~/.m2/repository`; the lifecycle is an ordered sequence and you name how far to go (`test`, `package`); the small jar vs the runnable jar.
- **Step:** add `spring-boot-starter-test` → `./mvnw test` runs the given `LedgerApplicationTests`; add `application.yaml` (the application's name); see `java -jar` fail on the plain jar (`no main manifest attribute`), add `spring-boot-maven-plugin`, `./mvnw package`, `java -jar` works.
- **Files:** `ledger-app/pom.xml`, `ledger-app/src/main/resources/application.yaml`.
- **Checks:** `junit-lesson-02` · `executable-jar` · `runs-from-jar`.

### L49 · The POM, properly: parents and inheritance, the wrapper, and plugins bound to phases (taken right after L02)
- **Ideas:** the parent chain and the effective POM (`<relativePath>`); the wrapper (the project carries its own Maven); every build step is a plugin goal, and "configured" (`pluginManagement`) is not "run" (`plugins`).
- **Start state:** a GIVEN enforcer rule (Java ≥ 21) in the parent POM that never runs because it sits under `<pluginManagement>`.
- **Step (a diagnosis):** `./mvnw validate` is green and prints no rule; find out why with `help:effective-pom`; move the plugin under `<build><plugins>`; see `enforcer:…:enforce (enforce-java)` for the parent and for `ledger-app`.
- **Files:** `apps/ledger-api/pom.xml`.
- **Checks:** `enforcer-bound-to-validate` · `pom-structure` · `maven-wrapper` · `mvn-validate`.
- **Where displaced topics went:** see `course/content/lessons/49-the-pom-properly/NOTES.md` (table "Where everything that used to be in lessons 01/02 now lives").

### L03 · Inversion of Control: beans, the ApplicationContext and dependency injection
- **Concepts:** IoC and the container, `ApplicationContext`, beans, stereotypes (`@Component`, `@Service`, `@Repository`), component scanning from the main class's package, **constructor injection** (why not field injection), `@Configuration` + `@Bean` for types you don't own, **bean scopes** (singleton default vs `@Scope("prototype")`, request/session mentioned), **lifecycle** (`@PostConstruct`/`@PreDestroy`, `InitializingBean`, order of callbacks), `ApplicationRunner`, testing without Spring (hand a mock to the constructor) vs `@SpringBootTest`. Python comparison: FastAPI `Depends`, composition roots.
  Docs: https://docs.spring.io/spring-framework/reference/core/beans/introduction.html · https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html · https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html · https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html · https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html · https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html · https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html · https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html
- **Step:** `Account` (id, ownerName, balance `BigDecimal`, openedAt), `AccountRepository` interface (`findAll`, `findById(Long): Optional`, `save` — JPA-compatible signatures), `InMemoryAccountRepository` (`@Repository`), `AccountService` (`@Service`, constructor-injected repository + `Clock`), `LedgerConfig` (`@Configuration`, `@Bean Clock`), `ReferenceGenerator` (`@Scope("prototype")`, a fresh instance per lookup), `DemoDataLoader` (`ApplicationRunner` seeding Alice 100.00 / Bob 50.00, `@PostConstruct` log line).
- **Files:** [ledger-app] `dev/ledger/account/{Account,AccountRepository,InMemoryAccountRepository,AccountService}.java`, `dev/ledger/config/LedgerConfig.java`, `dev/ledger/support/ReferenceGenerator.java`, `dev/ledger/DemoDataLoader.java`.
- **Checks:** `AccountServiceTest` (pure unit test with `Mockito.mock(AccountRepository)` + `Clock.fixed`) · `BeanWiringTest` (`@SpringBootTest` + `OutputCaptureExtension`): beans exist by type (`AccountService`, `AccountRepository`, `Clock`), `AccountService` is the same instance twice, two `ReferenceGenerator` lookups differ, the `@PostConstruct` log line was captured, demo accounts seeded · `di-style` script: `@Service`/`@Repository`/`@Configuration` present, no `@Autowired` fields, `private final` collaborators.
- **Prereqs:** L02.

### L04 · REST controllers: exposing accounts over HTTP
- **Concepts:** REST resource design (nouns, plural, status codes, `Location`), `@RestController`, `@RequestMapping`/`@GetMapping`/`@PostMapping`, `@PathVariable`, `@RequestBody`, `ResponseEntity`, DTO records vs domain objects, JSON with **Jackson 3** (`tools.jackson.*`), **`@WebMvcTest` now lives in `spring-boot-webmvc-test`** (Boot 4 module split), `MockMvcTester`, `@MockitoBean`. Python comparison: FastAPI path operations and Pydantic models.
  Docs: https://docs.spring.io/spring-boot/reference/web/servlet.html · https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html · https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html · https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html · https://docs.spring.io/spring-boot/reference/testing/test-modules.html · https://docs.spring.io/spring-boot/reference/features/json.html
- **Step:** add `spring-boot-starter-webmvc-test` (test); `AccountController` under `/api/accounts`: `GET` list, `GET /{id}` (404 via `ResponseEntity.notFound()` for now), `POST` (201 + Location) with `OpenAccountRequest` / `AccountResponse` records.
- **Files:** [ledger-app] `pom.xml`, `dev/ledger/account/{AccountController,AccountResponse,OpenAccountRequest}.java`.
- **Checks:** `AccountControllerTest` (`@WebMvcTest` + `@MockitoBean AccountService`, JSON-only assertions; the balance assertion accepts number or string) · `rest-shape` script (annotations, records, `ResponseEntity.created`, webmvc-test starter present).
- **Prereqs:** L03.

### L05 · Configuration, profiles and conditional beans
- **Concepts:** externalised configuration precedence, `application.yaml`, **profiles** and `application-{profile}.yaml`, `spring.profiles.active`, type-safe `@ConfigurationProperties` records (constructor binding, `@DefaultValue`), `@ConfigurationPropertiesScan`, relaxed binding and env vars, `@Value` vs properties classes, **auto-configuration's mechanism in miniature**: `@ConditionalOnProperty` on our own bean, tested with `ApplicationContextRunner`; `--debug` conditions report; `spring-boot.run.profiles`.
  Docs: https://docs.spring.io/spring-boot/reference/features/external-config.html · https://docs.spring.io/spring-boot/reference/features/profiles.html · https://docs.spring.io/spring-boot/reference/using/auto-configuration.html · https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html (conditions, `ApplicationContextRunner`) · https://docs.spring.io/spring-boot/maven-plugin/run.html
- **Step:** `LedgerProperties` record (`bank-name`, `currency` default CAD, `limits.daily-transfer` default 5000.00, `demo-data.enabled` default true), `@ConfigurationPropertiesScan`, `GET /api/bank`, `application-dev.yaml` overriding the bank name, `DemoDataLoader` becomes `@ConditionalOnProperty(name = "ledger.demo-data.enabled", havingValue = "true", matchIfMissing = true)`, plugin `<profiles><profile>dev</profile>`, `spring-boot-configuration-processor` (optional).
- **Files:** [ledger-app] `dev/ledger/config/LedgerProperties.java`, `dev/ledger/bank/{BankController,BankInfoResponse}.java`, `LedgerApplication.java`, `DemoDataLoader.java`, `application.yaml`, `application-dev.yaml`, `pom.xml`.
- **Checks:** `LedgerPropertiesTest` (binding via `properties`, defaults, `@ActiveProfiles("dev")`) · `BankControllerTest` (`@WebMvcTest` + `@EnableConfigurationProperties`) · `DemoDataConditionTest` (`ApplicationContextRunner`: bean absent when `ledger.demo-data.enabled=false`, present otherwise) · `config-shape` script.
- **Prereqs:** L04.

### L06 · Validation and error handling with ProblemDetail
- **Concepts:** Bean Validation (`jakarta.validation`: `@NotBlank`, `@DecimalMin`, `@Valid`; Pydantic analogy), `spring-boot-starter-validation`, RFC 9457 Problem Details, `spring.mvc.problemdetails.enabled`, `@RestControllerAdvice` extending `ResponseEntityExceptionHandler`, domain exceptions → status codes (404, later 422), `ProblemDetail` properties (`type`, `errors`), no stack traces on the wire.
  Docs: https://docs.spring.io/spring-boot/reference/web/servlet.html · https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html · https://docs.spring.io/spring-boot/reference/io/validation.html · https://jakarta.ee/specifications/bean-validation/3.1/ · https://www.rfc-editor.org/rfc/rfc9457
- **Step:** add `spring-boot-starter-validation`; annotate `OpenAccountRequest`; `@Valid`; `AccountNotFoundException` (controller's `GET /{id}` now throws it); `ApiExceptionHandler` producing `ProblemDetail` for 404 and validation failures (`errors: [{field, message}]`); enable `spring.mvc.problemdetails.enabled`.
- **Files:** [ledger-app] `pom.xml`, `OpenAccountRequest.java`, `AccountController.java`, `dev/ledger/account/AccountNotFoundException.java`, `dev/ledger/web/ApiExceptionHandler.java`, `application.yaml`.
- **Checks:** `ApiErrorsTest` (`@WebMvcTest`): blank owner → 400 `application/problem+json` with `errors[0].field == "ownerName"`; unknown id → 404 problem with `type` ending `/account-not-found`; malformed JSON → 400 problem · `AccountControllerTest` updated at start (404 path now mocks the exception) still passes.
- **Prereqs:** L04, L05.

### L07 · The reactor: multi-module builds and module selection
- **Concepts:** why split modules, the **reactor** and build order, `${project.version}` + `<dependencyManagement>` for internal artifacts, **`-pl`, `-am`, `-amd`**, why `-pl ledger-app` alone cannot see `ledger-core` (reactor vs local repository), `-Dtest=Class#method` with `-Dsurefire.failIfNoSpecifiedTests=false`, running the app from a reactor (`-pl ledger-app -am spring-boot:run`; `-am` selects the parent and `ledger-core` too, so the parent's **pluginManagement** skips the Boot plugin by default and `ledger-app` opts back in with `<skip>false</skip>` — the first taste of pluginManagement), `-o` offline, `install` and when you actually need it.
  Docs: https://maven.apache.org/guides/mini/guide-multiple-modules.html · https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation · https://maven.apache.org/surefire/maven-surefire-plugin/examples/single-test.html · https://docs.spring.io/spring-boot/maven-plugin/run.html
- **Step:** create module `ledger-core` (move `Account`, `AccountRepository`, `InMemoryAccountRepository`, `AccountService`, `AccountNotFoundException`, `LedgerProperties`, `ReferenceGenerator`; add `spring-boot-starter` + `spring-boot-starter-test`; `<spring-boot.run.skip>true</spring-boot.run.skip>`); `ledger-app` depends on `dev.ledger:ledger-core:${project.version}` managed in the parent; in the parent's `<build><pluginManagement>` configure `spring-boot-maven-plugin` with `<skip>true</skip>` (because `-am` also selects the parent, which has no main class) and in `ledger-app` set `<skip>false</skip>`; update `ledger-api:serve` to `-pl ledger-app -am spring-boot:run`.
- **Files:** [parent] `pom.xml` · [ledger-core] `pom.xml`, moved sources + `AccountServiceTest` · [ledger-app] `pom.xml` · `apps/ledger-api/project.json`.
- **Checks:** reactor lists `ledger-core, ledger-app` in that order (`./mvnw -q validate` + `help:evaluate project.modules`) · `ledger-app` depends on `ledger-core` · `./mvnw -q -pl ledger-app -am test -Dgroups=lesson-07` passes (`ReactorSmokeTest` in app + `AccountServiceTest` now in core) · `./mvnw -q -pl ledger-core test -Dtest=AccountServiceTest` passes · `ledger-core/pom.xml` sets `spring-boot.run.skip` · parent pluginManagement `<skip>true</skip>` for the Boot plugin and `<skip>false</skip>` in `ledger-app`.
- **Prereqs:** L03, L06.

### L08 · The dependency mechanism: scopes, transitives, conflicts and BOMs
- **Concepts:** **scopes** (`compile`, `provided`, `runtime`, `test`) and what lands in `BOOT-INF/lib`, **transitive dependencies**, mediation ("nearest wins") and **`dependency:tree -Dverbose`** ("omitted for conflict/duplicate", "version managed from"), fixing conflicts with `<dependencyManagement>` and `<exclusions>`, **BOMs**: `spring-boot-dependencies` is one (inherited through the parent) and importing another with `<scope>import</scope>` (Guava BOM — not managed by Boot).
  Docs: https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html · https://maven.apache.org/guides/introduction/introduction-to-optional-and-excludes-dependencies.html · https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html · https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.dependency-management
- **Step:** add `org.apache.commons:commons-text` to `ledger-core` (used to normalise owner names); observe in `dependency:tree -Dverbose` that its transitive `commons-lang3` is "managed from" the Boot BOM; add `com.google.guava:guava-bom` import to the parent's `dependencyManagement` and `guava` (no version) to `ledger-core` for `Preconditions`; exclude `commons-text`'s unused transitive with `<exclusions>`; confirm `BOOT-INF/lib` has no test-scoped jars.
- **Files:** [parent] `pom.xml` · [ledger-core] `pom.xml`, `AccountService.java` (uses `WordUtils.capitalizeFully` + `Preconditions.checkArgument`).
- **Checks:** `dependency:tree -Dverbose` for ledger-app contains `commons-lang3` with "version managed from" and exactly one `commons-text` · effective POM `dependencyManagement` contains `guava-bom` import and `guava` resolves without a literal version in `ledger-core/pom.xml` · jar `BOOT-INF/lib` contains no `junit-*`, `mockito-*`, `assertj-*` jars · `AccountServiceTest` (lesson-08 variant: owner "alice SMITH" → "Alice Smith", negative opening balance rejected).
- **Prereqs:** L07.

### L43 · Maven troubleshooting lab (taken after L08) — reading errors, `-X`/`-e`/`-U`/`-o`, effective POM, resume, IDE refresh
- **Concepts:** how to READ a Maven failure (the `[ERROR]` block, "Could not resolve dependencies", "Plugin … or one of its dependencies could not be resolved", "Non-resolvable parent POM", "package … does not exist", enforcer rule failures), the diagnostic toolbox: `-e` (stack trace), `-X` (debug log: which POM/plugin/property won), `-U` (force SNAPSHOT/metadata refresh), `-o` (offline), `-q`/`-B`/`-ntp`, `help:effective-pom`, `help:effective-settings`, `help:describe -Dplugin=…`, `dependency:tree -Dverbose`, `dependency:analyze`, `-rf :module` (resume from), `-pl … -am` vs install, `mvn clean` vs `target/`, corrupt artifacts in `~/.m2/repository` (`*.lastUpdated`, `_remote.repositories`), wrong `JAVA_HOME`, the IDE side: VS Code "Java: Clean Java Language Server Workspace", Maven panel reload, `java.configuration.updateBuildConfiguration`, why the IDE and `./mvnw` can disagree (IDE caches), `.mvn/maven.config` and `.mvn/jvm.config`.
  Docs: https://maven.apache.org/guides/mini/guide-configuring-maven.html · https://maven.apache.org/ref/current/maven-embedder/cli.html · https://maven.apache.org/plugins/maven-help-plugin/ · https://maven.apache.org/plugins/maven-dependency-plugin/analyze-mojo.html · https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance · https://maven.apache.org/configure.html · https://code.visualstudio.com/docs/java/java-build#_maven
- **Step (a lab):** the START state deliberately breaks the reactor in three independent ways (a typo'd Spring Boot parent version → "Non-resolvable parent POM"; a dependency with a version that does not exist → "Could not resolve"; `ledger-app` removed from `<modules>` so `./mvnw -pl ledger-app -am test` says "Could not find the selected project"). The learner diagnoses each with the toolbox (`-e`, `-X`, `help:effective-pom`, `dependency:tree`) and fixes the POMs back to a healthy reactor; then adds `apps/ledger-api/.mvn/maven.config` (`--batch-mode --no-transfer-progress --fail-at-end`) and `.mvn/jvm.config` (`-Xmx1g`) and writes `apps/ledger-api/TROUBLESHOOTING.md` (symptom → command → cause → fix, one row per break).
- **Files:** [parent] `pom.xml` · [ledger-core] `pom.xml` · [ledger-app] `pom.xml` · `apps/ledger-api/.mvn/maven.config`, `.mvn/jvm.config`, `TROUBLESHOOTING.md`.
- **Checks:** `./mvnw -q -B validate` passes again · `./mvnw -q -pl ledger-app -am test -Dgroups=lesson-02` passes (reactor healthy) · `help:effective-pom -Doutput=target/effective-pom.xml` produced and contains `spring-boot-starter-parent` 4.1.2 · `.mvn/maven.config` contains `--fail-at-end` and `.mvn/jvm.config` exists · `TROUBLESHOOTING.md` names all three symptoms (Node check for key phrases).
- **Prereqs:** L08. *(Built on a side branch from lesson-08-solution; later lessons do not depend on it.)*

---

## Phase 2 — Persistence: JPA, Flyway, transactions, locking and money (L09–L14)
*Goal: accounts and a transaction ledger in H2 (PostgreSQL mode), migrated by Flyway, with safe deposits and transfers. Opens with a refresher and the Ledger map.*

### L09 · Spring Data JPA and H2
- **Concepts:** ORM, JPA vs Hibernate, `@Entity`/`@Id`/`@GeneratedValue`, `@Column(precision=19, scale=4)`, `JpaRepository`, **derived queries**, `@DataJpaTest` (module `spring-boot-data-jpa-test`; transactional rollback; replaces the DataSource unless `@AutoConfigureTestDatabase(replace = NONE)`), a test-only `@SpringBootApplication` for a library module, H2 in-memory `MODE=PostgreSQL`, per-context test databases via `${random.uuid}`, `spring.jpa.open-in-view=false`, `show-sql`, `ddl-auto` (temporary `create-drop`), auto-config backing off when you set a URL. Python: SQLAlchemy.
  Docs: https://docs.spring.io/spring-boot/reference/data/sql.html · https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html · https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html · https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html · https://www.h2database.com/html/features.html
- **Step:** `ledger-core`: add `spring-boot-starter-data-jpa`, `com.h2database:h2` (runtime), `spring-boot-starter-data-jpa-test` (test); `Account` → entity; `AccountRepository extends JpaRepository<Account, Long>` with `findByOwnerNameIgnoreCase`; delete `InMemoryAccountRepository`; `src/test/java/dev/ledger/CoreTestApplication.java`; datasource URL in `ledger-app/application.yaml` and `ledger-core/src/test/resources/application.yaml` (`jdbc:h2:mem:ledger-${random.uuid};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH`), `open-in-view=false`.
- **Files:** [ledger-core] `pom.xml`, `Account.java`, `AccountRepository.java`, `src/test/java/dev/ledger/CoreTestApplication.java`, `src/test/resources/application.yaml` · [ledger-app] `application.yaml`.
- **Checks:** `AccountRepositoryTest` (`@DataJpaTest` + `@AutoConfigureTestDatabase(replace = NONE)`): round-trip keeps scale 4, derived query ignores case · `InMemoryAccountRepository` gone · `dependency:tree` shows `h2:jar:…:runtime` · earlier lessons pass.
- **Prereqs:** L08.

### L10 · Schema migrations with Flyway
- **Concepts:** migrations vs `ddl-auto`, `spring-boot-starter-flyway` (Boot 4), `V<version>__<name>.sql` and `classpath:db/migration`, `flyway_schema_history`, `ddl-auto=validate`, `{vendor}` locations, test-only migrations, baseline, immutability of applied migrations.
  Docs: https://docs.spring.io/spring-boot/how-to/data-initialization.html · https://documentation.red-gate.com/flyway/flyway-concepts/migrations · https://documentation.red-gate.com/flyway/flyway-concepts/migrations/versioned-migrations
- **Step:** add `spring-boot-starter-flyway` to `ledger-core`; `V1__create_accounts.sql`, `V2__seed_demo_accounts.sql` (Alice 100.00, Bob 50.00); `ddl-auto: validate`; delete `DemoDataLoader` and the `demo-data` property (L05's `DemoDataConditionTest` is replaced at start by a Flyway-based variant).
- **Files:** [ledger-core] `pom.xml`, `src/main/resources/db/migration/V1__create_accounts.sql`, `V2__seed_demo_accounts.sql` · [ledger-app] `application.yaml`, `DemoDataLoader.java` (deleted).
- **Checks:** `FlywayMigrationTest`: versions 1 and 2 are applied (not a count), `accounts` columns `id, owner_name, balance NUMERIC(19,4), opened_at`, two seeded rows · `ddl-auto` is `validate` · `DemoDataLoader` removed.
- **Prereqs:** L09.

### L11 · A deposit is two writes: the journal, a transaction, `@Transactional` and the proxy
*(Split on 2026-12-22: exact money, the serializer and the endpoint moved to L50, which is read right after this lesson.)*
- **Concepts:** the journal (one row per balance change, never updated), ACID in one method, `@Transactional` via proxies (self-invocation, public methods, rollback on `RuntimeException`, `rollbackFor`), propagation, read-only, dirty checking, `@MockitoBean` to force a failure.
  Docs: https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html · https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html · https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html
- **Step:** `Transaction` entity + `V3__create_transactions.sql`, `TransactionType`, `TransactionRepository`, `Account.deposit(amount)` (plain `BigDecimal.add`), `AccountService.deposit(id, amount)` `@Transactional`. No HTTP endpoint yet: the lesson is proved by a service test.
- **Files:** [ledger-core] `dev/ledger/transaction/{Transaction,TransactionType,TransactionRepository}.java`, `dev/ledger/account/{Account,AccountService}.java`, `db/migration/V3__create_transactions.sql`.
- **Checks:** `junit-lesson-11` = `DepositServiceTest` (`@SpringBootTest`): balance up + one `DEPOSIT` row with `balance_after`; zero rejected; with `@MockitoBean TransactionRepository` throwing on save, balance unchanged (rollback) · `journal-shape`.
- **Prereqs:** L10.

### L50 · Exact money: `BigDecimal`, `NUMERIC(19,4)`, money as a JSON string, and the deposit endpoint (read right after L11)
- **Concepts:** why a `double` cannot count cents; **`BigDecimal`** scale and rounding (`HALF_EVEN`), one helper that owns the rule, `NUMERIC(19,4)` in the column vs two decimals on the screen; **money as a JSON string** via a `@JacksonComponent` `ValueSerializer<BigDecimal>` (Boot 4 / Jackson 3; `@JsonComponent` in Boot 3) — which web slices pick up too; a validated request record.
  Docs: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html · https://docs.spring.io/spring-boot/reference/features/json.html
- **Step:** `Money` helper; `Account` and `AccountService` switch their arithmetic to it (two edits to lesson 11's own lines); `MoneySerializer` (`@JacksonComponent`); `DepositRequest` with `@DecimalMin("0.01")`, `TransactionResponse`, `POST /api/accounts/{id}/deposits` → 201.
- **Files:** [ledger-core] `dev/ledger/money/Money.java`, `dev/ledger/account/{Account,AccountService}.java` · [ledger-app] `dev/ledger/account/{DepositRequest,TransactionResponse,AccountController}.java`, `dev/ledger/config/MoneySerializer.java`.
- **Checks:** `junit-lesson-50` = `MoneyTest` (scale 4, half-even ties, plain two-decimal format), `DepositControllerTest` (201, 400 for `0.00`, `balance` as the JSON **string** `"125.00"`), `MoneyWireFormatTest` (`@JsonTest`), plus lesson 11's `DepositServiceTest` · `money-shape`.
- **Prereqs:** L11.

### L12 · Transfers
- **Concepts:** a multi-account business operation in one transaction, invariants (no negative balance), domain exceptions → **422** (`InsufficientFundsException`) and 400 (`SameAccountTransferException`), double-entry rows (`TRANSFER_OUT` + `TRANSFER_IN` sharing a `reference`), service vs controller responsibilities, idempotency keys (concept).
  Docs: https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html · https://www.rfc-editor.org/rfc/rfc9110#status.422
- **Step:** `TransferService.transfer(from, to, amount)` (`@Transactional`, writes both rows, uses `ReferenceGenerator`), exceptions, `POST /api/transfers` → 201 `TransferResponse`, handler mappings.
- **Files:** [ledger-core] `dev/ledger/transfer/{TransferService,TransferResult,InsufficientFundsException,SameAccountTransferException}.java` · [ledger-app] `dev/ledger/transfer/{TransferController,TransferRequest,TransferResponse}.java`, `ApiExceptionHandler.java`.
- **Checks:** `TransferServiceTest`: balances move, two rows written with the same reference; insufficient funds leaves both unchanged · `TransferControllerTest`: 201, 422 problem with `type` ending `/insufficient-funds`, 400 for same account.
- **Prereqs:** L11, L50.

### L13 · Locking: making transfers safe under concurrency
- **Concepts:** lost updates and races, isolation levels, **optimistic locking** (`@Version`, `OptimisticLockingFailureException`) vs **pessimistic locking** (`@Lock(PESSIMISTIC_WRITE)`, `SELECT … FOR UPDATE`), deadlocks and consistent lock ordering, `LOCK_TIMEOUT`, testing concurrency with an `ExecutorService`. Scaled analogy: a lock wait vs a method call.
  Docs: https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html · https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#locking-and-concurrency · https://www.h2database.com/html/commands.html#set_lock_timeout
- **Step:** `V4__add_account_version.sql` + `@Version`; `AccountRepository.findByIdForUpdate` with `@Lock(PESSIMISTIC_WRITE)`; `TransferService` locks both accounts in ascending-id order; `;LOCK_TIMEOUT=10000` on the datasource URL.
- **Files:** [ledger-core] `V4__add_account_version.sql`, `Account.java`, `AccountRepository.java`, `TransferService.java`, `application.yaml` (test + app).
- **Checks:** `ConcurrentTransferTest`: 40 concurrent transfers in both directions preserve the total and never go negative · `AccountRepository` declares a `@Lock(PESSIMISTIC_WRITE)` query · `accounts.version` column exists.
- **Prereqs:** L12.

### L14 · Transaction history with paging and queries
- **Concepts:** `Pageable`/`Page`/`Sort`, page DTOs, derived query with `OrderBy`, JPQL `@Query` with optional filters, an index for the query path, N+1 awareness, `@WebMvcTest` with query params.
  Docs: https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html · https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html#jpa.query-methods.at-query · https://docs.spring.io/spring-data/commons/reference/repositories/core-concepts.html
- **Step:** `TransactionRepository.findByAccountIdOrderByOccurredAtDesc(Long, Pageable)` + JPQL range query; `GET /api/accounts/{id}/transactions?page&size&from&to` → `PageResponse<TransactionResponse>`; `V5__index_transactions.sql`.
- **Files:** [ledger-core] `TransactionRepository.java`, `V5__index_transactions.sql`, `dev/ledger/transaction/TransactionQueryService.java` · [ledger-app] `dev/ledger/transaction/{TransactionController,PageResponse}.java`.
- **Checks:** `TransactionRepositoryTest` (`@DataJpaTest`): newest first, `totalElements`, range filter · `TransactionControllerTest`: `?page=1&size=2` → `page.number == 1`; unknown account → 404.
- **Prereqs:** L13.

---

## Phase 3 — The Angular frontend (L15–L22)
*Goal: a signals-based Angular 22 app that lists accounts, deposits, transfers and shows history against the real API. Opens with a refresher and the Ledger map. The app `apps/ledger-web` (zoneless, Vitest, ESLint) is scaffolded in the start state. A JARGON box in L15 explains the TestBed specs the learner reads before L22.*

### L15 · Standalone components and templates
- **Concepts:** what Angular is, **standalone components** (NgModules = older code), `@Component` (decorators ↔ Python decorators), templates vs JSX, interpolation and property binding, **control flow** `@if`/`@for` with `track` (`*ngIf`/`*ngFor` = older code), signal **inputs** (`input.required<T>()`), the style guide naming (`account-card.ts`, class `AccountCard`), zoneless in one paragraph.
  Docs: https://angular.dev/essentials/components · https://angular.dev/guide/components · https://angular.dev/guide/components/inputs · https://angular.dev/guide/templates · https://angular.dev/guide/templates/control-flow · https://angular.dev/guide/templates/binding · https://angular.dev/style-guide · https://angular.dev/guide/zoneless
- **Step:** `Account` interface; `AccountCard` (`input.required<Account>()`, `@if` low-balance badge); `AccountList` rendering a hard-coded array with `@for … track a.id`; `App` renders `AccountList`.
- **Files:** `apps/ledger-web/src/app/accounts/{account.ts,account-card.ts|.html|.css,account-list.ts|.html}`, `app.ts|.html`.
- **Checks:** `account-card.lesson-15.spec.ts` (owner + balance rendered; badge when balance < 10) · `account-list.lesson-15.spec.ts` (one card per account).
- **Prereqs:** L01 (orientation only).

### L16 · Signals, services, DI — and events
- **Concepts:** **signals** (`signal`, `computed`, `effect`, `update`), **services** + `@Injectable({providedIn:'root'})`, `inject()` (constructor injection = older code), injectors vs Spring's container, `provide*` in `app.config.ts`, **event binding** `(click)` and **`output()`** (child → parent), the currency pipe, styles & encapsulation.
  Docs: https://angular.dev/essentials/signals · https://angular.dev/guide/signals · https://angular.dev/essentials/dependency-injection · https://angular.dev/guide/di · https://angular.dev/guide/di/creating-and-using-services · https://angular.dev/guide/components/outputs · https://angular.dev/guide/templates/event-listeners · https://angular.dev/guide/templates/pipes
- **Step:** `AccountsStore` (signals + computed total + `upsert`), `AccountsPage` injects it; `AccountCard` emits `selected` via `output()`, page shows the selected account; currency pipe on balances.
- **Files:** `accounts/accounts-store.ts`, `accounts/accounts-page.ts|.html`, `account-card.*`, `app.*`.
- **Checks:** `accounts-store.lesson-16.spec.ts` · `accounts-page.lesson-16.spec.ts` (renders store, total; clicking a card marks it selected) — spec provides `provideHttpClient()`+testing providers from the start so it survives L17.
- **Prereqs:** L15.

### L17 · HttpClient, the dev proxy, and your first `project.json` edit
- **Concepts:** `provideHttpClient(withFetch())`, **Observables** (just enough RxJS), typed responses, `toSignal`, error handling, the **dev proxy** (`proxy.conf.json` → `http://localhost:8080`) vs CORS, **`project.json` primer**: targets, executors, options (`serve.options.proxyConfig`), `HttpTestingController`.
  Docs: https://angular.dev/guide/http · https://angular.dev/guide/http/setup · https://angular.dev/guide/http/making-requests · https://angular.dev/guide/http/testing · https://angular.dev/ecosystem/rxjs-interop · https://angular.dev/tools/cli/serve · https://nx.dev/docs/reference/project-configuration
- **Step:** `AccountsApi` (`list()`, `get(id)`, `open(req)`) — kept as the app's adapter for the rest of the course; `provideHttpClient(withFetch())`; `proxy.conf.json` wired into `serve`; `AccountsPage` loads on init.
- **Files:** `accounts/accounts-api.ts`, `app.config.ts`, `apps/ledger-web/proxy.conf.json`, `apps/ledger-web/project.json`, `accounts-page.ts`.
- **Checks:** `accounts-api.lesson-17.spec.ts` · `accounts-page.lesson-17.spec.ts` · proxy present and referenced by the serve target.
- **Prereqs:** L16, L04.

### L18 · Routing
- **Concepts:** `provideRouter`, route definitions, `RouterOutlet`, `routerLink`/`routerLinkActive`, route params as **component inputs** (`withComponentInputBinding()`), **lazy loading** (`loadComponent`), redirects/wildcards, `RouterTestingHarness`.
  Docs: https://angular.dev/guide/routing · https://angular.dev/guide/routing/define-routes · https://angular.dev/guide/routing/show-routes-with-outlets · https://angular.dev/guide/routing/navigate-to-routes · https://angular.dev/guide/routing/read-route-state · https://angular.dev/guide/routing/loading-strategies
- **Step:** routes `''→/accounts`, `/accounts`, `/accounts/:id` (lazy `AccountDetailPage`, `id = input.required<string>()`), `**`; nav shell.
- **Files:** `app.routes.ts`, `app.config.ts`, `app.html`, `accounts/account-detail-page.ts|.html`, `not-found-page.ts`.
- **Checks:** `app.routes.lesson-18.spec.ts` (harness: detail renders id; unknown → not-found; `/` redirects) · lazy route uses `loadComponent`.
- **Prereqs:** L17.

### L19 · Reactive forms: the deposit form
- **Concepts:** three form approaches, **typed reactive forms** (`FormBuilder.nonNullable.group`), validators/error state, `touched/dirty`, submit/reset, disabled while pending, surfacing server ProblemDetail errors.
  Docs: https://angular.dev/guide/forms · https://angular.dev/guide/forms/reactive-forms · https://angular.dev/guide/forms/typed-forms · https://angular.dev/guide/forms/form-validation
- **Step:** `DepositForm` on the detail page; `AccountsApi.deposit(id, amount)`; store update; error banner.
- **Files:** `accounts/deposit-form.ts|.html`, `accounts-api.ts`, `account-detail-page.*`.
- **Checks:** `deposit-form.lesson-19.spec.ts`.
- **Prereqs:** L18.

### L20 · Signal Forms: the transfer form
- **Concepts:** **Signal Forms** (`@angular/forms/signals`, v22): `form()`, `FormField`, `FormRoot`, schema validators (`required`, `min`), cross-field `validate` with `valueOf`, field state (`value()`, `valid()`, `errors()`, `touched()`), `submit()` and `submitting()`; reactive vs signal forms.
  Docs: https://angular.dev/guide/forms/signals/overview · https://angular.dev/guide/forms/signals/models · https://angular.dev/guide/forms/signals/validation · https://angular.dev/guide/forms/signals/field-state-management · https://angular.dev/guide/forms/signals/form-submission · https://angular.dev/guide/forms/signals/comparison
- **Step:** `TransferForm` (`/transfer`) with schema validation incl. "accounts must differ", `TransfersApi`, submit → `POST /api/transfers`, store refresh.
- **Files:** `transfers/transfer-form.ts|.html`, `transfers/transfers-api.ts`, `app.routes.ts`.
- **Checks:** `transfer-form.lesson-20.spec.ts`.
- **Prereqs:** L19.

### L21 · `httpResource` and the transaction history view
- **Concepts:** `resource`/`httpResource` (`value()`, `isLoading()`, `error()`, `hasValue()`, `reload()`), request objects with `params`, pagination as signals, loading/empty/error states. Scaled analogy: an HTTP round trip vs a method call.
  Docs: https://angular.dev/guide/http/http-resource · https://angular.dev/guide/signals/resource · https://angular.dev/guide/templates/defer
- **Step:** `TransactionsPage` (`/accounts/:id/transactions`) with `page` signal + `httpResource`, prev/next, date pipe, empty state.
- **Files:** `transactions/transactions-page.ts|.html`, `app.routes.ts`.
- **Checks:** `transactions-page.lesson-21.spec.ts`.
- **Prereqs:** L18, L14.

### L22 · Testing Angular: TestBed, fixtures, harnesses
- **Concepts:** Vitest runner (default since v21), `TestBed`, `ComponentFixture`, `setInput`, `await fixture.whenStable()` in zoneless, `HttpTestingController`, stubbing providers, harnesses overview, what to test.
  Docs: https://angular.dev/guide/testing · https://angular.dev/guide/testing/components-basics · https://angular.dev/guide/testing/components-scenarios · https://angular.dev/guide/testing/services · https://angular.dev/guide/testing/utility-apis · https://angular.dev/guide/testing/component-harnesses-overview
- **Step:** write `account-card.spec.ts` (3 cases), `accounts-store.spec.ts` (2), `deposit-form.spec.ts` (2) from behaviour descriptions.
- **Files:** `accounts/{account-card,accounts-store,deposit-form}.spec.ts`.
- **Checks:** required `it(` titles present and `nx run-many -t test` passes · **sabotage** check mutates `account-card.ts` in place (badge threshold flipped), asserts the learner's spec fails, restores in `finally`.
- **Prereqs:** L19.

---

## Phase 4 — OpenAPI contract-first (L23–L27)
*Goal: one YAML contract generates the Spring server interfaces and the Angular client, with Swagger UI for exploration.*

### L23 · Writing the OpenAPI contract
- **Concepts:** contract-first vs code-first, OpenAPI 3.0 structure, `$ref`, `operationId` → method names, tags → classes, ProblemDetail & paging schemas, **money as `type: string, format: number`** (→ `BigDecimal` in Java, `string` in TS), validation, **`nx:run-commands` primer** (a target that runs a shell command), `openapitools.json` pinning the generator.
  Docs: https://spec.openapis.org/oas/v3.0.3 · https://learn.openapis.org/ · https://openapi-generator.tech/docs/usage#validate · https://openapi-generator.tech/docs/installation · https://nx.dev/docs/reference/project-configuration
- **Step:** complete `libs/api-contract/openapi/ledger-api.yaml` (accounts + bank shipped as a worked example ≈40%; learner writes deposits, transfers, transactions), `libs/api-contract/project.json` `validate` target, `openapitools.json` (`generator-cli.version: 7.27.0`).
- **Files:** `libs/api-contract/openapi/ledger-api.yaml`, `libs/api-contract/project.json`, `openapitools.json`.
- **Checks:** `nx run api-contract:validate` exits 0 · operationIds `listAccounts, openAccount, getAccount, deposit, listTransactions, transfer, getBankInfo` · every 4xx references `ProblemDetail` · `Account.balance` is `type: string, format: number`.
- **Prereqs:** L14.

### L24 · Plugins and executions: generating Spring interfaces
- **Concepts:** **Maven plugins and executions** (goal bound to `generate-sources`, `<executions>`, plugin vs execution `<configuration>`), `openapi-generator-maven-plugin` (`spring` generator: `interfaceOnly`, `useSpringBoot4`, `useTags`, `skipDefaultInterface`, `openApiNullable=false`, `documentationProvider=none`, `useResponseEntity`), `inputSpec` resolved against the CWD → use `${project.basedir}/../../../libs/...`, generated sources as compile roots, `target/` is disposable, reactor ordering, `-X`.
  Docs: https://openapi-generator.tech/docs/plugins · https://openapi-generator.tech/docs/generators/spring · https://github.com/OpenAPITools/openapi-generator/blob/master/modules/openapi-generator-maven-plugin/README.md · https://maven.apache.org/guides/mini/guide-configuring-plugins.html · https://maven.apache.org/guides/introduction/introduction-to-plugins.html · https://maven.apache.org/guides/mini/guide-generating-sources.html
- **Step:** new module `ledger-contract` (deps: `spring-boot-starter-webmvc` provided, `jakarta.validation-api`, `jackson-annotations`), plugin generating `dev.ledger.api.*Api` + `dev.ledger.api.model.*`; add to the reactor before `ledger-core`.
- **Files:** [parent] `pom.xml` · [ledger-contract] `pom.xml`.
- **Checks:** `./mvnw -q -pl ledger-contract generate-sources` creates `target/generated-sources/openapi/src/main/java/dev/ledger/api/AccountsApi.java` · effective POM binds the `generate` goal to `generate-sources` · `./mvnw -q -pl ledger-contract -am compile` passes.
- **Prereqs:** L23, L08.

### L25 · Implementing the contract — and reading the generated models
- **Concepts:** compile errors as contract enforcement, implementing generated interfaces, **how openapi-generator turns schemas into models** (read the generated `Account.java` line by line: fields, `@JsonProperty`, `@Valid`/`@NotNull` from `required`, `BigDecimal` from `Money`'s `string/number`, enums from `enum`, `$ref` → nested model, the `Money` alias inlined), generated models vs hand-written DTOs (swap), mapping between domain entities and API models (why entities never go on the wire), what stays in the controller.
  Docs: https://openapi-generator.tech/docs/generators/spring (interfaceOnly) · https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods.html
- **Step:** `ledger-app` depends on `ledger-contract`; `AccountController implements AccountsApi`, `TransferController implements TransfersApi`, `TransactionController implements TransactionsApi`, `BankController implements BankApi`; delete hand-written request/response records in favour of `dev.ledger.api.model.*`.
- **Files:** [ledger-app] `pom.xml`, four controllers, deleted DTOs.
- **Checks:** controllers `implements` generated interfaces · hand-written DTO files gone · all earlier JSON-only controller tests still pass · `./mvnw -q test -Dgroups=lesson-25` (`ContractConformanceTest`: every operationId has an implementing method).
- **Prereqs:** L24.

### L26 · Generating the Angular client as a cached Nx target
- **Concepts:** the SAME schemas as TypeScript (`account.ts` next to `Account.java`: interfaces, `string` for Money, `Date` vs string for date-time, enums as string unions/const objects), generated services wrapping `HttpClient`, `typescript-angular` generator options, **`inputs`** (`"{workspaceRoot}/libs/api-contract/openapi/**/*"`), **`outputs`**, **`cache: true`**, **`dependsOn`** (`{"projects":["api-client"],"target":"generate"}`), **`implicitDependencies`** (`api-client` → `api-contract`), TS path alias `@ledger/api-client` in `tsconfig.base.json` (JARGON; deepened in L33), the adapter pattern: `AccountsApi` delegates to the generated `AccountsService`.
  Docs: https://openapi-generator.tech/docs/generators/typescript-angular · https://nx.dev/docs/reference/project-configuration · https://nx.dev/docs/reference/inputs · https://nx.dev/docs/features/cache-task-results · https://nx.dev/docs/getting-started/tutorials/configuring-tasks
- **Step:** `libs/api-client/project.json` (`generate` target), `.gitignore` for generated code, `ledger-web` `dependsOn`, path alias, `AccountsApi`/`TransfersApi` delegate to generated services, `provideApi`/base path config.
- **Files:** `libs/api-client/project.json`, `libs/api-client/src/index.ts`, `apps/ledger-web/project.json`, `tsconfig.base.json`, `app.config.ts`, `accounts-api.ts`, `transfers-api.ts`.
- **Checks:** `nx run api-client:generate` produces `src/generated/api/accounts.service.ts` · second run reports a cache hit · `nx show project api-client --json` has `implicitDependencies: ["api-contract"]` and `targets.generate.cache === true` · `nx run-many -t test` and `nx build ledger-web` pass.
- **Prereqs:** L23, L17.

### L27 · Swagger UI with springdoc and drift detection
- **Concepts:** `springdoc-openapi-starter-webmvc-ui` 3.x, `/swagger-ui.html`, `/v3/api-docs`, serving the **contract** as the UI source, copying the spec into the jar with `maven-resources-plugin`, a **drift test**, `@SpringBootTest(RANDOM_PORT)` + `@AutoConfigureRestTestClient` + `RestTestClient` (Boot 4).
  Docs: https://springdoc.org/ · https://docs.spring.io/spring-boot/reference/web/servlet.html · https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html · https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
- **Step:** springdoc in `ledger-app`; spec copied to `static/openapi/`; `springdoc.swagger-ui.url`; `ContractDriftTest` (skeleton throws at start) asserting every contract path exists in `/v3/api-docs`.
- **Files:** [ledger-app] `pom.xml`, `application.yaml`, `src/test/java/dev/ledger/ContractDriftTest.java`.
- **Checks:** `SwaggerUiTest`: `/swagger-ui/index.html` 200, `/openapi/ledger-api.yaml` 200, `/v3/api-docs` lists `/api/accounts` · `ContractDriftTest` passes.
- **Prereqs:** L25.

---

## Phase 5 — Security: Spring Security, JWT and Angular auth (L28–L31)

### L28 · Spring Security fundamentals and users
- **Concepts:** the **filter chain**, authentication vs authorization, Security 7's lambda-only DSL (`.and()` gone), `requestMatchers`, stateless sessions + CSRF off, `PasswordEncoder` (BCrypt via delegating encoder), `UserDetailsService`, `httpBasic()` so unauthenticated requests get **401** (without an entry point you get 403 — GOTCHA), `spring-security-test` + `@WithMockUser`.
  Docs: https://docs.spring.io/spring-security/reference/servlet/architecture.html · https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html · https://docs.spring.io/spring-security/reference/servlet/authentication/passwords/password-encoder.html · https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/setup.html · https://docs.spring.io/spring-boot/reference/web/spring-security.html · https://docs.spring.io/spring-security/reference/migration/index.html
- **Step:** `V6__create_users.sql` (users with `roles`; alice=USER,ADMIN; bob=USER; BCrypt hashes); `User` + `UserRepository` + `JpaUserDetailsService`; `SecurityConfig` permitting `/api/bank`, `/api/auth/**`, `/swagger-ui/**`, `/v3/api-docs/**`, `/openapi/**`, everything else authenticated, `httpBasic(withDefaults())`; start delta adds `@WithMockUser` to earlier controller tests.
- **Files:** [ledger-core] `V6__create_users.sql`, `dev/ledger/user/{User,UserRepository}.java` · [ledger-app] `pom.xml`, `dev/ledger/security/{SecurityConfig,JpaUserDetailsService}.java`.
- **Checks:** `SecurityBaselineTest`: anonymous `GET /api/accounts` → 401 with `WWW-Authenticate`; Basic `alice` → 200; `/api/bank` and `/swagger-ui/index.html` anonymous → 200 · `JpaUserDetailsServiceTest`.
- **Prereqs:** L27.

### L29 · Issuing and validating JWTs
- **Concepts:** JWT anatomy, HS256 vs RS256, claims, `spring-boot-starter-security-oauth2-resource-server`, `NimbusJwtEncoder.withSecretKey` (Security 7.0+), `NimbusJwtDecoder.withSecretKey`, `oauth2ResourceServer(o -> o.jwt(withDefaults()))`, `AuthenticationManager`, secrets in config, expiry/clock skew, contract update (`/api/auth/login`, `bearerAuth`).
  Docs: https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html · https://docs.spring.io/spring-security/site/docs/current/api/org/springframework/security/oauth2/jwt/NimbusJwtEncoder.html · https://docs.spring.io/spring-boot/reference/security/oauth2.html · https://www.rfc-editor.org/rfc/rfc7519
- **Step:** contract gains `POST /api/auth/login` + `bearerAuth`; `JwtConfig`, `TokenService`, `AuthController implements AuthApi`; resource server replaces `httpBasic`.
- **Files:** `libs/api-contract/openapi/ledger-api.yaml` · [ledger-app] `pom.xml`, `application.yaml`, `dev/ledger/security/{JwtConfig,TokenService,AuthController}.java`, `SecurityConfig.java`.
- **Checks:** `AuthFlowTest` (RANDOM_PORT + RestTestClient): login → token; bad password → 401; token → 200; tampered → 401 · contract has `bearerAuth`.
- **Prereqs:** L28.

### L30 · Angular authentication: login, interceptor, guard
- **Concepts:** functional interceptors, `Authorization: Bearer`, global 401 handling, `CanActivateFn`, `returnUrl`, token storage trade-offs, `AuthStore`, logout.
  Docs: https://angular.dev/guide/http/interceptors · https://angular.dev/guide/routing/common-router-tasks · https://angular.dev/api/router/CanActivateFn · https://angular.dev/best-practices/security
- **Step:** `LoginPage` (signal form) using generated `AuthService`; `AuthStore` (sessionStorage); `authInterceptor`; `authGuard` on every route except `/login`; nav shows user + logout; start delta gives the routing spec a logged-in store.
- **Files:** `auth/{login-page.ts|.html,auth-store.ts,auth-interceptor.ts,auth-guard.ts}`, `app.config.ts`, `app.routes.ts`, `app.html`.
- **Checks:** `auth-interceptor.lesson-30.spec.ts` · `auth-guard.lesson-30.spec.ts` · `login-page.lesson-30.spec.ts`.
- **Prereqs:** L29, L20.

### L31 · Authorization: ownership and method security
- **Concepts:** ownership vs roles, `@AuthenticationPrincipal Jwt`, `roles` claim → `ROLE_` authorities (`JwtAuthenticationConverter`), `@EnableMethodSecurity` + `@PreAuthorize`, 403 vs 404, `jwt()` post-processor in slices.
  Docs: https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html · https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html#oauth2resourceserver-jwt-authorization · https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/oauth2.html#testing-jwt
- **Step:** `V7__accounts_owner_user.sql` (FK + backfill); accounts scoped to the current user; transfers only from owned accounts (403 problem); converter; `AdminAccountsController implements AdminApi` (`@PreAuthorize("hasRole('ADMIN')")`); contract update.
- **Files:** [ledger-core] `V7__accounts_owner_user.sql`, `Account.java`, `AccountService.java`, `TransferService.java` · [ledger-app] `AccountController.java`, `dev/ledger/admin/AdminAccountsController.java`, `SecurityConfig.java` · contract.
- **Checks:** `OwnershipTest`: bob cannot see alice's account (404); transfer from a non-owned account → 403 problem; `/api/admin/accounts` 403 for bob, 200 for alice.
- **Prereqs:** L29.

---

## Phase 6 — Nx deep-dive: tasks, caching, libraries and boundaries (L32–L36)

### L32 · The project graph, caching and `affected`
- **Concepts:** project graph → task graph, `nx.json` (`namedInputs`, `targetDefaults`), inputs/outputs and the computation hash, local cache, **`nx affected`**, `dependsOn` (`^build`), `implicitDependencies` for the Maven ↔ contract edge, `nx graph`, `nx show project`, `nx reset`. Scaled analogy: cache hit vs miss.
  Docs: https://nx.dev/docs/getting-started/how-nx-works · https://nx.dev/docs/features/explore-graph · https://nx.dev/docs/features/cache-task-results · https://nx.dev/docs/features/ci-features/affected · https://nx.dev/docs/reference/nx-json · https://nx.dev/docs/reference/inputs · https://nx.dev/docs/reference/nx-commands
- **Step:** `namedInputs` (`default`, `production`, `maven`); `ledger-api` targets get `inputs`/`outputs`/`cache: true`; `implicitDependencies: ["api-contract"]`; `targetDefaults.build.dependsOn = ["^build"]`.
- **Files:** `nx.json`, `apps/ledger-api/project.json`.
- **Checks:** `nx show project ledger-api --json`: `targets.test.cache === true`, outputs include `target`, implicit dep on `api-contract` · `nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml` lists `ledger-api`, `api-client`, `ledger-web` · second `nx run ledger-api:validate` is a cache hit · `nx graph --file` has edges `ledger-api→api-contract`, `ledger-web→api-client→api-contract`.
- **Prereqs:** L26.

### L33 · Libraries and generators I: `ui` and `data-access`
- **Concepts:** why libraries, library categories (`feature`/`ui`/`data-access`/`util`), **generators** (`nx g @nx/angular:library --buildable --unitTestRunner=vitest-angular`, `--dry-run`), path aliases, `index.ts` public API, moving code.
  Docs: https://nx.dev/docs/features/generate-code · https://nx.dev/docs/technologies/angular/generators · https://nx.dev/docs/concepts/decisions/project-dependency-rules · https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace
- **Step:** generate `libs/web/ui` (`AccountCard`, money formatting) and `libs/web/data-access` (`AccountsStore`, `AuthStore`, `AccountsApi`, `TransfersApi`, interceptor, guard); move code; app imports `@ledger/web/ui`, `@ledger/web/data-access`.
- **Files:** `libs/web/ui/**`, `libs/web/data-access/**`, `tsconfig.base.json`, app imports.
- **Checks:** both libs exist with `project.json` · no relative imports from the app into `libs/` · `nx run-many -t test` and `nx build ledger-web` pass.
- **Prereqs:** L32.

### L34 · Libraries and generators II: feature libraries and the thin shell
- **Concepts:** feature libraries own routes (`lazy` routes exported from a lib), the app as a shell, `loadChildren` with lib routes, buildable vs non-buildable.
  Docs: https://nx.dev/docs/technologies/angular/generators (library `--routing --lazy`) · https://angular.dev/guide/routing/loading-strategies
- **Step:** generate `libs/web/feature-accounts` and `libs/web/feature-auth`; move pages/forms; `app.routes.ts` lazy-loads lib routes.
- **Files:** `libs/web/feature-accounts/**`, `libs/web/feature-auth/**`, `apps/ledger-web/src/app/**` (slimmed).
- **Checks:** four libs · app routes use `loadChildren` to lib routes · `nx run-many -t test`, `nx build ledger-web` pass.
- **Prereqs:** L33.

### L35 · Module boundaries
- **Concepts:** `@nx/enforce-module-boundaries`, **tags** (`type:*`, `scope:*`), `depConstraints`, banning external imports, circular dependencies (flagged even without tags), reading violations.
  Docs: https://nx.dev/docs/features/enforce-module-boundaries · https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions · https://nx.dev/docs/guides/enforce-module-boundaries/ban-dependencies-with-tags · https://nx.dev/docs/guides/enforce-module-boundaries/tags-allow-list
- **Step:** tag every project (`type:app|feature|ui|data-access|contract|client|api|service`, `scope:web|api|shared`); `depConstraints` (ui → ui only; data-access → client; feature → ui/data-access/client; app → anything); fix violations.
- **Files:** `eslint.config.mjs`, all `project.json`.
- **Checks:** every project tagged · ≥5 `depConstraints` · `nx run-many -t lint` passes · negative probe: a temp file in `libs/web/ui` importing `@ledger/api-client` fails `nx lint web-ui` (restored afterwards).
- **Prereqs:** L34.

### L36 · Plugins and inferred tasks (incl. the experimental `@nx/maven`)
- **Concepts:** inferred tasks from plugins (`@nx/eslint/plugin` infers `lint`; `@nx/playwright/plugin` later), plugin options, `nx show project --web`, the official but **experimental** `@nx/maven` (root `pom.xml` required; infers phase targets; `targetNamePrefix`), when explicit `run-commands` wins.
  Docs: https://nx.dev/docs/features/nx-plugins · https://nx.dev/docs/getting-started/tutorials/reducing-configuration-boilerplate · https://nx.dev/docs/technologies/java/maven/introduction · https://nx.dev/docs/technologies/java/maven/executors
- **Step:** root aggregator `pom.xml` (`<module>apps/ledger-api</module>`); `nx add @nx/maven` with `targetNamePrefix: "mvn-"`; compare `nx mvn-test ledger-app` with `nx test ledger-api`. *If the plugin fails during P2, this lesson is read-only and checks grade only the root POM + plugin entry.*
- **Files:** `pom.xml` (root), `nx.json`.
- **Checks:** root `pom.xml` aggregates `apps/ledger-api` · `nx.json` plugins include `@nx/maven` with `targetNamePrefix` · (if plugin works) `nx show project ledger-app --json` has `mvn-test`.
- **Prereqs:** L32.

---

## Phase 7 — Node.js, Express and microservices: the notifications service (L37–L39, then L44)
*Goal: a second, contract-first service in TypeScript; Spring calls it through a generated Java client after a transfer commits; Angular reads it through a second generated client; one request is followed through every generated model.*

### L37 · A contract-first Express 5 microservice (generated TypeScript models)
- **Concepts:** what a microservice is here (a separately deployed process with its own contract and data; service boundaries; sync HTTP vs async events; failure isolation), Node's event loop vs Tomcat's thread pool (scaled analogy: I/O wait), ESM + TypeScript via `@nx/express`, **a second OpenAPI contract** (`libs/notifications-contract/openapi/notifications-api.yaml`: `POST /notifications`, `GET /notifications?accountId=`, `GET /health`, `GET /statements/{accountId}?month=`), **generating TypeScript models for the server** (`typescript-fetch` generator with `--global-property models` → `libs/notifications-contract/generated/ts`, cached Nx target), **Express 5** (`express.json()`, routers, middleware order, async handlers, path syntax), error middleware emitting ProblemDetail, request validation by hand against the generated types, Vitest + supertest.
  Docs: https://expressjs.com/en/5x/api.html · https://expressjs.com/en/guide/routing.html · https://expressjs.com/en/guide/using-middleware.html · https://expressjs.com/en/guide/error-handling.html · https://expressjs.com/en/guide/migrating-5.html · https://nodejs.org/docs/latest-v24.x/api/ · https://nx.dev/docs/technologies/node/express/introduction · https://openapi-generator.tech/docs/generators/typescript-fetch · https://microservices.io/patterns/microservices.html
- **Step:** write the notifications contract (ProblemDetail reused by `$ref` to a shared file or copied); `libs/notifications-contract/project.json` with `validate` + `generate-ts` targets; `apps/notifications` (generated by `@nx/express:application`; Vitest configured in the start delta if the generator cannot) with `src/app.ts` routes typed with the generated `Notification`/`NewNotification` models, in-memory store, error + 404 middleware, `main.ts` on 3001.
- **Files:** `libs/notifications-contract/openapi/notifications-api.yaml`, `libs/notifications-contract/project.json`, `apps/notifications/src/{main.ts,app.ts,routes/notifications.ts,store.ts,middleware/errors.ts}`, `apps/notifications/project.json`.
- **Checks:** `nx run notifications-contract:validate` · `nx run notifications-contract:generate-ts` produces model files · `app.lesson-37.spec.ts` (supertest: 201/400 problem/filter/404) · `nx build notifications` · routes import the generated model types (Node check).
- **Prereqs:** L33 (generators), L26 (targets), L23 (contracts).

### L38 · Calling the microservice from Spring with a generated Java client, after the commit
- **Concepts:** **generating a Java client from the notifications contract** (openapi-generator `java` generator, `library=restclient` → Spring `RestClient`-based `NotificationsApi` + models, a second `<execution>` of the Maven plugin in `ledger-contract` with its own `apiPackage`/`modelPackage`), configuring the generated `ApiClient` (base path from `ledger.notifications.base-url`, timeouts, the auto-configured `RestClient.Builder`), **application events** + `@TransactionalEventListener(AFTER_COMMIT)`, failure isolation (the transfer must not fail because notifications are down), the hand-written `@HttpExchange` interface as the no-codegen alternative (compare), `spring-boot-starter-restclient` + `spring-boot-starter-restclient-test` (`MockRestServiceServer`).
  Docs: https://openapi-generator.tech/docs/generators/java (library restclient) · https://docs.spring.io/spring-boot/reference/io/rest-client.html · https://docs.spring.io/spring-framework/reference/integration/rest-clients.html · https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html · https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
- **Step:** second plugin execution (`notifications-client`) in `ledger-contract`; `NotificationsClientConfig` building the generated `ApiClient`/`NotificationsApi` beans from the auto-configured `RestClient.Builder`; `TransferCompletedEvent` published by `TransferService`; `TransferNotifier` (`@TransactionalEventListener(AFTER_COMMIT)`) posting one `NewNotification` per side and swallowing/logging failures; config + `spring-boot-starter-restclient`.
- **Files:** [ledger-contract] `pom.xml` · [ledger-core] `dev/ledger/transfer/TransferCompletedEvent.java`, `TransferService.java` · [ledger-app] `pom.xml`, `application.yaml`, `dev/ledger/notifications/{NotificationsClientConfig,TransferNotifier}.java`.
- **Checks:** generated `dev/ledger/notifications/api/NotificationsApi.java` + `model/NewNotification.java` exist after `generate-sources` · `NotificationsClientTest` (`MockRestServiceServer`): the generated client posts the expected JSON body · `TransferNotificationTest`: two notifications after a transfer; a 500 from the service still yields 201 and moved balances.
- **Prereqs:** L37, L24, L13.

### L39 · Statements and a notifications panel through a second generated Angular client
- **Concepts:** several backends behind one origin (proxy `/notify` → 3001 with `pathRewrite`), a **second `typescript-angular` client** (`libs/notifications-client`, `generate` target, provided with its own base path), text downloads (`Content-Disposition`), `httpResource` + `reload()`, polling vs push.
  Docs: https://expressjs.com/en/5x/api.html#res.attachment · https://openapi-generator.tech/docs/generators/typescript-angular · https://angular.dev/guide/http/http-resource · https://angular.dev/tools/cli/serve
- **Step:** Express `GET /statements/{accountId}?month=` (typed with generated models) · `libs/notifications-client` generate target + `NotificationsPanel` in `feature-accounts` using the generated `NotificationsService` · proxy rule.
- **Files:** `apps/notifications/src/routes/statements.ts`, `app.ts`, `libs/notifications-client/project.json`, `libs/web/feature-accounts/src/lib/notifications-panel.ts|.html`, `apps/ledger-web/proxy.conf.json`, `app.config.ts`.
- **Checks:** `statements.lesson-39.spec.ts` · `nx run notifications-client:generate` · `notifications-panel.lesson-39.spec.ts` (uses the generated service) · proxy has `/notify`.
- **Prereqs:** L38, L34.

### L44 · One transfer end to end: generated models in three tiers and a correlation id
- **Concepts:** **how everything is merged**: the stage table of ONE "Send Money" click — Angular form → generated `TransfersService.transfer(TransferRequest)` → HTTP → generated `TransfersApi` interface → `TransferController` → `TransferService` (JPA, locks, ledger rows) → COMMIT → `TransferCompletedEvent` → generated Java `NotificationsApi.createNotification(NewNotification)` → Express route typed with generated `NewNotification` → store → generated Angular `NotificationsService.listNotifications()` → panel; which model class/interface exists at each hop and which generator produced it; synchronous vs after-commit hops; what happens at each hop when something fails; **correlation ids** (`X-Request-Id`) propagated through all three tiers and logged (MDC in Spring, a middleware in Express, an interceptor in Angular) so one click can be traced across services.
  Docs: https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html · https://www.slf4j.org/manual.html#mdc · https://expressjs.com/en/guide/writing-middleware.html · https://angular.dev/guide/http/interceptors · https://www.w3.org/TR/trace-context/ (mention)
- **Step:** Angular `correlationInterceptor` adds `X-Request-Id` (uuid) to every request; Spring `CorrelationIdFilter` reads/creates it, puts it in the SLF4J MDC and echoes it on the response; the generated `NotificationsApi` call forwards it (default header on the `ApiClient` per request via a `RestClient` interceptor); Express middleware logs and echoes it; the notifications contract and the Ledger contract both declare the header parameter.
- **Files:** `libs/web/data-access/src/lib/correlation-interceptor.ts`, `app.config.ts` · [ledger-app] `dev/ledger/web/CorrelationIdFilter.java`, `dev/ledger/notifications/NotificationsClientConfig.java`, `logback-spring.xml` (pattern with `%X{requestId}`) · `apps/notifications/src/middleware/correlation.ts` · both contracts.
- **Checks:** `CorrelationIdFilterTest` (`@WebMvcTest`): response echoes a supplied id and generates one when absent · `TransferNotificationTest` extended: the mock server receives the same `X-Request-Id` that the HTTP request carried · `correlation.lesson-44.spec.ts` (Express echoes/generates) · `correlation-interceptor.lesson-44.spec.ts`.
- **Prereqs:** L39.

---

## Phase 8 — Ship it (L40–L42)
*Order after L44.*

### L40 · End-to-end tests with Playwright
- **Concepts:** test pyramid, Playwright (`test`, `expect`, role locators, `webServer`, traces), `@nx/playwright`, dedicated e2e ports (API 18080, web 14200), seeded users, auto-waiting.
  Docs: https://playwright.dev/docs/intro · https://playwright.dev/docs/test-webserver · https://playwright.dev/docs/locators · https://nx.dev/docs/technologies/test-tools/playwright/introduction
- **Step:** `apps/ledger-web-e2e` with `playwright.config.ts` (two `webServer` entries on dedicated ports) and page helpers; `transfer.spec.ts` is the shipped check file.
- **Files:** `apps/ledger-web-e2e/playwright.config.ts`, `apps/ledger-web-e2e/src/{pages/*.ts}`; `apps/ledger-web/project.json` (e2e serve config).
- **Checks:** `nx e2e ledger-web-e2e` passes (timeout 300s).
- **Prereqs:** L39.

### L41 · Profiles and resource filtering: one jar that serves the SPA
- **Concepts:** **Maven profiles** (`-P`, activation), **properties and resource filtering** (`@…@`), `maven-resources-plugin` copying `dist/` into `static/`, SPA fallback, Spring `prod` profile with file-based H2, an Nx target with a cross-project `dependsOn`.
  Docs: https://maven.apache.org/guides/introduction/introduction-to-profiles.html · https://maven.apache.org/guides/mini/guide-building-for-different-environments.html · https://maven.apache.org/plugins/maven-resources-plugin/examples/filter.html · https://docs.spring.io/spring-boot/how-to/properties-and-configuration.html
- **Step:** `application-prod.yaml`; `prod` Maven profile copying `../../../dist/apps/ledger-web/browser` into `target/classes/static`; filtered `@activated.profile@`; `SpaForwardController`; `ledger-api:package-prod` target with `dependsOn: [{"projects":["ledger-web"],"target":"build"}]`.
- **Files:** [ledger-app] `application-prod.yaml`, `pom.xml`, `dev/ledger/web/SpaForwardController.java` · `apps/ledger-api/project.json`.
- **Checks:** `nx run ledger-api:package-prod` → jar contains `BOOT-INF/classes/static/index.html` and `application-prod.yaml` · `help:active-profiles -Pprod` lists `prod` · `ProdProfileTest` boots with the file datasource (temp dir).
- **Prereqs:** L40, L08.

### L42 · Repositories, settings.xml, and SNAPSHOT vs release
- **Concepts:** **repositories** (local → mirror → Central), `settings.xml` (`mirrors`, `servers`, user vs project `.mvn/maven.config -s`), `-o` offline, **SNAPSHOT vs release** semantics (timestamped snapshots, immutability), `versions:set`, `install` and `deploy` (`-DaltDeploymentRepository=local::file:…`), reproducible builds.
  Docs: https://maven.apache.org/settings.html · https://maven.apache.org/guides/introduction/introduction-to-repositories.html · https://maven.apache.org/guides/mini/guide-mirror-settings.html · https://maven.apache.org/pom.html#Version_Order_Specification · https://www.mojohaus.org/versions/versions-maven-plugin/set-mojo.html · https://maven.apache.org/plugins/maven-deploy-plugin/usage.html
- **Step:** `apps/ledger-api/.mvn/settings.xml` (Central mirror) + `.mvn/maven.config` `-s`; `versions:set -DnewVersion=1.0.0` → `deploy -DaltDeploymentRepository=local::file:target/staging-repo`; then `versions:set -DnewVersion=1.1.0-SNAPSHOT` → deploy again (timestamped snapshot).
- **Files:** `apps/ledger-api/.mvn/{settings.xml,maven.config}`, all `pom.xml`.
- **Checks:** `help:effective-settings` shows the mirror · `target/staging-repo/dev/ledger/ledger-app/1.0.0/ledger-app-1.0.0.jar` exists and a `1.1.0-SNAPSHOT/ledger-app-1.1.0-<timestamp>-<n>.jar` exists · current versions are `1.1.0-SNAPSHOT` in every module.
- **Prereqs:** L41.

---

## After L42 — four synthesis lessons added on the user's request (2026-12-17; order 45 → 46 → 47 → 48, all in phase 8 of curriculum.json; 48 built 2026-12-22)
*Goal: the things the first 44 lessons teach one at a time, seen together: a shared parent POM as a published artefact, a presentation service composing several contract-first microservices, security across that layer, and one feature carried through every tier.*

### L45 · A shared parent POM: published, inherited, overridden, bumped
- **Concepts:** a platform parent as its OWN artefact (`dev.ledger-platform:ledger-parent`, packaging `pom`, own version line, not a module of any reactor; simulated: one git repo and a folder repository instead of two repos and Nexus); publishing with `deploy`; resolving a parent from a repository (`<relativePath/>`, repository declared in settings because its location is a fact about the machine and network, not the project — a `<repository>` in the POM would also be consulted for the parent on Maven 3.9.15, but would hard-code the location into every service); the chain module → reactor parent → platform parent → `spring-boot-starter-parent` → `spring-boot-dependencies` read with `help:effective-pom -Dverbose`; overriding (a property in one module and why consumers do not see it, switching an inherited execution off with `<phase>none</phase>`, `pluginManagement` vs `plugins`); bumping (`versions:set`, deploy, `versions:display-parent-updates`, `versions:update-parent`, `versions:set-property`); "Non-resolvable parent POM"; parent vs BOM; Nx cannot see a repository-resolved parent (explicit `implicitDependencies`).
- **Step:** extract Java level, generator version, enforcer rule, never-install and the Boot-plugin default from `apps/ledger-api/pom.xml` into `platform/ledger-parent/pom.xml`; publish 1.0.0 to `platform/repo`; re-parent the reactor; release 1.1.0 (a second enforcer rule + a versions-plugin default) and adopt it with `versions:update-parent`.
- **Files:** `platform/ledger-parent/pom.xml`, `platform/ledger-parent/.mvn/maven.config`, `platform/repo/**`, `platform/project.json`, `apps/ledger-api/pom.xml`, `apps/ledger-api/ledger-contract/pom.xml`, `apps/ledger-api/.mvn/settings.xml`, `.mvn/{maven.config,settings.xml}` (workspace root), `apps/ledger-api/project.json`, `eslint.config.mjs`, `README.md`.
- **Checks:** `parent-shape` · `effective-pom` (origins of five values, parent chain) · `bump-rehearsal` (throw-away copy: release 1.2.0, display/update-parent, a missing version fails) · `reactor-still-green`.
- **Prereqs:** L42, L43, L36, L08.

### L46 · A second microservice: its own contract, a generated server on its side and a generated client on the caller's
*(Split on 2026-12-22: the composition moved to L51, which is read right after this lesson and before L47.)*
- **Concepts:** presentation service (backend-for-frontend) vs microservices; one OpenAPI contract per service and who owns it; server generated on one side and client on the other from the same file; a second generated Java client (third plugin execution, own `invokerPackage`); one shared `RestClient`; breaking vs non-breaking downstream changes and what the build says; module-boundary tags for services and contracts; `nx affected` per contract.
- **Step:** `libs/rates-contract` + `apps/rates-service` (Spring Boot, own Maven project inheriting ledger-parent, generated server interface, port 8081); third execution in `ledger-contract`; `RatesClientConfig` around the shared `downstreamRestClient`; `ledger.rates.base-url`. Nothing calls the rates client yet: the lesson is proved by the two slice tests.
- **Files:** `libs/rates-contract/**`, `apps/rates-service/**`, `apps/ledger-api/ledger-contract/pom.xml`, `ledger-core/.../LedgerProperties.java`, `ledger-app/.../{rates/RatesClientConfig,notifications/NotificationsClientConfig,notifications/NotifyGatewayController}.java`, `application.yaml`, `apps/ledger-api/project.json`, `eslint.config.mjs`, `README.md`.
- **Checks:** `services-shape` · `rates-service-tests` (`RatesControllerTest`) · `junit-lesson-46` (`RatesClientTest`, new) · `lint`.
- **Prereqs:** L45, L38, L35, L24.

### L51 · Composing one reply from several services: the overview, parallel calls, timeouts and partial answers (read right after L46)
- **Concepts:** API composition; mapping downstream models to presentation models (no leak into the presentation contract); parallel vs sequential calls with measured times; timeouts and partial failure as an explicit contract policy (`unavailable[]`, optional parts absent — optional is not nullable); correlation id across threads (MDC); four processes in dev and in the e2e suite.
- **Step:** `GET /api/accounts/{id}/overview` in the presentation contract with its own models; `AccountOverviewService` (+ `OverviewMapper`, controller); `ledger.overview.parallel`; `default-property-inclusion: non_null`; the `DELAY_MS` knob in Express; Angular `AccountOverview` on the regenerated client; e2e with a fourth web server.
- **Files:** `libs/api-contract/openapi/ledger-api.yaml`, `ledger-core/.../LedgerProperties.java`, `ledger-app/.../overview/*`, `application.yaml`, `apps/notifications/src/app.ts`, `libs/web/feature-accounts/src/lib/account-overview.ts|.html`, `account-detail-page.*`, `libs/web/feature-accounts/package.json`, `apps/ledger-web-e2e/{playwright.config.mts,src/pages/account.page.ts}`, `README.md`.
- **Checks:** `composition-shape` · `junit-lesson-51` (`AccountOverviewTest`) · `vitest-angular` (`account-overview.lesson-51.spec.ts`) · `e2e` (four processes) · `lint`.
- **Prereqs:** L46, L44, L39.

### L47 · Security across services: token relay, and every microservice checks the token itself
- **Concepts:** who the caller is behind a presentation service; token relay (the user's JWT passed on by a RestClient interceptor) vs a service's own credentials (client credentials, for work with no user); a second resource server (`spring-boot-starter-security-oauth2-resource-server`, `NimbusJwtDecoder.withSecretKey`, issuer validation, roles claim) and a hand-written HS256 verification in Express with `node:crypto` (`createHmac`, `timingSafeEqual`, fixed algorithm, expiry, issuer); 401 vs 403 as problem documents; `securitySchemes`/`security` in the downstream contracts and what they change in generated clients and servers (nothing is enforced by declaring); claims vs parameters; ownership enforced where the data is (presentation service, gateway); the security context across threads; the limits of one shared HS256 secret (JWKS / an authorization server, explained not built).
- **Step:** bearerAuth in both downstream contracts; `RatesSecurityConfig`; Express `requireUser` middleware; relay interceptor on the shared RestClient + security context in the overview's worker threads; `/notify/**` authenticated with an ownership check; statement download through HttpClient.
- **Files:** `libs/{notifications,rates}-contract/openapi/*.yaml`, `apps/rates-service/{pom.xml,src/main/java/dev/rates/RatesSecurityConfig.java,src/main/resources/application.yaml}`, `apps/notifications/src/{middleware/auth.ts,app.ts}`, `ledger-app/.../{notifications/NotificationsClientConfig,notifications/NotifyGatewayController,overview/AccountOverviewService,security/SecurityConfig}.java`, `libs/web/feature-accounts/src/lib/notifications-panel.ts|.html`, `README.md`.
- **Checks:** `security-shape` · `rates-security-tests` · `junit-lesson-47` · `vitest-express` · `vitest-angular` · `e2e`.
- **Prereqs:** L51, L46, L29, L31, L44.

### L48 · One feature through the whole workspace: a transfer memo from the contract to the browser
- **Concepts:** nothing new is installed — the lesson is the ORDER and the PLACE of changes the first 47 lessons taught one at a time. An optional field as the non-breaking kind of contract change (never `required`, absent rather than null or `""`, `maxLength` in the contract so both generators see it); two contracts with two owners carrying the same field; consumer before producer (the Express service accepts a memo before anyone sends one); a generated type is not a runtime check (Express drops a field it does not name; `vitest` passes on stale generated types while `tsc` fails); a new migration, never an edited one (edited V3: tests green on in-memory H2, packaged app refuses to start on its file database); where "no memo" is decided (once, in the service); the compiler as the to-do list after a signature change; hand-written web types that the generator does not update; user text rendered escaped and kept out of logs; reading the blast radius with `nx show projects --affected --files`, and repairing a graph that under-reports it (since lesson 36 the `.java` files belong to the inferred Maven projects, so a backend change selected neither `ledger-api:test` nor the e2e suite).
- **Step:** `memo` (optional, max 140) in `notifications-api.yaml` → Express validation, store, statement line → `ledger-api.yaml` (`TransferRequest`, `Transfer`, `Transaction`, `ActivityItem`) → `V8__add_transaction_memo.sql` → `Transaction`, `TransferService` (normalise), `TransferCompletedEvent`, `TransferResult` → `TransferController`, `ApiMapper`, `TransferNotifier`, `OverviewMapper` → web types, form field, receipt, history column, panel, overview → page object → two `implicitDependencies`. The start state gives every test, the three earlier transfer tests already moved to the new signature, the extended e2e spec and the CSS; the learner writes about sixty lines in twenty-odd files and decides where each goes and in what order.
- **Files:** `libs/{api,notifications}-contract/openapi/*.yaml`, `apps/notifications/src/routes/{notifications,statements}.ts`, `ledger-core/.../db/migration/V8__add_transaction_memo.sql`, `ledger-core/.../{transaction/Transaction,transfer/TransferService,transfer/TransferCompletedEvent,transfer/TransferResult}.java`, `ledger-app/.../{transfer/TransferController,web/ApiMapper,notifications/TransferNotifier,overview/OverviewMapper}.java`, `libs/web/data-access/src/lib/{transfer,transaction}.ts`, `libs/web/feature-accounts/src/lib/{transfer-form.ts,transfer-form.html,transactions-page.html,notifications-panel.html,account-overview.html}`, `apps/ledger-web-e2e/src/pages/transfer.page.ts`, `apps/ledger-api/project.json`, `apps/ledger-web-e2e/project.json`, `README.md`.
- **Checks:** `memo-shape` · `junit-lesson-48` · `vitest-express` · `vitest-angular` · `blast-radius` (deterministic `affected --files`, one file per tier) · `e2e` ("rent").
- **Prereqs:** L47, L46, L44, L40, L36, L32, L25, L10.

## Lesson template (binding — see CLAUDE.md styles)
1. **The one thing to remember** + one KEY IDEA. 2. **Questions this lesson answers**. 3. Per concept: question → `:::intuition` → steps → `diagram` → annotated code → `:::gotcha`. 4. **Your task** as `:::recipe` with "Checked: …" lines. 5. **Where this fits** (phase openers: refresher + Ledger map). 6. Quiz (3–5, full questions, every option explained).
Callouts: KEY IDEA (≤2), INTUITION, JARGON, DEFINITION, GOTCHA, RECIPE, WORKED EXAMPLE, FROM THE DOCS. Scaled analogies assigned: L13 (lock wait), L17 (HTTP round trip), L21 (resource states), L26/L32 (cache hit vs miss), L37 (I/O wait).

## Diagram plan (≥1 per lesson; `type` = kit type)
| Lesson | Figure(s) |
|---|---|
| L01 | tree: POM inheritance · boxes: wrapper → ~/.m2/wrapper → Central · Ledger map (phase 1) |
| L02 | timeline: lifecycle phases with goals bound (enforce@validate, compile, test, jar@package, repackage@package) · stack: your code → starters → auto-config → Tomcat · boxes: Boot 3 → 4 renames |
| L03 | panels: container t=1 scan, t=2 instantiate+inject, t=3 ready · compare: singleton vs prototype lookups |
| L04 | stack: request → DispatcherServlet → controller → service → repository · boxes: DTO vs entity boundary |
| L05 | stack: property-source precedence · boxes: profile files overriding · boxes: a condition deciding a bean |
| L06 | boxes: exception → handler → ProblemDetail (failure path in red) · compare: validation vs not-found |
| L07 | tree: reactor modules + dependency direction · timeline: `-pl -am` which modules build (and what `-pl` alone misses) |
| L08 | tree: dependency mediation with "managed from" in crimson · boxes: scopes → what lands in BOOT-INF/lib |
| L09 | Ledger map (phase 2) · stack: service → repository proxy → Hibernate → JDBC → H2 · boxes: entity ↔ row |
| L10 | panels: V0 → V1 → V2 with history rows · compare: ddl-auto vs migrations |
| L11 | panels: deposit t=0/1/2 with rollback path in red · boxes: proxy around the service (self-invocation) · boxes: BigDecimal → "100.00" on the wire |
| L12 | boxes: transfer writes two rows + two balances · compare: 422 vs 400 |
| L13 | timeline: two concurrent transfers and who waits on the lock · boxes: lock ordering vs deadlock (crimson) |
| L14 | boxes: Pageable → query → Page → PageResponse · panels: page windows over a sorted list |
| L15 | Ledger map (phase 3) · tree: App → AccountList → AccountCard · boxes: template ↔ class (inputs) |
| L16 | boxes: signal graph (accounts → total → template) · boxes: output() event up, input down · compare: injector vs Spring container |
| L17 | stack: component → service → HttpClient → proxy → :8080 · timeline: Observable subscribe → response (scaled) |
| L18 | tree: route tree with lazy chunk · stack: URL → Router → outlet → component |
| L19 | boxes: FormGroup/FormControl ↔ inputs · timeline: touched/dirty/valid over keystrokes |
| L20 | compare: reactive vs signal form · boxes: field state signals |
| L21 | timeline: httpResource states · boxes: signal params → request |
| L22 | stack: TestBed → fixture → DOM · compare: spec vs mutant (what the sabotage check proves) |
| L23 | tree: OpenAPI document structure · boxes: one contract → two generators |
| L24 | timeline: generate-sources → compile → test in the reactor · boxes: plugin → execution → goal → phase |
| L25 | boxes: generated interface ↔ controller implements (compile error path in red) · compare: Money schema → Account.java vs account.ts side by side |
| L26 | boxes: task graph generate → build with cache hit/miss · timeline: first run vs cached run (scaled) |
| L27 | boxes: Swagger UI ← contract vs springdoc ← code; drift test comparing |
| L28 | Ledger map (phase 5) · stack: filter chain · boxes: 401 (entry point) vs 403 (no entry point) |
| L29 | timeline: login → mint → bearer request → decode · boxes: JWT anatomy (signature in crimson) |
| L30 | stack: component → interceptor → HttpClient · boxes: guard decision tree |
| L31 | compare: 403 vs 404 · boxes: claim → authorities → @PreAuthorize |
| L32 | Ledger map (phase 6) · tree: project graph with the polyglot edge in crimson · timeline: affected after a contract change · boxes: inputs → hash → cache |
| L33 | compare: before (one app) vs after (app + 2 libs) · tree: import graph |
| L34 | compare: after (app + 4 libs) · tree: lazy route → feature lib |
| L35 | boxes: tags and allowed edges; forbidden edge in crimson |
| L36 | boxes: plugin → inferred targets vs project.json explicit targets |
| L37 | Ledger map (phase 7) · compare: event loop vs thread pool (scaled) · stack: Express middleware chain · boxes: one contract → TypeScript models for the server |
| L38 | timeline: tx → COMMIT → AFTER_COMMIT → POST (failure isolated in red) · boxes: Maven plugin execution #2 → generated Java client → RestClient |
| L39 | boxes: browser → proxy → two backends, each behind its generated client · timeline: resource reload |
| L44 | stack: the full Send-Money path across three tiers with every generated model labelled (the one crimson = the correlation id travelling along) · timeline: sync hops vs after-commit hop · boxes: failure at each hop |
| L43 | boxes: the diagnostic toolbox mapped to failure messages · tree: where Maven looks (POM → parent → BOM → ~/.m2 → Central) with the broken link in crimson |
| L40 | Ledger map (phase 8) · stack: Playwright → browser → Angular → API → DB |
| L41 | timeline: build-time profile vs run-time profile · boxes: jar layout with static SPA |
| L42 | tree: local → mirror → Central · compare: SNAPSHOT vs release artifacts in the staging repo |

## Topic coverage map (WHAT TO TEACH → lessons)
| Topic | Lessons |
|---|---|
| Angular components, templates, @if/@for, inputs | L15 |
| Angular signals, events/output, pipes | L16, L21 |
| Angular inject()/DI | L16 |
| Angular routing + guards | L18, L30 |
| Angular forms (reactive, signal) | L19, L20 |
| Angular HttpClient / interceptors / httpResource | L17, L21, L30 |
| Angular testing | L22 (+ specs in every Angular lesson) |
| Spring IoC, context, beans, DI, scopes, lifecycle | L03 |
| Auto-configuration, starters, conditions | L02, L05, L09 |
| Configuration, profiles | L05, L41 |
| Boot 3→4 changes | L02 (table), L04, L06, L09, L10, L11, L28, L29, L38 |
| Maven POM, coordinates, where jars come from | L02 |
| Parent chain, effective POM, wrapper, plugin goals bound to phases, pluginManagement vs plugins | L49 |
| Maven lifecycle, plugins & executions | L02, L49, L24, L41 |
| Maven reactor, -pl/-am/-amd/-Dtest | L07 |
| Maven scopes, transitives, dependency:tree, BOM/dependencyManagement | L08 |
| Maven properties, profiles, filtering | L41 (+ L01) |
| Maven repositories, settings.xml, SNAPSHOT vs release | L42 |
| Shared (platform) parent POM: publish, inherit by coordinates, override, bump | L45 |
| Maven troubleshooting (reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh) | L43 |
| OpenAPI-generated models shared across tiers; microservice called via a generated client; end-to-end flow | L25, L26, L37, L38, L39, L44 |
| REST, validation, ProblemDetail | L04, L06, L12 |
| OpenAPI contract-first (spec, Spring plugin, Angular client, springdoc) | L23–L27 |
| JPA, Flyway, transactions, locking, BigDecimal | L09–L14 |
| Spring Security + JWT, Angular auth | L28–L31 |
| Nx workspace/projects/targets | L01, L17, L23, L26, L32 |
| Nx generators, libraries | L33, L34, L37 |
| Nx module boundaries | L35 |
| Nx graph, affected, caching, codegen target | L26, L32 |
| Nx plugins / inferred tasks / @nx/maven | L36 |
| Node.js, Express, microservices | L37, L38, L39, L44 |

## Estimated time
≈ 32–36 hours of learner time across 44 lessons (45–60 min each).
