---
id: "11"
slug: "11-jpa-and-h2"
title: "Spring Data JPA and H2"
phase: 2
minutes: 90
format: 3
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
prereqs: ["04", "08", "09"]
figures: 8
deferred:
  - { what: "who owns the table's shape: versioned migration files instead of `ddl-auto`", where: "lesson 12" }
  - { what: "what a transaction is, and what \"each test is rolled back\" really means", where: "lesson 13" }
  - { what: "why money is a `BigDecimal` and a `NUMERIC(19,4)` column, never a `double`, and why it travels as a JSON string", where: "lesson 14" }
  - { what: "how a proxy wraps each call (the repository and, later, transactions)", where: "lesson 13" }
  - { what: "the version column and locking on the `accounts` row", where: "lesson 16" }
  - { what: "queries a method name cannot express (`@Query`) and reading a long history page by page", where: "lesson 17" }
  - { what: "a database that survives a restart: the same code pointed at a file", where: "lesson 45" }
---

After phase 1, Ledger's server lists accounts and opens new ones over HTTP, checks what it is sent, and is built from two Maven modules. But it has no ledger book. The accounts live in a Java map inside one object, and the bank's memory is exactly as long as the program's: stop the server and Carol, whom you opened a minute ago, never existed. This lesson puts a real database under the bank. After it, Alice's and Bob's accounts are rows in a table, the database hands out their ids, the SQL that finds them is written by Spring rather than by you, and `AccountService`, the officer from lesson 04, has not changed by a single line.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "repository",
  "builtThrough": "11",
  "figure": "11.1",
  "caption": "Phase 2 starts at the bottom of the click path: after this lesson the repository and the database below it are real.",
  "look": "Look at the two boxes at the bottom. Everything above the repository was built in phase 1 or comes later; this lesson and the next five all happen in these two boxes and in the service just above them."
}
```

Figure 11.1 is lesson 00's second standing picture, the path of one click, with the archivist in crimson. Lesson 00 named the bottom two boxes, the archivist and the ledger book, and parked them for this lesson. Here they are.

## What the archivist has been doing so far

In lesson 04 you gave the officer, `AccountService`, a colleague to fetch and store accounts: an `AccountRepository`. The officer only knows the colleague's job description, an interface with three requests on it:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java (lesson 09)
public interface AccountRepository {

  List<Account> findAll();

  Optional<Account> findById(Long id);

  Account save(Account account);
}
```

The colleague who actually did the job was `InMemoryAccountRepository`: a class holding a Java map from each id to its account, plus a counter that handed out the next id. In the branch picture, the archivist kept the ledger book in their head. That worked for every lesson so far, and it has four problems a bank cannot live with.

- **It forgets.** The map lives in the server's memory. Stop the server and every account opened since it started is gone; start it again and the ids begin at 1.
- **It has no rules of its own.** Nothing stops an account with no owner, or a balance written as `null`. Every rule has to be remembered by every piece of code that writes.
- **It cannot answer questions.** "Find the account owned by bob, in any capitalisation" means a loop over every entry, written by hand, and a new loop for every new question.
- **It belongs to one program.** Two copies of the server, or a teammate's tool that wants to read the accounts, cannot share it.

A database solves all four, and the interface from lesson 04 is the reason the switch costs so little. The officer never knew there was a map. Lesson 04 chose the three method names to be exactly the ones Spring Data uses, so that this lesson could swap the colleague behind the job description without the officer noticing.

```diagram
{
  "figure": "11.2",
  "type": "panels",
  "width": 520,
  "caption": "The database replaces the class behind the interface, so `AccountService` and everything above it stay exactly as lesson 09 left them.",
  "look": "Look at the `AccountService` box: identical in both panels. The only changed arrow is the one into the interface, which now comes from an object Spring Data makes instead of a class you wrote.",
  "legend": [
    { "role": "backend", "label": "ledger-core code" },
    { "role": "infra", "label": "where the accounts are kept" },
    { "box": "dashed", "label": "made by Spring, not written" },
    { "line": "accent", "label": "the new implementation" }
  ],
  "panels": [
    { "title": "(a) lesson 09", "spec": { "type": "boxes",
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
    { "title": "(b) lesson 11", "spec": { "type": "boxes",
      "nodes": [
        { "id": "svc", "label": "AccountService", "x": 0, "y": 0, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "repo", "label": "AccountRepository", "sub": "extends JpaRepository", "x": 0, "y": 80, "w": 210, "h": 42, "role": "backend", "mono": true },
        { "id": "impl", "label": "made by Spring Data", "x": 0, "y": 168, "w": 210, "h": 34, "role": "backend", "dashed": true },
        { "id": "map", "label": "accounts table (H2)", "sub": "rows, read with SQL", "x": 0, "y": 248, "w": 210, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "svc", "to": "repo", "label": "calls" },
        { "from": "impl", "to": "repo", "label": "implements", "style": "accent" },
        { "from": "impl", "to": "map", "label": "insert / select" }
      ] } }
  ]
}
```

The rest of the lesson fills in panel (b) from the bottom up: what a database is, which one Ledger uses and why, how a Java object becomes a row, and who writes the class in the dashed box.

## What a database is

Go back to the branch's back room. The ledger book is not a heap of notes. Each page is ruled into columns with a printed heading (owner, balance, date opened), and every account is one line across the page. Nobody writes a balance in the owner column, and the book does not accept a line with the owner left blank.

A **relational database** is a program that keeps data exactly like that. Three words describe its shape:

