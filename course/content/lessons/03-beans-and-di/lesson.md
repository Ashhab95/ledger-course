---
id: "03"
slug: "03-beans-and-di"
title: "Inversion of Control: beans, the ApplicationContext and DI"
phase: 1
minutes: 70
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
figures: 2
---

## The one thing to remember

Nothing in Ledger ever writes `new AccountService(...)`. Each class **declares what it needs in its constructor**, and the Spring container (the `ApplicationContext`) builds every object once, in dependency order, and hands each one its collaborators. That reversal, where the framework creates and connects your objects instead of your code doing it, is **Inversion of Control** (IoC). Handing collaborators in from outside is **dependency injection** (DI). The payoff shows up in tests: a class that receives its dependencies can be given a mock and a frozen clock, with no Spring at all.

:::keyidea
**A class asks for what it needs in its constructor; the container decides what to hand it.** Swap what the container hands over (a database repository instead of a map, a fixed clock instead of the system clock) and the class never changes.
:::

## Questions this lesson answers

- Who creates `AccountService`, and how does it get a repository it never constructs?
- Why does every caller share one `AccountService`, but get a brand-new `ReferenceGenerator`?
- In what order do constructors, `@PostConstruct` and `ApplicationRunner` run, and why is that order the reason demo data is seeded in `run()`?

## The container builds and wires your objects

*Question: who calls the constructors, and in what order?*

:::intuition
**DI means being handed your tools instead of building them.** On a new teller's first day at a Ledger branch, management has already hired everyone and gives the teller a till, a stamp and the vault keys. The teller never hires the vault keeper. The `ApplicationContext` is branch management: it hires each employee once (a **bean**), hands each one the colleagues listed in their contract (the constructor), and you never hire anyone yourself.
:::

What the container does for you is what you'd otherwise write by hand in `main()`, the **composition root**:

```java
// Without Spring: you wire the object graph yourself, in dependency order.
Clock clock = Clock.systemUTC();
AccountRepository repository = new InMemoryAccountRepository();
AccountService service = new AccountService(repository, clock);   // needs both, so it comes last
```

Spring does the same three steps, but works out the order itself:

1. **Scan.** `@SpringBootApplication` includes `@ComponentScan`, which searches `dev.ledger` and every sub-package for classes annotated with a **stereotype**: `@Component`, or its specialisations `@Service`, `@Repository`, `@Controller`, `@Configuration`. Each becomes a *bean definition* (a recipe; nothing is built yet).
2. **Add `@Bean` methods.** A `@Configuration` class can declare beans of types you don't own. `java.time.Clock` is a JDK class, so you can't annotate it; `LedgerConfig.clock()` describes how to build one.
3. **Create in dependency order.** For each singleton, the container reads the constructor's parameter types, finds the single bean of each type, builds those first, then calls the constructor.
4. **Initialise.** It calls each bean's `@PostConstruct` method once its dependencies are set.
5. **Run startup code.** Once the context is ready, it calls every `ApplicationRunner` bean's `run()`.

