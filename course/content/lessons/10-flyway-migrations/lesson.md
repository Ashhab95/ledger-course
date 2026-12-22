---
id: "10"
slug: "10-flyway-migrations"
title: "Schema migrations with Flyway"
phase: 2
minutes: 80
format: 3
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
figures: 8
deferred:
  - { what: "the next migration, V3: the table for the history of deposits and transfers", where: "lesson 11" }
  - { what: "pointing the server at a database file for good, with a Spring profile", where: "lesson 41" }
---

After lesson 09, Ledger's accounts are rows in a real table, but the table itself is rebuilt from the `Account` class every time the server starts. That was acceptable while the database is a whiteboard wiped at every restart, and it cannot last: a bank's tables change shape for years, and every change must keep every row. This lesson hands the shape of the database to numbered SQL files that a library called Flyway carries out, once each, in order, with a log of what it has done. Hibernate stops building tables and only checks that the class still matches them, and Alice and Bob are created by one of those files instead of by Java code.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "database",
  "builtThrough": "10",
  "figure": "10.1",
  "caption": "This lesson is about the bottom box of the click path: not what is stored in the database, but the shape it is stored in.",
  "look": "Look at the arrow into the database, labelled SQL. Until now only the repository sent SQL down it; from this lesson a second sender appears at startup, before any request arrives."
}
```

Figure 10.1 is the click path again, with the ledger book in crimson. Nothing above the repository changes in this lesson; the officer, the clerk and the archivist work exactly as in lesson 09.

## Who decides the shape of the book

A database has two kinds of content. There are the rows: Alice, 100.00. And there is the **schema**: which tables exist, which columns each has, and their types and rules. In the branch picture, the schema is the ruling of the ledger book's pages, the printed headings and the width of each column; the rows are what is written on the lines.

In lesson 09 the schema came from the entity. The setting `ddl-auto: create-drop` told Hibernate to read the `Account` class at startup, drop the table, and create it again from the annotations. The trap at the end of lesson 09's entity section warned what that costs. On a real database it would wipe every row at every start, and it can describe only what the table should look like now, never how to get there from what it looked like yesterday.

And a bank's tables do change. Over the next four lessons alone, Ledger's database gains a table for the history of deposits and transfers (lesson 11), a version column on every account (lesson 13) and an index to speed up reading history (lesson 14). Each change has to reach every copy of the database:

- your copy, on your laptop;
- a teammate's copy, on theirs;
- the fresh database each test starts with;
- and, in a real bank, production, which holds real customers' money and must not lose a row.

## Why changing the shape by hand fails

The obvious way to change a schema is to open a SQL shell, like the H2 session in lesson 09, and type the change. Suppose owner names must now be allowed 200 characters. You connect to your own database and run one statement:

```sql
ALTER TABLE accounts ALTER COLUMN owner_name TYPE VARCHAR(200);
```

It works on your machine, and your code that relies on longer names passes its tests. Now follow the change to the other copies. Your teammate's database never ran it. The test databases are created from scratch and never ran it. Production never ran it, until someone remembers, if anyone does; and when the first customer with a long name arrives there, the insert fails. Worse, nobody can answer the question "which changes has this particular database had?", because the only record is in people's memories and shell histories.

```diagram
{
  "figure": "10.2",
  "type": "compare",
  "width": 520,
  "caption": "A change typed by hand reaches only the database it was typed into; a change written as a file reaches every database that runs the files.",
  "look": "Look at the production box on the left: nothing connects it to the change, so nothing tells anyone it is still at 120 characters.",
  "legend": [
    { "role": "build", "label": "the change" },
    { "role": "infra", "label": "a copy of the database" },
    { "role": "failure", "label": "missed the change" }
  ],
  "left": { "title": "by hand, in a SQL shell", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "ALTER … VARCHAR(200)", "sub": "typed once", "role": "build", "mono": true, "x": 20, "y": 0, "w": 200, "h": 42 },
    { "id": "l", "label": "your laptop", "sub": "200", "role": "infra", "x": 20, "y": 90, "w": 200, "h": 40 },
    { "id": "t", "label": "a test database", "sub": "120", "role": "failure", "x": 20, "y": 150, "w": 200, "h": 40 },
    { "id": "p", "label": "production", "sub": "120", "role": "failure", "x": 20, "y": 210, "w": 200, "h": 40, "accent": true } ],
    "edges": [ { "from": "c", "to": "l", "label": "typed here" } ] } },
  "right": { "title": "as a numbered file", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "V3__widen_owner_name.sql", "sub": "kept with the code", "role": "build", "mono": true, "x": 20, "y": 0, "w": 200, "h": 42 },
    { "id": "l", "label": "your laptop", "sub": "200", "role": "infra", "x": 20, "y": 90, "w": 200, "h": 40 },
    { "id": "t", "label": "a test database", "sub": "200", "role": "infra", "x": 20, "y": 150, "w": 200, "h": 40 },
    { "id": "p", "label": "production", "sub": "200", "role": "infra", "x": 20, "y": 210, "w": 200, "h": 40, "accent": true } ],
    "edges": [ { "from": "c", "to": "l", "label": "run at start" } ] } },
  "verdict": "The file travels with the code, so every database that runs the code gets the change."
}
```

The problem is the same one lesson 02 solved for building the server. A process that lives in someone's head, done by hand, is done differently on every machine. The fix is also the same: write the steps down in files that travel with the code, and let a tool carry them out the same way everywhere.

## What a migration is

Picture how the ledger book's layout would be changed in a well-run branch. Nobody takes a pen to the column headings on a whim. Head office issues an **alteration order** with a number: "Order 3: widen the owner column to 200 characters." The branch carries out each order once, in number order, and writes in a log at the front of the book: "Order 3, carried out on this date." An order that has been carried out is never rewritten; if it was wrong, a new order with the next number corrects it. Any branch can open its log and say exactly which orders it has had.

A **migration** is one such order for a database: a file that describes one change to the schema, written in SQL. A **versioned migration** carries a version number, and runs exactly once on any database, in version order. The schema is then no longer what the Java classes say; it is whatever you get by running every migration, from the first, in order. If you have used Django's migrations or Alembic in Python, this is the same idea, with the files written in plain SQL.

Ledger's first two migrations are the table lesson 09 had Hibernate create, and the two demo accounts:

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V1__create_accounts.sql
CREATE TABLE accounts (
    id         BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,  -- the database hands out ids
    owner_name VARCHAR(120)                NOT NULL,
    balance    NUMERIC(19, 4)              NOT NULL,                  -- the exact decimal
    opened_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL
);
```

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V2__seed_demo_accounts.sql
INSERT INTO accounts (owner_name, balance, opened_at) VALUES          -- no id: the database assigns 1, 2
    ('Alice', 100.0000, TIMESTAMP WITH TIME ZONE '2026-01-05 09:00:00+00'),
    ('Bob',    50.0000, TIMESTAMP WITH TIME ZONE '2026-01-06 14:30:00+00');
