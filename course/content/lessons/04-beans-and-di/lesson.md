---
id: "04"
slug: "04-beans-and-di"
title: "Inversion of Control: beans, the ApplicationContext and DI"
phase: 1
minutes: 90
format: 3
concepts:
  - { name: "Spring Framework — Introduction to the IoC container and beans", url: "https://docs.spring.io/spring-framework/reference/core/beans/introduction.html" }
  - { name: "Spring Framework — Dependency injection", url: "https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html" }
  - { name: "Spring Boot — Using the @SpringBootApplication annotation", url: "https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html" }
  - { name: "Spring Framework — Classpath scanning and stereotypes", url: "https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html" }
  - { name: "Spring Framework — @Bean and @Configuration", url: "https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html" }
  - { name: "Spring Framework — Bean scopes", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html" }
  - { name: "Spring Framework — Lifecycle callbacks", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html" }
  - { name: "Spring Boot — ApplicationRunner and CommandLineRunner", url: "https://docs.spring.io/spring-boot/reference/features/spring-application.html" }
files:
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountRepository.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/InMemoryAccountRepository.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/support/ReferenceGenerator.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java"
prereqs: ["03"]
figures: 9
deferred:
  - { what: "auto-configuration in detail: which defaults Spring Boot sets up, the conditions it checks, and how to override one", where: "lesson 06" }
  - { what: "`-Dgroups=lesson-04` and `@Tag`: running only the tests tagged for one lesson", where: "lesson 08" }
  - { what: "controllers: the first bean that answers HTTP requests", where: "lesson 05" }
  - { what: "`Account` as a database row, and the repository backed by a real database", where: "lesson 11" }
  - { what: "`BigDecimal` and money in detail", where: "lesson 14" }
  - { what: "`ObjectProvider`: asking for a fresh prototype on every use", where: "lesson 15" }
  - { what: "`@MockitoBean` and scripting a stand-in's answers with `when(…).thenReturn(…)`", where: "lesson 05" }
---

After lesson 03, Ledger's server builds, tests and packs itself, and you can read every file of its scaffold. But it still holds no idea of a bank: there is one class, `LedgerApplication`, and every request gets a 404. This lesson gives the server its first real staff. Alice and Bob get accounts (100.00 and 50.00), kept by a class that stores them and opened through a class that applies the bank's rules. None of it can be reached over HTTP yet; lesson 05 opens the first window. The question that runs through the whole lesson is a small one with a big answer: your code will contain `new AccountService(…)` nowhere, and yet an `AccountService` will exist, holding exactly the colleagues it needs. Who builds it?

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "spring-framework",
  "builtThrough": "04",
  "figure": "4.1",
  "caption": "This lesson is about Spring Framework's container, the layer under Spring Boot that creates your objects and connects them.",
  "look": "Look at the crimson layer's sub-line: \"creates your objects and connects them\". Lessons 00 and 01 named that job; this lesson shows it being done, to classes you write today."
}
```

Figure 4.1 is lesson 00's stack again. In lesson 01 you met the start-up log line `Root WebApplicationContext: initialization completed`, and lesson 01's table read it as "Spring Framework created the program's objects". That was a simplification, and this lesson corrects it from the real log: the line prints just before your objects are created. Those details are the subject of this lesson. On the other standing map, the path of one click, today's classes sit in the two boxes behind the controller:

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "builtThrough": "04",
  "figure": "4.2",
  "caption": "On the path of one click, this lesson writes the service, the officer who applies the bank's rules, and a stand-in for the repository behind it.",
  "look": "Look at what is still missing in front of the service: the controller, lesson 05. Today's classes can be reached only from inside the server, by Spring and by tests."
}
```

## The problem: who builds the officer?

Ledger's first rule-carrying class is the **service** for accounts, the officer of lesson 00's bank branch. To open an account it needs two colleagues: somewhere to keep accounts (the archivist, a repository) and a clock to stamp the opening time. The obvious way to provide them is the way you would in a small Python script: build everything in `main`, in order.

```java
Clock clock = Clock.systemUTC();
AccountRepository repository = new InMemoryAccountRepository();
AccountService service = new AccountService(repository, clock);
```

The place where a program builds its objects and connects them is sometimes called its composition root. For three objects it is fine. Ledger will have dozens: controllers that need services, services that need repositories and other services, security filters, the transfer machinery. Every new class adds a line that must sit in the right position, after everything it needs and before everything that needs it. Tests need a second copy of the whole graph with stand-ins. And nothing stops a class deep inside from writing `new` on its own colleague, after which no test can ever replace that colleague.

Picture the branch again. In a badly run branch, each member of staff hires their own colleagues: the officer goes out and recruits an archivist, the archivist recruits a cleaner. Nobody knows who works there, and you cannot send in a trainee archivist for a day without the officer's say-so. In a well-run branch, the **branch manager** does all the hiring. The officer's job description says "needs: one archivist, one clock". On the first day, the manager hands the officer an archivist and a clock. The officer never asks where they came from.

Spring Framework is that branch manager. Its formal name is the **container**: the part of Spring that creates your objects and hands each one the others it needs. Two names go with this idea, and Spring's documentation uses both:

- **Inversion of control** is the general idea: your code no longer decides when its objects are created and connected; the framework does. It is the lesson-00 point that a framework calls your code, applied to construction.
- **Dependency injection** is the specific way Spring does it. The documentation defines it as objects that "define their dependencies (that is, the other objects they work with) only through constructor arguments" (or a few other routes), after which the container supplies them.

If you have used FastAPI, `Depends` is the nearest thing you have met: a function declares what it needs, and the framework supplies it. Spring does the same for whole objects, once, at start-up.

:::keyidea A class asks; the container decides
A class lists the colleagues it needs in its constructor and never builds them itself. The container, Spring's branch manager, builds every object and hands each one what it asked for. Change what the manager hands over (a real database instead of a map, a frozen clock instead of the real one) and the class does not change by a single line.
:::

## Beans and the roster

The container keeps a list of everything it has built. An object the container creates and manages is a **bean**; the documentation says it plainly: "A bean is an object that is instantiated, assembled, and managed by a Spring IoC container." In the branch picture, a bean is a member of staff the manager hired and keeps on the roster.

The roster itself is the **ApplicationContext**, the Java interface through which you talk to the container: ask it for a bean (its method `getBean`), ask whether one exists. In practice "the context" and "the container" are used for the same thing, and so does this course.

You already have a context with beans in it. Lesson 02's given test, which lesson 02 parked here, asks it a question:

```java apps/ledger-api/ledger-app/src/test/java/dev/ledger/LedgerApplicationTests.java (excerpt)
@SpringBootTest
@Tag("lesson-02")
class LedgerApplicationTests {

  @Autowired ApplicationContext context;

  @Test
  void contextLoads() {
    assertThat(context).isNotNull();
    assertThat(context.containsBean("ledgerApplication")).as("the @SpringBootApplication class is itself a bean").isTrue();
  }
```

Read it in three bands. `@SpringBootTest` on the class says "before these tests run, start the whole application the way `main` would, without opening a port". `@Tag` labels it as lesson 02's test, which is how a command can pick out one lesson's tests (lesson 08). The `@Autowired` field says "and hand this test the context" (more on that word below). The test then asks the roster whether it holds a bean called `ledgerApplication`, and it does: your starting class from lesson 01 is itself a bean, named after the class with its first letter in lower case. The roster is not empty even today. Spring Boot has also put dozens of its own beans on it: Tomcat's setup, the JSON converter, the part that routes requests. You did not write those; they come from auto-configuration, the subject of the next section and of lesson 06.

## How the manager learns whom to hire: `@SpringBootApplication`

The container cannot hire people it has never heard of. Something must tell it which of your classes are staff. Lesson 01 parked the annotation on your starting class with a promise; here is what it does. Spring Boot's documentation says `@SpringBootApplication` is shorthand for three annotations, and each one switches on one feature:

| Inside `@SpringBootApplication` | What it switches on | In the branch |
|---|---|---|
| `@ComponentScan` | search this class's package, `dev.ledger`, and every package under it, for classes marked as staff | the manager walks the building reading the job descriptions pinned up |
| `@EnableAutoConfiguration` | Spring Boot adds ready-made beans for the libraries it finds (a Tomcat for the web starter, a JSON converter for Jackson) | head office's franchise kit, fitted for what you ordered |
| `@SpringBootConfiguration` | this class may itself declare extra beans | the manager's own notebook |

Auto-configuration is why lesson 01's server could listen on a port without your writing a line about Tomcat. How Boot decides what to fit, and how to replace one of its parts, is lesson 06. This lesson is about the first row: the scan, and the job descriptions it reads.

A job description is an annotation on a class. The general one is `@Component`, "this class is staff; hire one". Spring has more specific forms that say the same thing and also name the role:

- **`@Service`** marks a class that applies business rules: the officer.
- **`@Repository`** marks a class that stores and fetches data: the archivist.
- `@Controller` (lesson 05) marks a class that answers HTTP requests: the window clerk.

These are called **stereotype annotations**. To the container, all of them mean "hire one of these"; the role names are for the people reading the code, and for a few extras (a `@Repository` can, for example, have database errors translated into Spring's own exception types; that detail is lookup). Recall from lesson 01 that an annotation does nothing by itself: it is a label that some other code reads. Here the other code is the scan.

```diagram
{
  "figure": "4.3",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "The scan starts at the package of the `@SpringBootApplication` class and walks down through every package under it, collecting the classes that carry a job description.",
  "look": "Look at `Account`: it sits in a scanned package and is not hired, because it carries no stereotype. Being in the project is not enough, and neither is being scanned; a class needs both.",
  "legend": [
    { "role": "infra", "label": "package (folder)" },
    { "role": "backend", "label": "becomes a bean" },
    { "role": "neutral", "label": "plain class, not a bean" }
  ],
  "root": { "label": "dev.ledger", "sub": "LedgerApplication", "role": "infra", "mono": true, "children": [
    { "label": "DemoDataLoader", "sub": "@Component", "role": "backend", "mono": true },
    { "label": "account", "role": "infra", "mono": true, "children": [
      { "label": "AccountService", "sub": "@Service", "role": "backend", "mono": true, "accent": true },
      { "label": "InMemory…Repository", "sub": "@Repository", "role": "backend", "mono": true },
      { "label": "Account", "sub": "no annotation", "role": "neutral", "mono": true } ] },
    { "label": "config", "role": "infra", "mono": true, "children": [
      { "label": "LedgerConfig", "sub": "@Configuration", "role": "backend", "mono": true } ] },
    { "label": "support", "role": "infra", "mono": true, "children": [
      { "label": "ReferenceGenerator", "sub": "@Component", "role": "backend", "mono": true } ] }
  ] }
}
```

:::trap Being in the project is not being scanned
The scan starts at the package of the class carrying `@SpringBootApplication`, `dev.ledger`, and goes down. A `@Repository` in a package such as `ledger.storage` or `com.example` compiles, sits in the same jar, and is never found; start-up then fails because nobody can supply it. That is why Spring Boot's documentation recommends keeping the main class in the root package, and why every Ledger class lives under `dev.ledger`. If an assistant creates a class in a package of its own invention, move it.
:::

## Asking for colleagues: constructor injection

Now the officer. Here is `AccountService`, complete:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountService.java
package dev.ledger.account;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Business operations on accounts. Everything it needs arrives through the constructor:
 * the container builds this object AFTER its two dependencies exist and hands them in.
 */
@Service
public class AccountService {

  private final AccountRepository repository;
  private final Clock clock;

  public AccountService(AccountRepository repository, Clock clock) {
    this.repository = repository;
    this.clock = clock;
  }

  public List<Account> listAccounts() {
    return repository.findAll();
  }

  public Optional<Account> findAccount(Long id) {
    return repository.findById(id);
  }

  public Account openAccount(String ownerName, BigDecimal openingBalance) {
    Account account = new Account(ownerName, openingBalance, Instant.now(clock));
    return repository.save(account);
  }
}
```

Only a few lines carry this lesson's idea, and they are the ones to own:

- `@Service` above the class is the job description: hire one of these.
- The constructor is the list of needs: "one `AccountRepository`, one `Clock`". This is **constructor injection**: the container calls this constructor and passes in one bean for each parameter. With a single constructor, Spring needs no further hint about which one to call.
- The two fields are `final`: set once, in the constructor, never `null` afterwards and never swapped. The officer is complete from the moment it exists.
- `Instant.now(clock)`, not `Instant.now()`. Reading the time is a dependency too, and treating it as one is what lets a test freeze it later in this lesson.

The rest is ordinary Java: three methods that ask the repository to list, find or save.

### Asking for a role, not a person

Look at the first parameter's type: `AccountRepository`. It is an interface, not a class. The officer's job description says "an archivist", not "Fred". That is deliberate:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountRepository.java
package dev.ledger.account;

import java.util.List;
import java.util.Optional;

/**
 * What the service needs from storage — and nothing about HOW it is stored. The service depends
 * on this interface; the container decides which implementation to inject.
 */
public interface AccountRepository {

  List<Account> findAll();

  Optional<Account> findById(Long id);

  Account save(Account account);
}
```

Today the archivist is a map in memory, a stand-in for the database that lesson 11 brings. It is the one class carrying `@Repository`, so it is the one the manager hires:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/InMemoryAccountRepository.java
package dev.ledger.account;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Repository;

/**
 * A map pretending to be a database. {@code @Repository} makes it a bean (and marks its role);
 * component scanning finds it because it lives under {@code dev.ledger}.
 */
@Repository
public class InMemoryAccountRepository implements AccountRepository {

  private final Map<Long, Account> accounts = new ConcurrentHashMap<>();
  private final AtomicLong nextId = new AtomicLong(1);

  @Override
  public List<Account> findAll() {
    return new ArrayList<>(accounts.values());
  }

  @Override
  public Optional<Account> findById(Long id) {
    return Optional.ofNullable(accounts.get(id));
  }

  @Override
  public Account save(Account account) {
    if (account.getId() == null) {
      account.assignId(nextId.getAndIncrement());
    }
    accounts.put(account.getId(), account);
    return account;
  }
}
```

You do not need to study its body. It hands out ids 1, 2, 3 like a database would, and its map and counter are of the kinds that stay correct when many requests use the one repository at the same moment. When lesson 11 replaces this class with a real database, `AccountService` will not change, because it never named this class. In Python terms, the interface is a `Protocol`: the officer depends on "anything with `findAll`, `findById` and `save`".

The thing being stored, `Account`, is plain data. It carries no stereotype and is not a bean: there is one per customer, created by the service when an account is opened, not one per application.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/Account.java
package dev.ledger.account;

import java.math.BigDecimal;
import java.time.Instant;

/** A bank account. Plain Java for now — it becomes a JPA entity in lesson 11. */
public class Account {

  private Long id;
  private String ownerName;
  private BigDecimal balance;
  private Instant openedAt;

  protected Account() {
    // frameworks (and later JPA) need a no-arg constructor
  }

  public Account(String ownerName, BigDecimal openingBalance, Instant openedAt) {
    this.ownerName = ownerName;
    this.balance = openingBalance;
    this.openedAt = openedAt;
  }

  public Long getId() {
    return id;
  }

  /** Only the repository hands out identities. Package-private on purpose. */
  void assignId(Long id) {
    this.id = id;
  }

  public String getOwnerName() {
    return ownerName;
  }

  public BigDecimal getBalance() {
    return balance;
  }

  public Instant getOpenedAt() {
    return openedAt;
  }
}
```

Treat it as given. The balance is a `BigDecimal`, Java's exact decimal number, because money must never be a rounded estimate; lesson 14 is about that. The empty `protected` constructor and the comment about JPA are for lesson 11's database.

### How the manager matches a need to a bean

The container matches each constructor parameter **by type**. For the parameter `AccountRepository repository`, it looks through the roster for beans of that type, and it needs exactly one. `InMemoryAccountRepository` implements the interface, so it counts.

```diagram
{
  "figure": "4.4",
  "type": "boxes",
  "width": 520,
  "caption": "Every arrow is a constructor parameter, and the container satisfies each one by finding the single bean of that type.",
  "look": "Look at the crimson arrow: `AccountService` asks for the interface, and the container hands it `InMemoryAccountRepository` because it is the only bean of that type. When lesson 11 replaces that box, the arrow from the service does not move.",
  "legend": [
    { "role": "backend", "label": "a bean" },
    { "role": "build", "label": "where a bean comes from" },
    { "box": "dashed", "label": "an interface, not a bean" }
  ],
  "nodes": [
    { "id": "loader", "label": "DemoDataLoader", "sub": "@Component", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 170, "h": 44 },
    { "id": "svc", "label": "AccountService", "sub": "@Service", "role": "backend", "mono": true, "x": 0, "y": 130, "w": 170, "h": 44 },
    { "id": "repoI", "label": "AccountRepository", "sub": "interface", "mono": true, "dashed": true, "x": 300, "y": 130, "w": 200, "h": 44 },
    { "id": "repo", "label": "InMemoryAccountRepository", "sub": "@Repository", "role": "backend", "mono": true, "x": 270, "y": 260, "w": 250, "h": 44 },
    { "id": "clock", "label": "Clock", "sub": "systemUTC()", "role": "backend", "mono": true, "x": 0, "y": 260, "w": 170, "h": 44 },
    { "id": "cfg", "label": "LedgerConfig.clock()", "sub": "@Bean method", "role": "build", "mono": true, "x": 0, "y": 370, "w": 170, "h": 44 }
  ],
  "edges": [
    { "from": "loader", "to": "svc", "label": "needs" },
    { "from": "svc", "to": "repoI", "label": "needs (by type)", "style": "accent" },
    { "from": "repo", "to": "repoI", "label": "implements", "style": "muted" },
    { "from": "svc", "to": "clock", "label": "needs" },
    { "from": "cfg", "to": "clock", "label": "returns", "style": "muted" }
  ]
}
```

:::worked None, one, or two candidates
The container needs exactly one bean of each parameter's type. What happens to `AccountService`'s first parameter in each of these three situations?

**Solution.** Count the beans of type `AccountRepository` on the roster:

| Situation | Candidates | What start-up printed when we ran it |
|---|---|---|
| as written | 1 (`inMemoryAccountRepository`) | starts normally |
| `@Repository` deleted | 0 | `Parameter 0 of constructor in dev.ledger.account.AccountService required a bean of type 'dev.ledger.account.AccountRepository' that could not be found.` |
| a second `@Repository` class added | 2 | `… required a single bean, but 2 were found: - inMemoryAccountRepository … - otherAccountRepository …` |

"Parameter 0" is the first parameter; counting starts at zero. Both failures happen during start-up, before Tomcat accepts a single request, under the banner `APPLICATION FAILED TO START` that lesson 01's port trap showed. That is the point of the manager hiring everyone up front: a missing colleague is found on opening day, not by the first customer.
:::

## Things you cannot label: `@Configuration` and `@Bean`

The second parameter is a `Clock`. That class is part of Java itself (`java.time.Clock`); you cannot open its source and pin `@Component` on it. For a type you do not own, you write a recipe instead: a method that builds one, in a class marked as holding such recipes.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerConfig.java
package dev.ledger.config;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Beans for types we do not own. We cannot put {@code @Component} on {@code java.time.Clock},
 * so we describe how to build one in a {@code @Bean} method instead.
 */
@Configuration(proxyBeanMethods = false)
public class LedgerConfig {

  @Bean
  public Clock clock() {
    return Clock.systemUTC();
  }
}
```

In the branch, the manager cannot pin a job description on a clock from a supplier; instead the manager's notebook says "buy one of these, like so". **`@Configuration`** marks the notebook: a class whose purpose is to hold such recipes. **`@Bean`** on a method says "call this once and put what it returns on the roster".

The bean is named after the method, `clock`, and what the method returns is the real clock of the machine, in UTC. The setting in brackets after `@Configuration` is a performance option that matters only when recipes call each other; treat it as boilerplate and look it up when you need it.

:::yourturn Where the clock comes from
(a) A colleague puts `@Component` on a class of their own that wraps `Clock` and deletes `LedgerConfig`. Does that work? (b) You delete `LedgerConfig.java` and start the server. Predict which parameter the error names.
---
(a) Only if `AccountService` then asks for that wrapper class instead of `Clock`. The container matches by type: a bean of type `ClockWrapper` is not a bean of type `Clock`. As written, the service still asks for a `Clock`, and nothing on the roster is one. (b) When we ran it: `Parameter 1 of constructor in dev.ledger.account.AccountService required a bean of type 'java.time.Clock' that could not be found.`, followed by `Consider defining a bean of type 'java.time.Clock' in your configuration.` Parameter 1 is the second parameter. Put the file back afterwards (`git checkout -- ledger-app/src/main/java/dev/ledger/config/LedgerConfig.java` from `apps/ledger-api`).
:::

## What happens inside `SpringApplication.run`

You now have every piece, so lesson 01's one line of `main` can be opened. When the JVM calls `main`, and `main` calls `SpringApplication.run(LedgerApplication.class, args)`, Spring Boot does the following, in this order:

1. **Create an empty context.** Because the web starter is present, it creates a context that can serve web requests.
2. **Read every job description, build nothing.** The scan collects your stereotype classes and `@Bean` methods; auto-configuration adds Boot's ready-made ones. Each becomes a **bean definition**: a recipe, not yet an object. This is the roster as a list of names.
3. **Prepare the web server.** Tomcat is set up on its port, and the context is handed to it. The log line `Root WebApplicationContext: initialization completed` marks this moment, before any of your beans exists: "Root" because it is the one context of this application (older Spring web applications could have several), and "WebApplicationContext" because it is the web-serving kind from step 1.
4. **Hire everyone, in dependency order.** For each bean it keeps permanently (a singleton, in the words of the section on scopes below) the container reads the constructor, builds what it needs first, then calls the constructor. Nobody wrote the order down; it falls out of Figure 4.4's arrows. The clock and the repository need nothing, so they come first; the service next; `DemoDataLoader`, which needs the service, last. After each bean is built, its "first-day" method runs, if it has one (`@PostConstruct`, the last section of this lesson).
5. **Open the window.** Tomcat starts listening.
6. **Announce it** with the line `Started LedgerApplication in … seconds`.
7. **Run the opening-day tasks.** Every bean of a particular kind, a runner, gets one method called; the last section of this lesson writes one.

```diagram
{
  "figure": "4.5",
  "type": "sequence",
  "width": 520,
  "caption": "Inside `SpringApplication.run`: the context reads every recipe, Tomcat is prepared, the beans are built in dependency order, the port opens, and only then do the start-up tasks run.",
  "look": "Look at message 4, in crimson: the only step in which your constructors run. Everything before it reads recipes; everything after it uses finished objects.",
  "legend": [
    { "role": "backend", "label": "your code and Spring" },
    { "role": "infra", "label": "Tomcat" }
  ],
  "actors": [
    { "id": "main", "label": "your main", "role": "backend" },
    { "id": "boot", "label": "Spring Boot", "role": "backend" },
    { "id": "ctx", "label": "container", "role": "backend" },
    { "id": "tc", "label": "Tomcat", "role": "infra" },
    { "id": "beans", "label": "your beans", "role": "backend" }
  ],
  "messages": [
    { "from": "main", "to": "boot", "label": "run(…)", "mono": true, "step": 1 },
    { "from": "boot", "to": "ctx", "label": "read recipes", "step": 2 },
    { "from": "ctx", "to": "tc", "label": "prepare :8080", "step": 3 },
    { "from": "ctx", "to": "beans", "label": "construct, inject", "step": 4, "style": "accent" },
    { "from": "ctx", "to": "tc", "label": "start", "step": 5 },
    { "from": "boot", "to": "beans", "label": "runners: run()", "mono": true, "step": 6 }
  ]
}
```

Here is the start-up log of this lesson's finished server, cut to the lines from Spring and from Ledger's beans (on a spare port we chose for our run; yours says 8080):

```terminal
INFO … o.s.boot.tomcat.TomcatWebServer          : Tomcat initialized with port 18030 (http)
INFO … b.w.c.s.WebApplicationContextInitializer : Root WebApplicationContext: initialization completed in 303 ms
INFO … dev.ledger.DemoDataLoader                : DemoDataLoader wired — waiting for the context to finish starting
INFO … o.s.boot.tomcat.TomcatWebServer          : Tomcat started on port 18030 (http) with context path '/'
INFO … dev.ledger.LedgerApplication             : Started LedgerApplication in 0.641 seconds (process running for 0.796)
INFO … dev.ledger.DemoDataLoader                : Seeded 2 demo accounts
```

Match each line to a step: Tomcat prepared (3), the context handed over (3), `DemoDataLoader` built with its service in hand (4), the port open (5), start-up over (6), the seeding task (7). Lesson 01's start-up table is the same story with fewer actors.

## Why it pays: testing without the manager

Here is the reason dependency injection is worth more than tidiness. A class that never builds its own colleagues can be built by anyone, with any colleagues. The course gave you two tests with this lesson, and they show both sides.

The first, `AccountServiceTest`, has no Spring in it at all. Its first three lines are a composition root of its own:

```java apps/ledger-api/ledger-app/src/test/java/dev/ledger/account/AccountServiceTest.java (excerpt)
  private final AccountRepository repository = mock(AccountRepository.class);
  private final Clock clock = Clock.fixed(FROZEN, ZoneOffset.UTC);
  private final AccountService service = new AccountService(repository, clock);
```

`mock(…)` comes from Mockito, the testing library lesson 02's test starter brought: it creates a stand-in archivist whose answers the test scripts ("when asked to save, hand back what you were given"). Lesson 05 shows how a test writes such a script; the rest of Mockito is lookup. `Clock.fixed(…)` is a clock stopped at `2026-01-15T10:00:00Z`, so the test can check the exact opening time. The test plays the manager itself, in three lines, by calling the constructor. That is possible only because the service takes everything through its constructor.

The second, `BeanWiringTest`, is a `@SpringBootTest` like lesson 02's test: it starts the whole application and asks the roster questions (Is there an `AccountService`? Is it the same object twice? Were Alice and Bob seeded?). Both are useful. They differ in cost. On our run:

| Test class | What starts | Really | If the first took one minute |
|---|---|---|---|
| `AccountServiceTest`, 3 tests | nothing but the class | 0.049 s | 1 minute |
| `BeanWiringTest`, 4 tests | the whole application | 1.111 s | about 23 minutes |

The gap only grows: from lesson 11 on, starting the application also starts a database.

```diagram
{
  "figure": "4.6",
  "type": "compare",
  "width": 520,
  "caption": "The same constructor serves both tests: the container calls it in one, the test calls it in the other.",
  "look": "Look at the left side: there is no container in it at all. The test plays the manager with three lines, which is only possible because `AccountService` takes everything through its constructor.",
  "legend": [
    { "role": "backend", "label": "a real bean" },
    { "role": "build", "label": "a test stand-in" }
  ],
  "left": { "title": "AccountServiceTest · 0.049 s", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "the test", "x": 60, "y": 0, "w": 120, "h": 34 },
    { "id": "s", "label": "AccountService", "role": "backend", "mono": true, "accent": true, "x": 40, "y": 70, "w": 160, "h": 36 },
    { "id": "m", "label": "mock repo", "role": "build", "x": 0, "y": 140, "w": 110, "h": 34 },
    { "id": "c", "label": "fixed clock", "role": "build", "x": 130, "y": 140, "w": 110, "h": 34 } ],
    "edges": [ { "from": "t", "to": "s", "label": "new" }, { "from": "m", "to": "s" }, { "from": "c", "to": "s" } ] } },
  "right": { "title": "BeanWiringTest · 1.111 s", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "ApplicationContext", "mono": true, "x": 30, "y": 0, "w": 180, "h": 34 },
    { "id": "s", "label": "AccountService", "role": "backend", "mono": true, "x": 40, "y": 70, "w": 160, "h": 36 },
    { "id": "m", "label": "InMemory…Repository", "role": "backend", "mono": true, "x": 0, "y": 140, "w": 140, "h": 34 },
    { "id": "c", "label": "Clock", "role": "backend", "mono": true, "x": 160, "y": 140, "w": 80, "h": 34 } ],
    "edges": [ { "from": "t", "to": "s", "label": "builds" }, { "from": "m", "to": "s" }, { "from": "c", "to": "s" } ] } }
}
```

### `@Autowired`, and why it stays out of your classes

Both `@SpringBootTest` tests receive the context through a field marked `@Autowired`: "container, fill this field after you create the object". Spring can do the same to ordinary classes, filling private fields with no constructor at all. Tests are the one place where that is the norm, because JUnit, not Spring, creates the test object, so there is no constructor for Spring to call. In your own classes, this course uses constructors only, and the lesson's `di-style` check enforces it.

:::yourturn Field injection, as an assistant might write it
An assistant offers this shorter version of the service: no constructor, and `@Autowired private AccountRepository repository;` plus the same for the clock. It compiles and the application starts. (a) How would `AccountServiceTest` hand it a mock? (b) What can the fields no longer be? (c) Which check of this lesson fails?
---
(a) It could not, with plain Java: there is no constructor to call and the fields are private. It would need the whole container, which is the slow test, or reflection tricks. (b) `final`: a final field must be set in a constructor, and Spring fills these only after construction, so for a moment the object exists half-made. (c) The `di-style` check, which rejects `@Autowired` in main code and wants `private final` fields set in the constructor. Spring's own documentation recommends constructor injection for exactly these reasons: it "ensures that required dependencies are not `null`" and returns components "in a fully initialized state".
:::

## Permanent staff and temps: scopes

By default the manager hires exactly one of each: one `AccountService` for the whole application, shared by every class that asks. Such a bean is a **singleton**. That suits the officer, who keeps nothing about any one customer between calls; everyone can share the same one.

Some objects should not be shared. Ledger will stamp each transfer with a human-readable reference such as `LDG-3F2A-1`, and the class that makes them keeps a counter. Two transfers sharing one counter is fine; two different jobs that want their own series are not. For that, the manager hires a temp: a fresh one for every request, never kept on the roster. Spring calls that the **prototype** scope. The **scope** of a bean says how many instances exist:

| Scope | How many | Declared with |
|---|---|---|
| singleton (the default) | one per container | nothing |
| prototype | a new one every time one is asked for | `@Scope("prototype")` |

(Two more scopes, one instance per HTTP request and one per user session, exist for web applications; Ledger does not use them, so they are lookup.)

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/support/ReferenceGenerator.java
package dev.ledger.support;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

/**
 * Generates human-readable references such as {@code LDG-3F2A-1}.
 *
 * <p>Deliberately {@code prototype}-scoped: every {@code getBean} / injection point gets its OWN
 * instance with its own prefix and counter. Contrast with the default singleton scope, where the
 * whole application shares one object. (Lesson 15 uses an {@code ObjectProvider} to request a fresh
 * one per transfer.)
 */
@Component
@Scope("prototype")
public class ReferenceGenerator {

  private static final Logger log = LoggerFactory.getLogger(ReferenceGenerator.class);

  private final String prefix = "LDG-" + Integer.toHexString(ThreadLocalRandom.current().nextInt(0x1000, 0xFFFF)).toUpperCase();
  private final AtomicInteger counter = new AtomicInteger();

  @PostConstruct
  void initialised() {
    log.info("ReferenceGenerator ready (prefix {})", prefix);
  }

  public String next() {
    return prefix + "-" + counter.incrementAndGet();
  }

  /** The container never calls this for prototype beans — it hands them out and forgets them. */
  @PreDestroy
  void destroyed() {
    log.info("ReferenceGenerator {} destroyed", prefix);
  }
}
```

