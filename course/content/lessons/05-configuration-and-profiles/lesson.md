---
id: "05"
slug: "05-configuration-and-profiles"
title: "Configuration, profiles and conditional beans"
phase: 1
minutes: 75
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
figures: 7
---

:::questions
1. **Four sources, one name.** `application.yaml` says `Ledger Bank`, `application-dev.yaml` says `Ledger Bank (dev)`, the shell exports `LEDGER_BANKNAME="Env Bank"`, and the command line says `--ledger.bank-name="CLI Bank"`. What does `GET /api/bank` print, and what does it print as you take the sources away one at a time?
2. **True and not true.** Start Ledger with `--ledger.demo-data.enabled=yes`. `GET /api/accounts` returns `[]`, so Alice and Bob were never seeded, yet `LedgerProperties.demoData().enabled()` is `true` in the same JVM. Which of the two readers is wrong?
3. **148 milliseconds.** `DemoDataConditionTest` builds two Spring containers and checks a bean in each in 0.148 s. The first `@SpringBootTest` in the same run takes 1.9 s. What does the fast test leave out, and why is that enough?

*The first answer is a ranked list. The second is two readers of the same list that disagree about one word. The third is a container you assemble by hand.*
:::

Lesson 04 put Ledger on the network: `GET /api/accounts` lists Alice and Bob, whom `DemoDataLoader` (lesson 03) seeds at startup, and `POST /api/accounts` opens a new account. Everything the app knows about itself is written in Java. The bank has no name, the daily transfer limit is a number nobody can see, and a production server would seed the same two demo customers as your laptop. Changing any of that means recompiling. After this lesson Ledger answers `GET /api/bank` from configuration, behaves differently under a `dev` profile with the same jar, and can be told not to create the demo seeder at all.

## The code names a key; something else answers

`BankController` needs the bank's name. The obvious attempt is a string constant, and it fails the first time someone wants a different name on a test server. So the name moves into a file that ships next to the code, `application.yaml`, which Boot reads at startup:

```yaml
ledger:                      # ← comments marked ← are ours, not in the file
  bank-name: Ledger Bank
  currency: CAD
  limits:
    daily-transfer: 5000.00  # ← nested key: ledger.limits.daily-transfer
  demo-data:
    enabled: true
```

```text
$ curl localhost:8080/api/bank
{"bankName":"Ledger Bank","currency":"CAD","dailyTransferLimit":5000.0}
```

A file alone is not enough, because it is baked into the jar. The real mechanism is one level up. At startup Boot builds one object, the **`Environment`**, which holds an ordered list of **property sources**. A property source is anything that maps keys to values: a YAML file, the operating system's environment variables, the command-line arguments, the `properties` of a test. When code asks for `ledger.bank-name`, the `Environment` walks the list from the top and returns the first value it finds. Sources further down are still there; for that key they are never read.

```diagram
{
  "figure": "5.1",
  "caption": "A lookup walks the property sources from the top and stops at the first one that has the key, so the same jar can be given a different name without being rebuilt.",
  "look": "Look at where @DefaultValue sits: below every file. It is not a property source at all, only what the binder falls back to when nothing above it has the key.",
  "type": "stack",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "property source" },
    { "role": "backend", "label": "Java fallback" },
    { "line": "muted", "label": "key not here: look lower" }
  ],
  "layers": [
    { "id": "test", "label": "Test properties", "sub": "@SpringBootTest(properties = …)", "role": "infra" },
    { "id": "cli", "label": "Command-line arguments", "sub": "--ledger.bank-name=CLI Bank", "role": "infra" },
    { "id": "env", "label": "OS environment variables", "sub": "LEDGER_BANKNAME=Env Bank", "role": "infra", "accent": true },
    { "id": "dev", "label": "application-dev.yaml", "sub": "only while dev is active", "role": "infra", "mono": true },
    { "id": "base", "label": "application.yaml", "sub": "bank-name: Ledger Bank", "role": "infra", "mono": true },
    { "id": "def", "label": "@DefaultValue", "sub": "only if no source has the key", "role": "backend", "mono": true }
  ],
  "arrows": [
    { "from": "test", "to": "cli", "label": "not set", "style": "muted" },
    { "from": "cli", "to": "env", "label": "not set", "style": "muted" }
  ],
  "side": [
    { "layer": "test", "text": "rank 12 of 15" },
    { "layer": "cli", "text": "rank 11" },
    { "layer": "env", "text": "rank 5: answers here" },
    { "layer": "dev", "text": "rank 3, profile file" },
    { "layer": "base", "text": "rank 3, base file" }
  ]
}
```

