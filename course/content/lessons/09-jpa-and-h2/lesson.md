---
id: "09"
slug: "09-jpa-and-h2"
title: "Spring Data JPA and H2"
phase: 2
minutes: 60
concepts:
  - { name: "Spring Boot — SQL databases (DataSource, JPA, H2)", url: "https://docs.spring.io/spring-boot/reference/data/sql.html" }
  - { name: "Spring Data JPA — getting started", url: "https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html" }
  - { name: "Spring Data JPA — query methods (derived queries)", url: "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html" }
  - { name: "Spring Boot — testing (@DataJpaTest)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
  - { name: "@AutoConfigureTestDatabase (Boot 4 API)", url: "https://docs.spring.io/spring-boot/api/java/org/springframework/boot/jdbc/test/autoconfigure/AutoConfigureTestDatabase.Replace.html" }
  - { name: "H2 — in-memory databases and compatibility modes", url: "https://www.h2database.com/html/features.html" }
files:
  - "apps/ledger-api/ledger-core/pom.xml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java"
  - "apps/ledger-api/ledger-core/src/test/java/dev/ledger/CoreTestApplication.java"
  - "apps/ledger-api/ledger-core/src/test/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
prereqs: ["03", "07", "08"]
figures: 4
---

## The one thing to remember

Until now every account lived in a `ConcurrentHashMap` inside `InMemoryAccountRepository`: restart the app and the bank forgets everyone. This lesson swaps the map for a real table **without changing a line of `AccountService`**. You annotate `Account` so Hibernate knows which row it is, you make `AccountRepository` extend `JpaRepository`, and at startup **Spring Data writes the implementation for you**, including a query you only *named*. The interface you introduced in lesson 03 was the seam; now you cut along it.

:::keyidea
**You declare *what* is stored and queried; Spring Data and Hibernate generate *how*.** The service keeps calling `save`, `findById` and `findAll`, the same names as before, now backed by SQL.
:::

## Questions this lesson answers

1. `AccountService` does not change. So who implements `findByOwnerNameIgnoreCase`, a method nobody wrote?
2. You store `100.00`. Why does the test insist it comes back with **scale 4**?
3. `@DataJpaTest` happily runs on a database Boot invents for you. Why does our test go out of its way to say `replace = NONE`?

Answered at the end.

## ORM: an object in, a row out

*How does an `Account` object become a row, and who writes the SQL?*

:::intuition
**An entity is a pre-printed form; Hibernate is the clerk who copies it into the ledger book and back.** You fill in a form with labelled boxes (name, balance, date); the clerk copies each box into the matching column of the big book, and later copies the columns back onto a fresh form. You never write in the book yourself. In Ledger, `Account` is the form, the `accounts` table is the book, and the annotations are the labels saying which box goes in which column.
:::

:::jargon ORM · JPA · Hibernate · entity · EntityManager
- **ORM** (object-relational mapping): converts between objects and table rows so you rarely write SQL. Python's SQLAlchemy ORM is one.
- **JPA** (Jakarta Persistence): the *standard*: annotations (`jakarta.persistence.*`) and interfaces, no code.
- **Hibernate**: the *implementation* Boot ships (7.4). JPA is the plug shape; Hibernate is the appliance.
- **Entity**: a class annotated `@Entity`; one instance ↔ one row.
- **`EntityManager`** / **persistence context**: Hibernate's unit of work. It remembers the entities it loaded in the current transaction and writes changes as SQL when it **flushes**: SQLAlchemy's `Session`.
:::

How the mapping is declared:

1. `@Entity` says "instances of this class are rows"; `@Table(name = "accounts")` names the table (plural snake_case table, singular class).
2. `@Id` marks the primary key. `@GeneratedValue(strategy = GenerationType.IDENTITY)` means **the database** assigns it (an identity column), so Hibernate must run the `INSERT` as soon as you `save` to learn the id.
3. `@Column(...)` sets the column name, `nullable`, `length`, and for money `precision = 19, scale = 4`: 19 digits in total, 4 of them after the point.
4. Because `@Id` sits on a **field**, Hibernate reads and writes fields directly (no setters needed) and builds objects from rows through the **no-arg constructor**; `protected` is enough.

```diagram
{
  "figure": "2.1",
  "caption": "Each annotated field of Account lands in exactly one column of the accounts table; the annotations are the whole contract.",
  "look": "Look at the balance arrow: it is the only mapping that carries a number format (precision 19, scale 4). Every value read back from that column has four decimals, whatever you saved.",
  "type": "boxes",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "Java entity (ledger-core)" },
    { "role": "infra", "label": "H2 table" }
  ],
  "groups": [
    { "label": "class Account  (@Entity)", "nodes": ["fid", "fown", "fbal", "fopen"], "role": "backend" },
    { "label": "table accounts", "nodes": ["cid", "cown", "cbal", "copen"], "role": "infra" }
  ],
  "nodes": [
    { "id": "fid", "label": "Long id", "x": 20, "y": 40, "w": 170, "h": 34, "role": "backend", "mono": true },
    { "id": "fown", "label": "String ownerName", "x": 20, "y": 96, "w": 170, "h": 34, "role": "backend", "mono": true },
    { "id": "fbal", "label": "BigDecimal balance", "x": 20, "y": 152, "w": 170, "h": 34, "role": "backend", "mono": true },
    { "id": "fopen", "label": "Instant openedAt", "x": 20, "y": 208, "w": 170, "h": 34, "role": "backend", "mono": true },
    { "id": "cid", "label": "id BIGINT", "sub": "generated by default as identity, PK", "x": 430, "y": 40, "w": 190, "h": 40, "role": "infra", "mono": true },
    { "id": "cown", "label": "owner_name VARCHAR(120)", "x": 430, "y": 96, "w": 190, "h": 34, "role": "infra", "mono": true },
    { "id": "cbal", "label": "balance NUMERIC(19,4)", "x": 430, "y": 152, "w": 190, "h": 34, "role": "infra", "mono": true },
    { "id": "copen", "label": "opened_at", "sub": "TIMESTAMP(6) WITH TIME ZONE", "x": 430, "y": 208, "w": 190, "h": 40, "role": "infra", "mono": true }
  ],
  "edges": [
    { "from": "fid", "to": "cid", "label": "@Id · IDENTITY", "mono": true, "dir": "both" },
    { "from": "fown", "to": "cown", "label": "name = \"owner_name\"", "mono": true, "dir": "both" },
    { "from": "fbal", "to": "cbal", "label": "precision = 19, scale = 4", "mono": true, "dir": "both", "style": "accent" },
    { "from": "fopen", "to": "copen", "label": "name = \"opened_at\"", "mono": true, "dir": "both" }
  ]
}
```


The smallest demonstration: with `ddl-auto: create-drop` (temporary, see the gotcha), Hibernate *derives the table from the annotations* at startup. Real output with SQL logging on:

```sql
-- Hibernate 7.4 DDL for Account (H2 dialect), printed at startup
create table accounts (balance numeric(19,4) not null, id bigint generated by default as identity,
  opened_at timestamp(6) with time zone not null, owner_name varchar(120) not null, primary key (id))
```

The real entity: only annotations and comments changed. `assignId` stays; `AccountControllerTest` uses it.

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java`**
```java
@Entity                                    // ← instances are rows; Hibernate manages them
@Table(name = "accounts")                  // ← table name (plural); the class stays singular
public class Account {

  @Id                                      // ← primary key…
  @GeneratedValue(strategy = GenerationType.IDENTITY) // ← …assigned by the database on INSERT
  private Long id;

  @Column(name = "owner_name", nullable = false, length = 120) // ← NOT NULL VARCHAR(120)
  private String ownerName;

  /** Exact decimal: 19 digits, 4 after the point. Never a double. */
  @Column(nullable = false, precision = 19, scale = 4)          // ← NUMERIC(19,4)
  private BigDecimal balance;

  @Column(name = "opened_at", nullable = false)                 // ← Instant → TIMESTAMP WITH TIME ZONE
  private Instant openedAt;

  protected Account() {
    // JPA needs a no-arg constructor       ← Hibernate calls this, then fills the fields from the row
  }

  // constructor, getters and assignId(...) unchanged
}
```

:::gotcha
`ddl-auto: create-drop` makes Hibernate **drop and recreate every table on each start**, from the annotations. Fine for one lesson, fatal for a bank: it cannot rename a column or keep data. Lesson 10 hands the schema to Flyway migrations and switches Hibernate to `validate`.
:::

## Repositories you never implement

*Who implements `findByOwnerNameIgnoreCase` when nobody wrote it?*

:::intuition
**A derived query is a standard request slip: the wording of the slip *is* the search.** A teller hands the back office a slip reading "find account by owner name, ignore case". Nobody writes new instructions; the back office has a grammar for slips and knows which drawer to open. Spring Data's grammar is the method name: `find…By` + property (`OwnerName`) + keyword (`IgnoreCase`).
:::

What happens, step by step:

1. **At startup**, Boot's auto-configuration scans the application's packages (`dev.ledger` and below) for interfaces that extend Spring Data's `Repository`.
2. For `AccountRepository extends JpaRepository<Account, Long>` it registers a **proxy** bean: an object generated at runtime that implements the interface. `JpaRepository<T, ID>` (`T` = entity, `ID` = its id type) contributes `save`, `findById`, `findAll`, `count`, `delete`, paging and more.
3. Every extra method name is **parsed once, at startup**. A typo fails the boot, not the first request. Checked: adding `findByOwnerNmeIgnoreCase` made context startup fail with `No property 'ownerNme' found for type 'Account'`.
4. **Per call**, the proxy asks Hibernate's `EntityManager` to run the query; Hibernate writes SQL and sends it over a JDBC connection borrowed from the **HikariCP** pool (JDBC is Java's standard database API, like Python's DB-API).

```diagram
{
  "figure": "2.2",
  "caption": "One repository call travels through four layers you did not write before any SQL reaches H2.",
  "look": "Look at the second layer: the only code you wrote there is an interface. The proxy, the JPQL and the SQL are all generated.",
  "type": "stack",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "Spring / Hibernate (JVM)" },
    { "role": "infra", "label": "database access" },
    { "line": "muted", "label": "result" }
  ],
  "layers": [
    { "id": "svc", "label": "AccountService", "sub": "your code — unchanged since lesson 03", "role": "backend", "mono": true },
    { "id": "proxy", "label": "AccountRepository proxy", "sub": "generated by Spring Data at startup", "role": "backend", "mono": true, "accent": true },
    { "id": "hib", "label": "Hibernate EntityManager", "sub": "persistence context · writes the SQL", "role": "backend" },
    { "id": "jdbc", "label": "JDBC + HikariCP", "sub": "pooled connections", "role": "infra" },
    { "id": "h2", "label": "H2 2.4 in PostgreSQL mode", "sub": "jdbc:h2:mem:ledger — in memory", "role": "infra" }
  ],
  "arrows": [
    { "from": "svc", "to": "proxy", "label": "findByOwnerNameIgnoreCase(\"bOB\")", "mono": true },
    { "from": "proxy", "to": "hib", "label": "query built from the method name" },
    { "from": "hib", "to": "jdbc", "label": "where upper(owner_name)=upper(?)", "mono": true },
    { "from": "jdbc", "to": "h2", "label": "SQL over a pooled connection" },
    { "from": "h2", "to": "svc", "label": "rows", "style": "muted" }
  ],
  "side": [
    { "layer": "proxy", "text": "You wrote one interface line." },
    { "layer": "h2", "text": "Gone when the JVM exits." }
  ]
}
```


**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java`**
```java
package dev.ledger.account;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Spring Data writes the implementation at startup: CRUD from {@link JpaRepository}, plus any
 * method whose NAME follows the query grammar ({@code findBy} + property + keyword).
 */
public interface AccountRepository extends JpaRepository<Account, Long> { // ← save/findById/findAll come from here

  Optional<Account> findByOwnerNameIgnoreCase(String ownerName); // ← the name IS the query
}
```

