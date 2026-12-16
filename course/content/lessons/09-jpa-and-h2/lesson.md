---
id: "09"
slug: "09-jpa-and-h2"
title: "Spring Data JPA and H2"
phase: 2
minutes: 75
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
figures: 6
---

:::questions
1. **Who wrote this method?** `AccountRepository` gains one line, `Optional<Account> findByOwnerNameIgnoreCase(String ownerName);`, and nobody implements it. Called with `"bOB"`, it runs `select … where upper(a1_0.owner_name)=upper(?)` and finds Bob. Who wrote that SQL, and when?
2. **Same Carol, two balances.** `POST /api/accounts` for Carol with `25.00` answers `"balance":25.00`; the very next `GET /api/accounts` lists her with `"balance":25.0000`. Nothing touched her in between. Where did the two zeros come from?
3. **A database that still forgets.** Restart the app after creating Carol and she is gone, while Alice and Bob are back with ids 1 and 2. If not memory, what did this lesson's database buy?

*Write a guess down. The first answer is generated at startup; the second is a column type and a cache; the third is what "in memory" means.*
:::

Phase 1 (lessons 01 to 08, plus the Maven lab in lesson 43) built Ledger's backend: a Maven reactor with `ledger-core` (the `Account` domain and `AccountService`) and `ledger-app` (the REST controllers of lesson 04, the configuration of lesson 05, the ProblemDetail errors of lesson 06), all storing accounts in a `ConcurrentHashMap`. Phase 2 puts a SQL database under that code and then makes moving money safe: this lesson maps `Account` to a table, lesson 10 hands the schema to Flyway, lesson 11 adds deposits inside transactions, lesson 12 transfers, lesson 13 locking, lesson 14 paged history. Figure 9.1 shows where that work happens. After this lesson Alice's and Bob's accounts live in rows of an `accounts` table, found by SQL that Spring wrote, and `AccountService` has not changed by a single line.

```diagram
{
  "figure": "9.1",
  "caption": "Phase 2 happens almost entirely inside ledger-core and below it, under the one arrow from ledger-app's controllers.",
  "look": "Look at the crimson ledger-core box and the two dashed boxes beneath it: this lesson adds entities and repositories, lessons 10 to 14 add Flyway and everything stored in H2, and the frontend column stays grey until phase 3.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "build", "label": "build tooling" },
    { "role": "infra", "label": "database" },
    { "state": "built", "label": "built in phase 1" },
    { "state": "current", "label": "this lesson" },
    { "state": "active", "label": "later in phase 2" },
    { "state": "muted", "label": "later phases" }
  ],
  "groups": [
    { "label": "apps/ledger-web", "nodes": ["web", "proxy"], "role": "frontend" },
    { "label": "apps/ledger-api · Maven", "nodes": ["app", "security", "contract", "core", "flyway", "h2", "pom"], "role": "backend" }
  ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "phase 3", "role": "frontend", "x": 10, "y": 40, "w": 140, "h": 44, "state": "muted" },
    { "id": "proxy", "label": "Dev proxy", "sub": "/api → :8080", "role": "frontend", "x": 10, "y": 120, "w": 140, "h": 40, "state": "muted" },
    { "id": "notify", "label": "Notifications", "sub": "phase 7 · :3001", "role": "backend", "x": 185, "y": 40, "w": 140, "h": 44, "state": "muted" },
    { "id": "spec", "label": "OpenAPI contract", "sub": "phase 4", "role": "build", "x": 185, "y": 200, "w": 140, "h": 40, "state": "muted" },
    { "id": "nx", "label": "Nx workspace", "sub": "phase 6", "role": "build", "x": 185, "y": 284, "w": 140, "h": 40, "state": "muted" },
    { "id": "app", "label": "ledger-app", "sub": "controllers · config", "role": "backend", "x": 350, "y": 40, "w": 130, "h": 44, "state": "built" },
    { "id": "security", "label": "JWT security", "role": "backend", "x": 350, "y": 120, "w": 130, "h": 34, "state": "muted" },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "x": 350, "y": 200, "w": 130, "h": 34, "state": "muted" },
    { "id": "core", "label": "ledger-core", "sub": "entities · repositories", "role": "backend", "x": 350, "y": 280, "w": 130, "h": 44, "state": "current" },
    { "id": "flyway", "label": "Flyway", "role": "infra", "x": 350, "y": 360, "w": 61, "h": 32, "state": "active" },
    { "id": "h2", "label": "H2", "role": "infra", "x": 419, "y": 360, "w": 61, "h": 32, "state": "active" },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "x": 350, "y": 410, "w": 130, "h": 30, "state": "built" }
  ],
  "edges": [
    { "from": "web", "to": "proxy", "label": "fetch /api", "style": "muted", "mono": true },
    { "from": "proxy", "to": "app", "label": "HTTP :8080", "style": "muted", "via": [ { "x": 337, "y": 140 }, { "x": 337, "y": 62 } ] },
    { "from": "spec", "to": "contract", "style": "dashed" },
    { "from": "app", "to": "core", "label": "calls", "via": [ { "x": 496, "y": 62 }, { "x": 496, "y": 302 } ] },
    { "from": "core", "to": "flyway", "style": "muted", "dir": "none" },
    { "from": "core", "to": "h2", "label": "JDBC" }
  ]
}
```

