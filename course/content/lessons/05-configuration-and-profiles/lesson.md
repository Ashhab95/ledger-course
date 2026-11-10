---
id: "05"
slug: "05-configuration-and-profiles"
title: "Configuration, profiles and conditional beans"
phase: 1
minutes: 60
concepts:
  - { name: "Spring Boot — Externalized configuration", url: "https://docs.spring.io/spring-boot/reference/features/external-config.html" }
  - { name: "Spring Boot — Profiles", url: "https://docs.spring.io/spring-boot/reference/features/profiles.html" }
  - { name: "Spring Boot — Auto-configuration", url: "https://docs.spring.io/spring-boot/reference/using/auto-configuration.html" }
  - { name: "Spring Boot — Conditions and ApplicationContextRunner", url: "https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html" }
  - { name: "Spring Boot Maven Plugin — spring-boot:run", url: "https://docs.spring.io/spring-boot/maven-plugin/run.html" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/resources/application-dev.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankInfoResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java"
prereqs: ["04"]
figures: 3
---

## The one thing to remember

Ledger's code never decides its own settings. It names the keys it needs (`ledger.bank-name`, `ledger.currency`) and Spring Boot's **`Environment`** answers from a ranked list of sources: test overrides, command-line arguments, environment variables, profile files, `application.yaml`. **The highest-ranked source that has the key wins.** A profile adds one more file to that list. A *condition* reads the same `Environment` and decides whether a bean exists at all; auto-configuration is just many such conditional beans.

:::keyidea
**A setting's value is decided by where it is found, not by the code that reads it.** To change behaviour between laptop, test and production, change the source; never the Java.
:::

## Questions this lesson answers

1. `application.yaml` says "Ledger Bank", `application-dev.yaml` says "Ledger Bank (dev)", and your shell exports `LEDGER_BANK_NAME="Env Bank"`. What does `GET /api/bank` return?
2. Why bind the whole `ledger.*` tree into one record instead of writing `@Value("${ledger.bank-name}")` wherever a value is needed?
3. How can a bean simply not exist, and how do you prove that without starting the application?

## Where a setting's value comes from

*If the same key is set in three places, which value does your code see?*

:::intuition
**The `Environment` is a pile of notices on the branch noticeboard, read from the top down.** Head office pins the standard sheet (`application.yaml`). This branch pins an overlay on top of it (`application-dev.yaml`). This morning the manager sticks a note over both (a command-line argument). A teller looking up "bank name" reads from the top and stops at the first notice that mentions it. The sheets underneath are still there; they are just never read for that key.
:::

What happens when `LedgerProperties` (below) needs `ledger.bank-name`:

1. At startup Boot builds one `Environment`: an ordered list of **property sources** (a property source is anything that maps keys to values: a file, the OS environment, the command line).
2. The binder asks for the key, starting at the highest-priority source.
3. The first source that holds the key answers. Lower sources are never consulted for that key.
4. No source holds it: the binder uses the record's `@DefaultValue`, if there is one.

```diagram
{
  "figure": "1.11",
  "caption": "A lookup walks the property sources from the top and stops at the first one that has the key.",
  "look": "Look at where @DefaultValue sits: below every file. It is not a property source at all, only what the binder falls back to when nothing above it has the key.",
  "type": "stack",
  "legend": [
    { "role": "infra", "label": "property source" },
    { "role": "backend", "label": "Java code (binder fallback)" },
    { "line": "muted", "label": "key not here: look lower" }
  ],
  "layers": [
    { "id": "test", "label": "Test properties", "sub": "@SpringBootTest(properties = …)", "role": "infra" },
    { "id": "cli", "label": "Command-line arguments", "sub": "--ledger.bank-name=CLI Bank", "role": "infra" },
    { "id": "env", "label": "OS environment variables", "sub": "LEDGER_BANK_NAME=Env Bank", "role": "infra" },
    { "id": "dev", "label": "application-dev.yaml", "sub": "only when the dev profile is active", "role": "infra", "mono": true, "accent": true },
    { "id": "base", "label": "application.yaml", "sub": "bank-name: Ledger Bank", "role": "infra", "mono": true },
    { "id": "def", "label": "@DefaultValue on the record", "sub": "used only if no source has the key", "role": "backend", "mono": true }
  ],
  "arrows": [
    { "from": "test", "to": "cli", "label": "not set", "style": "muted" },
    { "from": "cli", "to": "env", "label": "not set", "style": "muted" },
    { "from": "env", "to": "dev", "label": "not set", "style": "muted" }
  ],
  "side": [
    { "layer": "test", "text": "rank 12 of 15 in Boot's list" },
    { "layer": "cli", "text": "rank 11" },
    { "layer": "env", "text": "rank 5" },
    { "layer": "dev", "text": "rank 3 (config data): first hit under ./mvnw spring-boot:run" },
    { "layer": "base", "text": "rank 3, but profile files win" }
  ]
}
```

**The two files.** The base file holds every key; the profile file holds only the differences.

**`apps/ledger-api/ledger-app/src/main/resources/application.yaml`**
```yaml
spring:
  application:
    name: ledger

server:
  port: 8080

# Our own settings. Bound to dev.ledger.config.LedgerProperties.
ledger:                      # ← the prefix LedgerProperties binds to
  bank-name: Ledger Bank     # ← kebab case in files; the record component is bankName
  currency: CAD
  limits:
    daily-transfer: 5000.00  # ← nested key: ledger.limits.daily-transfer
  demo-data:
    enabled: true            # ← read by the condition on DemoDataLoader
```

**`apps/ledger-api/ledger-app/src/main/resources/application-dev.yaml`**
```yaml
# Loaded ON TOP of application.yaml when the "dev" profile is active. Only the differences live here.
ledger:
  bank-name: Ledger Bank (dev)   # ← overrides one key; currency and limits fall through

logging:
  level:
    dev.ledger: DEBUG            # ← dev only: chattier logs for our own packages
```

**One key, four spellings.** Boot's *relaxed binding* treats these as the same property:

| Where | Spelling |
|---|---|
| YAML / `.properties` (recommended form) | `ledger.bank-name` |
| Record component | `bankName` |
| Command line | `--ledger.bank-name="CLI Bank"` |
| Environment variable | `LEDGER_BANK_NAME` |

:::docs https://docs.spring.io/spring-boot/reference/features/external-config.html
"To convert a property name in the canonical-form to an environment variable name you can follow these rules: Replace dots (`.`) with underscores (`_`). Remove any dashes (`-`). Convert to uppercase."
:::

Checked: with `LEDGER_BANK_NAME="Env Bank"` exported, `./mvnw -pl ledger-app spring-boot:run` (dev profile active) answers `{"bankName":"Env Bank","currency":"CAD","dailyTransferLimit":5000.0}`. The environment variable (rank 5) outranks the dev file (rank 3).

:::gotcha
**YAML ate a zero.** `daily-transfer: 5000.00` is a YAML *float*, so it reaches the binder as `5000.0`, and `GET /api/bank` returns `"dailyTransferLimit":5000.0`. Passed as text, the scale survives. Checked: `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar --ledger.limits.daily-transfer=5000.00` returns `5000.00`. Quote money in YAML (`"5000.00"`) when the scale matters. Lesson 11 fixes money on the wire for good.
:::

## Profiles: one build, several environments

*How does the same jar behave differently on your laptop and in production, without an `if`?*

On the noticeboard, a profile is the branch overlay: a named sheet pinned only on "dev" days that changes two lines (the bank's display name and how chatty the logs are). No Java class knows which sheet is on.

1. Something sets `spring.profiles.active`: the argument `--spring.profiles.active=dev`, the variable `SPRING_PROFILES_ACTIVE=dev`, `@ActiveProfiles("dev")` on a test, or the Maven plugin (below).
2. If nothing sets it, Boot activates a profile called `default`.
3. For each active profile, Boot loads `application-{profile}.yaml` **on top of** `application.yaml`: the docs say "profile-specific files always overriding the non-specific ones".

```diagram
{
  "figure": "1.12",
  "caption": "With dev active, the profile file overrides exactly one ledger key; every other value falls through from the base file.",
  "look": "Look at the missing arrow from application.yaml's bank-name: once the dev file supplies that key, the base value is never consulted, while currency and the limit still come from the base file.",
  "type": "boxes",
  "legend": [
    { "role": "infra", "label": "config file" },
    { "role": "backend", "label": "bound record" },
    { "line": "muted", "label": "falls through" }
  ],
  "groups": [
    { "label": "application.yaml", "nodes": ["a1", "a2", "a3"], "role": "infra" },
    { "label": "application-dev.yaml", "nodes": ["b1"], "role": "infra" },
    { "label": "LedgerProperties", "nodes": ["c1", "c2", "c3"], "role": "backend" }
  ],
  "nodes": [
    { "id": "a1", "label": "bank-name", "sub": "Ledger Bank", "x": 10, "y": 30, "w": 130, "h": 40, "role": "infra", "mono": true },
    { "id": "a2", "label": "currency", "sub": "CAD", "x": 10, "y": 84, "w": 130, "h": 40, "role": "infra", "mono": true },
    { "id": "a3", "label": "daily-transfer", "sub": "limits: 5000.00", "x": 10, "y": 138, "w": 130, "h": 40, "role": "infra", "mono": true },
    { "id": "b1", "label": "bank-name", "sub": "Ledger Bank (dev)", "x": 175, "y": 30, "w": 130, "h": 40, "role": "infra", "mono": true },
    { "id": "c1", "label": "bankName", "sub": "Ledger Bank (dev)", "x": 380, "y": 30, "w": 130, "h": 40, "role": "backend", "mono": true },
    { "id": "c2", "label": "currency", "sub": "CAD", "x": 380, "y": 84, "w": 130, "h": 40, "role": "backend", "mono": true },
    { "id": "c3", "label": "dailyTransfer", "sub": "limits(): 5000.0", "x": 380, "y": 138, "w": 130, "h": 40, "role": "backend", "mono": true }
  ],
  "edges": [
    { "from": "b1", "to": "c1", "label": "wins", "style": "accent" },
    { "from": "a2", "to": "c2", "label": "not overridden", "style": "muted" },
    { "from": "a3", "to": "c3", "style": "muted" }
  ]
}
```

**Making `spring-boot:run` use dev.** The Boot Maven plugin has its own `profiles` parameter:

**`apps/ledger-api/ledger-app/pom.xml`** (plugin section)
```xml
<plugin>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-maven-plugin</artifactId>
  <configuration>
    <!-- `./mvnw spring-boot:run` starts with the dev profile; override with -Dspring-boot.run.profiles=... -->
    <profiles>
      <profile>dev</profile>   <!-- ← a plugin parameter, not a Spring property -->
    </profiles>
  </configuration>
</plugin>
```

:::jargon Plugin parameter vs Spring property
`<profiles>` configures the **plugin**, not your app. When `spring-boot:run` starts the application it turns the list into the program argument `--spring.profiles.active=dev` (a rank-11 source). Its command-line form is the *user property* `spring-boot.run.profiles`: `-Dspring-boot.run.profiles=foo`.
:::

Checked: `./mvnw -pl ledger-app spring-boot:run` logs `The following 1 profile is active: "dev"`; adding `-Dspring-boot.run.profiles=foo` logs `"foo"` instead.

:::gotcha
**`<profiles>` only exists inside `spring-boot:run`.** Checked: `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar` starts with the `default` profile and returns `"bankName":"Ledger Bank"`; `SPRING_PROFILES_ACTIVE=dev java -jar …` returns `"Ledger Bank (dev)"`.
:::

## Type-safe configuration: one record for `ledger.*`

*Why one record instead of `@Value` on every field?*

:::intuition
**A properties record is the branch's printed rate card: read once at opening, identical for every teller all day.** `@Value` in each class is every teller phoning head office for one number: the key's spelling repeats everywhere and a typo fails late. In Python terms: one `pydantic-settings` `BaseSettings` class instead of `os.environ["LEDGER_BANK_NAME"]` scattered through the code.
:::

What you will see in older code, and what we do *not* write:

```java
@Value("${ledger.bank-name}") String bankName;   // one key, one string, repeated wherever it is needed
```

How the record binds, step by step:

1. `@ConfigurationProperties("ledger")` sets the **prefix**: each component binds to `ledger.<component>`.
2. A record has exactly one constructor, so Boot uses **constructor binding**: values go in once, there are no setters, and nothing can change them after startup.
3. `@DefaultValue("CAD")` supplies a value when no source has the key. On a nested record, an **empty** `@DefaultValue` means "build it anyway, with its own defaults". Without it, a missing `ledger.limits` section leaves `limits()` `null`.
4. `@ConfigurationPropertiesScan` on `LedgerApplication` registers every `@ConfigurationProperties` type in `dev.ledger` and below as a bean.
5. `BankController` receives `LedgerProperties` through its constructor, like any bean (lesson 03).

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerProperties.java`**
```java
package dev.ledger.config;

import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Every {@code ledger.*} property, bound once at startup into one immutable object.
 *
 * <p>Relaxed binding maps {@code ledger.bank-name} (yaml), {@code LEDGER_BANK_NAME} (env var) and
 * {@code --ledger.bankName} (command line) onto the {@code bankName} component. A record with one
 * constructor means constructor binding: no setters, no mutation after startup.
 */
@ConfigurationProperties("ledger")                     // ← prefix: ledger.*
public record LedgerProperties(
    String bankName,                                   // ← ledger.bank-name; no default: null if unset
    @DefaultValue("CAD") String currency,              // ← used when no source has ledger.currency
    @DefaultValue Limits limits,                       // ← empty default: always build Limits
    @DefaultValue DemoData demoData) {

  public record Limits(@DefaultValue("5000.00") BigDecimal dailyTransfer) {}   // ← ledger.limits.daily-transfer

  /** Mirrors the ledger.demo-data.* keys so the IDE knows them; the bean condition reads the Environment directly. */
  public record DemoData(@DefaultValue("true") boolean enabled) {}
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java`** (annotations)
```java
@SpringBootApplication
@ConfigurationPropertiesScan        // ← org.springframework.boot.context.properties: scan dev.ledger for @ConfigurationProperties
public class LedgerApplication {
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankInfoResponse.java`**
```java
package dev.ledger.bank;

import java.math.BigDecimal;

public record BankInfoResponse(String bankName, String currency, BigDecimal dailyTransferLimit) {}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankController.java`**
```java
package dev.ledger.bank;

import dev.ledger.config.LedgerProperties;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Shows the frontend who it is talking to. The values come from configuration, not code. */
@RestController
@RequestMapping("/api/bank")
public class BankController {

  private final LedgerProperties properties;          // ← injected like any other bean

  public BankController(LedgerProperties properties) {
    this.properties = properties;
  }

  @GetMapping
  public BankInfoResponse info() {
    return new BankInfoResponse(properties.bankName(), properties.currency(), properties.limits().dailyTransfer());
  }
}
```

:::docs https://docs.spring.io/spring-boot/reference/features/external-config.html
"The `@Value` annotation is a core container feature, and it does not provide the same features as type-safe configuration properties." The page's table: relaxed binding (yes vs limited), meta-data support (yes vs no), SpEL evaluation (no vs yes).
:::

:::jargon spring-boot-configuration-processor, optional
An **annotation processor** is a compiler plug-in that runs inside `javac`. This one reads `@ConfigurationProperties` classes and writes `META-INF/spring-configuration-metadata.json`, which IDEs use to autocomplete `ledger.*` keys in YAML. `<optional>true</optional>` means "needed to build this module, not passed on to modules that depend on it"; since Boot 4 the plugin also leaves optional dependencies out of the executable jar.
:::

:::gotcha
**Slices do not scan for properties.** A `@WebMvcTest` builds only the web layer, so `LedgerProperties` is not registered there. Checked: remove `@EnableConfigurationProperties(LedgerProperties.class)` from `BankControllerTest` and it fails with `No qualifying bean of type 'dev.ledger.config.LedgerProperties' available`. That annotation registers one properties class explicitly.
:::

## Conditional beans: auto-configuration in miniature

*How does Boot decide that a bean should not exist?*

:::intuition
**A condition is a doorman at the container: it checks one fact before the bean is even built.** Ledger's demo teller (`DemoDataLoader`) only comes in on training days. If `ledger.demo-data.enabled` is `false`, nobody hires them, so nobody seeds Alice and Bob. Boot's own auto-configuration classes are guarded by the same kind of doormen; that is how declaring your own bean makes Boot's version back off.
:::

What the container does with `@ConditionalOnProperty(name = "ledger.demo-data.enabled", havingValue = "true", matchIfMissing = true)`:

1. Component scanning finds `DemoDataLoader` (lesson 03). Nothing is created yet.
2. Before registering it, the container evaluates the condition against the `Environment`.
3. Key absent: `matchIfMissing = true` makes it match. Value `true`: equals `havingValue`, match. Value `false`: no match.
4. No match: no bean definition, so no instance, `run(...)` is never called, and `GET /api/accounts` returns `[]`.

```diagram
{
  "figure": "1.13",
  "caption": "The same class, three Environments: the condition decides whether a DemoDataLoader bean is ever created.",
  "look": "Look at the third panel: the bean is not created and then disabled. It is never created at all, so nothing seeds the two demo accounts.",
  "type": "panels",
  "legend": [
    { "role": "infra", "label": "Environment value" },
    { "role": "backend", "label": "bean created" },
    { "box": "dashed", "label": "no bean" }
  ],
  "panels": [
    { "title": "key absent", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "(no demo-data key)", "x": 4, "y": 8, "w": 145, "h": 36, "role": "infra" },
      { "id": "c", "label": "matchIfMissing = true", "x": 4, "y": 96, "w": 145, "h": 40, "mono": true },
      { "id": "b", "label": "DemoDataLoader", "sub": "seeds Alice and Bob", "x": 4, "y": 188, "w": 145, "h": 42, "role": "backend", "mono": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "missing" }, { "from": "c", "to": "b", "label": "match" } ] } },
    { "title": "enabled: true", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "enabled = true", "x": 4, "y": 8, "w": 145, "h": 36, "role": "infra", "mono": true },
      { "id": "c", "label": "havingValue = \"true\"", "x": 4, "y": 96, "w": 145, "h": 40, "mono": true },
      { "id": "b", "label": "DemoDataLoader", "sub": "seeds Alice and Bob", "x": 4, "y": 188, "w": 145, "h": 42, "role": "backend", "mono": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "equal" }, { "from": "c", "to": "b", "label": "match" } ] } },
    { "title": "enabled: false", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "enabled = false", "x": 4, "y": 8, "w": 145, "h": 36, "role": "infra", "mono": true },
      { "id": "c", "label": "havingValue = \"true\"", "x": 4, "y": 96, "w": 145, "h": 40, "mono": true },
      { "id": "b", "label": "no bean", "sub": "GET /api/accounts → []", "x": 4, "y": 188, "w": 145, "h": 42, "dashed": true, "accent": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "not equal" }, { "from": "c", "to": "b", "label": "no match", "style": "dashed" } ] } }
  ]
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java`**
```java
@Component
@ConditionalOnProperty(name = "ledger.demo-data.enabled", havingValue = "true", matchIfMissing = true) // ← evaluated BEFORE the bean exists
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
  public void run(ApplicationArguments args) {                 // ← never called when the condition fails
    if (accounts.listAccounts().isEmpty()) {
      accounts.openAccount("Alice", new BigDecimal("100.00"));
      accounts.openAccount("Bob", new BigDecimal("50.00"));
      log.info("Seeded 2 demo accounts");
    }
  }
}
```
The new import is `org.springframework.boot.autoconfigure.condition.ConditionalOnProperty`.

**Proving it without starting the app.** The start tag gave you this test:

**`apps/ledger-api/ledger-app/src/test/java/dev/ledger/DemoDataConditionTest.java`** (body)
```java
private final ApplicationContextRunner runner = new ApplicationContextRunner()
    .withBean(AccountService.class, () -> mock(AccountService.class))   // ← DemoDataLoader's one dependency
    .withUserConfiguration(DemoDataLoader.class);                      // ← the class under test, nothing else