```diagram
{
  "figure": "1.7",
  "caption": "The container first only reads recipes, then builds beans in the order their constructors demand, then runs startup code.",
  "look": "Look at AccountService in t = 2: it can only be built after both of the beans pointing into it exist. You never wrote that order down; the container read it from the constructor's parameter types.",
  "type": "panels",
  "width": 640,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "bean (object created)" },
    { "line": "dashed", "label": "definition only, not created" }
  ],
  "panels": [
    { "title": "t = 1 · scan: six definitions found, nothing built", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "sub": "@Bean in LedgerConfig", "mono": true, "dashed": true, "x": 10, "y": 6, "w": 170, "h": 40 },
      { "id": "repo", "label": "InMemoryAccountRepository", "sub": "@Repository", "mono": true, "dashed": true, "x": 230, "y": 6, "w": 220, "h": 40 },
      { "id": "svc", "label": "AccountService", "sub": "@Service", "mono": true, "dashed": true, "x": 120, "y": 76, "w": 220, "h": 40 },
      { "id": "loader", "label": "DemoDataLoader", "sub": "@Component", "mono": true, "dashed": true, "x": 120, "y": 146, "w": 220, "h": 40 },
      { "id": "gen", "label": "ReferenceGenerator", "sub": "@Scope(\"prototype\")", "mono": true, "dashed": true, "x": 470, "y": 76, "w": 160, "h": 40 } ],
      "edges": [
        { "from": "svc", "to": "clock", "style": "dashed", "label": "needs" },
        { "from": "svc", "to": "repo", "style": "dashed", "label": "needs" },
        { "from": "loader", "to": "svc", "style": "dashed", "label": "needs" } ] } },
    { "title": "t = 2 · build in dependency order, then @PostConstruct", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "sub": "systemUTC()", "role": "backend", "mono": true, "x": 10, "y": 6, "w": 170, "h": 40 },
      { "id": "repo", "label": "InMemoryAccountRepository", "sub": "empty map", "role": "backend", "mono": true, "x": 230, "y": 6, "w": 220, "h": 40 },
      { "id": "svc", "label": "AccountService", "sub": "new AccountService(repo, clock)", "role": "backend", "mono": true, "accent": true, "x": 120, "y": 76, "w": 220, "h": 40 },
      { "id": "loader", "label": "DemoDataLoader", "sub": "@PostConstruct: \"wired\"", "role": "backend", "mono": true, "x": 120, "y": 146, "w": 220, "h": 40 },
      { "id": "gen", "label": "ReferenceGenerator", "sub": "@Scope(\"prototype\")", "mono": true, "dashed": true, "x": 470, "y": 76, "w": 160, "h": 40 } ],
      "edges": [
        { "from": "clock", "to": "svc", "label": "injected" },
        { "from": "repo", "to": "svc", "label": "injected" },
        { "from": "svc", "to": "loader", "label": "injected" } ] } },
    { "title": "t = 3 · context ready: ApplicationRunner.run()", "spec": { "type": "boxes", "nodes": [
      { "id": "clock", "label": "Clock", "role": "backend", "mono": true, "x": 10, "y": 6, "w": 170, "h": 40 },
      { "id": "repo", "label": "InMemoryAccountRepository", "sub": "Alice 100.00 · Bob 50.00", "role": "backend", "mono": true, "x": 230, "y": 6, "w": 220, "h": 40 },
      { "id": "svc", "label": "AccountService", "role": "backend", "mono": true, "x": 120, "y": 76, "w": 220, "h": 40 },
      { "id": "loader", "label": "DemoDataLoader", "sub": "run(): \"Seeded 2 demo accounts\"", "role": "backend", "mono": true, "x": 120, "y": 146, "w": 220, "h": 40 },
      { "id": "gen", "label": "ReferenceGenerator", "sub": "made only on lookup", "mono": true, "dashed": true, "x": 470, "y": 76, "w": 160, "h": 40 } ],
      "edges": [
        { "from": "loader", "to": "svc", "label": "openAccount(…) ×2" },
        { "from": "svc", "to": "repo", "label": "save" } ] } }
  ]
}
```

In FastAPI terms, a constructor parameter is a `Depends(...)`: the class names what it needs and the framework supplies it. The difference is timing. FastAPI resolves dependencies per request; Spring builds singleton beans **once, at startup**, and reuses them.

:::jargon Bean, ApplicationContext, stereotype
A **bean** is an object that the Spring container creates and manages. The **`ApplicationContext`** is that container. A **stereotype** annotation (`@Component`, `@Service`, `@Repository`, `@Controller`) marks a class for component scanning *and* states its role. `@Service` and `@Controller` are specialisations of `@Component` that tell tools and readers which layer a class is in; `@Repository` additionally marks the class for Spring's translation of persistence exceptions (relevant from lesson 09).
:::

The service depends on an **interface**, so the storage can change without touching it. The method names match what Spring Data JPA will generate in lesson 09.

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountRepository.java`**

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

  Optional<Account> findById(Long id);      // ← Optional: "not found" is a value, not null

  Account save(Account account);
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/InMemoryAccountRepository.java`**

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
@Repository                                                     // ← the ONLY implementation, so it gets injected
public class InMemoryAccountRepository implements AccountRepository {

  private final Map<Long, Account> accounts = new ConcurrentHashMap<>();   // ← one shared bean, many threads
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
      account.assignId(nextId.getAndIncrement());             // ← ids 1, 2, 3 … like a database sequence
    }
    accounts.put(account.getId(), account);
    return account;
  }
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountService.java`**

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

  private final AccountRepository repository;   // ← final: set once, never null, never swapped
  private final Clock clock;                     // ← time is a dependency too, so tests can freeze it

  public AccountService(AccountRepository repository, Clock clock) {   // ← one constructor: no @Autowired needed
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
    Account account = new Account(ownerName, openingBalance, Instant.now(clock));  // ← never Instant.now()
    return repository.save(account);
  }
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerConfig.java`**