## The seam from lesson 03 is where the database goes in

In lesson 03 you gave `AccountService` an interface instead of a map. It asks `AccountRepository` for three things and knows nothing about how they are stored:

```java
public interface AccountRepository {            // lesson 08's version
  List<Account> findAll();
  Optional<Account> findById(Long id);
  Account save(Account account);
}
```

`InMemoryAccountRepository` implemented it with a `ConcurrentHashMap` and an `AtomicLong` for ids. That class is the only thing this lesson removes. Everything the service calls keeps its name; what answers the call changes (Figure 9.2).

```diagram
{
  "figure": "9.2",
  "caption": "The database replaces the class behind the interface, so `AccountService` and every caller above it stay exactly as lesson 08 left them.",
  "look": "Look at the AccountService box: identical in both panels. The only changed arrow is the one into the interface, which now comes from a proxy Spring Data generates instead of a class you wrote.",
  "type": "panels",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "ledger-core code" },
    { "role": "infra", "label": "storage" },
    { "box": "dashed", "label": "generated, not written" },
    { "line": "accent", "label": "the new implementation" }
  ],
  "panels": [
    { "title": "(a) lesson 08", "spec": { "type": "boxes",
      "nodes": [
        { "id": "svc", "label": "AccountService", "x": 0, "y": 0, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "repo", "label": "AccountRepository", "sub": "interface, 3 methods", "x": 0, "y": 80, "w": 210, "h": 42, "role": "backend", "mono": true },
        { "id": "impl", "label": "InMemoryAccountRepository", "x": 0, "y": 168, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "map", "label": "ConcurrentHashMap", "sub": "gone on restart", "x": 0, "y": 248, "w": 210, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "svc", "to": "repo", "label": "calls" },
        { "from": "impl", "to": "repo", "label": "implements" },
        { "from": "impl", "to": "map", "label": "put / get" }
      ] } },
    { "title": "(b) lesson 09", "spec": { "type": "boxes",
      "nodes": [
        { "id": "svc", "label": "AccountService", "x": 0, "y": 0, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "repo", "label": "AccountRepository", "sub": "extends JpaRepository", "x": 0, "y": 80, "w": 210, "h": 42, "role": "backend", "mono": true },
        { "id": "impl", "label": "proxy + Hibernate", "x": 0, "y": 168, "w": 210, "h": 34, "role": "backend", "dashed": true },
        { "id": "map", "label": "accounts table (H2)", "sub": "SQL over JDBC", "x": 0, "y": 248, "w": 210, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "svc", "to": "repo", "label": "calls" },
        { "from": "impl", "to": "repo", "label": "implements", "style": "accent" },
        { "from": "impl", "to": "map", "label": "insert / select" }
      ] } }
  ]
}
```

