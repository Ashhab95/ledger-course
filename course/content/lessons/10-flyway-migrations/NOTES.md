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

---

## Prof-notes rewrite (2026-12-12)

**What changed.** `lesson.md` rewritten in the prof-notes style: `:::questions` opener (Carol surviving a restart on a file database, the checksum mismatch, the second Bob), connecting paragraph naming lesson 09's create-drop trap and the red start state, claim-titled sections, 3 worked examples (three starts against one file, the edited seed file, the DOUBLE PRECISION inspector), 3 Your turns (out-of-order V1_5, widening owner_name with V3, why DemoDataLoader goes), 2 traps, 1 try-it, 2 key ideas, 1 docs. Figures renumbered 10.1–10.6, all width 520 (old 2.5–2.7 were 640): 10.1 snapshot panels, 10.2 pending = files minus history (new), 10.3 checksum panels (new), 10.4 compare, 10.5 timeline (the >40-char label "build EntityManagerFactory · validate schema" is now "EntityManagerFactory, validate"), 10.6 one seed file → three databases (new). `minutes` 50 → 65, `figures` 3 → 6. quiz/hints unchanged (consistent). Validator: 2,121 words, 0 errors, 0 warnings; links 5/5.

**New real output** (throwaway worktree of `lesson-10-solution`, app on port 8094 against `jdbc:h2:file:<scratch>/l10db/ledger;MODE=PostgreSQL;…` passed via `-Dspring-boot.run.arguments`; worktree, database file and app removed/stopped afterwards; no `install` run):
- First start: `Schema history table "public"."flyway_schema_history" does not exist yet`, `Successfully validated 2 migrations`, `Creating Schema History table …`, `Current version of schema "public": << Empty Schema >>`, `Migrating … "1 - create accounts"`, `… "2 - seed demo accounts"`, `Successfully applied 2 migrations … now at version v2`. POST Carol → id 3.
- Second start: `Current version of schema "public": 2`, `Schema "public" is up to date. No migration necessary.`; GET lists Alice, Bob, Carol (`25.0000`).
- V2 edited (Bob 50.0000 → 60.0000): `Migration checksum mismatch for migration version 2` / `-> Applied to database : 388217840` / `-> Resolved locally    : -1826214368` / `Either revert the changes to the migration, or run repair to update the schema history.`; context fails via `Failed to initialize dependency 'flywayInitializer' of LoadTimeWeaverAware bean 'entityManagerFactory'`.
- `V3__widen_owner_name.sql` (`ALTER TABLE accounts ALTER COLUMN owner_name TYPE VARCHAR(200);`) → `Migrating schema "public" to version "3 - widen owner name"`, `now at version v3`; app started with the entity still at `length = 120` (validate does not compare lengths); rows kept.
- `V1_5__index_owner_name.sql` added after v3 → `Detected resolved migration not applied to database: 1.5.` / `To ignore this migration, set -ignoreMigrationPatterns='*:ignored'. To allow executing this migration, set -outOfOrder=true.`
- `lesson-10-start`: `FlywayMigrationTest.java:[9,25] package org.flywaydb.core does not exist`.
- Reused from the notes above (not re-run): Figure 10.5 timings, the DOUBLE PRECISION and flyway-core experiments, the IncorrectResultSize message.

**Unverified.** `flyway repair` semantics ("rewrites the stored checksum, changes no row") are from the Flyway schema-history docs, not run. Alembic `alembic_version` holding only the current revision is general knowledge. The try-it command with `$PWD/target/ledger-demo` mirrors the absolute-path command we ran; the exact file location under `target/` was not checked.

**Kit features.** Figure 10.5 is fine as a timeline; a `sequence` version of 10.2/10.3 (Flyway ↔ history table) could come later. Render-check pending (no server on 4300; figures rendered through the kit into a static page and screenshotted in both palettes: no clipping or overlap).

**Figure pass (2026-12-12).** Figure 10.2: "2 · seed demo accounts" wrapped onto two lines; history rows are now "version N" with the description as a `sub` line, aligned with their files. Figure 10.5 caption puts code in backticks. Other figures inspected in both themes and left as they were; a `sequence` version of 10.2/10.3 was considered but the snapshot/match layout already shows the one missing history row, which is the point. Render-check ✔ (6 figures); validator 0 errors, 0 warnings.