- A **table** is one kind of record, like one ruled page layout. Ledger's accounts become a table called `accounts`.
- A **column** is one heading on that page, with a declared type and rules: text of at most 120 characters, a number with four decimals, "must not be empty".
- A **row** is one entry across the page: one row for Alice, one for Bob.

The database checks every row against the columns' rules before it accepts it, and it can hand out ids itself, so no Java counter is needed.

You talk to a database in **SQL**, a small language for declaring tables, changing their rows and asking them questions. Here is a short session with H2, the database this lesson uses, typed into its own command-line shell: declare a cut-down `accounts` table, put Alice and Bob in it, ask what account 1 holds, and then try to add an account with no owner.

```terminal
sql> CREATE TABLE accounts (id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
       owner_name VARCHAR(120) NOT NULL, balance NUMERIC(19,4) NOT NULL);
sql> INSERT INTO accounts (owner_name, balance) VALUES ('Alice', 100.00), ('Bob', 50.00);
(Update count: 2)
sql> SELECT owner_name, balance FROM accounts WHERE id = 1;
owner_name | balance
Alice      | 100.0000
sql> INSERT INTO accounts (owner_name, balance) VALUES (NULL, 5);
Error: … NULL not allowed for column "owner_name"
```

Three things in that output are the database doing work the map never did. Nobody gave Alice an id; the database handed out 1 and 2. Her 100.00 came back as 100.0000, because the column was declared with four digits after the point. And the last line was refused by the book itself, not by any Java code.

You will read SQL in this course far more often than you write it, because the libraries below write most of it for you. What you need to own is the shape of the five words that carry most statements:

| SQL word | What it does |
|---|---|
| `CREATE TABLE` | declares a table and its columns |
| `INSERT` | adds a row |
| `SELECT` | reads rows |
| `UPDATE` | changes rows |
| `WHERE` | picks the rows a statement applies to |

If you have used Python's built-in sqlite3 module, this is the same kind of SQL.

:::keyidea The database keeps the rows and enforces the rules
A relational database stores tables of typed columns and answers questions written in SQL. It owns the data: it checks every row against the column rules, hands out ids, and outlives any one request. Java code asks it for rows and gives it rows; it never holds the bank's records itself.
:::

Most real databases (PostgreSQL, MySQL, Oracle) are separate programs. They run on their own, often on another machine, and listen on a port of their own the way Ledger's server listens on 8080. A real bank would run Ledger against one of those. For learning, that means installing and running a second server before you can write a line of persistence code. Ledger avoids that, for now, with H2.

## H2: a database inside the server