The ranks are Boot's numbering of fifteen kinds of source; its docs: "Later property sources can override the values defined in earlier ones." Both YAML files share rank 3 ("config data"), and inside it the profile file wins.

:::keyidea The source decides, not the code
A setting's value is decided by where it is found, not by the code that reads it. The `Environment` is a pile of notices read from the top: head office's standard sheet at the bottom, the branch's overlay on it, a manager's sticky note on top. To change Ledger between laptop, test and production, change which notices are pinned up; never the Java.
:::

:::worked Four runs, one key
Start the packaged jar four times, adding one source per run, and ask `GET /api/bank` each time. Which `bankName` comes back?

**Solution.** Walk Figure 5.1 from the top and stop at the first source that has `ledger.bank-name`.

| run | sources present (highest first) | first hit | `bankName` |
|---|---|---|---|
| A | base file | rank 3, base | `Ledger Bank` |
| B | dev file, base file | rank 3, profile file | `Ledger Bank (dev)` |
| C | env var, dev file, base file | rank 5 | `Env Bank` |
| D | CLI, env var, dev file, base file | rank 11 | `CLI Bank` |

Run B used `SPRING_PROFILES_ACTIVE=dev java -jar …`, C added `LEDGER_BANKNAME="Env Bank"`, D added `--ledger.bank-name="CLI Bank"`. The responses were exactly the last column; `currency` stayed `CAD`, since only the base file has it.
:::

```diagram
{
  "figure": "5.2",
  "caption": "Three snapshots of the same lookup: each new source that has the key takes over, and the ones below it stop being read for bank-name.",
  "look": "Look at the base file in panel (c): it still says Ledger Bank and is still loaded, but no arrow leaves it. Nothing was deleted; something above it answered first.",
  "type": "panels",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "property source" },
    { "role": "backend", "label": "bound value" },
    { "box": "dashed", "label": "not set in this run" }
  ],
  "panels": [
    { "title": "(a) base file only", "spec": { "type": "boxes", "nodes": [
      { "id": "e", "label": "env var", "sub": "not set", "x": 0, "y": 0, "w": 112, "h": 38, "dashed": true },
      { "id": "d", "label": "dev file", "sub": "not loaded", "x": 0, "y": 48, "w": 112, "h": 38, "dashed": true },
      { "id": "b", "label": "base file", "sub": "Ledger Bank", "x": 0, "y": 96, "w": 112, "h": 38, "role": "infra" },
      { "id": "r", "label": "bankName", "sub": "Ledger Bank", "x": 0, "y": 170, "w": 112, "h": 40, "role": "backend", "mono": true } ],
      "edges": [ { "from": "b", "to": "r" } ] } },
    { "title": "(b) dev profile on", "spec": { "type": "boxes", "nodes": [
      { "id": "e", "label": "env var", "sub": "not set", "x": 0, "y": 0, "w": 112, "h": 38, "dashed": true },
      { "id": "d", "label": "dev file", "sub": "Ledger Bank (dev)", "x": 0, "y": 48, "w": 112, "h": 38, "role": "infra" },
      { "id": "b", "label": "base file", "sub": "Ledger Bank", "x": 0, "y": 96, "w": 112, "h": 38, "role": "infra" },
      { "id": "r", "label": "bankName", "sub": "Ledger Bank (dev)", "x": 0, "y": 170, "w": 112, "h": 40, "role": "backend", "mono": true } ],
      "edges": [ { "from": "d", "to": "r", "via": [ { "x": 126, "y": 67 }, { "x": 126, "y": 190 } ] } ] } },
    { "title": "(c) env var set", "spec": { "type": "boxes", "nodes": [
      { "id": "e", "label": "env var", "sub": "Env Bank", "x": 0, "y": 0, "w": 112, "h": 38, "role": "infra" },
      { "id": "d", "label": "dev file", "sub": "Ledger Bank (dev)", "x": 0, "y": 48, "w": 112, "h": 38, "role": "infra" },
      { "id": "b", "label": "base file", "sub": "Ledger Bank", "x": 0, "y": 96, "w": 112, "h": 38, "role": "infra" },
      { "id": "r", "label": "bankName", "sub": "Env Bank", "x": 0, "y": 170, "w": 112, "h": 40, "role": "backend", "mono": true } ],
      "edges": [ { "from": "e", "to": "r", "style": "accent", "via": [ { "x": 126, "y": 19 }, { "x": 126, "y": 190 } ] } ] } }
  ]
}
```

