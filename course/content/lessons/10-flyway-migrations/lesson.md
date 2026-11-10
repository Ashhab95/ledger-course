---
id: "10"
slug: "10-flyway-migrations"
title: "Schema migrations with Flyway"
phase: 2
minutes: 50
concepts:
  - { name: "Spring Boot — database initialization (Flyway on startup, ddl-auto defaults)", url: "https://docs.spring.io/spring-boot/how-to/data-initialization.html" }
  - { name: "Flyway — migrations", url: "https://documentation.red-gate.com/flyway/flyway-concepts/migrations" }
  - { name: "Flyway — versioned migrations", url: "https://documentation.red-gate.com/fd/versioned-migrations-273973333.html" }
  - { name: "Flyway — schema history table", url: "https://documentation.red-gate.com/fd/flyway-schema-history-table-273973417.html" }
  - { name: "Spring Boot 4.0 migration guide (Flyway starter)", url: "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide" }
files:
  - "apps/ledger-api/ledger-core/pom.xml"
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V1__create_accounts.sql"
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V2__seed_demo_accounts.sql"
  - "apps/ledger-api/ledger-core/src/test/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java"
prereqs: ["05", "09"]
figures: 3
---

## The one thing to remember

In lesson 09 the Java classes *were* the schema: Hibernate dropped and rebuilt the tables from the annotations on every start. That cannot survive contact with a real bank, where the tables already hold money and must change without losing it. From now on the schema is **a numbered list of SQL files**, applied in order, each exactly once, by **Flyway**, which records what it applied in a table of its own. Hibernate is demoted to **inspector**: with `ddl-auto: validate` it only checks that the entities match the tables and refuses to start if they do not.

:::keyidea
**The database's shape is history, not a snapshot.** You never edit the schema; you append the next change (`V3__…`), and every database, empty or years old, reaches the same state by replaying the list it has not seen yet.
:::

## Questions this lesson answers

1. When Flyway starts against a database, how does it know which files to run?
2. If Flyway builds the tables, what is Hibernate still doing at startup?
3. Lesson 09's repository test saved a "Bob". Why did this lesson's start tag change it to "Carol"?

Answered at the end.

## Migrations: the schema as a numbered logbook

*Who owns the schema now, and how does it get built?*

:::intuition
**A migration is a numbered page in the branch's renovation logbook; Flyway is the site foreman.** Every morning the foreman opens the logbook, checks which pages already carry a "done" stamp in the site register, and carries out only the new pages, in page order, stamping each one. Nobody tears out or rewrites a stamped page: if a wall must move again, that is a new page. In Ledger, the pages are `V1__create_accounts.sql`, `V2__seed_demo_accounts.sql`, …, and the register is the table `flyway_schema_history`.
:::

:::jargon migration · versioned migration · schema history table · checksum · baseline
- **Migration**: one file describing one change to the database. Python analogy: an Alembic revision, with plain SQL instead of Python, and ordered by version number instead of a `down_revision` chain.
- **Versioned migration**: a migration with a version (`1`, `2`, `2_1` …). It runs **once**; Flyway never runs version 2 again on a database that has it.
- **Schema history table**: `flyway_schema_history`, created by Flyway in your schema; one row per applied migration (version, description, checksum, success). Alembic's equivalent is `alembic_version`.
- **Checksum**: a fingerprint of the file's contents, stored at apply time and compared on every start.
- **Baseline**: telling Flyway "this existing database is already at version N" when you adopt Flyway late. Our in-memory database starts empty, so we never need it.
:::

What happens at startup, step by step:

1. `spring-boot-starter-flyway` is on the classpath, so Boot creates a `Flyway` bean wired to the same `DataSource` and runs `migrate` **before** JPA's `EntityManagerFactory` is built.
2. Flyway scans `classpath:db/migration` (Boot's default location) for files named `V<version>__<description>.sql`.
3. It reads `flyway_schema_history` (creating it if missing) and **validates**: every applied migration must still exist with the same checksum.
4. It applies each pending migration **in version order**, each in its own transaction, and inserts a history row for it.
5. Only then does Hibernate start and, with `ddl-auto: validate`, compare the entities with the tables Flyway built.

```diagram
{
  "figure": "2.5",
  "caption": "One start of an empty in-memory database: Flyway creates its history table, applies V1 then V2, and records each one.",
  "look": "Look at the history table in the last panel: it is the only reason a second start against the same database would apply nothing.",
  "type": "panels",
  "width": 640,
  "legend": [
    { "role": "infra", "label": "table" },
    { "line": "dashed", "label": "does not exist yet" }
  ],
  "panels": [
    { "title": "t = 0 · empty schema", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "accounts", "sub": "not created yet", "x": 6, "y": 10, "w": 180, "h": 48, "dashed": true, "mono": true },
      { "id": "h", "label": "flyway_schema_history", "sub": "\"does not exist yet\"", "x": 6, "y": 92, "w": 180, "h": 62, "dashed": true, "mono": true } ] } },
    { "title": "t = 1 · V1 applied", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "accounts", "sub": "4 columns · 0 rows", "x": 6, "y": 10, "w": 180, "h": 48, "role": "infra", "mono": true },
      { "id": "h", "label": "flyway_schema_history", "sub": "1 · create accounts ✓", "x": 6, "y": 92, "w": 180, "h": 62, "role": "infra", "mono": true } ] } },
    { "title": "t = 2 · V2 applied", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "accounts", "sub": "Alice 100.0000 · Bob 50.0000", "x": 6, "y": 10, "w": 180, "h": 48, "role": "infra", "mono": true },
      { "id": "h", "label": "flyway_schema_history", "sub": "1 · create accounts ✓ / 2 · seed demo accounts ✓", "x": 6, "y": 92, "w": 180, "h": 62, "role": "infra", "mono": true, "accent": true } ] } }
  ]
}
```

Checked: one test start logged `Schema history table "public"."flyway_schema_history" does not exist yet`, `Migrating schema "public" to version "1 - create accounts"`, `… "2 - seed demo accounts"`, `Successfully applied 2 migrations to schema "public", now at version v2`. The description in the log is the file name after `__`, underscores turned into spaces.

The two files. V1's column types are exactly what Hibernate generated in lesson 09 (copying Hibernate's DDL is a fine way to write a first migration):

**`apps/ledger-api/ledger-core/src/main/resources/db/migration/V1__create_accounts.sql`**
```sql
-- V1: the accounts table. From now on Hibernate only VALIDATES the schema; these files define it.
-- Types match what Hibernate maps the Account entity to (Long -> bigint identity, BigDecimal(19,4) -> numeric,
-- Instant -> timestamp(6) with time zone).
CREATE TABLE accounts (
    id         BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,  -- ← @GeneratedValue(IDENTITY)
    owner_name VARCHAR(120)                NOT NULL,                  -- ← @Column(length = 120, nullable = false)
    balance    NUMERIC(19, 4)              NOT NULL,                  -- ← precision = 19, scale = 4
    opened_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL                   -- ← Instant
);
```

**`apps/ledger-api/ledger-core/src/main/resources/db/migration/V2__seed_demo_accounts.sql`**
```sql
-- V2: demo data. A migration is the right home for seed rows the application assumes exist.
INSERT INTO accounts (owner_name, balance, opened_at) VALUES          -- ← no id: the identity column assigns 1, 2
    ('Alice', 100.0000, TIMESTAMP WITH TIME ZONE '2026-01-05 09:00:00+00'),
    ('Bob',    50.0000, TIMESTAMP WITH TIME ZONE '2026-01-06 14:30:00+00');
```

The name is the contract:

| Part | `V` | `1` | `__` | `create_accounts` | `.sql` |
|---|---|---|---|---|---|
| Meaning | versioned | version | separator (**two** underscores) | description | suffix |