**H2** is a relational database written in Java and shipped as one jar. It can run the way PostgreSQL does, as a separate server, but it can also run **embedded**: inside the same JVM as Ledger, started by Ledger, with no installation at all. That is how this course uses it. On lesson 00's stack, H2 is not a new box; it is one more jar on the libraries layer.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "libraries",
  "builtThrough": "11",
  "figure": "11.3",
  "caption": "Embedded H2 is not a separate program: it is one more jar on the libraries layer, running inside the same JVM as Ledger.",
  "look": "Look at what is not in the picture: no second server beside the stack, no port of its own. The database starts when Ledger starts and stops when Ledger stops."
}
```

Ledger also runs H2 **in memory**: its tables are kept in the JVM's memory instead of in a file. Picture the ledger book kept on a whiteboard in the back room. It has columns, rules and ids, everything a book has, but it is wiped when the branch closes for the night. In Python terms it is `sqlite3.connect(":memory:")`.

So be clear about what this lesson does and does not buy. Carol still disappears when the server restarts; that problem moves to lesson 45, which points the same code at a file. What changes now is two more items on the list above: the rows have rules and ids the database hands out, and questions are asked in SQL. (Sharing waits too: an embedded, in-memory database belongs to the one program it runs in.) And the code that talks to the database is the code Ledger will keep. That last point is why an in-memory database is not a toy here. The code you write in this lesson never names H2 or memory. One setting does, and changing that setting (plus, for PostgreSQL, swapping the H2 dependency for PostgreSQL's driver) moves Ledger to a file or to a real database server.

### How Java reaches the database: a URL and JDBC

That one setting is a URL. Ledger's is:

```text
jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH
```

Read it in two parts. Up to the first semicolon it says "an H2 database, in memory, named `ledger`". The three settings after it make H2 behave like PostgreSQL: accept its dialect of SQL, store names in lower case the way it does, and sort empty values the way it does. They exist so that what you learn on H2 carries over unchanged to a real PostgreSQL; you will not memorise them, and you can look them up on the H2 features page when you need to.

The `jdbc:` at the front names the way Java talks to databases. **JDBC** is Java's standard database interface: one set of Java types for "open a connection, send this SQL, read the rows back", the same for every database.

Each database supplies a **driver**, a library that implements that interface for it. This is Python's DB-API again: sqlite3 and psycopg look the same to your code because both follow it. The H2 jar contains both the database and its driver.

Ledger's code never imports an H2 class; Hibernate, below, reaches the database through JDBC. That is why the H2 dependency gets the `runtime` scope you met in lesson 09: needed when the program runs, never when it compiles.

Opening a connection is slow compared with using one, so Spring Boot keeps a few open and lends them out. That is a **connection pool**, and Boot's is called HikariCP; when the server starts you will see a log line beginning `HikariPool-1 - Added connection`, which means "the pool opened its first connection to the database". That is all you need to know about it.

## From objects to rows: JPA and Hibernate

The database speaks rows and SQL. Ledger speaks Account objects: the service calls `repository.save(account)` and expects an account back when it asks for one by id. Something has to translate.

Without help, every repository method is SQL in a string plus copying, column by column, between the row and the object's fields. Here is the shape of `findById` written by hand with plain JDBC. It is a sketch, not part of Ledger; do not read it line by line, only notice its shape:

```java A sketch: findById written by hand (not in the project)
try (Connection c = dataSource.getConnection();
     PreparedStatement s = c.prepareStatement(
         "SELECT id, owner_name, balance, opened_at FROM accounts WHERE id = ?")) {
  s.setLong(1, id);
  try (ResultSet r = s.executeQuery()) {
    if (!r.next()) return Optional.empty();
    Account a = new Account(r.getString("owner_name"), r.getBigDecimal("balance"),
        r.getObject("opened_at", OffsetDateTime.class).toInstant());
    a.assignId(r.getLong("id"));
    return Optional.of(a);
  }
}
```

Twelve lines for one method of one class, and the column names are typed twice, once in the SQL and once in the copying. Multiply by `save`, `findAll`, every new question and every new table, and most of the persistence code is clerical copying, the kind that hides one misspelled column name.

Picture the archivist again. A good archivist does not rewrite the whole line every time someone asks about Alice. They keep an **index card** for each line of the book, and they follow a fixed **filing method**: how a card's fields map to the book's columns, how to copy a card into a new line, how to fill a card from a line. The officer only ever handles cards.

That method has a name in Java. **JPA** (Jakarta Persistence) is a standard: a written description of the filing method, as a set of annotations you put on your classes plus a few interfaces, with no working code in it. **Hibernate** is the library that implements the standard: the archivist trained in the method, who reads your annotations, writes the SQL and copies rows to objects and back.

A tool of this kind is called an **ORM**, an object-relational mapper; if you know SQLAlchemy's ORM in Python, it is the same idea. You will see the two names used loosely: "JPA" in docs and annotations, "Hibernate" in logs and error messages. They are the standard and its implementation, and Ledger uses both.

```diagram
{
  "figure": "11.4",
  "type": "stack",
  "width": 520,
  "caption": "One call from the service crosses four layers on its way to the table, and you write only an interface and some annotations.",
  "look": "Look at the crimson layer, Hibernate: it is the only layer that knows both objects and rows. Everything above it deals in `Account` objects; everything below it deals in SQL text and rows.",
  "legend": [
    { "role": "backend", "label": "your code and Spring" },
    { "role": "infra", "label": "database access" },
    { "box": "accent", "label": "this section" }
  ],
  "layers": [
    { "id": "svc", "label": "AccountService", "sub": "your code, unchanged", "role": "backend", "mono": true },
    { "id": "repo", "label": "AccountRepository", "sub": "Spring Data: you write the interface", "role": "backend", "mono": true },
    { "id": "hib", "label": "Hibernate (JPA)", "sub": "objects ↔ rows: you write annotations", "role": "backend", "accent": true },
    { "id": "jdbc", "label": "JDBC + connection pool", "sub": "sends SQL, returns rows", "role": "infra" },
    { "id": "h2", "label": "H2, in memory", "sub": "the accounts table", "role": "infra" }
  ],
  "arrows": [
    { "from": "svc", "to": "repo", "label": "save(account)", "mono": true },
    { "from": "repo", "to": "hib", "label": "store this object" },
    { "from": "hib", "to": "jdbc", "label": "insert into accounts …", "mono": true },
    { "from": "jdbc", "to": "h2", "label": "SQL" }
  ]
}
```

Figure 11.4 is the bottom of the click path magnified. The next section is about the crimson layer: how you tell Hibernate which class is a card and how its fields map to columns. The section after it is about the layer above, Spring Data.

## An entity: `Account` as an index card

An **entity** is a class whose objects Hibernate stores as rows: one object, one row. You make `Account` an entity by labelling it with JPA's annotations. Nothing else about the class changes; these are the only lines it gains (an excerpt: the constructors that already existed, the getters and `assignId` stay as they are):

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java (excerpt)
@Entity                                                         // objects of this class are rows
@Table(name = "accounts")                                       // ... of the table "accounts"
public class Account {

  @Id                                                           // the row's identity ...
  @GeneratedValue(strategy = GenerationType.IDENTITY)           // ... handed out by the database
  private Long id;

  @Column(name = "owner_name", nullable = false, length = 120)  // text, required, at most 120 characters
  private String ownerName;

  /** Exact decimal: 19 digits, 4 after the point. Never a double. */
  @Column(nullable = false, precision = 19, scale = 4)          // an exact decimal column
  private BigDecimal balance;

  @Column(name = "opened_at", nullable = false)                 // a point in time
  private Instant openedAt;

  protected Account() {
    // JPA needs a no-arg constructor
  }
```

The annotations all come from the package `jakarta.persistence`, which is JPA's. Read them as labels on the card:

| Annotation | The label says |
|---|---|
| `@Entity` | Hibernate stores objects of this class, one row each |
| `@Table(name = "accounts")` | in the table `accounts` (plural for the table, singular for the class) |
| `@Id` | this field identifies the row: it is the row's **primary key** |
| `@GeneratedValue(strategy = GenerationType.IDENTITY)` | the database hands out the value when the row is inserted |
| `@Column(…)` | the column's name and rules: required, at most 120 characters, how many digits |

The id is the job the map's counter did in lesson 04, now done by the database. It means a brand-new account has no id until it is saved, and `save` returns it with the number the database chose.

The balance column is an exact decimal with 19 digits, 4 of them after the point, so 100.00 is stored as 100.0000. Why money is a `BigDecimal` and an exact decimal column, never a `double`, is lesson 14's subject; for today, a `double` cannot hold most decimal fractions exactly, and a bank's balances must be exact. A field without a column label would still be stored, under a name Hibernate derives; Ledger writes them all out so that the table can be read off the class.