:::yourturn Currency from the environment
With the dev profile active and `LEDGER_CURRENCY=EUR` exported, what do `bankName` and `currency` come back as? Which file is consulted for each?
---
`bankName` is `Ledger Bank (dev)`: no source above the dev file has `ledger.bank-name`, so the dev file answers. `currency` is `EUR`: the environment variable (rank 5) has `ledger.currency`, so neither YAML file is read for it. The lookup is per key, not per file. Checked with `SPRING_PROFILES_ACTIVE=dev LEDGER_CURRENCY=EUR java -jar …`: dev name, EUR.
:::

## One key, four spellings

Shells allow neither dots nor dashes in variable names. Boot's answer is **relaxed binding**: the binder treats several spellings as one property; the canonical one is `ledger.bank-name`.

| Where | Spelling |
|---|---|
| YAML or `.properties` | `ledger.bank-name` |
| record component | `bankName` |
| command line | `--ledger.bank-name="CLI Bank"` |
| environment variable | `LEDGER_BANKNAME` |

:::docs https://docs.spring.io/spring-boot/reference/features/external-config.html
"To convert a property name in the canonical-form to an environment variable name you can follow these rules: Replace dots (`.`) with underscores (`_`). Remove any dashes (`-`). Convert to uppercase."
:::

So `ledger.bank-name` becomes `LEDGER_BANKNAME`. `LEDGER_BANK_NAME` also binds (we ran both): Boot also tries a legacy form that writes a dash as `_`. Prefer the documented one.

```diagram
{
  "figure": "5.3",
  "caption": "Relaxed binding maps every spelling of the key onto one record component, so each kind of source can use the spelling its own syntax allows.",
  "look": "Look at the environment variable's arrow: LEDGER_BANKNAME has neither dots nor a dash, yet it lands on the same bankName as the YAML key. The binder does the translation; no code does.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "property source" },
    { "role": "backend", "label": "record component" }
  ],
  "nodes": [
    { "id": "y", "label": "ledger.bank-name", "sub": "application.yaml", "x": 0, "y": 0, "w": 176, "h": 42, "role": "infra", "mono": true },
    { "id": "c", "label": "--ledger.bank-name", "sub": "command line", "x": 0, "y": 64, "w": 176, "h": 42, "role": "infra", "mono": true },
    { "id": "e", "label": "LEDGER_BANKNAME", "sub": "environment", "x": 0, "y": 128, "w": 176, "h": 42, "role": "infra", "mono": true },
    { "id": "r", "label": "bankName", "sub": "LedgerProperties", "x": 330, "y": 64, "w": 130, "h": 42, "role": "backend", "mono": true }
  ],
  "edges": [
    { "from": "y", "to": "r", "label": "Ledger Bank" },
    { "from": "c", "to": "r", "label": "CLI Bank" },
    { "from": "e", "to": "r", "label": "Env Bank", "style": "accent" }
  ]
}
```

:::trap A YAML number is not a decimal string
`daily-transfer: 5000.00` looks like money, but YAML reads it as a floating-point number, and a float has no idea how many zeros were typed. It reaches the binder as `5000.0`, and that is what `GET /api/bank` prints. The same key given as text keeps its scale: `--ledger.limits.daily-transfer=5000.00` returns `5000.00`. Quote money in YAML (`"5000.00"`) when the scale matters. Lesson 11 settles money on the wire for good.
:::

:::yourturn The limit as an environment variable
(a) Apply the three rules to `ledger.limits.daily-transfer`. (b) Export it as `750.00` and start the jar. Predict `dailyTransferLimit` in the response, including the number of decimal places.
---
(a) `LEDGER_LIMITS_DAILYTRANSFER`: dots become underscores, the dash disappears, everything is uppercase. (b) `750.00`, with both zeros. An environment variable is always text, so the binder converts the string `"750.00"` straight to a `BigDecimal` of scale 2; no YAML float sits in between. Checked: `{"bankName":"Ledger Bank","currency":"CAD","dailyTransferLimit":750.00}`.
:::

## A profile is an overlay, not a copy

