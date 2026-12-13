---
id: "03"
slug: "03-beans-and-di"
title: "Inversion of Control: beans, the ApplicationContext and DI"
phase: 1
minutes: 75
concepts:
  - { name: "Spring Framework — Introduction to the IoC container and beans", url: "https://docs.spring.io/spring-framework/reference/core/beans/introduction.html" }
  - { name: "Spring Framework — Dependency injection", url: "https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html" }
  - { name: "Spring Framework — Bean scopes", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html" }
  - { name: "Spring Framework — Customizing the nature of a bean (lifecycle callbacks)", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html" }
  - { name: "Spring Framework — Classpath scanning and stereotypes", url: "https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html" }
  - { name: "Spring Framework — @Bean and @Configuration", url: "https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html" }
  - { name: "Spring Boot — Spring beans and dependency injection", url: "https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html" }
  - { name: "Spring Boot — Structuring your code", url: "https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html" }
  - { name: "Spring Boot — ApplicationRunner and CommandLineRunner", url: "https://docs.spring.io/spring-boot/reference/features/spring-application.html" }
files:
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountRepository.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/InMemoryAccountRepository.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/support/ReferenceGenerator.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java"
prereqs: ["02"]
figures: 5
---

:::questions
1. **Nobody calls new.** Search Ledger's main code for `new AccountService(`: there is no hit. Yet when the app starts, an `AccountService` exists, holding a repository and a clock. Who built it, and how did it know to build the repository first?
2. **Same, and not the same.** `BeanWiringTest` asks the container for `AccountService` twice and gets one object. It asks for `ReferenceGenerator` twice and gets two, which logged the prefixes `LDG-6AAF` and `LDG-EC88`. What makes the difference?
3. **0.055 s and 0.937 s.** `AccountServiceTest` checks the service in 0.055 s with no Spring at all; `BeanWiringTest` needs 0.937 s. Which design choice makes the fast test possible?

*Write a guess for each before you read on. The first answer is a constructor read as a shopping list. The second is one annotation. The third is the same constructor, called by you.*
:::

At the end of lesson 02 Ledger's backend was a running Tomcat with an empty application context: component scanning found only `LedgerApplication`, and every request got a JSON 404. This lesson gives the context Ledger's first real objects. Alice and Bob get accounts (100.00 and 50.00), stored in memory by a repository and opened through a service, and a small helper generates transaction references. None of it is reachable over HTTP yet; lesson 04 adds the controller. The example carried through the lesson is one object, `AccountService`, and the question of who builds it, who it receives, and when.

## Wiring by hand works until the graph grows

`AccountService` opens accounts. To do that it needs somewhere to store them and a clock to stamp the opening time. The obvious way to get both is to build them where they are needed, in `main()`:

```java
Clock clock = Clock.systemUTC();
AccountRepository repository = new InMemoryAccountRepository();
AccountService service = new AccountService(repository, clock);
```

This is the **composition root** of a program: the one place that creates its objects in dependency order and connects them. Python programs have one too, often hidden in a module-level `app = create_app()`. It works for three objects. It stops working as the graph grows: every new class means another line in the right position, the production and test versions of the graph must be written twice, and nothing stops a class deep inside from quietly calling `new` on its own collaborators, after which no test can replace them.

Spring takes the composition root away from you. The **`ApplicationContext`** (the container) creates the objects and hands each one its collaborators; your classes only declare, in their constructors, what they need. Handing collaborators in from outside is **dependency injection** (DI); the framework, not your code, deciding when objects are created is **inversion of control** (IoC). An object the container creates and manages is a **bean**.

:::keyidea A class asks; the container decides
A class lists what it needs in its constructor and never builds its own collaborators, like a new teller who is handed a till, a stamp and the vault keys rather than hiring the vault keeper. Change what the container hands over (a JPA repository instead of a map, a frozen clock instead of the system clock) and the class does not change.
:::

Here is the service. Its only constructor is the shopping list:

```java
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

The fields are `final`: set once in the constructor, never `null`, never swapped. The opening time comes from `Instant.now(clock)`, not `Instant.now()`, because time is a dependency too and a test will want to freeze it. With a single constructor Spring needs no `@Autowired` annotation to know which one to call. `AccountRepository` is an interface, so the service says what it needs from storage and nothing about how storage works:

```java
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

The method names are the ones Spring Data JPA will generate in lesson 09, when a database replaces today's implementation, a map pretending to be a database:

```java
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

One repository serves every request, from many threads at once, hence `ConcurrentHashMap` and `AtomicLong`; ids count 1, 2, 3 like a database sequence. `Account` itself is plain data and not a bean: there is one per customer, created by the service, not one per application. Its listing, with the class Javadoc omitted:

```java
package dev.ledger.account;

import java.math.BigDecimal;
import java.time.Instant;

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

Money is `BigDecimal`, never `double`, because `0.1 + 0.2` must equal `0.3` in a bank.

## The container reads constructors as a shopping list

How does the container find these classes, and in what order does it build them? Startup proceeds in stages:

1. **Scan.** `@SpringBootApplication` includes `@ComponentScan`, which searches `dev.ledger` and its sub-packages for classes carrying a **stereotype** annotation: `@Component`, or one of its role-specific forms `@Service`, `@Repository`, `@Controller`. Each becomes a **bean definition**, a recipe; nothing is built yet.
2. **Add `@Bean` methods.** Classes you cannot annotate need a recipe written out, described next.
3. **Build in dependency order.** For each bean the container reads the constructor's parameter types, finds the one bean of each type, builds those first, then calls the constructor.
4. **Initialise.** Each bean's `@PostConstruct` method, if it has one, runs once its dependencies are set.
5. **Run startup code.** When the context is complete, every `ApplicationRunner` bean's `run()` is called.

`java.time.Clock` is a JDK class: you cannot put `@Component` on it. A **`@Configuration`** class supplies the recipe instead, in a **`@Bean`** method whose return value becomes a bean named after the method:

```java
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

`proxyBeanMethods = false` tells Spring not to wrap the class in a proxy that intercepts calls between `@Bean` methods; Ledger's never call each other, so the wrapper would be wasted. Figure 3.1 shows the matching: each arrow is a constructor parameter, satisfied by type.

```diagram
{
  "figure": "3.1",
  "caption": "Every arrow is a constructor parameter, and the container satisfies each one by finding the single bean of that type.",
  "look": "Look at the crimson arrow: AccountService asks for the interface AccountRepository, and the container hands it InMemoryAccountRepository because that is the only bean of that type. Lesson 09 replaces InMemoryAccountRepository; the service never notices.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "bean" },
    { "role": "build", "label": "where the bean comes from" },
    { "box": "dashed", "label": "interface, not a bean" }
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

Order falls out of the arrows: the clock and the repository depend on nothing, so they come first; `AccountService` next; `DemoDataLoader`, which needs the service, last. Nobody wrote that order down. Figure 3.2 is the same startup as three snapshots.

```diagram
{
  "figure": "3.2",
  "caption": "The container first only reads recipes, then builds beans in the order their constructors demand, then runs startup code.",
  "look": "Look at `AccountService` in (b): it is built only after both beans it needs exist. In (c) the only thing that changes is data: the repository now holds Alice and Bob.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "bean (object exists)" },
    { "box": "dashed", "label": "definition only" },
    { "line": "dashed", "label": "constructor parameter, not yet resolved" }
  ],
  "panels": [
    { "title": "(a) scan: definitions found, nothing built", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 120, "h": 36 },
      { "id": "repo", "label": "InMemoryAccountRepository", "mono": true, "dashed": true, "x": 290, "y": 0, "w": 230, "h": 36 },
      { "id": "svc", "label": "AccountService", "mono": true, "dashed": true, "x": 150, "y": 90, "w": 170, "h": 36 },
      { "id": "loader", "label": "DemoDataLoader", "mono": true, "dashed": true, "x": 150, "y": 180, "w": 170, "h": 36 } ],
      "edges": [
        { "from": "svc", "to": "clock", "label": "needs", "style": "dashed" },
        { "from": "svc", "to": "repo", "label": "needs", "style": "dashed" },
        { "from": "loader", "to": "svc", "label": "needs", "style": "dashed" } ] } },
    { "title": "(b) build in dependency order, then `@PostConstruct`", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 120, "h": 36 },
      { "id": "repo", "label": "InMemoryAccountRepository", "sub": "empty map", "role": "backend", "mono": true, "x": 290, "y": 0, "w": 230, "h": 40 },
      { "id": "svc", "label": "AccountService", "sub": "new AccountService(repo, clock)", "role": "backend", "mono": true, "accent": true, "x": 130, "y": 90, "w": 210, "h": 40 },
      { "id": "loader", "label": "DemoDataLoader", "sub": "@PostConstruct: wired", "role": "backend", "mono": true, "x": 130, "y": 180, "w": 210, "h": 40 } ],
      "edges": [
        { "from": "clock", "to": "svc", "label": "injected" },
        { "from": "repo", "to": "svc", "label": "injected" },
        { "from": "svc", "to": "loader", "label": "injected" } ] } },
    { "title": "(c) context ready: `ApplicationRunner.run()`", "spec": { "type": "boxes", "nodes": [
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

:::worked None, one, or two candidates
The container matches each constructor parameter by type and needs exactly one bean of that type. What happens to `AccountService`'s first parameter in each situation?

**Solution.** Count the beans of type `AccountRepository` the scan found:

| Situation | Candidates | Result when we ran it |
|---|---|---|
| as written | 1 (`inMemoryAccountRepository`) | starts |
| `@Repository` deleted | 0 | `Parameter 0 of constructor in dev.ledger.account.AccountService required a bean of type 'dev.ledger.account.AccountRepository' that could not be found.` |
| a second `@Repository` class added | 2 | `… required a single bean, but 2 were found: - inMemoryAccountRepository … - otherAccountRepository …` |

Both failures happen at startup, before Tomcat accepts a request. That is the point of building the whole graph eagerly: a wiring mistake cannot wait in a corner of the app for the first customer to find it.
:::

:::trap Being in the project is not being scanned
Component scanning starts at the package of the `@SpringBootApplication` class, `dev.ledger`, and goes down. A `@Repository` in `ledger.storage` or `com.example` compiles, sits in the same jar, and is never found: startup fails with the zero-candidates message above. Keep every bean under `dev.ledger`.
:::

:::yourturn Where the clock comes from
(a) Why does `Clock` need a `@Bean` method rather than an annotation? (b) What is the bean's name? (c) Commit first, then delete `LedgerConfig.java` and start the app with `./mvnw -pl ledger-app spring-boot:run`. Which message appears?

---

(a) `java.time.Clock` is a JDK class; you cannot edit its source to annotate it. A `@Bean` method is a recipe for a type you do not own. (b) `clock`, the method's name. (c) When we ran it: `Parameter 1 of constructor in dev.ledger.account.AccountService required a bean of type 'java.time.Clock' that could not be found.`, followed by `Consider defining a bean of type 'java.time.Clock' in your configuration.` Parameter 1 is the second parameter; counting starts at 0. Restore with `git checkout -- apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerConfig.java`.
:::

## Constructor injection is what makes the fast test possible

The payoff of a class that never builds its collaborators is that a test can build it with different ones. `AccountServiceTest` arrived with this lesson as a check file, and its first three fields are a composition root of its own:

```java
  private final AccountRepository repository = mock(AccountRepository.class);
  private final Clock clock = Clock.fixed(FROZEN, ZoneOffset.UTC);
  private final AccountService service = new AccountService(repository, clock);
```

`mock(...)` is Mockito: it creates a fake `AccountRepository` whose answers the test scripts. `Clock.fixed` is a clock that always says `2026-01-15T10:00:00Z`, so the test can assert the exact opening time. No container starts. `BeanWiringTest`, the other check file, is a `@SpringBootTest` and starts the whole context to ask it questions. If the unit test took one minute:

| Test class | Really | Scaled |
|---|---|---|
| `AccountServiceTest`: 3 tests, no Spring | 0.055 s | 1 minute |
| `BeanWiringTest`: 4 tests, whole context | 0.937 s | 17 minutes |

The gap grows with the app: from phase 2 the context also starts a database and runs migrations.

```diagram
{
  "figure": "3.3",
  "caption": "The same constructor serves both tests: the container calls it in one, the test calls it in the other.",
  "look": "Look at the left panel: there is no container in it at all. The test plays the container's role with three lines, which is only possible because AccountService takes everything through its constructor.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "real bean" },
    { "role": "build", "label": "test double" }
  ],
  "left": { "title": "AccountServiceTest · 0.055 s", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "the test", "x": 60, "y": 0, "w": 120, "h": 34 },
    { "id": "s", "label": "AccountService", "role": "backend", "mono": true, "accent": true, "x": 40, "y": 70, "w": 160, "h": 36 },
    { "id": "m", "label": "mock repo", "role": "build", "x": 0, "y": 140, "w": 110, "h": 34 },
    { "id": "c", "label": "fixed clock", "role": "build", "x": 130, "y": 140, "w": 110, "h": 34 } ],
    "edges": [ { "from": "t", "to": "s", "label": "new" }, { "from": "m", "to": "s" }, { "from": "c", "to": "s" } ] } },
  "right": { "title": "BeanWiringTest · 0.937 s", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "ApplicationContext", "mono": true, "x": 30, "y": 0, "w": 180, "h": 34 },
    { "id": "s", "label": "AccountService", "role": "backend", "mono": true, "x": 40, "y": 70, "w": 160, "h": 36 },
    { "id": "m", "label": "InMemory…Repository", "role": "backend", "mono": true, "x": 0, "y": 140, "w": 140, "h": 34 },
    { "id": "c", "label": "Clock", "role": "backend", "mono": true, "x": 160, "y": 140, "w": 80, "h": 34 } ],
    "edges": [ { "from": "t", "to": "s", "label": "builds" }, { "from": "m", "to": "s" }, { "from": "c", "to": "s" } ] } }
}
```

:::docs https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
"The Spring team generally advocates constructor injection, as it lets you implement application components as immutable objects and ensures that required dependencies are not `null`. Furthermore, constructor-injected components are always returned to the client (calling) code in a fully initialized state."
:::

:::yourturn Field injection
Spring can also inject straight into fields: `@Autowired private AccountRepository repository;` with no constructor. (a) How would `AccountServiceTest` then give the service its mock? (b) What can the fields no longer be? (c) Which of this lesson's checks would fail?

---

(a) It could not, with plain Java: there is no constructor to call and the field is private. It would need reflection tricks or the whole container, which is exactly the slow test. (b) `final`: a final field must be set in a constructor, and Spring fills these after construction. (c) The `di-style` check, which rejects `@Autowired` fields and requires `private final` collaborators set in the constructor.
:::

## One vault, many deposit slips

By default every bean is a **singleton**: one instance per container, shared by every class that asks. That suits `AccountService`, which keeps no per-caller state; every teller uses the same vault. Some objects should not be shared. Ledger will stamp each transfer with a human-readable reference such as `LDG-3F2A-1`, and the generator keeps a counter. That is a deposit slip: each user should tear off a fresh one. The **scope** of a bean says how many instances exist:

| Scope | Instances | Declared with |
|---|---|---|
| `singleton` (default) | one per container | nothing |
| `prototype` | a new one for every injection point or `getBean()` | `@Scope("prototype")` |
| `request`, `session` | one per HTTP request or session | web contexts only; not used in Ledger |

```java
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
 * whole application shares one object. (Lesson 12 uses an {@code ObjectProvider} to request a fresh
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

`@PostConstruct` and `@PreDestroy` come from `jakarta.annotation` (formerly `javax.annotation`): the first marks a method to run once the bean is built and injected, the second a method to run when the container shuts down. `Logger` is SLF4J, the logging API that Boot connects to Logback.

```diagram
{
  "figure": "3.4",
  "caption": "Two lookups of a singleton return the same object; two lookups of a prototype build two objects that never meet.",
  "look": "Look at the two prefixes on the right, from a real test run: each lookup ran the constructor and @PostConstruct again. The container keeps no record of either object, which is why @PreDestroy never runs for them.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "backend", "label": "bean instance" } ],
  "left": { "title": "singleton: AccountService", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "getBean", "sub": "call 1", "mono": true, "x": 0, "y": 0, "w": 84, "h": 40 },
    { "id": "b", "label": "getBean", "sub": "call 2", "mono": true, "x": 0, "y": 86, "w": 84, "h": 40 },
    { "id": "s", "label": "AccountService", "sub": "one instance", "role": "backend", "mono": true, "x": 140, "y": 40, "w": 120, "h": 42 } ],
    "edges": [ { "from": "a", "to": "s", "label": "same" }, { "from": "b", "to": "s", "label": "same" } ] } },
  "right": { "title": "prototype: ReferenceGenerator", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "getBean", "sub": "call 1", "mono": true, "x": 0, "y": 0, "w": 84, "h": 40 },
    { "id": "b", "label": "getBean", "sub": "call 2", "mono": true, "x": 0, "y": 86, "w": 84, "h": 40 },
    { "id": "p1", "label": "LDG-6AAF", "sub": "next(): LDG-6AAF-1", "role": "backend", "mono": true, "x": 140, "y": 0, "w": 120, "h": 42 },
    { "id": "p2", "label": "LDG-EC88", "sub": "next(): LDG-EC88-1", "role": "backend", "mono": true, "accent": true, "x": 140, "y": 84, "w": 120, "h": 42 } ],
    "edges": [ { "from": "a", "to": "p1", "label": "new" }, { "from": "b", "to": "p2", "label": "new" } ] } }
}
```

:::docs https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html
"In contrast to the other scopes, Spring does not manage the complete lifecycle of a prototype bean. The container instantiates, configures, and otherwise assembles a prototype object and hands it to the client, with no further record of that prototype instance."
:::

:::trap A prototype injected into a singleton is not a fresh one per use
Injection happens once, when the singleton is built. A `@Service` with a `ReferenceGenerator` constructor parameter receives one generator and keeps it, counter and all, for the life of the app. To get a new one each time, inject `ObjectProvider<ReferenceGenerator>` and call `getObject()` per use, as lesson 12 does for transfers.
:::

:::yourturn References for Alice and Bob
Suppose `AccountService` took a `ReferenceGenerator` as a third constructor parameter and stamped `generator.next()` on every account it opened. `DemoDataLoader` opens Alice, then Bob. (a) What do their references have in common, and what differs? (b) How many `ReferenceGenerator ready` lines would startup log?

---

(a) The same prefix, say `LDG-6AAF`, with counters 1 and 2: `LDG-6AAF-1` for Alice and `LDG-6AAF-2` for Bob. The singleton service was built once and received one generator. (b) One, logged while the service was being built. This is the trap above, made concrete; the prototype scope only gives a new instance per *lookup*, and a constructor looks up once.
:::

## Seeding waits for the finished context

Alice and Bob still have to be created at startup. The class that does it uses two of the lifecycle hooks, on purpose:

```java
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

`ApplicationRunner` is a Spring Boot interface with one method, `run`, which Boot calls "just before `SpringApplication.run(…)` completes"; `ApplicationArguments` are the parsed command-line arguments. A singleton's life is therefore: constructor with dependencies, then `@PostConstruct`, then the context completes and runners run, then at shutdown `@PreDestroy`. The Spring docs recommend `@PostConstruct` over the older `InitializingBean` interface for the second step.

:::worked The order in the log
Start the app with `./mvnw -pl ledger-app spring-boot:run` and read the lines Ledger's beans print. In what order do they appear, and why?

**Solution.** From our run, trimmed to the logger and message:

| # | Logger | Message | Stage |
|---|---|---|---|
| 1 | `DemoDataLoader` | `DemoDataLoader wired — waiting for the context to finish starting` | `@PostConstruct`, Figure 3.2 (b) |
| 2 | `TomcatWebServer` | `Tomcat started on port 8080 (http) with context path '/'` | context finishing |
| 3 | `LedgerApplication` | `Started LedgerApplication in 0.483 seconds (process running for 0.594)` | context complete |
| 4 | `DemoDataLoader` | `Seeded 2 demo accounts` | `ApplicationRunner.run`, Figure 3.2 (c) |

`wired` comes before Tomcat starts; `Seeded` comes after `Started`. And `ReferenceGenerator ready` never appears: nothing injects the generator and nobody calls `getBean`, so no instance exists. In `BeanWiringTest` the line appears twice, once per lookup.
:::

```diagram
{
  "figure": "3.5",
  "caption": "`@PostConstruct` runs while the context is still being built; `ApplicationRunner.run` waits until it is complete.",
  "look": "Look at the gap between the two DemoDataLoader segments: Tomcat starts and the context completes in between. Seeding in the second segment is safe because every bean, the service included, is finished by then.",
  "type": "timeline",
  "width": 520,
  "legend": [ { "role": "backend", "label": "Ledger bean" }, { "role": "infra", "label": "Spring Boot / Tomcat" } ],
  "rows": [
    { "label": "DemoDataLoader", "mono": true, "segments": [ { "from": 1, "to": 2.2, "label": "wired", "role": "backend" }, { "from": 6, "to": 7.6, "label": "Seeded", "role": "backend", "accent": true } ] },
    { "label": "Tomcat", "segments": [ { "from": 2.6, "to": 4.4, "label": "started :8080", "role": "infra" } ] },
    { "label": "context", "segments": [ { "from": 0, "to": 5.6, "label": "building", "role": "infra" } ] }
  ],
  "markers": [ { "t": 5.6, "label": "Started" } ],
  "ticks": [ { "t": 0, "label": "run()" }, { "t": 7.6, "label": "" } ],
  "axis": "startup order (not to scale)"
}
```

:::tryit Find the missing generator
Run `./mvnw -pl ledger-app spring-boot:run`, then `./mvnw test -Dgroups=lesson-03` from `apps/ledger-api`.

**Predict first.** How many `ReferenceGenerator ready` lines will each command print? Will the prefixes match between runs?

**Where to look.** The INFO lines from `dev.ledger.support.ReferenceGenerator`. The app prints none; the test run prints two with different prefixes (ours were `LDG-6AAF` and `LDG-EC88`), and the prefixes change on every run because they are random.
:::

Lesson 04 adds the first bean that faces the outside world: a controller that receives `AccountService` exactly as `DemoDataLoader` does and serves Alice and Bob as JSON.

## Your task

:::recipe
Work in `apps/ledger-api/ledger-app/src/main/java/dev/ledger`. `src/test/java/dev/ledger/BeanWiringTest.java` and `src/test/java/dev/ledger/account/AccountServiceTest.java` arrived with this lesson; do not edit them.

1. Create `account/Account.java`, `account/AccountRepository.java`, `account/InMemoryAccountRepository.java` and `account/AccountService.java` from the listings. Keep `Account.assignId` package-private.
2. Create `config/LedgerConfig.java` with the `@Bean Clock`.
3. Create `support/ReferenceGenerator.java`; its `@PostConstruct` must log `ReferenceGenerator ready (prefix …)`, which the test captures.
4. Create `DemoDataLoader.java` in `dev.ledger`, seeding Alice `100.00` and Bob `50.00`.
5. The `di-style` check wants `@Service` and `@Repository` in place, collaborators as `private final` fields set in the constructor, and no `@Autowired` fields.
6. From `apps/ledger-api`: `./mvnw test -Dgroups=lesson-03` reports `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0`.
7. Press **Check my work**, or run `npm run check -- 03 --repo practice`.
:::

Checked: `./mvnw test -Dgroups=lesson-03` → `Tests run: 4 … in dev.ledger.BeanWiringTest`, `Tests run: 3 … in dev.ledger.account.AccountServiceTest`, `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0`.

:::answers
1. The `ApplicationContext`. Component scanning found `@Service AccountService`, `@Repository InMemoryAccountRepository` and the `@Bean` method for `Clock`; the container read `AccountService`'s constructor, built the one bean of each parameter type first, then called the constructor with them.
2. Scope. `AccountService` has the default singleton scope, one shared instance; `ReferenceGenerator` is `@Scope("prototype")`, so every lookup builds a new object with its own random prefix and counter, and runs its `@PostConstruct` again.
3. Constructor injection. Because `AccountService` receives its repository and clock through its constructor, the test calls that constructor itself with a Mockito mock and a fixed clock, and no container starts.

*Ask for what you need and let someone else decide what to hand you; that is what makes the object both wireable and testable.*
:::

## Takeaways

1. The `ApplicationContext` scans `dev.ledger` for stereotype-annotated classes and `@Bean` methods, builds each bean once in the order its constructor parameters demand, and fails at startup if a parameter type has no bean or more than one.
2. Constructor injection with `private final` fields lets a unit test build the class with mocks and a fixed clock, without Spring.
3. Singletons are shared; prototypes are new per lookup and forgotten by the container. Lifecycle order: constructor, `@PostConstruct`, context complete, `ApplicationRunner.run`, and `@PreDestroy` for singletons at shutdown.

## Suggested reading

- [Spring Framework — Introduction to the IoC container and beans](https://docs.spring.io/spring-framework/reference/core/beans/introduction.html): the definitions of IoC, DI and bean.
- [Dependency injection](https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html): constructor versus setter injection and why the docs prefer constructors.
- [Bean scopes](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html): the scope table, and "Singleton Beans with Prototype-bean Dependencies" for the trap above.
- [Lifecycle callbacks](https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html): `@PostConstruct`, `@PreDestroy` and the order of combined mechanisms.
- [Classpath scanning and stereotypes](https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html): what `@Component`, `@Service` and `@Repository` each mean.
- [@Bean and @Configuration](https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html): beans for types you do not own.
- [Spring Boot — Spring beans and dependency injection](https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html) and [Structuring your code](https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html): one constructor needs no `@Autowired`; keep the main class in the root package.
- [Spring Boot — ApplicationRunner](https://docs.spring.io/spring-boot/reference/features/spring-application.html): when runners are called.
