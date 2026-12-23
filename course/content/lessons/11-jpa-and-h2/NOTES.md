# Lesson 11 — writer notes (P4)

## Sources of truth
- Diff: `git -C reference diff lesson-09-solution lesson-11-start` (adds `AccountRepositoryTest`) and `lesson-11-start..lesson-11-solution`.
- Real output captured in a throwaway worktree of `lesson-11-solution` (scratchpad, removed afterwards):
  - `./mvnw -q -pl ledger-core -am test -Dtest=AccountRepositoryTest` → Hibernate DDL `create table accounts (…)`, derived query SQL `where upper(a1_0.owner_name)=upper(?)`, `Tests run: 3, Failures: 0`.
  - `dependency:tree` → `com.h2database:h2:jar:2.4.240:runtime`, `hibernate-core:7.4.13.Final`, `spring-data-jpa:4.1.2`, `HikariCP:7.0.2`.
  - Experiment (worktree only): removing `@AutoConfigureTestDatabase(replace = NONE)` → log `Replacing 'dataSource' DataSource bean with embedded version`, URL `jdbc:h2:mem:<uuid>;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=false`.
  - Experiment: adding `findByOwnerNmeIgnoreCase` → `No property 'ownerNme' found for type 'Account'`, context fails.
  - Experiment: removing `open-in-view: false` → WARN `spring.jpa.open-in-view is enabled by default. Therefore, database queries may be performed during view rendering…`.
  - All three lesson checks run against the worktree: pass.

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-boot/reference/data/sql.html (embedded DB, OSIV, entity scanning, repositories)
- https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html ("Repository instances are automatically implemented.")
- https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html (IgnoreCase keyword row)
- https://docs.spring.io/spring-data/commons/reference/repositories/query-return-types-reference.html (Optional → IncorrectResultSizeDataAccessException)
- https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html (detecting test configuration; @DataJpaTest module `spring-boot-data-jpa-test`, rollback sentence quoted)
- https://docs.spring.io/spring-boot/api/java/org/springframework/boot/jdbc/test/autoconfigure/AutoConfigureTestDatabase.html and `.Replace.html` (default `NON_TEST`, constant descriptions, since 4.0.0)
- https://www.h2database.com/html/features.html (PostgreSQL mode URL, in-memory DBs); https://www.h2database.com/html/commands.html (DEFAULT_NULL_ORDERING HIGH); H2 javadoc DbSettings (DATABASE_TO_UPPER default true)
- https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide (test starters table)

## Unverified / judgement calls
- Boot 3 package names for `@DataJpaTest` / `@AutoConfigureTestDatabase` (`org.springframework.boot.test.autoconfigure.orm.jpa` / `…jdbc`) are from memory of Boot 3; the Boot 4 names are verified from the compiled test imports. The gotcha names only the Boot 4 packages explicitly.
- The Spring Boot SQL page does not literally say the embedded-DB auto-config "backs off" when a URL is set; it says "You should at least specify the URL… Otherwise, Spring Boot tries to auto-configure an embedded database." The lesson phrases it as "Boot connects there instead of inventing an embedded database", which matches.