The last part, the `protected` constructor with no arguments, is there for Hibernate. When it reads a row it first makes an empty `Account` and then fills its fields from the columns, so the class must offer a way to make an empty one. `protected` keeps the rest of Ledger from using it.

Where does the table itself come from? For this lesson, Hibernate builds it from the card. A setting you add in the task, `ddl-auto: create-drop`, tells Hibernate to create every table from the entities when the program starts and drop them when it stops. Here is what it sent to H2 when the course's test started (one line, wrapped here):

```terminal
Hibernate: create table accounts (balance numeric(19,4) not null,
  id bigint generated by default as identity, opened_at timestamp(6) with time zone not null,
  owner_name varchar(120) not null, primary key (id))
```

Every annotation is visible in it: the table name, the exact decimal with four places, "not null" wherever the card says a field is required, the 120-character limit on the owner's name, and an id the database generates.

```diagram
{
  "figure": "11.5",
  "type": "boxes",
  "width": 520,
  "caption": "Each annotated field of `Account` lands in exactly one column of `accounts`, and the annotations are the whole agreement between them.",
  "look": "Look at the balance arrow: it is the only mapping that fixes a number format. Whatever you save, the column keeps four digits after the point, and that is what comes back.",
  "legend": [
    { "role": "backend", "label": "Java entity (the card)" },
    { "role": "infra", "label": "H2 table (the book)" },
    { "line": "accent", "label": "the money column" }
  ],
  "groups": [
    { "label": "@Entity Account", "nodes": ["fid", "fown", "fbal", "fopen"], "role": "backend" },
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

:::trap Letting Hibernate build the tables is not managing them
`ddl-auto: create-drop` throws every table away and rebuilds it from the annotations on each start. That is fine while the database is a whiteboard that is wiped anyway. It cannot rename a column, widen one, or keep a single row through a change, and a bank's tables will change for years. Lesson 12 takes the job away from Hibernate and gives it to numbered SQL files, and Hibernate is left only to check that the card still matches the book.
:::

:::yourturn Who fills in which field?
Alice opens an account with 100.00. (a) Which of the four fields does `AccountService` set, and which does the database set? (b) What is `account.getId()` just before `repository.save(account)`, and just after? (c) What is the largest balance a `NUMERIC(19,4)` column can hold?
---
(a) The service sets the owner, the balance and the opening time, through the public constructor; the database sets the id when the row is inserted, because of the generated-value label. (b) `null` before; a number after, for example `3` if Alice and Bob already hold 1 and 2. `save` returns the same object with the id filled in, which is why Hibernate sends the `INSERT` at once: it must ask the database for the number. (c) Nineteen digits, four after the point, leaves fifteen before it: 999,999,999,999,999.9999, just under a quadrillion.
:::

## A repository you describe, not one you write

Now the layer above Hibernate. In the task, `AccountRepository` becomes this, and this is the whole file apart from its imports and comment:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java
public interface AccountRepository extends JpaRepository<Account, Long> {

  Optional<Account> findByOwnerNameIgnoreCase(String ownerName);
}
```

The three methods are gone from the file, and nobody writes a class that implements the interface. Two things make that work.

First, the inherited requests. `JpaRepository` is an interface from **Spring Data**, a Spring project whose job is to remove repository boilerplate. Extending it adds a standard list of requests to yours: save, find by id, find all, count, delete and more. The two type arguments say what the requests are about: the entity is an Account, and its id is a Long. So `findAll`, `findById` and `save`, the three methods the officer calls, are all still on the job description, under the same names.

Second, the archivist Spring supplies. In the branch picture, you no longer train an archivist. You pin up a list of requests ("bring me all accounts", "bring me account 7", "file this card"), and the manager from lesson 04 supplies someone who can carry out every one of them. Concretely: when the application starts, Spring Data looks for interfaces that extend its repository interfaces, and for each one it creates, at run time, an object that implements it. That object is a **proxy**: an object made while the program runs that implements an interface by passing each call to code written elsewhere, here Spring Data's general-purpose repository code and Hibernate. Spring registers the proxy as a bean, and lesson 04's constructor injection hands it to `AccountService` exactly as it handed over the map-based class. Lesson 13 comes back to proxies, because they are also how Spring adds transactions.

:::docs https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html
"Repository instances are automatically implemented."
:::

### A method whose name is the query

The one new line, `findByOwnerNameIgnoreCase`, is a request that is not on the standard list. Spring Data still implements it, because its name follows a small grammar: the word findBy, then a field of the entity, then optional keywords. At startup Spring Data reads the name once, turns it into a query, and keeps it. Such a method is called a **derived query**: the query is derived from the name.

:::worked Reading a method name as a query
What does Spring Data make of `findByOwnerNameIgnoreCase("bOB")`?

**Solution.** Split the name at the grammar's words and translate each piece.

| Piece | Means | Becomes |
|---|---|---|
| `find…By` | a query that returns entities | `select a1_0.id, a1_0.balance, … from accounts a1_0` |
| `OwnerName` | the entity's field `ownerName` | its column, `owner_name` (from `@Column`) |
| `IgnoreCase` | compare without regard to case | `where upper(a1_0.owner_name)=upper(?)` |
| returns `Optional<Account>` | at most one row | empty when nothing matches |

When the course's test ran it, Hibernate printed exactly `select a1_0.id,a1_0.balance,a1_0.opened_at,a1_0.owner_name from accounts a1_0 where upper(a1_0.owner_name)=upper(?)` and found Bob. (The a1_0 is a short name Hibernate gives the table inside one statement; the question mark is the slot where "bOB" is put.) Nobody in Ledger wrote that SQL, and nobody wrote a method body.
:::