The two lines to own are `@Component` (hire it) and `@Scope("prototype")` (as a temp). Each instance picks a random four-character prefix and counts from 1.

The two lines about logging make the class write to the start-up log you have been reading; how logging is set up is lookup. The two methods with annotations above them are the subject of the next section.

`BeanWiringTest` asks the roster for a `ReferenceGenerator` twice and for `AccountService` twice, and checks that the generators differ and the services do not. Its log on our run showed the two temps arriving:

```terminal
INFO … dev.ledger.support.ReferenceGenerator    : ReferenceGenerator ready (prefix LDG-5139)
INFO … dev.ledger.support.ReferenceGenerator    : ReferenceGenerator ready (prefix LDG-BF9D)
```

```diagram
{
  "figure": "4.7",
  "type": "compare",
  "width": 520,
  "caption": "Two requests for a singleton return the same object; two requests for a prototype build two objects that never meet.",
  "look": "Look at the two prefixes on the right, from a real test run: each request ran the constructor again. The container keeps no record of either temp afterwards.",
  "legend": [ { "role": "backend", "label": "a bean instance" } ],
  "left": { "title": "singleton: AccountService", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "getBean", "sub": "call 1", "mono": true, "x": 0, "y": 0, "w": 84, "h": 40 },
    { "id": "b", "label": "getBean", "sub": "call 2", "mono": true, "x": 0, "y": 86, "w": 84, "h": 40 },
    { "id": "s", "label": "AccountService", "sub": "one instance", "role": "backend", "mono": true, "x": 140, "y": 40, "w": 120, "h": 42 } ],
    "edges": [ { "from": "a", "to": "s", "label": "same" }, { "from": "b", "to": "s", "label": "same" } ] } },
  "right": { "title": "prototype: ReferenceGenerator", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "getBean", "sub": "call 1", "mono": true, "x": 0, "y": 0, "w": 84, "h": 40 },
    { "id": "b", "label": "getBean", "sub": "call 2", "mono": true, "x": 0, "y": 86, "w": 84, "h": 40 },
    { "id": "p1", "label": "LDG-5139", "sub": "next(): LDG-5139-1", "role": "backend", "mono": true, "x": 140, "y": 0, "w": 120, "h": 42 },
    { "id": "p2", "label": "LDG-BF9D", "sub": "next(): LDG-BF9D-1", "role": "backend", "mono": true, "accent": true, "x": 140, "y": 84, "w": 120, "h": 42 } ],
    "edges": [ { "from": "a", "to": "p1", "label": "new" }, { "from": "b", "to": "p2", "label": "new" } ] } }
}
```