:::gotcha
**Never edit a migration that has been applied anywhere that matters.** Its checksum is in that database's history table; change one character and the next start fails validation (the Flyway docs list "Versioned migration checksum does not match schema history checksum record" as an error). Our in-memory database is rebuilt on every start, so you will not see this until a database outlives the JVM (the file-based prod profile in lesson 41). Fix forward with `V3__…` instead.
:::

:::gotcha
**Boot 3 → 4: add the starter, not just Flyway.** In Boot 3, `flyway-core` on the classpath was enough. Boot 4's migration guide: *"You now need to replace that with `spring-boot-starter-flyway` or `spring-boot-starter-liquibase`, respectively."* Checked: with `flyway-core` in place of the starter, nothing migrated and startup failed with `Schema validation: missing table [accounts]`.
:::

## Hibernate, demoted to inspector

*If Flyway builds the tables, what does Hibernate still do at startup?*

:::intuition
**Flyway is the builder; Hibernate is the inspector holding the blueprints.** The builder follows the logbook. The inspector walks through with your entity classes in hand, checks that every column they expect exists with a compatible type, and **refuses to open the branch** if anything is off. It never picks up a hammer.
:::

`spring.jpa.hibernate.ddl-auto` decides Hibernate's role:

| Value | Hibernate at startup | Used in Ledger |
|---|---|---|
| `create-drop` | drop and create tables from the entities (drop again on shutdown) | lesson 09 only |
| `validate` | compare entities with existing tables; fail on a mismatch; never write | from now on |
| `none` | nothing at all | Boot's default once Flyway is present |

We set `validate` explicitly because Boot's default would otherwise be `none`, which silently skips the inspection.

```diagram
{
  "figure": "2.6",
  "caption": "Lesson 09 let the code dictate the schema; lesson 10 lets versioned SQL dictate it and checks the code against it.",
  "look": "Look at the dashed arrow on the right: Hibernate still touches the table, but only to compare, never to write.",
  "type": "compare",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "Java / Hibernate" },
    { "role": "infra", "label": "SQL files, Flyway, tables" },
    { "role": "failure", "label": "data lost each start" },
    { "line": "dashed", "label": "reads only" }
  ],
  "left": { "title": "ddl-auto: create-drop (lesson 09)", "spec": { "type": "boxes", "nodes": [
    { "id": "e", "label": "Account.java", "sub": "annotations", "x": 80, "y": 10, "w": 150, "h": 42, "role": "backend", "mono": true },
    { "id": "h", "label": "Hibernate", "x": 80, "y": 100, "w": 150, "h": 34, "role": "backend" },
    { "id": "t", "label": "accounts", "sub": "dropped + recreated each start", "x": 55, "y": 186, "w": 200, "h": 42, "role": "failure", "mono": true } ],
    "edges": [ { "from": "e", "to": "h", "label": "derives DDL" }, { "from": "h", "to": "t", "label": "DROP + CREATE" } ] } },
  "right": { "title": "Flyway + ddl-auto: validate (lesson 10)", "spec": { "type": "boxes", "nodes": [
    { "id": "s", "label": "V1, V2 … .sql", "x": 6, "y": 10, "w": 130, "h": 42, "role": "infra", "mono": true, "accent": true },
    { "id": "f", "label": "Flyway", "x": 6, "y": 100, "w": 130, "h": 34, "role": "infra" },
    { "id": "e", "label": "Account.java", "x": 170, "y": 10, "w": 130, "h": 42, "role": "backend", "mono": true },
    { "id": "h", "label": "Hibernate", "sub": "validate", "x": 170, "y": 96, "w": 130, "h": 42, "role": "backend" },
    { "id": "t", "label": "accounts", "sub": "survives, evolves by V3, V4 …", "x": 50, "y": 196, "w": 210, "h": 42, "role": "infra", "mono": true } ],
    "edges": [ { "from": "s", "to": "f", "label": "in order" }, { "from": "f", "to": "t", "label": "CREATE / INSERT" }, { "from": "e", "to": "h", "label": "expects" }, { "from": "h", "to": "t", "label": "compares", "style": "dashed" } ] } },
  "verdict": "Migrations are the source of truth; the entity mapping is checked against them at every start."
}
```