Environment variables say "this machine is different". A team also needs "this kind of environment is different": the laptop always wants a recognisable bank name and chattier logs. A **profile** is a name for such an environment, and for each active profile Boot loads `application-{profile}.yaml` on top of `application.yaml`. The docs put the rule in one line: "profile-specific files always overriding the non-specific ones". The dev file therefore holds only differences:

```yaml
# Loaded ON TOP of application.yaml when the "dev" profile is active. Only the differences live here.
ledger:
  bank-name: Ledger Bank (dev)

logging:
  level:
    dev.ledger: DEBUG
```

A profile becomes active through the property `spring.profiles.active`, which is itself just a key in the `Environment`: `--spring.profiles.active=dev`, `SPRING_PROFILES_ACTIVE=dev`, or `@ActiveProfiles("dev")` on a test. If nothing sets it, Boot activates a profile called `default`, and the log says so.

For daily work, Ledger asks the Spring Boot Maven plugin to do it. The plugin's `run` goal has a `profiles` parameter, and `ledger-app/pom.xml` sets it:

```xml
<plugin>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-maven-plugin</artifactId>
  <configuration>
    <!-- `./mvnw spring-boot:run` starts with the dev profile; override with -Dspring-boot.run.profiles=... -->
    <profiles>
      <profile>dev</profile>    <!-- ← a plugin parameter, not a Spring property -->
    </profiles>
  </configuration>
</plugin>
```

When `spring-boot:run` launches the application, it turns that list into the program argument `--spring.profiles.active=dev`, a rank-11 source. Its command-line form is the Maven **user property** `spring-boot.run.profiles` (a value set with `-D` on the Maven command line): `-Dspring-boot.run.profiles=foo` logs `The following 1 profile is active: "foo"` instead.

```diagram
{
  "figure": "5.4",
  "caption": "The dev profile is switched on by the Maven plugin, so the same jar started with `java -jar` runs without it.",
  "look": "Look at the third layer on each side: `spring-boot:run` injects one program argument, and `java -jar` has nothing in that slot, so Boot falls back to the default profile and never opens `application-dev.yaml`.",
  "type": "compare",
  "width": 468,
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "backend", "label": "the running app" },
    { "role": "infra", "label": "config files" }
  ],
  "left": { "title": "`./mvnw spring-boot:run`", "spec": { "type": "stack", "layers": [
    { "label": "ledger-app/pom.xml", "sub": "profiles: dev", "role": "build", "mono": true },
    { "label": "spring-boot:run", "sub": "launches LedgerApplication", "role": "build", "mono": true },
    { "label": "program argument", "sub": "--spring.profiles.active=dev", "role": "backend", "accent": true },
    { "label": "dev profile active", "sub": "base + dev file", "role": "infra" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ] } },
  "right": { "title": "`java -jar ledger-app-….jar`", "spec": { "type": "stack", "layers": [
    { "label": "the packaged jar", "sub": "no plugin involved", "role": "build" },
    { "label": "java launcher", "sub": "launches LedgerApplication", "role": "backend" },
    { "label": "no arguments", "sub": "nothing sets the profile", "role": "backend" },
    { "label": "default profile", "sub": "base file only", "role": "infra" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ] } }
}
```

:::yourturn Which name does production see?
You build the jar with `./mvnw -DskipTests package` and start it on a server with `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar` and nothing else. (a) Which profile is active? (b) What is `bankName`? (c) Name one way to get the dev name without editing any file.
---
(a) `default`. The log line was `No active profile set, falling back to 1 default profile: "default"`. The `<profiles>` list lives in the plugin's configuration and exists only while `spring-boot:run` is launching the app. (b) `Ledger Bank`, from the base file. (c) Set the profile through any source the jar does read: `SPRING_PROFILES_ACTIVE=dev java -jar …` or `java -jar … --spring.profiles.active=dev`. Both were checked and return `Ledger Bank (dev)`.
:::

## Read once, into one record

Asking the `Environment` for each key at the point of use is possible, and older code does it with `@Value`:

```java
@Value("${ledger.bank-name}") String bankName;   // one key, one string, repeated wherever it is needed
```

Every user repeats the key, and a typo fails only when that class is created. Ledger binds the whole `ledger` subtree once, at startup, into one immutable record. In Python terms, it is one `pydantic-settings` `BaseSettings` class instead of `os.environ["LEDGER_BANKNAME"]` scattered through the code.