## Deviations noticed
- CURRICULUM.md says the core test URL is `jdbc:h2:mem:ledger-${random.uuid}`; the answer key uses `ledger-core-${random.uuid}`. The lesson follows the answer key.
- The start-tag `Account.java` Javadoc says "it becomes a JPA entity in lesson 09" (should be 09); the solution rewrites that comment, so learners following the lesson replace it anyway.
- `files:` lists plain repo-relative paths (the module is the path segment `ledger-core` / `ledger-app`), because the course UI opens each entry in the IDE and the validator checks each path exists at the solution tag. The deleted `InMemoryAccountRepository.java` is therefore not listed; the recipe tells the learner to delete it.
- Per the lesson template, the phase-2 refresher and Ledger map (Figure 2.4) sit in "Where this fits" at the end rather than at the top.
- The Ledger map is a 640px redraw of `course/content/ledger-map.json` (shorter labels, unlabelled dashed "generates" edges, the HTTP edge routed into ledger-app's left side so it does not cross the security box); `state: active` (indigo dashed) marks phase-2 parts, so the "Look at" text does not call them crimson.

---

## Prof-notes rewrite (2026-12-12)

**What changed.** `lesson.md` rewritten in the prof-notes style (WRITER-BRIEF.md): `:::questions` opener (who wrote the derived query, Carol's two balances, the in-memory database that still forgets), a phase-2 opener paragraph that names phase 1's pieces and lessons 12 to 17, and a new Ledger map (Figure 11.1) redrawn at width 520 (was a 640px figure at the end). Sections now follow one example (Alice, Bob, Carol) through the seam, the entity, the derived query, the persistence context and the test database. All figures ≤ 520 (the old 2.1–2.4 were 640): 9.1 map, 9.2 seam before/after panels (new), 9.3 field → column, 9.4 call stack, 9.5 persistence-context panels (new), 9.6 DataSource compare. `minutes` 60 → 75, `figures` 4 → 6. `quiz.json` / `hints.json` unchanged (consistent with the new text). Validator: 2,263 prose words, 0 errors, 0 warnings; links 6/6 ok.

Boxes: 2 keyidea, 3 worked, 3 yourturn, 2 trap, 1 tryit, 2 docs.

**Re-verified / newly captured** (throwaway worktree of `lesson-11-solution` in the scratchpad; removed afterwards; reference/ untouched):
- `./mvnw -pl ledger-core -am test -Dtest=AccountRepositoryTest -Dsurefire.failIfNoSpecifiedTests=false` → `HikariPool-1 - Added connection conn0: url=jdbc:h2:mem:ledger-core-e1b3329b-… user=SA`, `Hibernate: create table accounts (balance numeric(19,4) not null, id bigint generated by default as identity, opened_at timestamp(6) with time zone not null, owner_name varchar(120) not null, primary key (id))`, `insert into accounts (balance,opened_at,owner_name,id) values (?,?,?,default)`, `select a1_0.id,a1_0.balance,a1_0.opened_at,a1_0.owner_name from accounts a1_0 where upper(a1_0.owner_name)=upper(?)`, `… where a1_0.id=?`, `Tests run: 3, Failures: 0`.
- Experiment: `entityManager.clear()` removed from `moneyRoundTripsWithFourDecimalScale` → the `select … where a1_0.id=?` disappears from the log and the test fails `[NUMERIC(19,4) comes back with scale 4] expected: 4 but was: 2` (Worked example "The test without clear()", Figure 11.5).
- App run (`./mvnw -pl ledger-app -am spring-boot:run -Dspring-boot.run.arguments=--server.port=8093`; the lesson shows the learner's default port 8080, otherwise the output is verbatim): `GET /api/accounts` → Alice `"balance":100.0000` id 1, Bob `50.0000` id 2; `POST` Carol `{"ownerName":"Carol","openingBalance":"25.00"}` → `{"id":3,"ownerName":"Carol","balance":25.00,…}`; next `GET` → Carol `"balance":25.0000`. After stop + restart, `GET` → only Alice and Bob (ids 1, 2). Startup log: `Database JDBC URL [jdbc:h2:mem:ledger]`, `Seeded 2 demo accounts`. App stopped afterwards.
- Start state: `lesson-11-start` → `AccountRepositoryTest.java:[10,60] package org.springframework.boot.data.jpa.test.autoconfigure does not exist` (plus three more missing packages) — quoted as the reason the lesson starts red.
- `DemoDataLoader` exists from `lesson-04-solution` (conditional since lesson 06); the lesson says "from lesson 04".
- Lesson 45 (CURRICULUM.md) is where the `prod` profile gets file-based H2; the answer to question 3 points there.

**Unverified.**
- The `GreaterThan` row of the query-methods keyword table (`findByAgeGreaterThan` → `where x.age > ?1`) is quoted from the docs page listed in the builder notes; `findByBalanceGreaterThan` itself was not compiled or run.
- The explanation that the POST answers with scale 2 because the controller maps the just-saved entity (same Java object, no re-read) is inferred from the observed outputs and JPA's persistence-context semantics; the controller code path was not traced in a debugger.
- Boot 3's package for `@DataJpaTest` is still from memory (see above); the lesson only says Boot 3 used another package inside `spring-boot-starter-test`.

**Kit features.** None missing. Figure 11.4 would be a natural `sequence` diagram (AccountService → proxy → Hibernate → JDBC → H2 and back) once the validator's `KIT_TYPES` accepts `sequence`.

**Validator / render-check.** No expected-only messages (the validator already knows the new directives). Render-check pending: no course server on port 4300 when this lesson was finished, so none was started. All 6 figures were rendered through the kit into a static page and screenshotted in both palettes at 560 px: no clipped or overlapping labels.

**Figure pass (2026-12-12).** Figure 11.3: four labels wrapped or were squeezed ("BigDecimal balance", "owner_name VARCHAR(120)", the TIMESTAMP sub-line); every field and column is now name + type as a `sub` line in uniform 40px boxes, the column boxes widened to 190. Figure 11.1: legend entry "phase 1" (a green swatch next to the green "Spring Boot" entry) renamed "built in phase 1". Captions of 9.2/9.3/9.5/9.6 and the 9.6 side titles put code in backticks. 9.4 kept as a stack: its point is which layers are generated, which a sequence would not show better. Render-check ✔ (6 figures); validator 0 errors, 0 warnings.

---

## Intuition-first rewrite, format 3 (2026-12-22)

**Idea list, in order.** (1) What the map-based archivist could not do (forgets, no rules, no questions, one program) and why lesson 04's interface makes the swap cheap. (2) What a relational database is: table / column / row, SQL's five words, a real H2 session. (3) H2: embedded, in memory (the whiteboard), why that is acceptable now; the URL read in two parts (the three PostgreSQL-mode settings are lookup); JDBC and drivers (Python DB-API); `runtime` scope; the connection pool in one paragraph. (4) Objects to rows: a hand-written JDBC sketch (shape only), the archivist's index cards and filing method, JPA = the standard, Hibernate = the implementation, ORM; persistence stack figure. (5) The entity: annotations as a table of labels, id handed out by the database, exact decimal (why: parked to 11), no-arg constructor, `create-drop` (temporary, trap → lesson 12). (6) The repository: inherited requests, the proxy the manager supplies, derived queries (worked example + sequence figure), startup failure on a typo, `Optional` trap, why the old class must go, assistant try-it. (7) The slice test: `@DataJpaTest`, the red start (Boot 4 test starter), `CoreTestApplication` and the test settings, the `replace = NONE` trap, the archivist's desk (persistence context) with the `clear()` worked example, `equals` vs `compareTo`. (8) The app's settings, line by line in one sentence each; Carol try-it (scale 2 vs 4; gone after restart).

**Pictures.** From pictures.md: entity = index card; JPA/Hibernate = the archivist's filing method (JPA the written method, Hibernate the trained archivist); Spring Data repository = list of requests, the manager supplies the archivist. Refinements proposed for pictures.md (not edited): the in-memory database = "the ledger book on a whiteboard, wiped when the branch closes"; the persistence context = "the archivist's desk", where cards from the current job lie and are handed over without a trip to the book. The desk picture stops fitting at the edges of a unit of work (when the desk is cleared is a transaction question, lesson 13).

**Maps.** Figure 11.1 click-path, highlight `repository`, builtThrough 09. Figure 11.3 stack, highlight `libraries` (embedded H2 is a jar on that layer). No map change needed.

**Books modelled on.** Spilcă, *Spring Start Here*, ch. 12 (data sources, JDBC, why a pool) for the order "what a database is → how Java connects → the URL", and ch. 14 (Spring Data: describe the repository, Spring implements it) for the repository section; Walls, *Spring in Action*, ch. 3 (working with data: JDBC first as the pain, then JPA entities and Spring Data repositories, derived query names). Own words throughout.

**Run for this rewrite.** H2 shell (`java -cp ~/.m2/…/h2-2.4.240.jar org.h2.tools.Shell -url "jdbc:h2:mem:ledger;MODE=PostgreSQL;…"`): CREATE TABLE, INSERT Alice/Bob → `(Update count: 2)`, SELECT → `Alice | 100.0000`, INSERT NULL owner → `NULL not allowed for column "owner_name"` (timings removed in the lesson). Task done from the text alone in a scratch worktree of `lesson-11-start` (`.course-state/rewrite/wt-09`, removed afterwards): `npm run check -- 11 --repo …/wt-09` → 3/3 passed. Every other output (DDL, derived-query SQL, Carol 25.00/25.0000, typo message, replace=NONE log lines, clear() experiment, start-state error) is reused from the verified runs recorded above.

**Unverified.** The hand-written JDBC sketch was not compiled (it is labelled a sketch, not in the project). The claim that Boot without `spring.datasource.url` creates an embedded database with a generated unique name is from the Spring Boot SQL page, not re-run.

**Deferral ledger (frontmatter `deferred`).** migrations instead of ddl-auto → 10; transactions and test rollback → 11; BigDecimal / NUMERIC(19,4) / money as a string → 11; how a proxy wraps calls → 11; version column and locking → 13; `@Query` and paging → 14; a database that survives a restart → 41. Picked up from the pilot: lesson 00's "repositories and the database (H2)".

**Lost its home.** The four-row table of the URL's settings (now one sentence + lookup); Hibernate 7.4 / HikariCP version numbers in prose; field vs property access ("`@Id` on a field, so Hibernate reads fields directly"); the "four steps" of how a slice test starts (reduced to the two files it needs); the GreaterThan keyword-table quote.

**Validation.** validate-content: 0 errors, 0 warnings (5,110 prose words, 8 figures). render-check ✔ (8 figures, both viewports, IDE open/closed, both themes). terms-first-use reviewed.

**Split?** Not needed; if ever split, cut after the repository section ("Why the old class must go"): part 2 would be the slice test, the desk and the app settings.
