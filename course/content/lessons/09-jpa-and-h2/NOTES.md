# Lesson 09 — writer notes (P4)

## Sources of truth
- Diff: `git -C reference diff lesson-08-solution lesson-09-start` (adds `AccountRepositoryTest`) and `lesson-09-start..lesson-09-solution`.
- Real output captured in a throwaway worktree of `lesson-09-solution` (scratchpad, removed afterwards):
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
- The start-tag `Account.java` Javadoc says "it becomes a JPA entity in lesson 08" (should be 09); the solution rewrites that comment, so learners following the lesson replace it anyway.
- `files:` lists plain repo-relative paths (the module is the path segment `ledger-core` / `ledger-app`), because the course UI opens each entry in the IDE and the validator checks each path exists at the solution tag. The deleted `InMemoryAccountRepository.java` is therefore not listed; the recipe tells the learner to delete it.
- Per the lesson template, the phase-2 refresher and Ledger map (Figure 2.4) sit in "Where this fits" at the end rather than at the top.
- The Ledger map is a 640px redraw of `course/content/ledger-map.json` (shorter labels, unlabelled dashed "generates" edges, the HTTP edge routed into ledger-app's left side so it does not cross the security box); `state: active` (indigo dashed) marks phase-2 parts, so the "Look at" text does not call them crimson.