:::trap A temp handed to permanent staff is not a fresh temp per use
Injection happens once, when the singleton is built. If `AccountService` asked for a `ReferenceGenerator` in its constructor, it would receive one temp on its first day and keep it, counter and all, for the life of the application. "A new one every time" means every time the container is asked, and a constructor asks once. Lesson 15 shows how a singleton asks the container afresh for each transfer.
:::

:::yourturn References for Alice and Bob
Suppose `AccountService` took a `ReferenceGenerator` as a third constructor parameter and stamped `generator.next()` on every account it opened. At start-up, Alice's account is opened, then Bob's. (a) What do their two references have in common, and what differs? (b) How many `ReferenceGenerator ready` lines would start-up print?
---
(a) The same prefix, with counters 1 and 2: for example `LDG-5139-1` for Alice and `LDG-5139-2` for Bob. The singleton service was built once and received one generator. (b) One, printed while the service was being built. This is the trap above made concrete. (Reasoned from Spring's scope rules, not run: do not make this change to your code.)
:::

## First day and opening time: lifecycle hooks

Alice and Bob still need accounts when the server starts. Doing it in a constructor would be a mistake: during step 4 of the start-up, other beans may not exist yet. Spring gives a bean two later moments to act, and the class that seeds the demo data uses both, on purpose:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java
package dev.ledger;

import dev.ledger.account.AccountService;
import jakarta.annotation.PostConstruct;
import java.math.BigDecimal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Seeds two demo accounts once the application has started.
 *
 * <p>Two lifecycle hooks, on purpose: {@code @PostConstruct} runs as soon as THIS bean is wired
 * (the context is not finished yet, so do no real work here); {@code run(...)} runs after the whole
 * context is ready — the right moment to touch other beans.
 */
@Component
public class DemoDataLoader implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(DemoDataLoader.class);

  private final AccountService accounts;

  public DemoDataLoader(AccountService accounts) {
    this.accounts = accounts;
  }

  @PostConstruct
  void initialised() {
    log.info("DemoDataLoader wired — waiting for the context to finish starting");
  }

  @Override
  public void run(ApplicationArguments args) {
    if (accounts.listAccounts().isEmpty()) {
      accounts.openAccount("Alice", new BigDecimal("100.00"));
      accounts.openAccount("Bob", new BigDecimal("50.00"));
      log.info("Seeded 2 demo accounts");
    }
  }
}
```

- **`@PostConstruct`** marks a method that runs once, right after this bean has been built and handed its colleagues: the first-day orientation. The rest of the staff may still be arriving, so it does nothing real; here it only logs.
- **`ApplicationRunner`** is a Spring Boot interface with one method, `run`. Every bean that implements it is called after the whole context is complete and the port is open: the opening-day task. This is where seeding belongs. (Its parameter carries the command-line arguments; Ledger ignores it.)
- **`@PreDestroy`**, seen in `ReferenceGenerator`, marks a method that runs when the container shuts down: the leaving party. The container holds one for singletons only; temps are handed out and forgotten, so it never runs for them.

So a singleton's life is: constructor with its colleagues, then `@PostConstruct`, then (once everyone is ready) any runner's `run`, and at shutdown `@PreDestroy`. The annotations come from the `jakarta.annotation` package, Java's standard home for them.

```diagram
{
  "figure": "4.8",
  "type": "timeline",
  "width": 520,
  "caption": "`@PostConstruct` runs while the context is still being built; `ApplicationRunner.run` waits until it is complete and the port is open.",
  "look": "Look at the gap between the two `DemoDataLoader` segments: Tomcat starts and the context completes in between. Seeding in the second segment is safe because every bean, the service included, is finished by then.",
  "legend": [ { "role": "backend", "label": "a Ledger bean" }, { "role": "infra", "label": "Spring Boot and Tomcat" } ],
  "rows": [
    { "label": "DemoDataLoader", "mono": true, "segments": [ { "from": 1, "to": 2.2, "label": "wired", "role": "backend" }, { "from": 6, "to": 7.6, "label": "Seeded", "role": "backend", "accent": true } ] },
    { "label": "Tomcat", "segments": [ { "from": 2.6, "to": 4.4, "label": "started", "role": "infra" } ] },
    { "label": "context", "segments": [ { "from": 0, "to": 5.6, "label": "building", "role": "infra" } ] }
  ],
  "markers": [ { "t": 5.6, "label": "Started" } ],
  "ticks": [ { "t": 0, "label": "run()" }, { "t": 7.6, "label": "" } ],
  "axis": "start-up order (not to scale)"
}
```

```diagram
{
  "figure": "4.9",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The whole start-up as three snapshots: recipes only, then beans built in the order their constructors demand, then the opening-day task changes the data.",
  "look": "Look at `AccountService` in (b): it is built only after both beans it needs exist. In (c) no bean changes; only the repository's contents do.",
  "legend": [
    { "role": "backend", "label": "a bean (the object exists)" },
    { "box": "dashed", "label": "a definition only" },
    { "line": "dashed", "label": "a need, not yet met" }
  ],
  "panels": [
    { "title": "(a) step 2: recipes read, nothing built", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 120, "h": 36 },
      { "id": "repo", "label": "InMemoryAccountRepository", "mono": true, "dashed": true, "x": 290, "y": 0, "w": 230, "h": 36 },
      { "id": "svc", "label": "AccountService", "mono": true, "dashed": true, "x": 150, "y": 90, "w": 170, "h": 36 },
      { "id": "loader", "label": "DemoDataLoader", "mono": true, "dashed": true, "x": 150, "y": 180, "w": 170, "h": 36 } ],
      "edges": [
        { "from": "svc", "to": "clock", "label": "needs", "style": "dashed" },
        { "from": "svc", "to": "repo", "label": "needs", "style": "dashed" },
        { "from": "loader", "to": "svc", "label": "needs", "style": "dashed" } ] } },
    { "title": "(b) step 4: built in dependency order, then `@PostConstruct`", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 120, "h": 36 },
      { "id": "repo", "label": "InMemoryAccountRepository", "sub": "empty map", "role": "backend", "mono": true, "x": 290, "y": 0, "w": 230, "h": 40 },
      { "id": "svc", "label": "AccountService", "sub": "new AccountService(repo, clock)", "role": "backend", "mono": true, "accent": true, "x": 130, "y": 90, "w": 210, "h": 40 },
      { "id": "loader", "label": "DemoDataLoader", "sub": "@PostConstruct: wired", "role": "backend", "mono": true, "x": 130, "y": 180, "w": 210, "h": 40 } ],
      "edges": [
        { "from": "clock", "to": "svc", "label": "injected" },
        { "from": "repo", "to": "svc", "label": "injected" },
        { "from": "svc", "to": "loader", "label": "injected" } ] } },
    { "title": "(c) step 7: context ready, `run()`", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 120, "h": 36 },
      { "id": "repo", "label": "InMemoryAccountRepository", "sub": "Alice 100.00 · Bob 50.00", "role": "backend", "mono": true, "accent": true, "x": 290, "y": 0, "w": 230, "h": 40 },
      { "id": "svc", "label": "AccountService", "role": "backend", "mono": true, "x": 130, "y": 90, "w": 210, "h": 40 },
      { "id": "loader", "label": "DemoDataLoader", "sub": "run(): Seeded 2 demo accounts", "role": "backend", "mono": true, "x": 130, "y": 180, "w": 210, "h": 40 } ],
      "edges": [
        { "from": "loader", "to": "svc", "label": "openAccount ×2", "step": 1 },
        { "from": "svc", "to": "repo", "label": "save", "step": 2 } ] } }
  ]
}
```

:::tryit Find the missing generator
**Predict first.** Once your task is done, you will start the server and, separately, run this lesson's tests. How many `ReferenceGenerator ready` lines will each print, and will the prefixes be the same between runs?

**Where to look.** The lines whose middle column names `ReferenceGenerator`. The server prints none: nothing asks for a generator, and a temp that nobody requests is never hired. The test run prints two, with different prefixes (ours are in Figure 4.7), and they change on every run because they are random.

In the server's log, also check the order Figure 4.8 draws: the `wired` line before Tomcat starts, the `Seeded` line after start-up is over.
:::

:::tryit With your assistant: read a wiring error
**Predict first.** Remove `@Repository` from `InMemoryAccountRepository`, start the server, and paste the `APPLICATION FAILED TO START` block to your assistant with "what is wrong?". Before reading the answer, decide from the Worked example which class is missing from the roster and why.

**Where to look.** A good answer says no bean of type `AccountRepository` exists and points at the missing stereotype on the implementation. Be wary of two plausible wrong fixes: putting `@Repository` on the interface (Spring does not create beans from an interface written this way) and adding `@Autowired` somewhere (the need was understood; nobody can supply it). Put `@Repository` back and confirm the server starts.
:::

## Your task

:::recipe Give the server its first staff
Work in `practice/` with the IDE tab's terminal (lesson 00, "How you work in this course").

1. Start the lesson. Open the Build tab and press Start lesson in its Task tab. This adds two test files, `ledger-app/src/test/java/dev/ledger/BeanWiringTest.java` and `ledger-app/src/test/java/dev/ledger/account/AccountServiceTest.java`. Read them; never edit them.

2. Move into the server folder, where every command below runs (skip this if your terminal is already there):

   ```bash
   cd apps/ledger-api
   ```

3. Run `./mvnw test`. This compiles and runs the tests; expect `BUILD FAILURE` with `cannot find symbol` during `testCompile`: the tests mention classes that do not exist yet.

4. Create the folders for the new packages:

   ```bash
   mkdir -p ledger-app/src/main/java/dev/ledger/account ledger-app/src/main/java/dev/ledger/config ledger-app/src/main/java/dev/ledger/support
   ```

5. In `ledger-app/src/main/java/dev/ledger/account/`, create four files, each with exactly the listing of the same name in this lesson: `Account.java` and `AccountRepository.java` (given; paste them), then `InMemoryAccountRepository.java` and `AccountService.java`. In the last two, check the lines that carry the idea: `@Repository` and `implements AccountRepository` on the first; `@Service`, the two `private final` fields and the constructor on the second.

6. In `ledger-app/src/main/java/dev/ledger/config/`, create `LedgerConfig.java` with the listing from "Things you cannot label". This puts the clock on the roster.

7. In `ledger-app/src/main/java/dev/ledger/support/`, create `ReferenceGenerator.java` with the listing from "Permanent staff and temps". Keep its log message exactly as written; the test looks for `ReferenceGenerator ready`.

8. In `ledger-app/src/main/java/dev/ledger/` (beside `LedgerApplication.java`), create `DemoDataLoader.java` with the listing from "First day and opening time". This seeds Alice with 100.00 and Bob with 50.00 at start-up.

9. Run this lesson's tests:

   ```bash
   ./mvnw test -Dgroups=lesson-04
   ```

   This runs only the tests tagged for this lesson (how, lesson 08). Expect `Tests run: 4` for `BeanWiringTest`, `Tests run: 3` for `AccountServiceTest`, `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0` and `BUILD SUCCESS`.

10. Start the server with `./mvnw -pl ledger-app spring-boot:run` and read its log for `DemoDataLoader wired`, `Tomcat started on port 8080` and `Seeded 2 demo accounts`, in that order. Stop it with Ctrl+C.

11. Press **Check my work** at the top of the lesson. The checks run the two tests and confirm the classes use constructor injection, the stereotypes and the `@Bean` clock, with no `@Autowired` fields. (From a terminal: `npm run check -- 04` in the course folder.)
:::

## Takeaways

1. Spring's container is the branch manager: `@SpringBootApplication` makes it scan `dev.ledger` and below for classes carrying a stereotype (`@Component`, `@Service`, `@Repository`) and read `@Bean` methods for types you cannot label; every object it builds is a bean, listed in the `ApplicationContext`.
2. A class asks for its colleagues in its constructor, and the container supplies exactly one bean of each parameter's type, building them in dependency order during `SpringApplication.run`; a missing or doubled bean stops start-up, and because nothing is built with `new` inside the class, a test can build it by hand with stand-ins and no Spring at all.
3. Beans are singletons unless declared otherwise, while a prototype is built afresh each time the container is asked; `@PostConstruct` runs right after a bean is built, `ApplicationRunner.run` after the whole context is ready, which is where start-up work such as seeding belongs.

## Suggested reading

- [Spring Framework — Introduction to the IoC container and beans](https://docs.spring.io/spring-framework/reference/core/beans/introduction.html): the official definitions of inversion of control, dependency injection and a bean; two short pages.
- [Spring Boot — Using the @SpringBootApplication annotation](https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html): the three annotations it stands for, in the documentation's words.
- [Spring Framework — Dependency injection](https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html): constructor injection and why the Spring team prefers it; read the first section.
- [Spring Framework — Classpath scanning and stereotypes](https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html): what each stereotype means; skim, the table of contents is the useful part.
- [Spring Framework — @Bean and @Configuration](https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html): recipes for types you do not own.
- [Spring Framework — Bean scopes](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html): the scope table, and "Singleton Beans with Prototype-bean Dependencies" for this lesson's trap.
- [Spring Framework — Lifecycle callbacks](https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html) and [Spring Boot — ApplicationRunner](https://docs.spring.io/spring-boot/reference/features/spring-application.html): when `@PostConstruct`, runners and `@PreDestroy` are called; look up, do not read through.