```java
@ConfigurationProperties("ledger")                     // ← prefix: every component binds to ledger.<name>
public record LedgerProperties(
    String bankName,                                   // ← ledger.bank-name; no default, null if unset
    @DefaultValue("CAD") String currency,
    @DefaultValue Limits limits,                       // ← empty default: always build a Limits
    @DefaultValue DemoData demoData) {

  public record Limits(@DefaultValue("5000.00") BigDecimal dailyTransfer) {}

  /** Mirrors the ledger.demo-data.* keys so the IDE knows them; the bean condition reads the Environment directly. */
  public record DemoData(@DefaultValue("true") boolean enabled) {}
}
```

**`@ConfigurationProperties("ledger")`** names the prefix. A record has exactly one constructor, so Boot uses **constructor binding**: it collects every value first and calls the constructor once; there are no setters, and nothing can change the values after startup. **`@DefaultValue("CAD")`** is what the binder passes when no source has the key. On a nested record an *empty* `@DefaultValue` means "build this one anyway, with its own defaults"; without it, the docs say a missing nested section leaves the component `null`. Finally, **`@ConfigurationPropertiesScan`** on `LedgerApplication` registers every `@ConfigurationProperties` type in `dev.ledger` and below as a bean, and `BankController` receives the record through its constructor like any other bean (lesson 03):

```java
@GetMapping
public BankInfoResponse info() {
  return new BankInfoResponse(properties.bankName(), properties.currency(), properties.limits().dailyTransfer());
}
```

```diagram
{
  "figure": "5.5",
  "caption": "The ledger subtree becomes a tree of records, and every leaf except `bankName` has a default, so the app starts even when the YAML block is missing.",
  "look": "Look at the crimson leaf, `bankName`: it is the only leaf with no default. Delete the key from every source and the app still starts, but `GET /api/bank` prints `null` for the name.",
  "type": "tree",
  "direction": "right",
  "width": 468,
  "legend": [
    { "role": "backend", "label": "record" },
    { "role": "infra", "label": "bound value" },
    { "box": "dashed", "label": "no default" }
  ],
  "root": { "label": "LedgerProperties", "sub": "prefix ledger", "role": "backend", "mono": true, "children": [
    { "label": "bankName", "sub": "no default", "role": "infra", "mono": true, "dashed": true, "accent": true },
    { "label": "currency", "sub": "default CAD", "role": "infra", "mono": true },
    { "label": "limits", "sub": "empty default", "role": "backend", "mono": true, "children": [
      { "label": "dailyTransfer", "sub": "5000.00", "role": "infra", "mono": true }
    ] },
    { "label": "demoData", "sub": "empty default", "role": "backend", "mono": true, "children": [
      { "label": "enabled", "sub": "default true", "role": "infra", "mono": true }
    ] }
  ] }
}
```

:::docs https://docs.spring.io/spring-boot/reference/features/external-config.html
"The `@Value` annotation is a core container feature, and it does not provide the same features as type-safe configuration properties." The table under that sentence: relaxed binding (yes vs limited), meta-data support (yes vs no), SpEL evaluation (no vs yes).
:::

:::jargon Annotation processor, optional dependency
An **annotation processor** is a compiler plug-in that runs inside `javac`; `spring-boot-configuration-processor` writes `META-INF/spring-configuration-metadata.json` so IDEs autocomplete `ledger.*` keys. `<optional>true</optional>` means "needed to build this module, not passed on"; Boot 4 also leaves optional dependencies out of the jar (lesson 08).
:::

:::yourturn The missing section
Remove the empty `@DefaultValue` from the `limits` component, and remove the `limits:` block from `application.yaml`. (a) What does `properties.limits()` return? (b) What does `GET /api/bank` do? (c) Why does the inner `@DefaultValue("5000.00")` not help? Revert both changes afterwards with `git checkout -- ledger-app/src`.
---
(a) `null`. The docs, for their own example: "If the `security` property is not present at all, then the `Security` instance will be `null`." Only an empty `@DefaultValue` on the component asks Boot to build one anyway. (b) `info()` calls `properties.limits().dailyTransfer()` on `null`, so the request fails with a `NullPointerException` and a 500 response. (c) The inner default applies only once Boot decides to construct a `Limits`; with no key and no outer default it never constructs one, so there is no constructor call for the default to fill in.
:::

A `@WebMvcTest` (lesson 04) does not scan for properties classes, so `BankControllerTest` registers the record with `@EnableConfigurationProperties(LedgerProperties.class)`; without it the slice fails with `No qualifying bean of type 'dev.ledger.config.LedgerProperties' available`.

## A bean that is never built