:::docs https://docs.spring.io/spring-boot/how-to/data-initialization.html
"If an embedded database is identified and no schema manager (Flyway or Liquibase) has been detected, `ddl-auto` defaults to `create-drop`. In all other cases, it defaults to `none`."
:::

```diagram
{
  "figure": "2.7",
  "caption": "Real startup of one @DataJpaTest: Flyway finishes migrating before Hibernate builds its EntityManagerFactory and validates the schema.",
  "look": "Look at where the Hibernate bar starts: exactly where Flyway's ends. Hibernate never sees an empty database, because the EntityManagerFactory waits for Flyway.",
  "type": "timeline",
  "width": 640,
  "legend": [
    { "role": "infra", "label": "database side: pool, Flyway" },
    { "role": "backend", "label": "Hibernate / test" }
  ],
  "rows": [
    { "label": "HikariCP", "segments": [ { "from": 0, "to": 60, "label": "connect", "role": "infra" } ] },
    { "label": "Flyway", "segments": [ { "from": 60, "to": 105, "label": "V1, V2", "role": "infra", "accent": true } ] },
    { "label": "Hibernate", "segments": [ { "from": 105, "to": 670, "label": "build EntityManagerFactory · validate schema", "role": "backend" } ] },
    { "label": "Test", "segments": [ { "from": 820, "to": 900, "label": "tests run", "role": "backend" } ] }
  ],
  "ticks": [0, 200, 400, 600, 800],
  "markers": [ { "t": 105, "label": "now at v2" } ],
  "axis": "ms after the pool started (one real run)"
}
```

Checked: the log lines `Successfully applied 2 migrations … now at version v2` and `Initialized JPA EntityManagerFactory` appear in that order, 0.57 s apart. Then, as an experiment, V1's `balance` was changed to `DOUBLE PRECISION`: startup failed with `Schema validation: wrong column type encountered in column [balance] in table [accounts]; found [double precision (Types#DOUBLE)], but expecting [numeric(19,4) (Types#NUMERIC)]`. That is the inspector catching floating-point money.

## Seed data is a migration too

*Where do Alice and Bob come from now, and why did a lesson-09 test change?*

:::intuition
**Seed rows in a migration are the opening float written into the branch plan.** Every branch built from the plan opens with the same cash in the drawer, including the training branch where staff run drills. A drill that assumed an empty drawer now miscounts. In Ledger, the training branches are the test databases, and the drill is lesson 09's "Bob" test.
:::