Checked: `@DataJpaTest` logs SQL by default, and `findByOwnerNameIgnoreCase("bOB")` ran as `select a1_0.id,… from accounts a1_0 where upper(a1_0.owner_name)=upper(?)`, the same shape as the docs' keyword table (`IgnoreCase` → `UPPER(x.firstname) = UPPER(?1)`).

:::docs https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html
"Repository instances are automatically implemented."
:::

:::gotcha
`Optional<Account> findBy…` promises **at most one row**. If two accounts are both called "Bob", Spring Data throws `IncorrectResultSizeDataAccessException` instead of picking one; that is why lesson 10 changes this lesson's test to an unseeded name. Also delete `InMemoryAccountRepository`: once the interface extends `JpaRepository` the class would need dozens of methods to compile, and two `AccountRepository` beans would make injection ambiguous anyway.
:::

## H2 in PostgreSQL mode, and a test that starts only the persistence layer

*Where is the database, and how do you test a repository without starting the whole bank?*

:::intuition
**A slice test is a fire drill for one floor.** To test the vault you do not open the branch: you call in the vault staff only, run the drill, and put every box back afterwards. `@DataJpaTest` starts only the persistence beans (entities, repositories, Hibernate, a `DataSource`), runs each test in a transaction and **rolls it back**. The vault itself is H2 in PostgreSQL mode: a flight simulator with the production cockpit's layout and no real plane.
:::