The remaining problem is the seeder. On a production server nobody wants Alice and Bob, and an `if (enabled)` inside `run()` would leave a bean that exists only to do nothing. Spring has a better tool: a **condition**, a check the container evaluates *before* it creates a bean, deciding whether the bean exists at all.

```java
@Component
@ConditionalOnProperty(name = "ledger.demo-data.enabled", havingValue = "true", matchIfMissing = true) // ← evaluated before the bean exists
public class DemoDataLoader implements ApplicationRunner {
```

Component scanning finds `DemoDataLoader` as before, but before registering it the container reads `ledger.demo-data.enabled` from the `Environment`. If the key is absent, `matchIfMissing = true` makes the condition match; if the value equals `havingValue`, it matches; anything else, and there is no bean definition, so no instance, no `run(...)` call, and `GET /api/accounts` returns `[]`.

```diagram
{
  "figure": "5.6",
  "caption": "The same class meets three Environments, and the condition alone decides whether a `DemoDataLoader` bean is ever created.",
  "look": "Look at panel (c): the bean is not created and then switched off. It is never created at all, so there is nothing to call `run()` on and nothing seeds the two demo accounts.",
  "type": "panels",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "Environment" },
    { "role": "backend", "label": "bean created" },
    { "box": "dashed", "label": "no bean" }
  ],
  "panels": [
    { "title": "(a) key absent", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "no demo-data key", "x": 0, "y": 0, "w": 132, "h": 36, "role": "infra" },
      { "id": "c", "label": "condition", "sub": "matchIfMissing", "x": 0, "y": 90, "w": 132, "h": 40 },
      { "id": "b", "label": "DemoDataLoader", "sub": "seeds Alice, Bob", "x": 0, "y": 184, "w": 132, "h": 42, "role": "backend", "mono": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "missing" }, { "from": "c", "to": "b", "label": "match" } ] } },
    { "title": "(b) enabled: true", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "enabled = true", "x": 0, "y": 0, "w": 132, "h": 36, "role": "infra" },
      { "id": "c", "label": "condition", "sub": "havingValue true", "x": 0, "y": 90, "w": 132, "h": 40 },
      { "id": "b", "label": "DemoDataLoader", "sub": "seeds Alice, Bob", "x": 0, "y": 184, "w": 132, "h": 42, "role": "backend", "mono": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "equal" }, { "from": "c", "to": "b", "label": "match" } ] } },
    { "title": "(c) enabled: false", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "enabled = false", "x": 0, "y": 0, "w": 132, "h": 36, "role": "infra" },
      { "id": "c", "label": "condition", "sub": "havingValue true", "x": 0, "y": 90, "w": 132, "h": 40 },
      { "id": "b", "label": "no bean", "sub": "accounts: []", "x": 0, "y": 184, "w": 132, "h": 42, "dashed": true, "accent": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "differs" }, { "from": "c", "to": "b", "label": "no match", "style": "dashed" } ] } }
  ]
}
```

:::keyidea Auto-configuration is conditions
Boot's auto-configuration is this mechanism at scale: hundreds of configuration classes guarded by conditions such as "this class is on the classpath" or "no bean of this type exists yet". A condition is a doorman who checks one fact before anyone is hired; when your own bean makes Boot's back off, a doorman sent Boot's candidate home (lesson 06 meets one).
:::

You can ask Boot why each doorman decided as it did. The `--debug` switch prints the **conditions evaluation report**. With the seeder switched off, under "Negative matches":

```text
DemoDataLoader:
   Did not match:
      - @ConditionalOnProperty (ledger.demo-data.enabled=true) found different value in property 'ledger.demo-data.enabled'
```

:::worked One word, two readers
Start the jar with `--ledger.demo-data.enabled=yes`. Is there a `DemoDataLoader` bean, and what is `LedgerProperties.demoData().enabled()`?

**Solution.** Two different pieces of code read the same key, at different moments, with different rules.

| reader | when | rule for the string `yes` | result |
|---|---|---|---|
| `@ConditionalOnProperty` | while bean definitions are registered | equals `havingValue = "true"`? | no match: no bean |
| constructor binding | when the `LedgerProperties` bean is created | convert to `boolean` | `true` |

We ran it: `GET /api/accounts` returned `[]`, and a throwaway test printed `enabled()=true beans=0`. `--ledger.demo-data.enabled=TRUE`, by contrast, seeded both accounts: the condition compares without regard to case.
:::