```diagram
{
  "figure": "11.6",
  "type": "sequence",
  "width": 520,
  "caption": "One call to the derived query: the proxy hands Hibernate the query it built at startup, Hibernate sends SQL, and a row comes back as an `Account`.",
  "look": "Look at message 3, the only one that leaves Java. It is the SQL of the worked example, and no file in Ledger contains it.",
  "legend": [
    { "role": "backend", "label": "Java: test, Spring Data, Hibernate" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "the answer" }
  ],
  "actors": [
    { "id": "test", "label": "the test", "role": "backend" },
    { "id": "proxy", "label": "repository", "sub": "made by Spring Data", "role": "backend" },
    { "id": "hib", "label": "Hibernate", "role": "backend" },
    { "id": "db", "label": "H2", "sub": "accounts", "role": "infra" }
  ],
  "messages": [
    { "from": "test", "to": "proxy", "label": "find by name \"bOB\"", "step": 1 },
    { "from": "proxy", "to": "hib", "label": "run the query", "step": 2 },
    { "from": "hib", "to": "db", "label": "select … upper(?)", "mono": true, "step": 3, "style": "accent" },
    { "from": "db", "to": "hib", "label": "one row", "style": "dashed" },
    { "from": "hib", "to": "proxy", "label": "an Account", "style": "dashed" },
    { "from": "proxy", "to": "test", "label": "Optional[Bob]", "mono": true, "style": "dashed", "step": 4 }
  ]
}
```

Because the name is read at startup, a mistake in it is caught at startup, before the server takes a single request. That is the trade: the Java compiler cannot check that `OwnerName` is a real field, but Spring Data checks it before anything runs.

:::yourturn A query you only name
(a) Write the method that returns every account whose balance is greater than a given amount. (b) You mistype the existing one as `findByOwnerNmeIgnoreCase`. When do you find out, and what does the message say? Do not keep either change.
---
(a) `List<Account> findByBalanceGreaterThan(BigDecimal amount);` GreaterThan is one of the grammar's keywords (the query-methods page lists them all), and it becomes a "balance greater than" condition in the SQL. The return type is a list because any number of accounts can match.

(b) At startup. Spring cannot build the proxy, so the application, or the test, fails to start with `No property 'ownerNme' found for type 'Account'`, before a single test method runs. Remove both lines before you continue.
:::

:::trap An `Optional` is not "the first match"
`Optional<Account> findBy…` promises at most one row. If two accounts are both called Bob, Spring Data does not pick one: it throws `IncorrectResultSizeDataAccessException`. Use `Optional` only for a question with at most one answer, and a list otherwise. Lesson 12 runs into exactly this, when a second Bob appears in a test database.
:::

### Why the old class must go

The task deletes `InMemoryAccountRepository`. It has to go for two reasons. It no longer compiles: it says `implements AccountRepository`, and the interface now carries every `JpaRepository` request, dozens of methods the class does not have. And even if it compiled, the manager would now have two archivists for one job description, the proxy and the map-based class, and lesson 04's constructor injection would refuse to choose between them. One job, one archivist.

:::tryit With your assistant: a new question for the archivist
**Predict first.** Ask your assistant for "a repository method that finds all accounts opened after a given instant, newest first". Before it answers, write down what a good answer looks like in this project.

**Where to look.** A good answer is one line in `AccountRepository`, something like `List<Account> findByOpenedAtAfterOrderByOpenedAtDesc(Instant after);`, and nothing else. Check three things: the field names in the method name match the entity's fields exactly (OpenedAt, not OpenDate); the return type is a list, since many accounts can match; and there is no new class implementing the interface and no hand-written SQL. If the answer adds an `@Query` annotation with SQL in it, it is not wrong, but it is more than this question needs; lesson 17 shows when a name is not enough. Do not keep the method.
:::

## Proving it: a test that starts only the back room

The course's test for this lesson, `AccountRepositoryTest`, is already in your copy of Ledger, and it starts red. Here is the top of it:

```java apps/ledger-api/ledger-core/src/test/java/dev/ledger/account/AccountRepositoryTest.java (excerpt)
@DataJpaTest
@AutoConfigureTestDatabase(replace = Replace.NONE)
@Tag("lesson-11")
class AccountRepositoryTest {

  @Autowired AccountRepository repository;

  @Autowired TestEntityManager entityManager;
```

Below it are three tests: the database assigns an id on save; a balance of 100.00 comes back from the table as 100.0000; and `findByOwnerNameIgnoreCase("bOB")` finds a Bob it saved. Read the annotations as a whole, not one by one.

`@DataJpaTest` makes this a slice test, the same idea as lesson 05's `@WebMvcTest` aimed at the other end of the click path: it starts a cut-down Spring application with only the back room in it, meaning the entities, the repositories, Hibernate and a database, and no web server, controllers or services. It is quick, and it proves exactly one thing, that the archivist and the book work. It also undoes each test's changes when the test ends, so the three tests never see each other's rows; what that undoing is, a transaction rolled back, is lesson 13's subject.

The `@Tag` is how the course's checks select this lesson's tests, and the two `@Autowired` fields are how a test receives beans; this is the one place in Ledger where field injection is normal.

The reason it starts red is in the first error line:

```terminal
[ERROR] …/AccountRepositoryTest.java:[10,60] package org.springframework.boot.data.jpa.test.autoconfigure does not exist
```