```java
package dev.ledger.config;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Beans for types we do not own. We cannot put {@code @Component} on {@code java.time.Clock},
 * so we describe how to build one in a {@code @Bean} method instead.
 */
@Configuration(proxyBeanMethods = false)   // ← our @Bean methods never call each other, so no proxy is needed
public class LedgerConfig {

  @Bean                                     // ← the return value becomes a bean named "clock"
  public Clock clock() {
    return Clock.systemUTC();
  }
}
```

`proxyBeanMethods` controls whether Spring wraps the class so that one `@Bean` method calling another returns the shared bean instead of a new object. Nothing here calls another `@Bean` method, so `false` skips that wrapper.

And the plain domain class. It is not a bean: accounts are data, created per customer.

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/Account.java`**

```java
package dev.ledger.account;

import java.math.BigDecimal;
import java.time.Instant;

/** A bank account. Plain Java for now — it becomes a JPA entity in lesson 09. */
public class Account {

  private Long id;
  private String ownerName;
  private BigDecimal balance;     // ← money is BigDecimal, never double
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

:::gotcha
**The container matches constructor parameters by type, and needs exactly one candidate.** Forget `@Repository` and startup fails with `Parameter 0 of constructor in dev.ledger.account.AccountService required a bean of type 'dev.ledger.account.AccountRepository' that could not be found.` Add a second `@Repository` implementation and it fails with `… required a single bean, but 2 were found: - inMemoryAccountRepository … - otherAccountRepository …`. Both are real messages from this codebase. A class outside `dev.ledger` is never scanned at all, and that also produces the first error.
:::

:::docs https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
"The Spring team generally advocates constructor injection, as it lets you implement application components as immutable objects and ensures that required dependencies are not `null`. Furthermore, constructor-injected components are always returned to the client (calling) code in a fully initialized state."
:::

### The payoff: a test with no container

The start of this lesson added `AccountServiceTest`, a check file. It builds the service by hand, exactly like the composition root above:

```java
private final AccountRepository repository = mock(AccountRepository.class);       // ← Mockito fake
private final Clock clock = Clock.fixed(FROZEN, ZoneOffset.UTC);                    // ← time stands still
private final AccountService service = new AccountService(repository, clock);       // ← no Spring at all
```

With field injection (`@Autowired private AccountRepository repository;`), there would be no constructor to call, so the test would need the whole container. That is why the `di-style` check rejects `@Autowired` fields. Scaled (from this lesson's real Surefire report, unit-test class = 1 minute):

| Test class | Really | Scaled |
|---|---|---|
| `AccountServiceTest`: 3 tests, no Spring | 0.061 s | 1 minute |
| `BeanWiringTest`: 4 tests, `@SpringBootTest` | 1.084 s | ~18 minutes |

The gap only grows: by Phase 2 the context also starts a database and Flyway.

## Scopes and the bean lifecycle

*Question: why is `AccountService` shared, but `ReferenceGenerator` new on every lookup?*

:::intuition
**A singleton is the branch vault; a prototype is a deposit slip torn off the pad.** Every teller uses the same vault. Each customer gets a fresh slip, and nobody at the bank keeps track of used slips. `AccountService` is the vault: stateless, safe to share. `ReferenceGenerator` keeps a counter and a random prefix, so it is a slip.
:::

| Scope | Instances | Declared with |
|---|---|---|
| `singleton` (default) | one per container, shared by everyone | nothing |
| `prototype` | a new one for every injection point or `getBean()` call | `@Scope("prototype")` |
| `request`, `session` | one per HTTP request / HTTP session | web-aware contexts only; not used in Ledger |

A singleton's life, in order:

1. Constructor called, dependencies passed in.
2. `@PostConstruct` method runs (then `InitializingBean.afterPropertiesSet()` and a custom init method, if you used those older styles; the docs recommend `@PostConstruct`).
3. The context finishes starting; `ApplicationRunner.run()` is called "just before `SpringApplication.run(…)` completes" (Boot docs).
4. On shutdown, `@PreDestroy` runs. **Prototypes never get this step**: the container hands them out and keeps no record.

```diagram
{
  "figure": "1.8",
  "caption": "Two lookups of a singleton return the same object; two lookups of a prototype build two objects that never meet.",
  "look": "Look at the right-hand side: two objects with two different prefixes (from a real test run). Each lookup ran the constructor and @PostConstruct again, and the container keeps no record of either, which is why @PreDestroy never runs for them.",
  "type": "compare",
  "width": 640,
  "legend": [ { "role": "backend", "label": "bean instance" } ],
  "left": { "title": "singleton (default): AccountService", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "getBean #1", "mono": true, "x": 6, "y": 10, "w": 100, "h": 32 },
    { "id": "b", "label": "getBean #2", "mono": true, "x": 6, "y": 100, "w": 100, "h": 32 },
    { "id": "s", "label": "AccountService", "sub": "the one instance", "role": "backend", "mono": true, "x": 160, "y": 52, "w": 140, "h": 40 } ],
    "edges": [ { "from": "a", "to": "s", "label": "same" }, { "from": "b", "to": "s", "label": "same" } ] } },
  "right": { "title": "prototype: ReferenceGenerator", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "getBean #1", "mono": true, "x": 6, "y": 10, "w": 100, "h": 32 },
    { "id": "b", "label": "getBean #2", "mono": true, "x": 6, "y": 100, "w": 100, "h": 32 },
    { "id": "p1", "label": "LDG-DBEA", "sub": "next() → LDG-DBEA-1", "role": "backend", "mono": true, "x": 160, "y": 6, "w": 140, "h": 40 },
    { "id": "p2", "label": "LDG-9EBA", "sub": "next() → LDG-9EBA-1", "role": "backend", "mono": true, "accent": true, "x": 160, "y": 96, "w": 140, "h": 40 } ],
    "edges": [ { "from": "a", "to": "p1", "label": "new" }, { "from": "b", "to": "p2", "label": "new" } ] } },
  "verdict": "Shared state lives in singletons only if it is thread-safe; per-use state belongs in prototypes."
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/support/ReferenceGenerator.java`**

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
@Scope("prototype")                                         // ← a new object per lookup
public class ReferenceGenerator {

  private static final Logger log = LoggerFactory.getLogger(ReferenceGenerator.class);

  private final String prefix = "LDG-" + Integer.toHexString(ThreadLocalRandom.current().nextInt(0x1000, 0xFFFF)).toUpperCase();
  private final AtomicInteger counter = new AtomicInteger();

  @PostConstruct                                            // ← runs for EVERY new instance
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

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java`**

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
public class DemoDataLoader implements ApplicationRunner {   // ← Boot calls run() once, after startup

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
  public void run(ApplicationArguments args) {               // ← args = parsed command-line arguments
    if (accounts.listAccounts().isEmpty()) {
      accounts.openAccount("Alice", new BigDecimal("100.00"));
      accounts.openAccount("Bob", new BigDecimal("50.00"));
      log.info("Seeded 2 demo accounts");
    }
  }
}
```

`@PostConstruct` and `@PreDestroy` come from `jakarta.annotation` (Jakarta EE, formerly `javax.annotation`); `Logger`/`LoggerFactory` are SLF4J, the logging API Boot wires to Logback.

:::worked
**Input:** `./mvnw -pl ledger-app spring-boot:run`. The real log, trimmed to the lines our beans print:

```text
INFO dev.ledger.LedgerApplication     : Starting LedgerApplication using Java 25.0.2 …
INFO dev.ledger.DemoDataLoader        : DemoDataLoader wired — waiting for the context to finish starting
INFO o.s.boot.tomcat.TomcatWebServer  : Tomcat started on port 8080 (http) with context path '/'
INFO dev.ledger.LedgerApplication     : Started LedgerApplication in 0.601 seconds (process running for 0.744)
INFO dev.ledger.DemoDataLoader        : Seeded 2 demo accounts
```

1. `wired` appears **before** Tomcat starts: `@PostConstruct` runs while the context is still being built (t = 2 in Figure 1.7).
2. `Seeded` appears **after** `Started`: `run()` waits for the finished context (t = 3).
3. `ReferenceGenerator ready` **never appears**: no bean injects it and nobody calls `getBean`, so no instance exists. In `BeanWiringTest` it appears twice, once per lookup, with two different prefixes.
:::

:::gotcha
**A prototype injected into a singleton is created once, not once per use.** Injection happens when the singleton is built, so a `@Service` with a `ReferenceGenerator` constructor parameter keeps that one instance for the life of the app, counter and all. To get a fresh one each time, inject `ObjectProvider<ReferenceGenerator>` and call `getObject()`, as lesson 12 does for transfers.
:::

:::docs https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html
"In contrast to the other scopes, Spring does not manage the complete lifecycle of a prototype bean. The container instantiates, configures, and otherwise assembles a prototype object and hands it to the client, with no further record of that prototype instance."
:::

## Your task

:::recipe
Work in `apps/ledger-api/ledger-app/src/main/java/dev/ledger`. The start of this lesson added two check files you must not edit: `src/test/java/dev/ledger/BeanWiringTest.java` (a `@SpringBootTest` that inspects the container) and `src/test/java/dev/ledger/account/AccountServiceTest.java` (a plain unit test).

1. **Account package.** Create `account/Account.java`, `account/AccountRepository.java`, `account/InMemoryAccountRepository.java` and `account/AccountService.java` from the listings above. `Account.assignId` must stay package-private; the tests in `dev.ledger.account` call it.
2. **Config.** Create `config/LedgerConfig.java` with the `@Bean Clock`.
3. **Prototype.** Create `support/ReferenceGenerator.java` with `@Scope("prototype")` and the `@PostConstruct` log line `ReferenceGenerator ready (prefix …)`; the test captures console output and looks for `ReferenceGenerator ready`.
4. **Runner.** Create `DemoDataLoader.java` directly in `dev.ledger`, seeding Alice `100.00` and Bob `50.00`.
5. **Rules the `di-style` check enforces:** `@Service` on `AccountService`, `@Repository` on the in-memory repository, collaborators as `private final` fields set in the constructor, and no `@Autowired` anywhere in `AccountService` or on any field.
6. **Run the lesson's tests** from `apps/ledger-api`: `./mvnw test -Dgroups=lesson-03`, expect `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0`.
7. **Watch the lifecycle.** `./mvnw -pl ledger-app spring-boot:run` and find the `wired` → `Started` → `Seeded` order from the worked example. Ctrl+C to stop.
8. Press **Check my work**.
:::

Checked: `./mvnw test -Dgroups=lesson-03` → `Tests run: 4 … in dev.ledger.BeanWiringTest`, `Tests run: 3 … in dev.ledger.account.AccountServiceTest`, `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0`.
Checked: during `BeanWiringTest`, two lookups logged `ReferenceGenerator ready (prefix LDG-DBEA)` and `ReferenceGenerator ready (prefix LDG-9EBA)`; the prefixes are random on every run.
Checked: the `di-style` script ends with `Checked: components are wired the Spring way (constructor injection, stereotypes, @Bean for third-party types).`

What the automated checks verify:

- **AccountServiceTest (pure unit test) and BeanWiringTest (@SpringBootTest) pass**: the opening time comes from the injected clock; listing and lookup delegate to the repository; the beans exist by type (`AccountService`, `AccountRepository`, `Clock`); `AccountService` is the same instance twice; two `ReferenceGenerator` lookups differ and logged `ReferenceGenerator ready`; Alice and Bob were seeded.
- **Constructor injection only: no @Autowired fields, stereotypes in place**: the seven classes exist with the stereotypes, `private final` fields, the `@Configuration` + `@Bean Clock`, `@Scope("prototype")` + `@PostConstruct`, and no field injection.

## Where this fits

Lesson 02 started an empty application context; now it holds Ledger's first beans. Lesson 04 adds a controller bean that receives `AccountService` the same way and exposes it over HTTP. Later, these choices pay off: lesson 07 moves the domain classes into a `ledger-core` module, lesson 09 swaps `InMemoryAccountRepository` for a Spring Data JPA repository without touching `AccountService`, and lesson 10 replaces `DemoDataLoader` with a Flyway seed migration.

## Answers to the opening questions

- **The container creates `AccountService`**, after building the only `AccountRepository` bean and the `Clock` bean, and passes both to its constructor.
- **`AccountService` is a singleton** (the default: one shared, stateless instance); **`ReferenceGenerator` is `@Scope("prototype")`**, so every lookup builds a new object with its own prefix and counter.
- **Order:** constructor → `@PostConstruct` → context ready → `ApplicationRunner.run()` → (shutdown) `@PreDestroy` for singletons only. Seeding needs the finished context, so it belongs in `run()`, not `@PostConstruct`.