:::trap The record is not the condition
`DemoData`'s `@DefaultValue("true")` and the condition's `matchIfMissing = true` look like one setting written twice. They are two settings. The condition reads the raw `Environment` while the container is still deciding which beans to create, long before any record is bound (Figure 5.7), so nothing it does can see the record. Change one default and you must change the other by hand; give the key a value only the converter understands, such as `yes`, and they disagree.
:::

```diagram
{
  "figure": "5.7",
  "caption": "Startup happens in a fixed order, and conditions run before any bean exists, which is why a condition can read the Environment but never `LedgerProperties`.",
  "look": "Look at where `LedgerProperties` is bound: in the third row, after every condition has already been decided. Nothing in the second row can depend on it.",
  "type": "timeline",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "configuration" },
    { "role": "backend", "label": "container work" }
  ],
  "rows": [
    { "label": "Environment", "segments": [ { "from": 0, "to": 1, "label": "sources ranked", "role": "infra" } ] },
    { "label": "Definitions", "segments": [ { "from": 1, "to": 2, "label": "conditions", "role": "backend", "accent": true } ] },
    { "label": "Beans", "segments": [ { "from": 2, "to": 3, "label": "records bound", "role": "backend" } ] },
    { "label": "Runners", "segments": [ { "from": 3, "to": 4, "label": "run()", "role": "backend" } ] }
  ],
  "ticks": [ { "t": 0, "label": "start" }, { "t": 4, "label": "ready" } ],
  "axis": "startup →"
}
```

## Proving an absence in milliseconds

How do you test that a bean does *not* exist? Starting the whole app once per property value costs seconds. Boot's test support offers **`ApplicationContextRunner`**: a helper that builds a small, throwaway container from exactly the pieces you hand it, with no web server and no component scan, and passes it to a lambda for AssertJ checks such as `hasSingleBean` and `doesNotHaveBean`. The start tag gave you this test:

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

:::worked Where the 1.9 seconds go
The lesson-05 run reported these times. Why is the condition test fifteen times faster than the first `@SpringBootTest`?

**Solution.** Compare what each one builds.

| test class | container built | time |
|---|---|---|
| `LedgerPropertiesTest$Defaults` | the whole app in a mock web environment: scan, every bean | 1.916 s |
| `LedgerPropertiesTest$DevProfile` | the whole app again, with `dev` | 0.201 s |
| `BankControllerTest` | web slice: one controller, MVC infrastructure | 0.319 s |
| `DemoDataConditionTest` (2 tests) | one mock, one class, one property | 0.148 s |

The first full context also pays for loading Spring's classes; later ones still build everything. The runner builds two beans per test, and the condition reads only the `Environment`, so that is all the test supplies.
:::

:::yourturn Which check breaks?
Suppose you forget to create `application-dev.yaml`. Of the three nested classes in `LedgerPropertiesTest` (`Binding`, `DevProfile`, `Defaults`), which fail, and with what?
---
Only `DevProfile`. It activates `dev` and asserts that `bankName` contains `dev`; with no dev file, the base file answers `Ledger Bank` and the assertion fails. `Binding` sets `ledger.bank-name=Test Bank` through the test's `properties` (rank 12) and `Defaults` expects the base file's values, so neither depends on the dev file.
:::

:::tryit Stack the sources yourself
From `apps/ledger-api`, start the app with three sources at once: `LEDGER_BANKNAME="Env Bank" ./mvnw -pl ledger-app spring-boot:run -Dspring-boot.run.arguments="--ledger.bank-name=CLI --debug"` (the plugin splits `arguments` on spaces, so the value is one word).

**Predict first.** Which profile is active, which `bankName` does `curl localhost:8080/api/bank` print, and does `DemoDataLoader` appear under "Positive matches" or "Negative matches"?

**Where to look.** The startup log's `The following 1 profile is active` line, the JSON from `curl`, and the `CONDITIONS EVALUATION REPORT` block printed before the app starts. Stop the app with Ctrl+C.
:::

## Your task

:::recipe
Paths are relative to `apps/ledger-api/`. The start tag added three tests tagged `lesson-05`: `LedgerPropertiesTest`, `BankControllerTest`, `DemoDataConditionTest`.