The datasource URL, part by part. Once you set `spring.datasource.url`, Boot connects there instead of inventing an embedded database.

| URL part | Meaning |
|---|---|
| `jdbc:h2:mem:ledger` | an in-memory database named `ledger`; it vanishes when the last connection closes |
| `MODE=PostgreSQL` | accept PostgreSQL syntax and behaviour where H2 can |
| `DATABASE_TO_LOWER=TRUE` | unquoted names are stored lower-case, as PostgreSQL does (H2's default is upper-case) |
| `DEFAULT_NULL_ORDERING=HIGH` | NULL sorts as larger than any value, as in PostgreSQL |

`spring.jpa.open-in-view: false` switches off **Open EntityManager in View**, which keeps a persistence context open for the whole HTTP request so controllers can lazily load data; we want the service layer to own every query. Leave it unset and Boot warns: *"spring.jpa.open-in-view is enabled by default."*

What `@DataJpaTest` does when `AccountRepositoryTest` starts:

1. **Find a configuration.** It walks *up* from the test's package (`dev.ledger.account`) looking for `@SpringBootConfiguration` (part of `@SpringBootApplication`). `LedgerApplication` lives in `ledger-app`, which `ledger-core` cannot see. `CoreTestApplication` in `src/test/java/dev/ledger` gives the search something to find; as test code it is never packaged.
2. **Read `src/test/resources/application.yaml`.** The placeholder `${random.uuid}` yields a new UUID, so every test context gets its own database.
3. **Maybe replace the DataSource.** Boot 4's default, `replace = NON_TEST`, swaps yours for a fresh embedded H2 without `MODE=PostgreSQL`. `@AutoConfigureTestDatabase(replace = Replace.NONE)` keeps yours.
4. **Roll back.** Each test runs in a transaction that is rolled back. `TestEntityManager.flush()` forces the `INSERT`, `clear()` empties the persistence context, so the next `findById` reads the real row: that is how the test proves scale 4 survives.

```diagram
{
  "figure": "2.3",
  "caption": "By default the JPA slice swaps your DataSource for plain embedded H2; replace = NONE keeps the PostgreSQL-mode database you configured.",
  "look": "Look at the bottom-left box: it is still H2 and every test still passes on it, which is exactly why the swap goes unnoticed until a PostgreSQL-only behaviour differs.",
  "type": "compare",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "test / Spring" },
    { "role": "infra", "label": "database we configured" },
    { "role": "failure", "label": "not what we configured" }
  ],
  "left": { "title": "@DataJpaTest alone", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "AccountRepositoryTest", "x": 30, "y": 10, "w": 240, "h": 34, "role": "backend", "mono": true },
    { "id": "d", "label": "embedded DataSource", "sub": "replaces yours (NON_TEST)", "x": 30, "y": 90, "w": 240, "h": 42, "role": "backend" },
    { "id": "db", "label": "jdbc:h2:mem:<uuid>", "sub": "no MODE=PostgreSQL", "x": 30, "y": 178, "w": 240, "h": 42, "role": "failure", "mono": true } ],
    "edges": [ { "from": "t", "to": "d", "label": "injects" }, { "from": "d", "to": "db", "label": "connects" } ] } },
  "right": { "title": "+ @AutoConfigureTestDatabase(replace = NONE)", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "AccountRepositoryTest", "x": 30, "y": 10, "w": 240, "h": 34, "role": "backend", "mono": true },
    { "id": "d", "label": "your DataSource (Hikari)", "sub": "from application.yaml", "x": 30, "y": 90, "w": 240, "h": 42, "role": "backend" },
    { "id": "db", "label": "ledger-core-<uuid>", "sub": "MODE=PostgreSQL · lower-case names", "x": 30, "y": 178, "w": 240, "h": 42, "role": "infra", "mono": true, "accent": true } ],
    "edges": [ { "from": "t", "to": "d", "label": "injects" }, { "from": "d", "to": "db", "label": "connects" } ] } },
  "verdict": "Same tests, different database: only the right side tests what the app runs on."
}
```


Checked: with `replace = NONE` deleted, the test log says `Replacing 'dataSource' DataSource bean with embedded version` and connects to `jdbc:h2:mem:d93c3227-…;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=false`, with no `MODE=PostgreSQL` anywhere.

**`apps/ledger-api/ledger-core/src/test/java/dev/ledger/CoreTestApplication.java`**
```java
package dev.ledger;                       // ← a parent package of every test in ledger-core

import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication                    // ← what @DataJpaTest's upward search stops at
public class CoreTestApplication {}       // ← no main(): nothing ever runs it, slices only read it
```

**`apps/ledger-api/ledger-core/src/test/resources/application.yaml`**
```yaml
# Test configuration for ledger-core. ${random.uuid} gives every test context its own database.
spring:
  datasource:
    url: jdbc:h2:mem:ledger-core-${random.uuid};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH
  jpa:
    hibernate:
      ddl-auto: create-drop          # ← temporary, like the app (lesson 10 changes it)
```

The check file's header (course-owned, already in your repo):

```java
@DataJpaTest                                   // ← persistence slice; each test rolls back
@AutoConfigureTestDatabase(replace = Replace.NONE) // ← keep our PostgreSQL-mode URL
@Tag("lesson-09")
class AccountRepositoryTest { /* … */ }
```

:::docs https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
"By default, data JPA tests are transactional and roll back at the end of each test."
:::

:::gotcha
**Boot 3 → 4.** Boot 3's `spring-boot-starter-test` included `@DataJpaTest`. Boot 4 ships each slice in its own module: without `spring-boot-starter-data-jpa-test` the annotation does not exist. The packages moved too (`org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest`, `org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase`), so Boot 3 tutorials will not compile.
:::

## Your task

:::recipe
All paths are under `apps/ledger-api/`. The check file `ledger-core/src/test/java/dev/ledger/account/AccountRepositoryTest.java` is already in your repo; do not edit it.

1. **`ledger-core/pom.xml`**: add three dependencies inside `<dependencies>` (no versions; Boot's BOM manages them). Keep `<scope>` directly after `<artifactId>`:
   ```xml
   <dependency>
     <groupId>org.springframework.boot</groupId>
     <artifactId>spring-boot-starter-data-jpa</artifactId>
   </dependency>
   <dependency>
     <groupId>com.h2database</groupId>
     <artifactId>h2</artifactId>
     <scope>runtime</scope>
   </dependency>
   <dependency>
     <groupId>org.springframework.boot</groupId>
     <artifactId>spring-boot-starter-data-jpa-test</artifactId>
     <scope>test</scope>
   </dependency>
   ```
2. **`Account.java`**: add the annotations exactly as in the listing above (`@Entity`, `@Table(name = "accounts")`, `@Id` immediately followed by `@GeneratedValue(strategy = GenerationType.IDENTITY)`, the three `@Column`s) with imports from `jakarta.persistence` (`Column`, `Entity`, `GeneratedValue`, `GenerationType`, `Id`, `Table`). Keep the `protected Account()` constructor, the public constructor, the getters and `assignId`.
3. **`AccountRepository.java`**: replace the file with the listing above (`extends JpaRepository<Account, Long>` plus `findByOwnerNameIgnoreCase`).
4. **Delete** `ledger-core/src/main/java/dev/ledger/account/InMemoryAccountRepository.java`.
5. **Create** `ledger-core/src/test/java/dev/ledger/CoreTestApplication.java` and `ledger-core/src/test/resources/application.yaml` with the contents shown above.
6. **`ledger-app/src/main/resources/application.yaml`**: under the existing `spring:` key (next to `mvc:`), add:
   ```yaml
     datasource:
       # In-memory H2 pretending to be PostgreSQL. Setting a URL makes Boot's embedded-DB auto-config back off.
       url: jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH
     jpa:
       open-in-view: false       # no lazy loading from controllers; the service layer owns the transaction
       hibernate:
         ddl-auto: create-drop   # TEMPORARY: lesson 10 replaces this with Flyway
       show-sql: false
   ```
7. Run the slice test from `apps/ledger-api`:
   ```bash
   ./mvnw -q -pl ledger-core -am test -Dtest=AccountRepositoryTest -Dsurefire.failIfNoSpecifiedTests=false
   ```
   (`-am` also builds the modules `ledger-core` needs; the last flag stops Surefire failing in modules without that test.)
8. Press **Check my work**.
:::

Checked: step 7 printed Hibernate's `create table accounts (…)` and ended with `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0` for `AccountRepositoryTest`.
Checked: `./mvnw -pl ledger-core dependency:tree` lists `com.h2database:h2:jar:2.4.240:runtime`, `org.hibernate.orm:hibernate-core:jar:7.4.13.Final` and `org.springframework.data:spring-data-jpa:jar:4.1.2`.

What the checks verify:
- **AccountRepositoryTest (@DataJpaTest) passes**: ids are assigned, `100.00` round-trips with scale 4, the derived query ignores case.
- **Entity mapping, JpaRepository, H2 at runtime scope, PostgreSQL mode URL, test application class**: reads your sources, POM and `dependency:tree` for everything in steps 1–6.
- **The full application context still starts (lesson 02/03 tests)**: `DemoDataLoader` now seeds Alice and Bob into H2.

## Where this fits

Phase 1 built a bank that forgets: a Maven reactor (`ledger-core` domain, `ledger-app` HTTP), constructor-injected beans, REST controllers, configuration and ProblemDetail errors, all on a map. Phase 2 makes it remember, and makes moving money safe.

| Phase 1 lesson | What it gave you | Where phase 2 uses it |
|---|---|---|
| 03 Beans and DI | `AccountRepository` interface; prototype `ReferenceGenerator` | 09 swaps the implementation; 12 needs a fresh prototype per transfer |
| 05 Configuration | `application.yaml`, conditional beans | datasource and JPA keys; 10 retires the demo-data switch |
| 06 ProblemDetail | `ApiExceptionHandler` | 12 adds 422 and 400 problems |
| 07–08 Reactor, dependencies | `-pl`, `-am`, scopes, BOM | `h2` at `runtime`, test-slice starters |

```diagram
{
 "figure": "2.4",
 "caption": "Phase 2 happens almost entirely below the controllers: ledger-core gains entities, repositories and services, Flyway owns the schema, H2 stores it.",
 "look": "Look at the three dashed outlines (ledger-core, Flyway, H2): everything phase 2 builds sits under the single calls arrow from ledger-app into ledger-core, and the whole frontend column stays greyed out until phase 3.",
 "type": "boxes",
 "width": 640,
 "legend": [
  {
   "role": "frontend",
   "label": "Angular"
  },
  {
   "role": "backend",
   "label": "Spring Boot / Express"
  },
  {
   "role": "build",
   "label": "Build tooling"
  },
  {
   "role": "infra",
   "label": "Database"
  },
  {
   "state": "active",
   "label": "this phase"
  },
  {
   "state": "muted",
   "label": "later phases"
  },
  {
   "line": "dashed",
   "label": "generated code (phase 4)"
  }
 ],
 "groups": [
  {
   "label": "apps/ledger-web",
   "nodes": [
    "web",
    "proxy",
    "client",
    "e2e"
   ],
   "role": "frontend"
  },
  {
   "label": "apps/ledger-api · Maven",
   "nodes": [
    "app",
    "security",
    "contract",
    "core",
    "flyway",
    "h2",
    "pom"
   ],
   "role": "backend"
  }
 ],
 "nodes": [
  {
   "id": "web",
   "label": "Angular app",
   "sub": "components · signals · forms",
   "role": "frontend",
   "x": 12,
   "y": 48,
   "w": 160,
   "h": 50,
   "state": "muted"
  },
  {
   "id": "proxy",
   "label": "Dev proxy",
   "sub": "/api → :8080",
   "role": "frontend",
   "x": 12,
   "y": 130,
   "w": 160,
   "h": 46,
   "state": "muted"
  },
  {
   "id": "client",
   "label": "Generated client",
   "sub": "libs/api-client",
   "role": "frontend",
   "x": 12,
   "y": 236,
   "w": 160,
   "h": 46,
   "state": "muted"
  },
  {
   "id": "e2e",
   "label": "Playwright e2e",
   "sub": "apps/ledger-web-e2e",
   "role": "frontend",
   "x": 12,
   "y": 330,
   "w": 160,
   "h": 44,
   "state": "muted"
  },
  {
   "id": "notify",
   "label": "Notifications",
   "sub": "Express 5 · :3001",
   "role": "backend",
   "x": 240,
   "y": 48,
   "w": 160,
   "h": 50,
   "state": "muted"
  },
  {
   "id": "spec",
   "label": "OpenAPI contract",
   "sub": "libs/api-contract",
   "role": "build",
   "x": 240,
   "y": 236,
   "w": 160,
   "h": 46,
   "state": "muted"
  },
  {
   "id": "nx",
   "label": "Nx workspace",
   "sub": "graph · cache · affected",
   "role": "build",
   "x": 240,
   "y": 330,
   "w": 160,
   "h": 44,
   "state": "muted"
  },
  {
   "id": "jar",
   "label": "Release jar",
   "sub": "SPA + API",
   "role": "infra",
   "x": 240,
   "y": 420,
   "w": 160,
   "h": 40,
   "state": "muted"
  },
  {
   "id": "app",
   "label": "ledger-app",
   "sub": "controllers · config (phase 1)",
   "role": "backend",
   "x": 456,
   "y": 48,
   "w": 160,
   "h": 50,
   "state": "built"
  },
  {
   "id": "security",
   "label": "JWT security",
   "sub": "filter chain",
   "role": "backend",
   "x": 456,
   "y": 130,
   "w": 160,
   "h": 46,
   "state": "muted"
  },
  {
   "id": "contract",
   "label": "ledger-contract",
   "sub": "generated interfaces",
   "role": "backend",
   "x": 456,
   "y": 236,
   "w": 160,
   "h": 46,
   "state": "muted"
  },
  {
   "id": "core",
   "label": "ledger-core",
   "sub": "entities · services · repos",
   "role": "backend",
   "x": 456,
   "y": 330,
   "w": 160,
   "h": 44,
   "state": "active"
  },
  {
   "id": "flyway",
   "label": "Flyway",
   "role": "infra",
   "x": 456,
   "y": 410,
   "w": 76,
   "h": 36,
   "state": "active"
  },
  {
   "id": "h2",
   "label": "H2",
   "role": "infra",
   "x": 540,
   "y": 410,
   "w": 76,
   "h": 36,
   "state": "active"
  },
  {
   "id": "pom",
   "label": "Parent POM + mvnw",
   "role": "build",
   "x": 456,
   "y": 462,
   "w": 160,
   "h": 30,
   "state": "built"
  }
 ],
 "edges": [
  {
   "from": "web",
   "to": "proxy",
   "label": "fetch /api/**",
   "style": "muted",
   "mono": true
  },
  {
   "from": "proxy",
   "to": "app",
   "label": "HTTP :8080",
   "style": "muted",
   "via": [
    {
     "x": 92,
     "y": 205
    },
    {
     "x": 430,
     "y": 205
    },
    {
     "x": 430,
     "y": 73
    }
   ],
   "labelPos": 0.5
  },
  {
   "from": "spec",
   "to": "client",
   "style": "dashed"
  },
  {
   "from": "spec",
   "to": "contract",
   "style": "dashed"
  },
  {
   "from": "app",
   "to": "core",
   "label": "calls",
   "via": [
    {
     "x": 630,
     "y": 73
    },
    {
     "x": 630,
     "y": 352
    }
   ],
   "labelPos": 0.8,
   "labelOffset": {
    "x": -22,
    "y": 0
   }
  },
  {
   "from": "core",
   "to": "flyway",
   "style": "muted",
   "dir": "none"
  },
  {
   "from": "core",
   "to": "h2",
   "label": "JDBC"
  }
 ]
}
```


The phase, in order: **09** objects ↔ rows (this lesson) → **10** Flyway owns the schema → **11** a deposit as one `@Transactional` unit, money as a JSON string → **12** transfers and business-rule errors → **13** locking so concurrent transfers cannot lose money → **14** paged transaction history.

## Answers to the opening questions

1. **A proxy Spring Data generates at startup.** It parses the name once (`find…By` + `OwnerName` + `IgnoreCase`) and, per call, has Hibernate run `… where upper(owner_name)=upper(?)`. `AccountService` only sees the interface, so it did not change.
2. **Because the column is `NUMERIC(19,4)`.** The row holds four decimals, so Hibernate hands back `100.0000`. Compare money with `compareTo` (AssertJ: `isEqualByComparingTo`), never `equals`: `100.00` and `100.0000` are equal in value but not `equals`.
3. **Because Boot 4's default (`NON_TEST`) replaces the configured DataSource** with plain embedded H2, no `MODE=PostgreSQL`. Tests would pass on a database the app never uses. `replace = NONE` keeps our URL.