Your repository starts this lesson red, and the first `[ERROR]` line says why (stage 4 of lesson 43's Figure 43.1): `AccountRepositoryTest.java:[10,60] package org.springframework.boot.data.jpa.test.autoconfigure does not exist`. The course-owned test already uses `@DataJpaTest`, and in Spring Boot 4 that annotation ships in its own module, `spring-boot-starter-data-jpa-test`, which nothing in your POM brings in yet. Boot 3 tutorials put it in `spring-boot-starter-test` under another package; they will not compile here.

:::keyidea Declare what, generate how
You declare which fields are stored and which queries exist; Spring Data and Hibernate generate the classes and the SQL at startup. `AccountService` keeps calling `save`, `findById` and `findAll`, now answered by SQL.
:::

## An entity is a class whose fields are columns

**JPA** (Jakarta Persistence) is a standard: a set of annotations in `jakarta.persistence` and interfaces, with no code behind them. **Hibernate** 7.4 is the implementation Spring Boot ships; JPA is the plug shape and Hibernate the appliance. Together they are an **ORM** (object-relational mapper), the Java counterpart of SQLAlchemy's ORM: you hand over an object, a row comes out, and the reverse. An **entity** is a class marked `@Entity`, one instance per row. These are the only lines `Account` gains (excerpt; the constructors, getters and `assignId` are unchanged):

```java
@Entity                                                         // instances are rows
@Table(name = "accounts")                                       // plural table, singular class
public class Account {
  @Id                                                           // primary key ...
  @GeneratedValue(strategy = GenerationType.IDENTITY)           // ... assigned by the database on INSERT
  private Long id;

  @Column(name = "owner_name", nullable = false, length = 120)  // NOT NULL VARCHAR(120)
  private String ownerName;

  /** Exact decimal: 19 digits, 4 after the point. Never a double. */
  @Column(nullable = false, precision = 19, scale = 4)          // NUMERIC(19,4)
  private BigDecimal balance;

  @Column(name = "opened_at", nullable = false)                 // Instant -> TIMESTAMP WITH TIME ZONE
  private Instant openedAt;

  protected Account() {
    // JPA needs a no-arg constructor
  }
```

`@Id` sits on a field, so Hibernate reads and writes fields directly (no setters needed) and builds objects from rows through the no-arg constructor; `protected` is enough. `IDENTITY` means the database picks the id, so Hibernate must send the `INSERT` the moment you `save` in order to learn it. With `ddl-auto: create-drop` Hibernate also derives the table from these annotations at startup. The slice test printed:

```text
Hibernate: create table accounts (balance numeric(19,4) not null, id bigint generated by default as identity, opened_at timestamp(6) with time zone not null, owner_name varchar(120) not null, primary key (id))
```

```diagram
{
  "figure": "9.3",
  "caption": "Each annotated field of `Account` lands in exactly one column of `accounts`, and the annotations are the whole contract between them.",
  "look": "Look at the balance arrow: it is the only mapping that carries a number format. Whatever scale you save, the column hands back four decimals.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Java entity" },
    { "role": "infra", "label": "H2 table" },
    { "line": "accent", "label": "the money column" }
  ],
  "groups": [
    { "label": "class Account (@Entity)", "nodes": ["fid", "fown", "fbal", "fopen"], "role": "backend" },
    { "label": "table accounts", "nodes": ["cid", "cown", "cbal", "copen"], "role": "infra" }
  ],
  "nodes": [
    { "id": "fid", "label": "id", "sub": "Long", "x": 10, "y": 40, "w": 140, "h": 40, "role": "backend", "mono": true },
    { "id": "fown", "label": "ownerName", "sub": "String", "x": 10, "y": 98, "w": 140, "h": 40, "role": "backend", "mono": true },
    { "id": "fbal", "label": "balance", "sub": "BigDecimal", "x": 10, "y": 156, "w": 140, "h": 40, "role": "backend", "mono": true },
    { "id": "fopen", "label": "openedAt", "sub": "Instant", "x": 10, "y": 214, "w": 140, "h": 40, "role": "backend", "mono": true },
    { "id": "cid", "label": "id", "sub": "BIGINT · identity, primary key", "x": 310, "y": 40, "w": 190, "h": 40, "role": "infra", "mono": true },
    { "id": "cown", "label": "owner_name", "sub": "VARCHAR(120)", "x": 310, "y": 98, "w": 190, "h": 40, "role": "infra", "mono": true },
    { "id": "cbal", "label": "balance", "sub": "NUMERIC(19,4)", "x": 310, "y": 156, "w": 190, "h": 40, "role": "infra", "mono": true },
    { "id": "copen", "label": "opened_at", "sub": "TIMESTAMP(6) WITH TIME ZONE", "x": 310, "y": 214, "w": 190, "h": 40, "role": "infra", "mono": true }
  ],
  "edges": [
    { "from": "fid", "to": "cid", "label": "@Id IDENTITY", "mono": true, "dir": "both" },
    { "from": "fown", "to": "cown", "label": "name, length", "mono": true, "dir": "both" },
    { "from": "fbal", "to": "cbal", "label": "precision, scale", "mono": true, "dir": "both", "style": "accent" },
    { "from": "fopen", "to": "copen", "label": "name", "mono": true, "dir": "both" }
  ]
}
```

:::trap ddl-auto is not a schema tool
`ddl-auto: create-drop` drops and recreates every table on each start, from the annotations. It cannot rename a column or keep a row, which is acceptable for one lesson and fatal for a bank. Lesson 10 hands the schema to Flyway migrations and switches Hibernate to `validate`.
:::

:::yourturn How much money fits?
(a) What is the largest balance `NUMERIC(19,4)` can hold? (b) Why is the field a `BigDecimal` and not a `double`?

---

(a) Nineteen digits in total, four after the point, so fifteen before it: 999,999,999,999,999.9999, just under a quadrillion dollars. (b) A `double` is binary floating point and cannot represent most decimal fractions exactly: `0.1 + 0.2` is `0.30000000000000004` in Java as in Python. `BigDecimal` stores the decimal digits and a scale, so `100.00` stays exactly `100.00`, and the column type matches it digit for digit.
:::

## Repositories you never implement

Now the first question. `AccountRepository` becomes:

```java
public interface AccountRepository extends JpaRepository<Account, Long> { // save/findById/findAll come from here

  Optional<Account> findByOwnerNameIgnoreCase(String ownerName); // the name IS the query
}
```

`JpaRepository<T, ID>` (`T` the entity, `ID` its id type) declares `save`, `findById`, `findAll`, `count`, `delete`, paging and more, so the three methods `AccountService` calls are still there. Nobody implements any of them. At startup Spring Boot searches the package of the `@SpringBootApplication` class (`dev.ledger`) and below for interfaces that extend Spring Data's `Repository`, and for each one registers a **proxy**: an object generated at runtime that implements the interface. Every extra method is a **derived query**: its name is parsed once, at startup, against a small grammar, and turned into a query. Per call, the proxy hands that query to Hibernate's `EntityManager`, which writes SQL and sends it through **JDBC** (Java's standard database API, like Python's DB-API) on a connection borrowed from the **HikariCP** pool (Figure 9.4).

:::docs https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html
"Repository instances are automatically implemented."
:::

:::worked Reading a method name as a query
What does Spring Data make of `findByOwnerNameIgnoreCase("bOB")`?

**Solution.** Split the name at the grammar's keywords and map each piece.

| piece | meaning | becomes |
|---|---|---|
| `find…By` | a query that returns entities | `select a1_0.id,a1_0.balance,… from accounts a1_0` |
| `OwnerName` | the property `ownerName` | the column `owner_name` (from `@Column`) |
| `IgnoreCase` | compare without case | `where upper(a1_0.owner_name)=upper(?)` |
| return `Optional<Account>` | at most one row | empty when nothing matches |

The slice test logged exactly `select a1_0.id,a1_0.balance,a1_0.opened_at,a1_0.owner_name from accounts a1_0 where upper(a1_0.owner_name)=upper(?)` and found Bob. The docs' keyword table gives the same shape: `IgnoreCase` becomes `UPPER(x.firstname) = UPPER(?1)`.
:::

```diagram
{
  "figure": "9.4",
  "caption": "One repository call crosses four layers you did not write before any SQL reaches H2.",
  "look": "Look at the crimson layer: the only code you wrote there is an interface. The proxy, the query and the SQL are generated.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Spring / Hibernate (JVM)" },
    { "role": "infra", "label": "database access" },
    { "box": "accent", "label": "generated at startup" }
  ],
  "layers": [
    { "id": "svc", "label": "AccountService", "sub": "your code, unchanged", "role": "backend", "mono": true },
    { "id": "proxy", "label": "AccountRepository proxy", "sub": "Spring Data", "role": "backend", "mono": true, "accent": true },
    { "id": "hib", "label": "Hibernate EntityManager", "sub": "writes the SQL", "role": "backend" },
    { "id": "jdbc", "label": "JDBC + HikariCP", "sub": "pooled connections", "role": "infra" },
    { "id": "h2", "label": "H2 in PostgreSQL mode", "sub": "jdbc:h2:mem:ledger", "role": "infra" }
  ],
  "arrows": [
    { "from": "svc", "to": "proxy", "label": "findByOwnerNameIgnoreCase(\"bOB\")", "mono": true },
    { "from": "proxy", "to": "hib", "label": "query from the name" },
    { "from": "hib", "to": "jdbc", "label": "upper(owner_name)=upper(?)", "mono": true },
    { "from": "jdbc", "to": "h2", "label": "SQL" }
  ],
  "side": [
    { "layer": "proxy", "text": "You wrote one interface line." },
    { "layer": "h2", "text": "Lives in RAM; gone when the JVM exits." }
  ]
}
```

Because the name is parsed at startup, a typo fails the boot, not the first request.

:::yourturn A query you only name
(a) Write the method that returns every account whose balance is greater than a given amount. (b) You mistype the existing one as `findByOwnerNmeIgnoreCase`. When, and how, do you find out? Do not keep either change.

---

(a) `List<Account> findByBalanceGreaterThan(BigDecimal amount);` The keyword table in the query-methods reference maps `GreaterThan` to `where x.age > ?1`; here it becomes `where balance > ?`. A `List` return type allows any number of rows. (b) At startup: the application context fails with `No property 'ownerNme' found for type 'Account'`, so `./mvnw test` fails before a single test method runs. That is the price and the point of a query written as a name: the compiler cannot check it, but Spring Data checks it before the app takes traffic. Remove both lines before you continue.
:::

:::trap An Optional is not a "first match"
`Optional<Account> findBy…` promises at most one row. If two accounts are both called "Bob", Spring Data throws `IncorrectResultSizeDataAccessException` instead of picking one, which is why lesson 10 moves this test to an unseeded name. Delete `InMemoryAccountRepository` too: once the interface extends `JpaRepository` that class would need dozens of methods to compile, and two `AccountRepository` beans would make injection ambiguous anyway.
:::

## Hibernate remembers what it saved

Now the second question. With the app running, we created Carol and listed the accounts (real output, abridged):

```text
$ curl -X POST localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{"ownerName":"Carol","openingBalance":"25.00"}'
{"id":3,"ownerName":"Carol","balance":25.00,"openedAt":"2026-12-12T17:50:31.996160Z"}
$ curl localhost:8080/api/accounts
[{"id":1,"ownerName":"Alice","balance":100.0000,…},{"id":2,"ownerName":"Bob","balance":50.0000,…},{"id":3,"ownerName":"Carol","balance":25.0000,…}]
```

Hibernate keeps a **persistence context**: within one unit of work it remembers every entity it saved or loaded, keyed by id, and hands back the same Java object instead of asking the database again. It writes pending changes as SQL when it **flushes**. (SQLAlchemy's `Session` is the same idea.)

:::worked Carol's two balances
Trace both requests. Where is each `balance` read from?

**Solution.**

| request | what Hibernate does | `balance` comes from | JSON |
|---|---|---|---|
| `POST` | `save(carol)`: `insert into accounts … values (?,?,?,default)`, id 3 assigned | the object the controller built, `new BigDecimal("25.00")` | `25.00` |
| `GET` | new persistence context, `select … from accounts` | the row: `NUMERIC(19,4)` | `25.0000` |

The POST answered from the object it inserted, whose scale is still 2. The GET started a fresh persistence context (with `open-in-view: false` nothing survives between requests), read the row, and got the column's four decimals. Both values are the same amount; only the scale differs, and from lesson 11 money travels as a JSON string such as `"25.00"` precisely so that clients never see this.
:::

The test that guards the scale must therefore make sure it reads the row, not the object it just saved:

```java
Account saved = repository.save(new Account("Alice", new BigDecimal("100.00"), OPENED));
entityManager.flush();
entityManager.clear(); // forget the cached instance so the next read really hits the database

Account found = repository.findById(saved.getId()).orElseThrow();
```

`TestEntityManager.flush()` forces the pending `INSERT` out, and `clear()` empties the persistence context, so `findById` has to run a `select`.

:::worked The test without clear()
Delete the `clear()` line and run the slice test. What changes in the SQL log, and what fails?

**Solution.**

| run | SQL for this test | `found.getBalance().scale()` | result |
|---|---|---|---|
| with `clear()` | `insert …`, then `select … from accounts a1_0 where a1_0.id=?` | 4 | pass |
| without | `insert …` only | 2 | `[NUMERIC(19,4) comes back with scale 4] expected: 4 but was: 2` |

Without `clear()`, `findById` found Alice in the persistence context and returned the very object that was saved, so the database was never asked (Figure 9.5). We ran it: one `select` fewer, one failure.
:::

```diagram
{
  "figure": "9.5",
  "caption": "`findById` answers from the persistence context when it can, so a test proves what the database stores only after `clear()`.",
  "look": "Look at panel (a): there is no arrow to the table at all. The read never left the JVM, which is why the scale was still 2.",
  "type": "panels",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "test / Hibernate" },
    { "role": "infra", "label": "H2 table" },
    { "line": "accent", "label": "the read that reaches the row" }
  ],
  "panels": [
    { "title": "(a) save, then findById", "spec": { "type": "boxes",
      "nodes": [
        { "id": "t", "label": "findById(id)", "x": 0, "y": 0, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "pc", "label": "persistence context", "sub": "Alice, balance 100.00", "x": 0, "y": 84, "w": 210, "h": 42, "role": "backend" },
        { "id": "db", "label": "accounts row", "sub": "100.0000", "x": 0, "y": 176, "w": 210, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "t", "to": "pc", "label": "cache hit" }
      ] } },
    { "title": "(b) flush, clear, findById", "spec": { "type": "boxes",
      "nodes": [
        { "id": "t", "label": "findById(id)", "x": 0, "y": 0, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "pc", "label": "persistence context", "sub": "empty after clear()", "x": 0, "y": 84, "w": 210, "h": 42, "role": "backend", "dashed": true },
        { "id": "db", "label": "accounts row", "sub": "100.0000", "x": 0, "y": 176, "w": 210, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "t", "to": "pc", "label": "miss" },
        { "from": "pc", "to": "db", "label": "select … where id=?", "style": "accent", "mono": true }
      ] } }
  ]
}
```

:::keyidea The persistence context is a cache keyed by id
Within one unit of work Hibernate returns the object it already holds for an id instead of reading the row again. A test that means to check the database must `flush()` and `clear()` first; code that means to compare money must use `compareTo`, never `equals`.
:::

:::yourturn equals or compareTo?
Predict both results: `new BigDecimal("25.00").equals(new BigDecimal("25.0000"))` and `new BigDecimal("25.00").compareTo(new BigDecimal("25.0000"))`. Which one does the test's `isEqualByComparingTo("100.00")` use?

---

`equals` is `false`: `BigDecimal.equals` compares the value and the scale, and 2 is not 4. `compareTo` returns `0`: it compares only the numeric value. AssertJ's `isEqualByComparingTo` uses `compareTo`, which is why the test passes on `100.0000`; a plain `isEqualTo(new BigDecimal("100.00"))` would fail on the row it reads back.
:::

## The test must run on the database the app runs on

The app connects to the URL in `ledger-app/src/main/resources/application.yaml`. Once `spring.datasource.url` is set, Boot connects there instead of inventing an embedded database:

| URL part | meaning |
|---|---|
| `jdbc:h2:mem:ledger` | an in-memory database named `ledger`; it vanishes when the last connection closes |
| `MODE=PostgreSQL` | accept PostgreSQL syntax and behaviour where H2 can |
| `DATABASE_TO_LOWER=TRUE` | store unquoted names in lower case, as PostgreSQL does (H2's default is upper case) |
| `DEFAULT_NULL_ORDERING=HIGH` | sort NULL as larger than any value, as PostgreSQL does |

`spring.jpa.open-in-view: false` switches off **Open EntityManager in View**, which would keep a persistence context open for a whole HTTP request so controllers could load data lazily; leave it unset and Boot warns `spring.jpa.open-in-view is enabled by default`. Ledger wants every query to happen in the service layer.

The check file, `AccountRepositoryTest`, is a **slice test**: `@DataJpaTest` starts only the persistence beans (entities, repositories, Hibernate, a `DataSource`), runs each test in a transaction and rolls it back. Starting it takes four steps. It searches upward from the test's package for a `@SpringBootConfiguration`; `LedgerApplication` lives in `ledger-app`, which `ledger-core` cannot see, so a test-only `CoreTestApplication` in `src/test/java/dev/ledger` gives the search something to find. It reads `src/test/resources/application.yaml`, whose `${random.uuid}` gives every test context its own database. It may replace your `DataSource`. And it rolls back after each test.

:::docs https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
"By default, data JPA tests are transactional and roll back at the end of each test."
:::

The third step is the one that bites. Boot 4's default, `replace = NON_TEST`, swaps your configured `DataSource` for a fresh embedded H2 without `MODE=PostgreSQL`, so the test would pass on a database the app never uses (Figure 9.6). `@AutoConfigureTestDatabase(replace = Replace.NONE)` keeps yours. Checked: with that annotation deleted, the log says `Replacing 'dataSource' DataSource bean with embedded version` and connects to `jdbc:h2:mem:d93c3227-…;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=false`; with it, `HikariPool-1 - Added connection conn0: url=jdbc:h2:mem:ledger-core-e1b3329b-…`.

```diagram
{
  "figure": "9.6",
  "caption": "By default the JPA slice swaps your `DataSource` for plain embedded H2; `replace = NONE` keeps the PostgreSQL-mode database you configured.",
  "look": "Look at the bottom-left box: it is still H2 and every test still passes on it, which is why the swap goes unnoticed until a PostgreSQL-only behaviour differs.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "test / Spring" },
    { "role": "infra", "label": "database we configured" },
    { "role": "failure", "label": "not what we configured" },
    { "box": "accent", "label": "what the app runs on" }
  ],
  "left": { "title": "`@DataJpaTest` alone", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "AccountRepositoryTest", "x": 10, "y": 10, "w": 220, "h": 34, "role": "backend", "mono": true },
    { "id": "d", "label": "embedded DataSource", "sub": "replaces yours (NON_TEST)", "x": 10, "y": 90, "w": 220, "h": 42, "role": "backend" },
    { "id": "db", "label": "jdbc:h2:mem:<uuid>", "sub": "no MODE=PostgreSQL", "x": 10, "y": 178, "w": 220, "h": 42, "role": "failure", "mono": true } ],
    "edges": [ { "from": "t", "to": "d", "label": "injects" }, { "from": "d", "to": "db", "label": "connects" } ] } },
  "right": { "title": "+ `replace = NONE`", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "AccountRepositoryTest", "x": 10, "y": 10, "w": 220, "h": 34, "role": "backend", "mono": true },
    { "id": "d", "label": "your DataSource (Hikari)", "sub": "from application.yaml", "x": 10, "y": 90, "w": 220, "h": 42, "role": "backend" },
    { "id": "db", "label": "ledger-core-<uuid>", "sub": "MODE=PostgreSQL", "x": 10, "y": 178, "w": 220, "h": 42, "role": "infra", "mono": true, "accent": true } ],
    "edges": [ { "from": "t", "to": "d", "label": "injects" }, { "from": "d", "to": "db", "label": "connects" } ] } },
  "verdict": "Same tests, different database: only the right side tests what the app runs on."
}
```

:::tryit Does the bank remember Carol?
After the task, run the app with `./mvnw -pl ledger-app -am spring-boot:run` from `apps/ledger-api`, create Carol with the `curl -X POST` above, stop the app with Ctrl+C, start it again and list the accounts.

**Predict first.** Is Carol there? Which ids do Alice and Bob have?

**Where to look.** The `GET /api/accounts` output, and the startup log line `Database JDBC URL [jdbc:h2:mem:ledger]`. When we ran it, Carol was gone and Alice and Bob were back as ids 1 and 2, seeded again by the `DemoDataLoader` from lesson 03: `mem` means the database lives in the JVM's memory.
:::

## Your task

:::recipe
All paths are under `apps/ledger-api/`. The check file `ledger-core/src/test/java/dev/ledger/account/AccountRepositoryTest.java` is already in your repo; do not edit it.

1. **`ledger-core/pom.xml`**: add three dependencies (no versions; Boot's BOM manages them), keeping `<scope>` directly after `<artifactId>`:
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
   `h2` is `runtime` because your code never imports an H2 class (lesson 08's scopes).
2. **`Account.java`**: add the annotations from the listing above, with imports from `jakarta.persistence` (`Column`, `Entity`, `GeneratedValue`, `GenerationType`, `Id`, `Table`). Keep both constructors, the getters and `assignId`.
3. **`AccountRepository.java`**: `extends JpaRepository<Account, Long>` plus `findByOwnerNameIgnoreCase`, as listed above.
4. **Delete** `ledger-core/src/main/java/dev/ledger/account/InMemoryAccountRepository.java`.
5. **Create** `ledger-core/src/test/java/dev/ledger/CoreTestApplication.java`:
   ```java
   package dev.ledger;

   import org.springframework.boot.autoconfigure.SpringBootApplication;

   @SpringBootApplication
   public class CoreTestApplication {}
   ```
   and `ledger-core/src/test/resources/application.yaml`:
   ```yaml
   spring:
     datasource:
       url: jdbc:h2:mem:ledger-core-${random.uuid};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH
     jpa:
       hibernate:
         ddl-auto: create-drop
   ```
6. **`ledger-app/src/main/resources/application.yaml`**: under the existing `spring:` key (next to `mvc:`), add:
   ```yaml
     datasource:
       url: jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH
     jpa:
       open-in-view: false       # the service layer owns every query
       hibernate:
         ddl-auto: create-drop   # TEMPORARY: lesson 10 replaces this with Flyway
       show-sql: false
   ```
7. **Run the slice test** from `apps/ledger-api`: `./mvnw -pl ledger-core -am test -Dtest=AccountRepositoryTest -Dsurefire.failIfNoSpecifiedTests=false`.
8. **Check**: the course UI's **Check** button, or `npm run check -- 09 --repo practice`.
:::

Checked: step 7 printed Hibernate's `create table accounts (…)` and `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0` and `BUILD SUCCESS`; `./mvnw -pl ledger-core dependency:tree` lists `com.h2database:h2:jar:2.4.240:runtime`, `org.hibernate.orm:hibernate-core:jar:7.4.13.Final` and `org.springframework.data:spring-data-jpa:jar:4.1.2`. **Check** runs `AccountRepositoryTest` (ids assigned, `100.00` back with scale 4, the case-insensitive query), a shape check of steps 1 to 6, and the lesson 02 and 03 tests, which prove the whole application still starts and `DemoDataLoader` now seeds Alice and Bob into H2.

:::answers
1. A proxy Spring Data generated at startup. It parsed the name once (`find…By` + `OwnerName` + `IgnoreCase`) and, per call, has Hibernate run `where upper(owner_name)=upper(?)`. `AccountService` sees only the interface, so it did not change.
2. From the column. The POST answered from the object it had just inserted, scale 2; the GET read the row back from `NUMERIC(19,4)`, scale 4. The amount is the same; compare money with `compareTo`.
3. A real SQL database: typed columns, constraints, generated ids, and the same JPA code path the app will keep. Only the storage is RAM: `jdbc:h2:mem:` disappears with the JVM. Lesson 41's `prod` profile points the same code at a file.

*The interface from lesson 03 let the storage change under the service; the storage now has opinions of its own, about ids and about scale.*
:::

## Takeaways

1. An entity's annotations are the whole mapping: `@Entity`, `@Table`, `@Id` with `@GeneratedValue`, and `@Column` with name, length, nullability, precision and scale.
2. A repository interface that extends `JpaRepository` is implemented at startup by a proxy; extra methods are queries written as names, checked before the app takes traffic.
3. Hibernate answers from its persistence context when it can, and `@DataJpaTest` replaces your database unless told not to: a persistence test must `flush()`, `clear()` and run on `replace = NONE`.

## Suggested reading

- [Spring Boot: SQL databases](https://docs.spring.io/spring-boot/reference/data/sql.html): `DataSource` configuration, embedded databases, entity scanning, Spring Data repositories and the open-in-view warning.
- [Spring Data JPA: getting started](https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html): repositories implemented automatically, in a page.
- [Spring Data JPA: query methods](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html): the keyword table behind derived queries; keep it open while naming methods.
- [Spring Boot: testing applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): slice tests, the upward configuration search, `@DataJpaTest` and its rollback.
- [`AutoConfigureTestDatabase.Replace`](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/jdbc/test/autoconfigure/AutoConfigureTestDatabase.Replace.html): what `NON_TEST`, `ANY` and `NONE` replace.
- [H2 features](https://www.h2database.com/html/features.html): in-memory URLs and the PostgreSQL compatibility mode.