It is lesson 01's "Which half is missing?" again, read the way lesson 10 taught: a `testCompile` error naming a package. In Spring Boot 4, `@DataJpaTest` lives in its own test starter, `spring-boot-starter-data-jpa-test`, which your POM does not name yet. (Tutorials written for Spring Boot 3 import it from another package, inside the general test starter. That code does not compile here.)

### Two things a library module's test needs

Once it compiles, the test needs two more files, and both come from the fact that `ledger-core` is a module that cannot see `ledger-app` (lesson 08: the app depends on the core, never the other way).

First, an application class to start from. A slice test does not know which application it belongs to. It searches upward through the packages above its own for a class marked as a Spring Boot application, and starts from there. Ledger's real one, `LedgerApplication`, is in ledger-app, out of sight. So ledger-core gets a tiny one of its own, `CoreTestApplication`, in its test code. Being test code, it is never packed into the module's jar.

Second, its own settings. The test reads a settings file of its own, in the module's test resources (step 7 of the task creates it). It gives the same kind of database URL as the app with one difference: the database name ends in `${random.uuid}`, which Spring replaces with a fresh random id, so every test run gets its own empty database and nothing leaks from one to the next.

:::trap A test database is not your database unless you say so
By default, `@DataJpaTest` throws away the database you configured and quietly starts a plain embedded H2 of its own, without PostgreSQL mode. Every test can pass on it while testing a database the app never uses. The second annotation, `@AutoConfigureTestDatabase(replace = Replace.NONE)`, means "replace nothing: use the one I configured". When you review a persistence test an assistant wrote, look for that line. Checked, in the log of the test with the line deleted and then with it:

```terminal
# without replace = NONE
Replacing 'dataSource' DataSource bean with embedded version
# with it
HikariPool-1 - Added connection conn0: url=jdbc:h2:mem:ledger-core-e1b3329b-… user=SA
```
:::

```diagram
{
  "figure": "11.7",
  "type": "compare",
  "width": 520,
  "caption": "By default the slice test swaps your database for a plain embedded one; `replace = NONE` keeps the PostgreSQL-mode database you configured.",
  "look": "Look at the bottom box on the left: it is still H2 and every test still passes on it, which is why the swap goes unnoticed until a PostgreSQL behaviour differs.",
  "legend": [
    { "role": "backend", "label": "the test and Spring" },
    { "role": "infra", "label": "the database you configured" },
    { "role": "failure", "label": "not what you configured" },
    { "box": "accent", "label": "what the app runs on" }
  ],
  "left": { "title": "`@DataJpaTest` alone", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "AccountRepositoryTest", "x": 10, "y": 10, "w": 220, "h": 34, "role": "backend", "mono": true },
    { "id": "d", "label": "a replacement database", "sub": "made by the test", "x": 10, "y": 90, "w": 220, "h": 42, "role": "backend" },
    { "id": "db", "label": "jdbc:h2:mem:<uuid>", "sub": "no MODE=PostgreSQL", "x": 10, "y": 178, "w": 220, "h": 42, "role": "failure", "mono": true } ],
    "edges": [ { "from": "t", "to": "d", "label": "uses" }, { "from": "d", "to": "db", "label": "connects" } ] } },
  "right": { "title": "+ `replace = NONE`", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "AccountRepositoryTest", "x": 10, "y": 10, "w": 220, "h": 34, "role": "backend", "mono": true },
    { "id": "d", "label": "your configured database", "sub": "from application.yaml", "x": 10, "y": 90, "w": 220, "h": 42, "role": "backend" },
    { "id": "db", "label": "ledger-core-<uuid>", "sub": "MODE=PostgreSQL", "x": 10, "y": 178, "w": 220, "h": 42, "role": "infra", "mono": true, "accent": true } ],
    "edges": [ { "from": "t", "to": "d", "label": "uses" }, { "from": "d", "to": "db", "label": "connects" } ] } },
  "verdict": "Same tests, different database: only the right side tests what the app runs on."
}
```

### The archivist's desk: why the test calls `clear()`

One test in the file does something odd before it reads the account back:

```java apps/ledger-api/ledger-core/src/test/java/dev/ledger/account/AccountRepositoryTest.java (excerpt)
Account saved = repository.save(new Account("Alice", new BigDecimal("100.00"), OPENED));
entityManager.flush();
entityManager.clear(); // forget the cached instance so the next read really hits the database

Account found = repository.findById(saved.getId()).orElseThrow();
```

To see why, picture the archivist at work. During one job they keep every card they have filed or fetched on their desk. Asked for account 7 a second time, they hand over the card on the desk; they do not walk back to the book. Hibernate does the same. Within one unit of work it remembers every entity it has saved or loaded, by id, and answers from that memory when it can. The JPA name for the desk is the **persistence context**; SQLAlchemy calls its version the session.

That is usually what you want, since it saves trips to the database. But this test wants to prove what the book stores, so it must empty the desk first. `flush()` makes Hibernate send any SQL it is still holding, and `clear()` empties the desk, so that `findById` has to read the row.

:::worked The test without `clear()`
Delete the `clear()` line and run the test. What changes in the SQL it prints, and what fails?

**Solution.** We ran both versions.

| Run | SQL for this test | Scale of the balance read back | Result |
|---|---|---|---|
| with `clear()` | `insert …`, then `select … from accounts a1_0 where a1_0.id=?` | 4 (`100.0000`, from the column) | pass |
| without | `insert …` only | 2 (`100.00`, the object that was saved) | `[NUMERIC(19,4) comes back with scale 4] expected: 4 but was: 2` |