```

(The end-of-line comments are ours, for this page; the answer key's files carry a comment line at the top instead.) V1's column types are exactly the ones in the statement Hibernate printed in lesson 09. Copying what the ORM would have generated is a sound way to write a first migration.

The file name is not decoration; the tool reads it:

| Part of `V1__create_accounts.sql` | Means |
|---|---|
| `V` | a versioned migration |
| `1` | its version: the order it runs in |
| `__` | the separator: **two** underscores |
| `create_accounts` | a description, shown in logs with spaces for underscores |
| `.sql` | the file is SQL |

:::keyidea The schema is a history, not a snapshot
You never edit the database's shape directly. You append the next numbered change, and every database, empty or years old, reaches the same shape by running the changes it has not had yet, in order. The files are the truth; any database is the result of replaying them.
:::

## Flyway: what carries the orders out

**Flyway** is the library that carries out migrations. It is one more jar on the libraries layer of lesson 00's stack, like H2 and Hibernate, and Spring Boot runs it at startup, before anything else touches the database. In Spring Boot 4 you add it with its starter, `spring-boot-starter-flyway`.

Flyway looks for migrations in one folder by default, `db/migration`, inside the core module's resources folder. Lesson 02 showed that Maven copies the resources folder into the build output beside the compiled classes; Flyway finds the files there when the program runs. Its documentation calls that location `classpath:db/migration`: "the db/migration folder among the program's files".

Flyway's log of alteration orders is a table it creates in your database, next to yours: the **schema history table**, called `flyway_schema_history`.

It has one row per migration it has run, with the version, the description, whether it succeeded, and a **checksum**: a number computed from the file's contents, which changes if a single character of the file changes. Figure 10.3 is the first start on an empty database.

```diagram
{
  "figure": "10.3",
  "type": "panels",
  "width": 520,
  "caption": "On an empty database Flyway creates its history table, runs V1 and then V2, and writes a row for each as it goes.",
  "look": "Look at the history table in panel (c): it is the only thing that will stop the next start from running V1 and V2 again.",
  "legend": [
    { "role": "infra", "label": "a table" },
    { "box": "dashed", "label": "does not exist yet" },
    { "box": "accent", "label": "Flyway's log" }
  ],
  "panels": [
    { "title": "(a) empty", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "accounts", "sub": "not created", "x": 0, "y": 0, "w": 160, "h": 42, "dashed": true, "mono": true },
      { "id": "h", "label": "flyway_schema_history", "sub": "not created", "x": 0, "y": 80, "w": 160, "h": 42, "dashed": true, "mono": true } ] } },
    { "title": "(b) V1 run", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "accounts", "sub": "4 columns, 0 rows", "x": 0, "y": 0, "w": 160, "h": 42, "role": "infra", "mono": true },
      { "id": "h", "label": "flyway_schema_history", "sub": "row for version 1", "x": 0, "y": 80, "w": 160, "h": 42, "role": "infra", "mono": true } ] } },
    { "title": "(c) V2 run", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "accounts", "sub": "Alice, Bob", "x": 0, "y": 0, "w": 160, "h": 42, "role": "infra", "mono": true },
      { "id": "h", "label": "flyway_schema_history", "sub": "rows for 1 and 2", "x": 0, "y": 80, "w": 160, "h": 42, "role": "infra", "mono": true, "accent": true } ] } }
  ]
}
```

That is what Flyway's lines in the server's log say at a first start, line for line (Flyway 12.4, timings trimmed):

```terminal
Schema history table "public"."flyway_schema_history" does not exist yet
Successfully validated 2 migrations
Creating Schema History table "public"."flyway_schema_history" ...
Current version of schema "public": << Empty Schema >>
Migrating schema "public" to version "1 - create accounts"
Migrating schema "public" to version "2 - seed demo accounts"
Successfully applied 2 migrations to schema "public", now at version v2
```

Read it top to bottom as the panels of Figure 10.3: no log yet, so create it; nothing applied yet, so run 1, then 2; the database is now at version 2. ("public" is the name of the default area of the database the tables live in; you can ignore it.) A harmless warning also appears near these lines, saying H2 2.4.240 is newer than the version Flyway was tested with.

## Each start runs only what the log lacks

Ledger's database is still in memory, so it is empty at every start and the log above is all you will normally see. The interesting case is a database that outlives the server, which is what a real bank has. On every start, before anything else touches the database, Flyway does four things:

1. It lists the migration files in `db/migration`.
2. It reads its history table, creating it if it is missing.
3. It **validates**: every migration in the history must still exist as a file with the same checksum.
4. It runs every **pending** migration, meaning every file with no row in the history, in version order, and writes a row for each.

:::worked Three starts against one file
To watch a database outlive the server, we pointed Ledger at a database file instead of memory (the Try it below does the same). We started the server three times: between the first and second start we opened an account for Carol, and before the third we added a file `V3__widen_owner_name.sql` holding the `ALTER TABLE` from earlier. What did Flyway do each time?

**Solution.**

| Start | History before | Files | Flyway's log said | Accounts after |
|---|---|---|---|---|
| 1 | no table | V1, V2 | `Migrating … "1 - create accounts"`, `… "2 - seed demo accounts"`, `now at version v2` | Alice, Bob; then Carol (id 3) |
| 2 | 1, 2 | V1, V2 | `Current version of schema "public": 2`, `Schema "public" is up to date. No migration necessary.` | Alice, Bob, Carol |
| 3 | 1, 2 | V1, V2, V3 | `Migrating schema "public" to version "3 - widen owner name"`, `now at version v3` | Alice, Bob, Carol |

Each start ran exactly the files with no row in the history (Figure 10.4). Carol survived both restarts: nothing dropped the table, the file kept the rows, and the history stopped Flyway from running V1 a second time.
:::

```diagram
{
  "figure": "10.4",
  "type": "boxes",
  "width": 520,
  "caption": "Pending migrations are the files minus the versions already in the history table.",
  "look": "Look at the one arrow that reaches the accounts table: only V3 has no matching history row, so only V3 runs at the third start.",
  "legend": [
    { "role": "build", "label": "migration file" },
    { "role": "infra", "label": "the database" },
    { "line": "accent", "label": "run at this start" },
    { "line": "dashed", "label": "already in the log" }
  ],
  "groups": [
    { "label": "db/migration", "nodes": ["v1", "v2", "v3"], "role": "build" },
    { "label": "flyway_schema_history", "nodes": ["h1", "h2"], "role": "infra" }
  ],
  "nodes": [
    { "id": "v1", "label": "V1__create_accounts.sql", "x": 10, "y": 40, "w": 220, "h": 32, "role": "build", "mono": true },
    { "id": "v2", "label": "V2__seed_demo_accounts.sql", "x": 10, "y": 90, "w": 220, "h": 32, "role": "build", "mono": true },
    { "id": "v3", "label": "V3__widen_owner_name.sql", "x": 10, "y": 140, "w": 220, "h": 32, "role": "build", "mono": true },
    { "id": "h1", "label": "version 1", "sub": "create accounts", "x": 320, "y": 37, "w": 180, "h": 38, "role": "infra", "mono": true },
    { "id": "h2", "label": "version 2", "sub": "seed demo accounts", "x": 320, "y": 87, "w": 180, "h": 38, "role": "infra", "mono": true },
    { "id": "db", "label": "accounts", "sub": "ALTER owner_name", "x": 320, "y": 210, "w": 180, "h": 40, "role": "infra", "mono": true }
  ],
  "edges": [
    { "from": "v1", "to": "h1", "label": "match", "style": "dashed" },
    { "from": "v2", "to": "h2", "label": "match", "style": "dashed" },
    { "from": "v3", "to": "db", "label": "pending: run", "style": "accent", "via": [ { "x": 120, "y": 230 } ] }
  ]
}
```

:::tryit A database that remembers
After the task, start the server from `apps/ledger-api` against a database file instead of memory. The URL is passed as an environment variable, which lesson 05's relaxed binding turns into `spring.datasource.url`:

```bash
SPRING_DATASOURCE_URL="jdbc:h2:file:$PWD/target/ledger-demo;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH" ./mvnw -pl ledger-app -am spring-boot:run
```

Open Carol's account with lesson 09's `curl` request, stop the server with Ctrl+C, and run the same command again.

**Predict first.** Which of Flyway's lines appear at the second start, and is Carol in the account list?

**Where to look.** The Flyway lines near the top of the log, the ones beginning "Current version of schema" and "Schema … is up to date", then the account list. When you are done, delete the file `target/ledger-demo.mv.db`; the server's normal in-memory setting is unchanged. (The URL travels as an environment variable rather than a Maven argument because the plugin splits its arguments on spaces, and a folder name such as "Fall 26" would cut the URL in two.)
:::

:::yourturn A migration from an old branch
A teammate's git branch adds `V1_5__index_owner_name.sql` (version 1.5: it creates an index), and it is merged after your file database has already reached version 3. Predict what the next start does, and name a clean way out.
---
Validation fails and the server does not start. We ran it:

```terminal
Detected resolved migration not applied to database: 1.5.
To ignore this migration, set -ignoreMigrationPatterns='*:ignored'. To allow executing this migration, set -outOfOrder=true.
```

Version 1.5 is lower than the newest version already applied, 3. Running it now would mean this database ran 1, 2, 3, 1.5 while a fresh one runs 1, 1.5, 2, 3, and the two could end up different. Flyway refuses by default rather than let databases drift apart. The clean way out is to rename the file to the next free version, `V4__index_owner_name.sql`. (The message's two settings exist for special cases; look them up if you ever need them.)

Then delete the file, and run `./mvnw clean` from `apps/ledger-api` before you continue: Maven had copied it into the core module's target folder, and deleting the source does not delete that copy, so Flyway would keep finding it. Lesson 43 met the same stale target folder.
:::

## An applied migration is never edited

Now the rule that makes the history trustworthy. When Flyway runs a migration, it stores the file's checksum in that migration's history row. At every later start, step 3 recomputes the checksum of the file and compares the two.

:::worked The edited seed file
The file database is at version 2. Someone opens `V2__seed_demo_accounts.sql` and changes Bob's opening balance from `50.0000` to `60.0000`; the SQL is still perfectly valid. What happens at the next start?

**Solution.** We ran it.

| Step | What Flyway found |
|---|---|
| validate V1 | stored and computed checksums equal |
| validate V2 | stored `388217840`, computed `-1826214368` (yours will differ: the checksum covers every character, comments included) |
| outcome | the start fails; nothing else in the server starts |

The real message:

```terminal
Migration checksum mismatch for migration version 2
-> Applied to database : 388217840
-> Resolved locally    : -1826214368
Either revert the changes to the migration, or run repair to update the schema history.
```

Flyway cannot know whether this database holds Bob at 50 or at 60: the file says 60, but what ran was 50. Rather than guess, it stops (Figure 10.5). Putting the 50 back made the next start succeed.
:::

```diagram
{
  "figure": "10.5",
  "type": "panels",
  "width": 520,
  "caption": "The history row remembers what V2 said when it ran, so any later edit to the file is caught at the next start.",
  "look": "Look at panel (b): the database did not change at all; only the file did, and that alone stops the server.",
  "legend": [
    { "role": "build", "label": "migration file" },
    { "role": "infra", "label": "history row" },
    { "role": "failure", "label": "start refused" },
    { "line": "accent", "label": "checksums differ" }
  ],
  "panels": [
    { "title": "(a) as it ran", "spec": { "type": "boxes", "nodes": [
      { "id": "f", "label": "V2 file", "sub": "Bob 50.0000", "x": 0, "y": 0, "w": 200, "h": 42, "role": "build", "mono": true },
      { "id": "h", "label": "history row 2", "sub": "checksum 388217840", "x": 0, "y": 100, "w": 200, "h": 42, "role": "infra", "mono": true },
      { "id": "ok", "label": "server starts", "x": 0, "y": 190, "w": 200, "h": 32, "role": "infra" } ],
      "edges": [ { "from": "f", "to": "h", "label": "same checksum" }, { "from": "h", "to": "ok" } ] } },
    { "title": "(b) file edited", "spec": { "type": "boxes", "nodes": [
      { "id": "f", "label": "V2 file", "sub": "Bob 60.0000", "x": 0, "y": 0, "w": 200, "h": 42, "role": "build", "mono": true },
      { "id": "h", "label": "history row 2", "sub": "checksum 388217840", "x": 0, "y": 100, "w": 200, "h": 42, "role": "infra", "mono": true },
      { "id": "no", "label": "checksum mismatch", "x": 0, "y": 190, "w": 200, "h": 32, "role": "failure" } ],
      "edges": [ { "from": "f", "to": "h", "label": "-1826214368 ≠", "style": "accent" }, { "from": "h", "to": "no" } ] } }
  ]
}
```

In the branch picture, an alteration order that has been carried out is part of the book's history. Rewriting the order afterwards does not change the book; it only makes the log lie about what was done. So the rule is: **fix forward**. If V2 was wrong, write V3 to correct it.

:::trap An applied migration is not a document you keep up to date
It is tempting to treat migration files like ordinary code and tidy them: fix a typo in V1, adjust a seed value in V2. Once a migration has run on any database that matters, its text is part of that database's history, and every edit breaks the next start there. The message's second suggestion, `repair`, rewrites the stored checksum to match the edited file; it changes no row, so afterwards the database still holds whatever the old file did. Ledger's in-memory database is rebuilt at every start, so you will not meet this until a database outlives the server, which a real one always does.
:::

:::yourturn Longer names, the right way
Owners now need up to 200 characters. (a) Write the change as a migration. (b) The entity still says `length = 120`. Does the server start? (c) Should you change the entity anyway? Do not keep the migration in your solution.
---
(a) A new file, `V3__widen_owner_name.sql`, and V1 is left untouched:

```sql
ALTER TABLE accounts ALTER COLUMN owner_name TYPE VARCHAR(200);
```

We ran it against the file database: `Migrating schema "public" to version "3 - widen owner name"`, `now at version v3`, and Alice, Bob and Carol were all still there.

(b) Yes, it started. Hibernate's check (next section) confirms that each column exists with a compatible type; it did not compare the lengths 120 and 200.

(c) Yes: set `length = 200`, so that the entity stays an honest description of the table, since nothing will force it to. Then delete the file and run `./mvnw clean` before you continue: lesson 11 brings the real V3, and a leftover copy in `target` would clash with it.
:::

## Hibernate becomes the inspector

If Flyway builds the tables, Hibernate must stop building them, or the schema would have two owners. The same setting decides Hibernate's role:

| `ddl-auto` | Hibernate at startup | In Ledger |
|---|---|---|
| `create-drop` | drops and creates the tables from the entities; drops them again at shutdown | lesson 09 only |
| `validate` | compares the entities with the existing tables; refuses to start on a mismatch; never writes | from now on |
| `none` | does nothing | what you get if you leave the line out (below) |

In the branch picture, the archivist no longer rules the pages. Before the branch opens, they check that their cards still fit the book's columns, and they refuse to open if a card has a field the book cannot hold.

Why write `validate` instead of deleting the line? Because the default would not check anything:

:::docs https://docs.spring.io/spring-boot/how-to/data-initialization.html
"If an embedded database is identified and no schema manager (Flyway or Liquibase) has been detected, `ddl-auto` defaults to `create-drop`. In all other cases, it defaults to `none`."
:::

With Flyway present, the default is `none`, which silently skips the inspection. The task sets `validate` in both settings files: the server's and the core module's test settings.

```diagram
{
  "figure": "10.6",
  "type": "compare",
  "width": 520,
  "caption": "In lesson 09 the entity dictated the table; from now on numbered SQL dictates it and the entity is checked against it.",
  "look": "Look at the dashed arrow on the right: Hibernate still reaches the table, but only to compare, never to write.",
  "legend": [
    { "role": "backend", "label": "Java: entity and Hibernate" },
    { "role": "infra", "label": "Flyway and the table" },
    { "role": "failure", "label": "rebuilt at every start" },
    { "line": "dashed", "label": "reads only" },
    { "box": "accent", "label": "decides the shape" }
  ],
  "left": { "title": "create-drop (lesson 09)", "spec": { "type": "boxes", "nodes": [
    { "id": "e", "label": "Account.java", "x": 30, "y": 10, "w": 170, "h": 34, "role": "backend", "mono": true, "accent": true },
    { "id": "h", "label": "Hibernate", "x": 30, "y": 96, "w": 170, "h": 34, "role": "backend" },
    { "id": "t", "label": "accounts", "sub": "dropped each start", "x": 30, "y": 182, "w": 170, "h": 42, "role": "failure", "mono": true } ],
    "edges": [ { "from": "e", "to": "h", "label": "derives the table" }, { "from": "h", "to": "t", "label": "DROP, CREATE" } ] } },
  "right": { "title": "Flyway + validate (lesson 10)", "spec": { "type": "boxes", "nodes": [
    { "id": "s", "label": "V1, V2 .sql", "x": 0, "y": 10, "w": 110, "h": 34, "role": "infra", "mono": true, "accent": true },
    { "id": "f", "label": "Flyway", "x": 0, "y": 96, "w": 110, "h": 34, "role": "infra" },
    { "id": "e", "label": "Account.java", "x": 130, "y": 10, "w": 110, "h": 34, "role": "backend", "mono": true },
    { "id": "h", "label": "Hibernate", "sub": "validate", "x": 130, "y": 92, "w": 110, "h": 42, "role": "backend" },
    { "id": "t", "label": "accounts", "sub": "kept, grows by V3, V4", "x": 30, "y": 182, "w": 180, "h": 42, "role": "infra", "mono": true } ],
    "edges": [ { "from": "s", "to": "f", "label": "in order" }, { "from": "f", "to": "t", "label": "CREATE, INSERT" }, { "from": "e", "to": "h", "label": "expects" }, { "from": "h", "to": "t", "label": "compares", "style": "dashed" } ] } },
  "verdict": "The migrations are the truth; the entity is checked against them at every start."
}
```

The order of the two matters, and Spring Boot fixes it: Hibernate's start-up waits for Flyway's. (The checksum failure above showed this in its full error, which said Hibernate's part failed because the Flyway part it depends on had failed.) So the inspector never looks at a database Flyway has not finished.

```diagram
{
  "figure": "10.7",
  "type": "timeline",
  "width": 520,
  "caption": "In one real test start, Flyway finished migrating before Hibernate started up and validated the schema.",
  "look": "Look at where the Hibernate bar starts: exactly where Flyway's ends. Hibernate never sees an empty database.",
  "legend": [
    { "role": "infra", "label": "database side: pool, Flyway" },
    { "role": "backend", "label": "Hibernate and the tests" }
  ],
  "rows": [
    { "label": "Connection pool", "segments": [ { "from": 0, "to": 60, "label": "connect", "role": "infra" } ] },
    { "label": "Flyway", "segments": [ { "from": 60, "to": 105, "label": "V1, V2", "role": "infra", "accent": true } ] },
    { "label": "Hibernate", "segments": [ { "from": 105, "to": 670, "label": "start up, validate", "role": "backend" } ] },
    { "label": "Tests", "segments": [ { "from": 820, "to": 900, "label": "tests", "role": "backend" } ] }
  ],
  "ticks": [0, 200, 400, 600, 800],
  "markers": [ { "t": 105, "label": "now at v2" } ],
  "axis": "ms after the pool started (one real run)"
}
```

:::worked The inspector at work
In a fresh in-memory start, V1's `balance` column is changed to `DOUBLE PRECISION`, a floating-point type. What does `validate` do?

**Solution.**

| Side | Says |
|---|---|
| the table, built by Flyway | `balance double precision` |
| the entity | a `BigDecimal` with 19 digits, 4 after the point |
| Hibernate's verdict | `Schema validation: wrong column type encountered in column [balance] in table [accounts]; found [double precision (Types#DOUBLE)], but expecting [numeric(19,4) (Types#NUMERIC)]` |

The server did not start. That is the inspector catching floating-point money before the first deposit. When a start fails with "Schema validation", the fix is in one of two places: the migration (the table is wrong) or the entity (the card is wrong). Compare the two side by side.
:::

:::trap `flyway-core` is not Flyway support
In Spring Boot 3, adding the library `org.flywaydb:flyway-core` was enough to make Flyway run at startup. Boot 4's migration guide says: "You now need to replace that with `spring-boot-starter-flyway` or spring-boot-starter-liquibase, respectively." (Liquibase is another migration tool.)

Many tutorials and assistants still write the Boot 3 version. With `flyway-core` alone, nothing migrated and the start failed with `Schema validation: missing table [accounts]`: the error comes from the inspector, about a table nobody built. If you see that message, check for the starter before anything else.
:::

## Seed data is a migration too

V2 does what lesson 03's `DemoDataLoader` did: it puts Alice and Bob in the database. Once V2 exists, the loader has nothing left to do. Flyway has inserted Alice and Bob before the loader runs, so the loader's "is the list empty?" check is never true. So the task deletes the loader.

It also deletes the settings switch lesson 05 gave the loader, `ledger.demo-data.enabled`, together with the matching part of `LedgerProperties`. A switch that no longer switches anything would mislead every reader of the settings file.

There is one consequence to think through. V2 runs wherever Flyway runs, and Flyway runs in every Spring application that has a database: the server, this lesson's test, and each of lesson 09's slice tests, each on its own fresh database (Figure 10.8).

```diagram
{
  "figure": "10.8",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "caption": "One seed migration fills every database Flyway touches, including each test's private one.",
  "look": "Look at the slice-test database on the right: it already holds a Bob before lesson 09's test saves one of its own.",
  "legend": [
    { "role": "build", "label": "migration" },
    { "role": "infra", "label": "a database" },
    { "box": "accent", "label": "where a second Bob would appear" }
  ],
  "root": { "label": "V2__seed_demo_accounts.sql", "role": "build", "mono": true, "children": [
    { "label": "mem:ledger", "sub": "Alice, Bob", "role": "infra", "mono": true, "edge": "the server" },
    { "label": "mem:ledger", "sub": "Alice, Bob", "role": "infra", "mono": true, "edge": "lesson 10 test" },
    { "label": "ledger-core-<uuid>", "sub": "Alice, Bob, then Bob", "role": "infra", "mono": true, "accent": true, "edge": "lesson 09 test" }
  ] }
}
```

Lesson 09's test used to save a Bob and then look him up by name with the derived query, whose Optional promises at most one row. With the seeded Bob already present there are two, and the query throws, exactly as lesson 09's trap about `Optional` warned. We ran it: `IncorrectResultSizeDataAccessException: Query did not return a unique result: 2 results were returned`. So this lesson's start state changed that test to save a Carol, a name no migration inserts. That is why the course says its check files may change between lessons: the course owns them, and it adjusts them when the app's data changes underneath.

:::keyidea A seed migration ships everywhere
Rows inserted by a versioned migration exist in every database the application touches: your laptop's, every test's, production's. Demo accounts are fine for Ledger. Data that only tests should see belongs in test-only migrations, which Spring Boot's guide says to place in `src/test/resources/db/migration`.
:::

:::yourturn Why not keep `DemoDataLoader`?
Suppose you kept the loader and its switch alongside V2. (a) What does the loader do at startup? (b) A reader sets `ledger.demo-data.enabled: false` to get an empty bank for a demonstration. What do they get?
---
(a) Nothing. V2 has inserted Alice and Bob before the loader runs, so the list is never empty and the loader never opens an account. (b) Alice and Bob anyway, because V2 inserts them whatever the switch says. The switch would lie. Removing the class, the switch and its part of `LedgerProperties` leaves one place that decides which rows exist when the bank opens: the migrations.
:::

## Your task

:::recipe Hand the schema to Flyway
Work in `practice/` in the IDE tab's terminal. All paths below are under `apps/ledger-api/`, and every command runs from there; if your terminal is not already there:

```bash
cd apps/ledger-api
```

1. Start the lesson (Build tab → Task → **Start lesson**). This adds the course's test `ledger-app/src/test/java/dev/ledger/FlywayMigrationTest.java`, removes lesson 05's test of the demo-data switch, and changes lesson 09's test to save a Carol; read them, never edit them.

2. Run the new test to see the starting point:

   ```bash
   ./mvnw -pl ledger-app -am test -Dtest=FlywayMigrationTest -Dsurefire.failIfNoSpecifiedTests=false
   ```

   Expect `BUILD FAILURE` with `package org.flywaydb.core does not exist`: the test uses Flyway, and nothing provides it yet.

3. In `ledger-core/pom.xml`, directly after the `spring-boot-starter-data-jpa` dependency, add the Flyway starter (no version; Spring Boot supplies it):

   ```xml apps/ledger-api/ledger-core/pom.xml (inside the dependencies block)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-flyway</artifactId>
       </dependency>
   ```

   This makes Flyway run at every start.

4. Create the folder `ledger-core/src/main/resources/db/migration/` and in it the two files `V1__create_accounts.sql` and `V2__seed_demo_accounts.sql`, with the contents shown in the section "What a migration is" (the comments are optional). Check that each name has **two** underscores after the version. These are the first two alteration orders.

5. In `ledger-app/src/main/resources/application.yaml`, change `ddl-auto: create-drop` to `ddl-auto: validate`. Then, under the ledger settings at the bottom, delete the two lines of the demo-data switch (demo-data, and enabled: true under it). This makes Hibernate the inspector and removes the dead switch.

6. In `ledger-core/src/test/resources/application.yaml`, change `ddl-auto: create-drop` to `ddl-auto: validate`. This does the same for the core module's tests.

7. Delete `ledger-app/src/main/java/dev/ledger/DemoDataLoader.java`. Alice and Bob now come from V2.

8. In `ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java`, remove the switch's part: the last record component (the demoData one) and the nested DemoData record with its comment line. The record then reads:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java (excerpt)
   public record LedgerProperties(
       String bankName,
       @DefaultValue("CAD") String currency,
       @DefaultValue Limits limits) {

     public record Limits(@DefaultValue("5000.00") BigDecimal dailyTransfer) {}
   }
   ```

9. Run the new test again with the command from step 2. Expect Flyway's lines from the section "Flyway: what carries the orders out" in the log, then:

   ```terminal
   Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
   BUILD SUCCESS
   ```

10. Run lesson 09's tests again, now on a schema Flyway built (the `-Dgroups` part selects tests by their `@Tag`):

    ```bash
    ./mvnw -pl ledger-core test -Dgroups=lesson-09
    ```

    Expect `Tests run: 3, Failures: 0`.

11. Optional: the Try it "A database that remembers".

12. Press **Check my work**. The checks run the new test (versions 1 and 2 applied, the accounts columns and the exact-decimal balance, Alice and Bob present, Hibernate set to `validate`), inspect the starter, the file names, the SQL, the settings and the deleted loader, and run lesson 09's test on the migrated schema. (From a terminal: `npm run check -- 10` in the course folder.)
:::

## Takeaways

1. A migration is one numbered change to the schema, kept as a file with the code; Flyway runs every migration a database has not had yet, in version order, once each, and logs each in `flyway_schema_history`, so every copy of the database reaches the same shape.
2. An applied migration is never edited: its checksum is stored, an edit stops the next start, and every correction is a new version.
3. With Flyway owning the schema, Hibernate only inspects (`ddl-auto: validate`, written out because the default would skip the check), Spring Boot 4 needs `spring-boot-starter-flyway`, and rows inserted by a migration, such as Alice and Bob, exist in every database, tests included.

## Suggested reading

- [Spring Boot: database initialization](https://docs.spring.io/spring-boot/how-to/data-initialization.html): Flyway at startup, the `db/migration` folder, test-only migrations and the `ddl-auto` defaults quoted above; read the Flyway section.
- [Flyway: migrations](https://documentation.red-gate.com/flyway/flyway-concepts/migrations): versioned migrations and the other kinds Flyway knows, side by side; a lookup for later.
- [Flyway: versioned migrations](https://documentation.red-gate.com/fd/versioned-migrations-273973333.html): version, description, checksum, and "exactly once".
- [Flyway: schema history table](https://documentation.red-gate.com/fd/flyway-schema-history-table-273973417.html): what the log table holds, checksum validation and `repair`.
- [Spring Boot 4.0 migration guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide): the starter change that breaks Boot 3 tutorials; search the page for Flyway.