@Test
void demoDataLoaderBacksOffWhenDisabled() {
  runner.withPropertyValues("ledger.demo-data.enabled=false")          // ← a one-off Environment
      .run(context -> assertThat(context).doesNotHaveBean(DemoDataLoader.class));
}
```

:::jargon ApplicationContextRunner
A test helper that builds a small, throw-away `ApplicationContext` from exactly the pieces you hand it (`withBean`, `withUserConfiguration`, `withPropertyValues`), then passes it to `run(context -> …)` for AssertJ checks such as `hasSingleBean` and `doesNotHaveBean`. No web server, no component scan, so each context starts in milliseconds.
:::

**Asking Boot why.** The `--debug` switch prints the *conditions evaluation report*: every condition, matched or not. Checked: `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar --debug --ledger.demo-data.enabled=false` lists, under "Negative matches": `DemoDataLoader: Did not match: - @ConditionalOnProperty (ledger.demo-data.enabled=true) found different value in property 'ledger.demo-data.enabled'`.

:::gotcha
**The condition never reads `LedgerProperties`.** It looks at the raw `Environment` while the container is still deciding which beans to create, so the record's `@DefaultValue("true")` on `demoData.enabled` does not reach it. That is why `matchIfMissing = true` repeats the default. Change one, change both.
:::

## Your task

:::recipe
Paths are relative to `apps/ledger-api/`. The start tag added three tests tagged `lesson-05`: `LedgerPropertiesTest`, `BankControllerTest`, `DemoDataConditionTest`.

1. **`ledger-app/pom.xml`**: add this dependency after `spring-boot-starter-webmvc`, then give `spring-boot-maven-plugin` the `<configuration>` block shown in the Profiles section.
```xml
<!-- Generates META-INF/spring-configuration-metadata.json at compile time so the IDE autocompletes ledger.* keys. -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-configuration-processor</artifactId>
  <optional>true</optional>
