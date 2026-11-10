# Lesson 10 — writer notes (P4)

## Sources of truth
- Diffs: `lesson-09-solution..lesson-10-start` (adds `FlywayMigrationTest`, deletes `DemoDataConditionTest`, renames Bob → Carol in `AccountRepositoryTest`) and `lesson-10-start..lesson-10-solution` (starter, V1, V2, `ddl-auto: validate` ×2, `DemoDataLoader` + `ledger.demo-data` + `LedgerProperties.DemoData` removed).
- Real output, throwaway worktree of `lesson-10-solution` (scratchpad, removed afterwards):
  - Flyway log lines quoted in the lesson (history table created, V1/V2 migrated, "now at version v2"); WARN "Using H2 2.4.240 which is newer than the version Flyway has been verified with. The latest verified version of H2 is 2.3.232."
  - Startup order in a `@DataJpaTest` run: Flyway `Successfully applied 2 migrations` at 36.452, `Initialized JPA EntityManagerFactory` at 37.019, test started 37.166 (Figure 2.7 uses these, relative to the Hikari pool start at 36.349; the Hibernate bar's start is the end of Flyway, not a separately logged event).
  - Experiment: V1 `balance DOUBLE PRECISION` → `Schema validation: wrong column type encountered in column [balance] …`.
  - Experiment: `flyway-core` instead of `spring-boot-starter-flyway` → `Schema validation: missing table [accounts]`.
  - Experiment: L09 test with "Bob" restored → `IncorrectResultSizeDataAccessException: Query did not return a unique result: 2 results were returned`.
  - All three lesson checks pass against the worktree; `FlywayMigrationTest` `Tests run: 4, Failures: 0`.

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-boot/how-to/data-initialization.html (starter sentence, `V<VERSION>__<NAME>.sql`, `classpath:db/migration`, `{vendor}`, test-specific migrations quote, ddl-auto default quote)
- https://documentation.red-gate.com/flyway/flyway-concepts/migrations
- https://documentation.red-gate.com/fd/versioned-migrations-273973333.html ("Each versioned migration has a version, a description and a checksum", "applied … in order exactly once")
- https://documentation.red-gate.com/fd/flyway-schema-history-table-273973417.html (checksum mismatch error wording, repair)
- https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide (starter quote)
- The curriculum link https://documentation.red-gate.com/flyway/flyway-concepts/migrations/migration-command-naming-patterns returned **404**; not used.

## Unverified / judgement calls
- "Each pending migration runs in its own transaction" reflects Flyway's default (`group = false`); not re-fetched from the Flyway configuration reference.
- Checksum-mismatch failure is quoted from the docs, not reproduced: the in-memory database is rebuilt on every start, so a mismatch cannot occur in this lesson's setup (the lesson says so).
- Observation not put in the lesson: Flyway 12.4 accepted a single-underscore file `V2_seed_demo_accounts.sql` and still applied it as version 2 "seed demo accounts". The lesson teaches the documented two-underscore pattern, which the course check (`flyway-shape`) enforces.
- Alembic comparison (`alembic_version`, `down_revision`) is from general knowledge.