1. `V2__seed_demo_accounts.sql` inserts them, so **every** database Flyway touches has them: the app's, and each test context's, including the `@DataJpaTest` slice (Flyway is part of that slice's auto-configuration).
2. `DemoDataLoader` and the `ledger.demo-data.enabled` switch (lesson 05) become dead weight: delete the class, the YAML key and the `DemoData` part of `LedgerProperties`. The lesson-10 start tag already retired the lesson-05 test that exercised the switch.
3. Lesson 09's test saved a second "Bob" and called `findByOwnerNameIgnoreCase("bOB")`, which promises at most one row. With the seeded Bob present there are two. The start tag (course-owned check files may be updated) switched it to "Carol", a name no migration inserts.

Checked: restoring "Bob" in the slice test fails with `IncorrectResultSizeDataAccessException: Query did not return a unique result: 2 results were returned`.

:::gotcha
A versioned seed migration ships **everywhere**, production included. Demo rows are fine for Ledger; for data only tests should see, Boot lets you *"place test-specific migrations in `src/test/resources`"* (on the test classpath only), or point `spring.flyway.locations` elsewhere per profile. A `{vendor}` placeholder in that property (`classpath:db/migration/{vendor}`) picks a folder per database type. Also harmless: Flyway 12.4 logs a WARN that H2 2.4.240 is newer than the version it was verified with (2.3.232).
:::

## Your task

:::recipe
All paths are under `apps/ledger-api/`. The start tag already added `ledger-app/src/test/java/dev/ledger/FlywayMigrationTest.java`, deleted `DemoDataConditionTest`, and renamed Bob to Carol in `AccountRepositoryTest`; do not edit those.

1. **`ledger-core/pom.xml`**: below `spring-boot-starter-data-jpa`, add
   ```xml
   <dependency>
     <groupId>org.springframework.boot</groupId>
     <artifactId>spring-boot-starter-flyway</artifactId>
   </dependency>
   ```
2. **Create** the folder `ledger-core/src/main/resources/db/migration/` and in it `V1__create_accounts.sql` and `V2__seed_demo_accounts.sql` with the contents above (two underscores in each name).
3. **`ledger-app/src/main/resources/application.yaml`**: change `ddl-auto: create-drop` to `ddl-auto: validate`, and delete the two lines `demo-data:` / `enabled: true` under `ledger:`.
4. **`ledger-core/src/test/resources/application.yaml`**: change `ddl-auto: create-drop` to `ddl-auto: validate`.
5. **Delete** `ledger-app/src/main/java/dev/ledger/DemoDataLoader.java`.
6. **`ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java`**: remove the `@DefaultValue DemoData demoData` component and the nested `DemoData` record, leaving
   ```java
   public record LedgerProperties(
       String bankName,
       @DefaultValue("CAD") String currency,
       @DefaultValue Limits limits) {

     public record Limits(@DefaultValue("5000.00") BigDecimal dailyTransfer) {}
   }
   ```
7. From `apps/ledger-api`, run the new test, then lesson 09's slice:
   ```bash
   ./mvnw -q -pl ledger-app -am test -Dtest=FlywayMigrationTest -Dsurefire.failIfNoSpecifiedTests=false
   ./mvnw -q -pl ledger-core test -Dgroups=lesson-09
   ```
8. Press **Check my work**.
:::

Checked: against the answer key, `FlywayMigrationTest` reported `Tests run: 4, Failures: 0`, and all three lesson checks passed (`Checked: Flyway owns the schema.`).

What the checks verify:
- **FlywayMigrationTest passes**: versions `1` and `2` appear in `flyway.info().applied()`, `accounts` has exactly `id, owner_name, balance, opened_at` with `balance` `NUMERIC(19,4)`, Alice and Bob exist, the history table has ≥ 2 successful rows, and `ddl-auto` is `validate`.
- **Flyway starter, versioned migration files, ddl-auto=validate, demo loader removed**: reads the POM, file names (`V<n>__<name>.sql`), V1's `NUMERIC(19,4)` and `TIMESTAMP … WITH TIME ZONE`, V2's inserts, both YAML files, and that `DemoDataLoader.java` is gone.
- **Lesson 09's @DataJpaTest still passes with Flyway owning the schema.**

## Where this fits

The tables now have a history, so every later change to the data model is one more file: lesson 11 adds `V3__create_transactions.sql`, 13 adds `V4` (a `version` column), 14 adds `V5` (an index). Each will be applied by exactly the mechanism in Figure 2.5, and lesson 13's start tag will relax `FlywayMigrationTest` to tolerate those added columns.

## Answers to the opening questions

1. **From its own history table.** Flyway lists `classpath:db/migration`, reads `flyway_schema_history`, validates the applied files' checksums, and runs only the versions that have no row yet, in version order.
2. **Inspecting.** With `ddl-auto: validate`, Hibernate compares every entity with the tables Flyway built and refuses to start on a mismatch (the `DOUBLE PRECISION` experiment). It never issues DDL.
3. **Because the seed migration runs in every test database.** Bob already exists, so a second Bob makes `findByOwnerNameIgnoreCase("bOB")` match two rows, and an `Optional` result cannot hold two: `IncorrectResultSizeDataAccessException`. "Carol" is unseeded, so the test means what it says again.