</dependency>
```
2. Create **`ledger-app/src/main/java/dev/ledger/config/LedgerProperties.java`** exactly as shown above.
3. **`LedgerApplication.java`**: add `@ConfigurationPropertiesScan` under `@SpringBootApplication`, importing `org.springframework.boot.context.properties.ConfigurationPropertiesScan`.
4. **`ledger-app/src/main/resources/application.yaml`**: append the `ledger:` block. Create **`application-dev.yaml`** next to it. Both files are shown in full above.
5. Create **`dev/ledger/bank/BankInfoResponse.java`** and **`dev/ledger/bank/BankController.java`** (under `ledger-app/src/main/java/`) as shown.
6. **`DemoDataLoader.java`**: add the `@ConditionalOnProperty(...)` line and its import.
7. Run this lesson's tests: `./mvnw -q -B test -Dgroups=lesson-05 -Dsurefire.failIfNoSpecifiedTests=false` (the second flag is explained in lesson 07).
8. See it live: `./mvnw -pl ledger-app spring-boot:run`, then in another terminal `curl localhost:8080/api/bank`. Stop with Ctrl+C.
:::

Checked: the step-7 command ends with `Checked: 7 test(s) in 3 class(es) ran in this invocation.`
Checked: step 8 returns `{"bankName":"Ledger Bank (dev)","currency":"CAD","dailyTransferLimit":5000.0}`.

What **Check my work** runs:

- **LedgerPropertiesTest and BankControllerTest pass (binding, defaults, dev profile)**: every `lesson-05` test. `properties` overrides bind onto the record, base-file values apply with no profile, `@ActiveProfiles("dev")` changes the name, the `@WebMvcTest` serves `GET /api/bank`, and `DemoDataConditionTest` sees the bean appear and back off.
- **Type-safe properties record, profile file, and dev profile default for spring-boot:run**: reads your files for `@ConfigurationProperties("ledger")` on a record with `@DefaultValue` and no `@Value`, `@ConfigurationPropertiesScan`, a `ledger:` section with `bank-name`, `application-dev.yaml` overriding `bank-name`, the plugin's `<profile>dev</profile>`, the `@ConditionalOnProperty` on `DemoDataLoader`, and a `BankController` mapped to `/api/bank`.

## Where this fits

Lesson 06 meets a condition you did not write: Boot's own problem-details handler backs off because yours exists. Lesson 07 moves `LedgerProperties` into the new `ledger-core` module, lesson 10 replaces `DemoDataLoader` with Flyway seed data, and lesson 41 returns to profiles for packaging.

## Answers to the opening questions

1. **"Env Bank".** Environment variables (rank 5) outrank config files (rank 3). Without the variable: "Ledger Bank (dev)" under `spring-boot:run`, "Ledger Bank" under plain `java -jar`.
2. **One record is one place:** keys spelled once, relaxed binding everywhere, `@DefaultValue` for gaps, IDE autocompletion, immutable after startup. `@Value` gives a string per call site and none of that.
3. **Put a condition on it.** `@ConditionalOnProperty` runs before the bean is created; on no match the bean is never defined. `ApplicationContextRunner` proves it in milliseconds with tiny contexts; `--debug` shows the same decision in a running app.