1. **`ledger-app/pom.xml`**: add this dependency after `spring-boot-starter-webmvc`, then give `spring-boot-maven-plugin` the `<configuration>` block shown in "A profile is an overlay".
```xml
<!-- Generates META-INF/spring-configuration-metadata.json at compile time so the IDE autocompletes ledger.* keys. -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-configuration-processor</artifactId>
  <optional>true</optional>
</dependency>
```
2. Create **`ledger-app/src/main/java/dev/ledger/config/LedgerProperties.java`**: `package dev.ledger.config;`, imports `java.math.BigDecimal`, `org.springframework.boot.context.properties.ConfigurationProperties` and `org.springframework.boot.context.properties.bind.DefaultValue`, then the record shown above.
3. **`LedgerApplication.java`**: add `@ConfigurationPropertiesScan` under `@SpringBootApplication`, importing `org.springframework.boot.context.properties.ConfigurationPropertiesScan`.
4. **`ledger-app/src/main/resources/application.yaml`**: append the `ledger:` block from the first section, with the comment line `# Our own settings. Bound to dev.ledger.config.LedgerProperties.` above it. Create **`application-dev.yaml`** next to it with the content shown in the profile section.
5. Create **`dev/ledger/bank/BankInfoResponse.java`** (under `ledger-app/src/main/java/`):
```java
package dev.ledger.bank;

import java.math.BigDecimal;

public record BankInfoResponse(String bankName, String currency, BigDecimal dailyTransferLimit) {}
```
   and **`dev/ledger/bank/BankController.java`**: a `@RestController` with `@RequestMapping("/api/bank")`, a constructor taking `LedgerProperties`, and the `@GetMapping info()` method shown above.
6. **`DemoDataLoader.java`**: add the `@ConditionalOnProperty(...)` line under `@Component`, importing `org.springframework.boot.autoconfigure.condition.ConditionalOnProperty`.
7. Run this lesson's tests: `./mvnw -q -B test -Dgroups=lesson-05 -Dsurefire.failIfNoSpecifiedTests=false` (the second flag is explained in lesson 07), or press **Check** in the course UI, or run `npm run check -- 05 --repo practice` from the course root.
8. See it live: `./mvnw -pl ledger-app spring-boot:run`, then `curl localhost:8080/api/bank` in another terminal. Stop with Ctrl+C.
:::

Checked: the step-7 command ends with `Checked: 7 test(s) in 3 class(es) ran in this invocation.`
Checked: step 8 returns `{"bankName":"Ledger Bank (dev)","currency":"CAD","dailyTransferLimit":5000.0}`.

**Check** runs every `lesson-05` test, then a script that reads your files for the record, the scan annotation, both YAML files, the plugin's `<profile>dev</profile>`, the condition and the `/api/bank` controller.

:::answers
1. `CLI Bank`. Command-line arguments (rank 11) outrank environment variables (rank 5), which outrank both config files (rank 3). Remove the argument and you get `Env Bank`; unset the variable and you get `Ledger Bank (dev)` under the dev profile; drop the profile and you get `Ledger Bank`.
2. Neither is wrong; they apply different rules at different times. The condition compares the raw string with `havingValue = "true"` before any bean exists and says no; the binder later converts `yes` to `true` for the record. That is why the two defaults have to be kept in step by hand.
3. Everything except the one class under test and its one dependency: no scan, no web layer, no other beans. A condition reads only the `Environment`, so a container with one property and one class is all it needs.

*Where a value comes from is configuration; whether a bean exists is a condition; both read the same ranked list.*
:::

## Takeaways

1. The `Environment` is a ranked list of property sources, and for each key the highest source that has it wins; profiles add a file to the list, they do not replace one.
2. Bind a whole prefix into one `@ConfigurationProperties` record: one spelling, relaxed binding from every source, defaults in one place, immutable after startup.
3. A condition decides whether a bean is ever defined, before any bean exists; auto-configuration is that idea applied hundreds of times, and `ApplicationContextRunner` tests it in milliseconds.

## Suggested reading

- [Spring Boot — Externalized configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html): the full fifteen-source order, the config-data file order, relaxed binding rules and the `@Value` comparison table quoted above.
- [Spring Boot — Profiles](https://docs.spring.io/spring-boot/reference/features/profiles.html): activation and the `default` profile.
- [Spring Boot — Auto-configuration](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html): why auto-configuration backs off, and the `--debug` report.
- [Spring Boot — Creating your own auto-configuration](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html): every `@Conditional…` annotation and the `ApplicationContextRunner` section.
- [Spring Boot Maven Plugin — Running your application](https://docs.spring.io/spring-boot/maven-plugin/run.html): the `profiles` and `arguments` parameters.