Without `clear()`, `findById` found Alice on the desk and returned the very object the test had saved, so the database was never asked: one `select` fewer, one failure. (A `BigDecimal`'s **scale** is its number of digits after the point.)
:::

```diagram
{
  "figure": "11.8",
  "type": "panels",
  "width": 520,
  "caption": "`findById` answers from the desk when it can, so a test proves what the database stores only after `clear()`.",
  "look": "Look at panel (a): no arrow reaches the table at all. The read never left Java, which is why the balance still had two decimals.",
  "legend": [
    { "role": "backend", "label": "Java: the test and Hibernate" },
    { "role": "infra", "label": "the table" },
    { "line": "accent", "label": "the read that reaches the row" }
  ],
  "panels": [
    { "title": "(a) save, then findById", "spec": { "type": "boxes",
      "nodes": [
        { "id": "t", "label": "findById(id)", "x": 0, "y": 0, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "pc", "label": "the desk", "sub": "Alice, 100.00", "x": 0, "y": 84, "w": 210, "h": 42, "role": "backend" },
        { "id": "db", "label": "accounts row", "sub": "100.0000", "x": 0, "y": 176, "w": 210, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "t", "to": "pc", "label": "found on the desk" }
      ] } },
    { "title": "(b) flush, clear, findById", "spec": { "type": "boxes",
      "nodes": [
        { "id": "t", "label": "findById(id)", "x": 0, "y": 0, "w": 210, "h": 34, "role": "backend", "mono": true },
        { "id": "pc", "label": "the desk", "sub": "empty after clear()", "x": 0, "y": 84, "w": 210, "h": 42, "role": "backend", "dashed": true },
        { "id": "db", "label": "accounts row", "sub": "100.0000", "x": 0, "y": 176, "w": 210, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "t", "to": "pc", "label": "not on the desk" },
        { "from": "pc", "to": "db", "label": "select … where id=?", "style": "accent", "mono": true }
      ] } }
  ]
}
```

100.00 and 100.0000 are the same amount written with different scales. The test's `isEqualByComparingTo("100.00")` compares amounts, so it passes either way; the separate scale check is what tells the desk and the book apart.

:::yourturn Same amount, equal?
Predict both results: `new BigDecimal("25.00").equals(new BigDecimal("25.0000"))` and `new BigDecimal("25.00").compareTo(new BigDecimal("25.0000"))`. Which one should code that checks a balance use?
---
`equals` gives false: for a BigDecimal it compares the amount and the scale, and 2 is not 4. `compareTo` gives 0: it compares only the amount.

Code that checks money uses `compareTo` (in a test, AssertJ's `isEqualByComparingTo`), because the same balance can come back from the database with a different scale than it went in with. When you review a test an assistant wrote, an `isEqualTo(new BigDecimal(…))` on a balance read from the database is a bug waiting for the first round trip.
:::

## Telling the running app where the book is

The test has its own settings. The server needs them too, in `ledger-app/src/main/resources/application.yaml`, under the `spring:` key you have used since lesson 06:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (the new lines)
  datasource:
    url: jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH
  jpa:
    open-in-view: false       # the service layer owns every trip to the database
    hibernate:
      ddl-auto: create-drop   # TEMPORARY: lesson 12 replaces this with Flyway
    show-sql: false
```

Each line in one sentence:

- `datasource.url` names the database, as read above. With it set, Spring Boot connects there. Without it, Boot would notice H2 among the libraries and invent an embedded database with a random name, which works but is not the database you chose.
- `open-in-view: false` switches off a Spring Boot feature that keeps Hibernate's desk open for the whole HTTP request, so that a controller could still fetch data late. Ledger wants every trip to the database to happen inside the service, so it turns that off; if you leave the line out, Boot logs a warning saying `spring.jpa.open-in-view is enabled by default`.
- `ddl-auto: create-drop` is the temporary "Hibernate builds the tables" setting from the entity section.
- `show-sql: false` keeps Hibernate's SQL out of the server's log. Set it to `true` when you want to watch the SQL go by; the slice test prints it regardless.

The server's other change is invisible: `DemoDataLoader`, the class from lesson 04 that opens Alice's and Bob's accounts at startup, now goes through the real repository, so Alice and Bob are rows in H2. The log says `Seeded 2 demo accounts` as before.

:::tryit Does the bank remember Carol now?
After the task, run the server from `apps/ledger-api` with lesson 08's command:

```bash
./mvnw -pl ledger-app -am spring-boot:run
```

In a second terminal, open an account for Carol with the same kind of `curl` request you used in lesson 05, and list the accounts:

```bash
curl -X POST localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{"ownerName":"Carol","openingBalance":"25.00"}'
curl localhost:8080/api/accounts
```

Then stop the server with Ctrl+C, start it again, and list the accounts once more.

**Predict first.** Before the restart: what is Carol's id, and how many digits after the point does her balance show in each of the two answers? After the restart: is Carol there?

**Where to look.** The two JSON answers, and the startup log line that names the database URL. When we ran it:

```terminal
… Database JDBC URL [jdbc:h2:mem:ledger] …
{"id":3,"ownerName":"Carol","balance":25.00,…}          ← the POST
[… {"id":3,"ownerName":"Carol","balance":25.0000,…}]     ← the GET right after
```

The POST answered from the object it had just saved, still with the two decimals it was sent; the GET read the row back from the exact-decimal column. After the restart, Carol was gone and Alice and Bob were back as 1 and 2: mem means the book is a whiteboard. Lesson 14 makes the two answers agree by sending money as text, and lesson 45 gives the book a file.
:::

## Your task

:::recipe Put Ledger's accounts into a real database
Work in `practice/` in the IDE tab's terminal. All paths below are under `apps/ledger-api/`, and every command runs from there; if your terminal is not already there:

```bash
cd apps/ledger-api
```

1. Start the lesson (Build tab → Task → **Start lesson**). This adds the course's test, `ledger-core/src/test/java/dev/ledger/account/AccountRepositoryTest.java`; read it, never edit it.

2. In `ledger-core/pom.xml`, inside the dependencies block, add these three dependencies (no versions: Spring Boot's list supplies them, lesson 09). Keep each scope line directly under its artifactId line:

   ```xml apps/ledger-api/ledger-core/pom.xml (inside <dependencies>)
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

   This brings Spring Data, JPA and Hibernate; the H2 database and its driver; and the slice-test support.

3. Make `Account` an entity. In `ledger-core/src/main/java/dev/ledger/account/Account.java`, add these imports under `package dev.ledger.account;`:

   ```java
   import jakarta.persistence.Column;
   import jakarta.persistence.Entity;
   import jakarta.persistence.GeneratedValue;
   import jakarta.persistence.GenerationType;
   import jakarta.persistence.Id;
   import jakarta.persistence.Table;
   ```

   then add the annotations exactly as in the listing of the section "An entity": the two labels above the class, the two on the id field (keep `@Id` directly above the generated-value line), and the three `@Column` lines. Keep both constructors, the getters and `assignId`. This tells Hibernate how an account maps to a row of the accounts table.

4. Replace the body of `ledger-core/src/main/java/dev/ledger/account/AccountRepository.java` so the file reads:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java
   package dev.ledger.account;

   import java.util.Optional;
   import org.springframework.data.jpa.repository.JpaRepository;

   public interface AccountRepository extends JpaRepository<Account, Long> {

     Optional<Account> findByOwnerNameIgnoreCase(String ownerName);
   }
   ```

   This hands the implementation to Spring Data and adds one derived query.

5. Delete `ledger-core/src/main/java/dev/ledger/account/InMemoryAccountRepository.java`. This removes the map-based archivist.

6. Create `ledger-core/src/test/java/dev/ledger/CoreTestApplication.java`:

   ```java apps/ledger-api/ledger-core/src/test/java/dev/ledger/CoreTestApplication.java
   package dev.ledger;

   import org.springframework.boot.autoconfigure.SpringBootApplication;

   @SpringBootApplication
   public class CoreTestApplication {}
   ```

   This gives the slice test an application to start from.

7. Create `ledger-core/src/test/resources/application.yaml` (create the `resources` folder if it is missing):

   ```yaml apps/ledger-api/ledger-core/src/test/resources/application.yaml
   spring:
     datasource:
       url: jdbc:h2:mem:ledger-core-${random.uuid};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH
     jpa:
       hibernate:
         ddl-auto: create-drop
   ```

   This gives every test run its own PostgreSQL-mode database.

8. In `ledger-app/src/main/resources/application.yaml`, add the lines from the section "Telling the running app where the book is" under the existing top-level `spring:` key, indented two spaces, next to `application:` and `mvc:`. This tells the server which database to use.

9. Run the slice test:

   ```bash
   ./mvnw -pl ledger-core -am test -Dtest=AccountRepositoryTest -Dsurefire.failIfNoSpecifiedTests=false
   ```

   This is lesson 08's way of running one test class. Expect, among the other lines:

   ```terminal
   Hibernate: create table accounts (balance numeric(19,4) not null, …)
   Hibernate: select … from accounts a1_0 where upper(a1_0.owner_name)=upper(?)
   Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
   BUILD SUCCESS
   ```

10. Optional: do the Try it "Does the bank remember Carol now?" to see the server use the database.

11. Press **Check my work**. The checks run `AccountRepositoryTest`, inspect steps 2 to 8 (the annotations, the repository, the deleted class, the dependencies and the two settings files), and run the tests of lessons 02 and 04, which start the whole application and prove Alice and Bob are now seeded into H2. (From a terminal: `npm run check -- 11` in the course folder.)
:::

## Takeaways

1. A relational database keeps tables of typed columns and answers SQL; Ledger uses H2, a Java database running inside the server and, for now, in memory, so the rows have rules and ids but vanish at restart, and one URL setting decides where the book lives.
2. JPA is the standard for mapping objects to rows and Hibernate is the library that does it: annotations on `Account` make it an entity, one object per row, with the database handing out the id and an exact decimal column for the balance.
3. A Spring Data repository is an interface you describe and Spring implements at startup with a proxy, including queries derived from method names; `AccountService` did not change, and the course's slice test proves the back room alone, on your configured database, after clearing Hibernate's desk.

## Suggested reading

- [Spring Boot: SQL databases](https://docs.spring.io/spring-boot/reference/data/sql.html): how Boot sets up the database connection, embedded databases, JPA and repositories, and the open-in-view warning; read the first sections and "Using Spring Data JPA".
- [Spring Data JPA: getting started](https://docs.spring.io/spring-data/jpa/reference/jpa/getting-started.html): repositories implemented automatically, in one page.
- [Spring Data JPA: query methods](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html): the table of keywords behind derived queries; keep it open as a lookup when you name a method, never memorise it.
- [Spring Boot: testing applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): slice tests, how a test finds its application class, and `@DataJpaTest`.
- [`AutoConfigureTestDatabase.Replace`](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/jdbc/test/autoconfigure/AutoConfigureTestDatabase.Replace.html): what the test replaces by default and what `NONE` keeps.
- [H2 features](https://www.h2database.com/html/features.html): in-memory URLs and the PostgreSQL compatibility mode; a lookup page.
