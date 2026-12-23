---
id: "06"
slug: "06-configuration-and-profiles"
title: "Configuration, profiles and conditional beans"
phase: 1
minutes: 95
format: 3
concepts:
  - { name: "Spring Boot — Externalized configuration", url: "https://docs.spring.io/spring-boot/reference/features/external-config.html" }
  - { name: "Spring Boot — Profiles", url: "https://docs.spring.io/spring-boot/reference/features/profiles.html" }
  - { name: "Spring Boot — Auto-configuration", url: "https://docs.spring.io/spring-boot/reference/using/auto-configuration.html" }
  - { name: "Spring Boot — Creating your own auto-configuration (conditions)", url: "https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html" }
  - { name: "Spring Boot — Common application properties", url: "https://docs.spring.io/spring-boot/appendix/application-properties/index.html" }
  - { name: "Spring Boot Maven Plugin — Running your application", url: "https://docs.spring.io/spring-boot/maven-plugin/run.html" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/resources/application-dev.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankInfoResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java"
prereqs: ["05"]
figures: 8
deferred:
  - { what: "`<optional>true</optional>` on the configuration processor: a dependency needed to build this module and not passed on", where: "lesson 09" }
  - { what: "a Boot default your own bean replaces in Ledger (the error handling of `ProblemDetail`)", where: "lesson 07" }
  - { what: "money values with an exact number of decimals everywhere", where: "lesson 14" }
  - { what: "a `prod` profile and settings files outside the jar for the packaged application", where: "lesson 45" }
  - { what: "the demo accounts moving out of Java into database migrations (and the demo-data switch disappearing)", where: "lesson 12" }
---

After lesson 05, Ledger's server answers from any terminal: it lists accounts, shows one, and opens a new one. Everything it knows about itself, though, is written in Java or in a two-line settings file that lesson 02 asked you to create without explaining. The bank has no name, its daily transfer limit is a number nobody can see, and a production server would greet its first customers with the same two demo accounts, Alice and Bob, that your laptop seeds. Changing any of that today means changing code. This lesson moves those facts out of the code. By the end, Ledger answers a new request, `GET /api/bank`, from settings; behaves differently on your laptop than in production with the very same jar; and can be told not to create the demo accounts at all.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "spring-boot",
  "builtThrough": "06",
  "figure": "6.1",
  "caption": "Reading settings is Spring Boot's job: before anything else starts, Boot collects them and every layer above and below is set up from them.",
  "look": "Look at where the crimson layer sits: under your code and over Spring Framework. Your classes ask for settings, and Boot decides where each value comes from; nothing in your code reads a file."
}
```

Figure 6.1 is the stack again. Lesson 01 called Spring Boot the franchise kit: head office fits out a standard branch, and any default can be changed. This lesson is about how you change one, and how head office decides what to fit in the first place.

## The settings binder you already have

Lesson 02 ended with you creating this file, so that the given test could find the application's name. Here it is again:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (as lesson 02 left it)
spring:
  application:
    name: ledger

server:
  port: 8080
```

Picture the branch's settings binder: a folder of pages that the manager reads once, at opening time, before the doors open. Every setting the branch runs by is written there, and the staff never read the binder themselves; they are told what it says. Edit a page while the branch is open and nothing changes until the next opening.

That is what `application.yaml` is. Spring Boot reads it once, at start-up, before Tomcat or any of your classes exist. Each setting in it is a **property**: a name and a value. (Same word, different thing from lesson 03's POM properties: those are Maven's settings while it builds; these are the running application's.)

The file is in **YAML**, a format that writes nested names as indentation; the two keys above are really the dotted names spring.application.name and server.port. Boot reads a file called application.properties just as well, with the same names written out on one line each; Ledger uses YAML throughout.

Both settings you have already seen working, without being told.

**server.port** is the window number. It says which port Tomcat claims. 8080 is also Spring Boot's default, so this line only says out loud what would happen anyway; change it to 8081 and restart, and the log says `Tomcat started on port 8081` and curl must follow.

**spring.application.name** is the application's name, and it appears in every line of the log between the process number and the thread. Lesson 01's log, from before the file existed, had no name in that place. Here is a line from lesson 05's run, and then the same line from a run with the name changed to teller:

```terminal
INFO 34028 --- [ledger] [           main] dev.ledger.LedgerApplication : Starting LedgerApplication …
INFO 35359 --- [teller] [           main] dev.ledger.LedgerApplication : Starting LedgerApplication …
```

Lesson 02's test checked this name, which is why the file had to exist before that test could pass.

These two are Spring Boot's own properties. Boot has hundreds of them, all documented in one long list (Common application properties, in Suggested reading): which port, how much to log, how to reach a database, how big an upload may be. You will not memorise that list. When you need a setting, you, or your assistant, look up its name.

```diagram
{
  "figure": "6.2",
  "type": "boxes",
  "width": 520,
  "caption": "Spring Boot reads the settings file once at start-up and hands each value to the part that uses it; the parts never open the file.",
  "look": "Look at the arrows: all of them leave Spring Boot, none leaves the file directly. Tomcat does not know a file called application.yaml exists; it is simply told which port to take.",
  "legend": [
    { "role": "infra", "label": "settings and libraries" },
    { "role": "backend", "label": "Spring and your code" }
  ],
  "nodes": [
    { "id": "file", "label": "application.yaml", "sub": "read once, at start-up", "role": "infra", "mono": true, "x": 0, "y": 80, "w": 150, "h": 44 },
    { "id": "boot", "label": "Spring Boot", "sub": "collects every setting", "role": "backend", "x": 186, "y": 80, "w": 130, "h": 44, "accent": true },
    { "id": "tomcat", "label": "Tomcat", "sub": "takes port 8080", "role": "infra", "x": 410, "y": 0, "w": 110, "h": 44 },
    { "id": "log", "label": "the log", "sub": "prints [ledger]", "role": "infra", "x": 410, "y": 80, "w": 110, "h": 44 },
    { "id": "yours", "label": "your classes", "sub": "later in this lesson", "role": "backend", "x": 410, "y": 160, "w": 110, "h": 44 }
  ],
  "edges": [
    { "from": "file", "to": "boot" },
    { "from": "boot", "to": "tomcat", "label": "server.port", "mono": true },
    { "from": "boot", "to": "log", "label": "app name" },
    { "from": "boot", "to": "yours", "style": "dashed" }
  ]
}
```

## Ledger's own settings, read into one object

Now the need. The Angular app will want to show the bank's name and currency in its header, and the transfer code of lesson 15 will want the daily limit. These are facts about this bank, not rules of banking: a test server should say "Ledger Bank (dev)" so nobody confuses it with the real one, and a different bank would use a different currency. They belong in the binder, not in Java.

So they go into the same file, under a name of our own, ledger, so they cannot collide with Boot's:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (added at the end)

# Our own settings. Bound to dev.ledger.config.LedgerProperties.
ledger:
  bank-name: Ledger Bank
  currency: CAD
  limits:
    daily-transfer: 5000.00
  demo-data:
    enabled: true
```

Boot reads any names you like; it does not need to know them in advance. What your code needs is a way to ask for them. Ledger asks for the whole ledger block at once, by describing it as a record:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/LedgerProperties.java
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
@ConfigurationProperties("ledger")
public record LedgerProperties(
    String bankName,
    @DefaultValue("CAD") String currency,
    @DefaultValue Limits limits,
    @DefaultValue DemoData demoData) {

  public record Limits(@DefaultValue("5000.00") BigDecimal dailyTransfer) {}

  /** Mirrors the ledger.demo-data.* keys so the IDE knows them; the bean condition reads the Environment directly. */
  public record DemoData(@DefaultValue("true") boolean enabled) {}
}
```

Read it as a mirror of the YAML block. The record has one field per key, and the nested block limits becomes a small nested record, Limits, with its one field. You met records in lesson 05 as the layout of a reply slip; here a record is the layout of one page of the binder.

**`@ConfigurationProperties("ledger")`** says which block this record mirrors. At start-up Boot builds one such record, filling each field from the property with the matching name, and puts it on the manager's roster like any other bean. Filling an object from properties like this is called **binding**.

Names do not have to be spelled identically. The YAML says bank-name and the record says bankName; Boot treats the dashed form and the Java form as the same name. The Spring documentation calls this relaxed binding, and the next section shows why it matters.

**`@DefaultValue`** gives a field the value to use when no setting provides one: CAD for the currency, 5000.00 for the limit, true for the demo switch. The bank name has no default on purpose; it is the one thing every deployment must say. On a nested record, an empty `@DefaultValue` (as on limits and demoData) means "build this part anyway, with its own defaults, even if the block is missing from every file". Without it, a missing block leaves that field null.

```diagram
{
  "figure": "6.3",
  "type": "tree",
  "direction": "right",
  "width": 468,
  "caption": "The ledger block becomes a small tree of records, and every leaf except bankName has a default, so the application starts even when the block is missing from every file.",
  "look": "Look at the crimson leaf, bankName: it is the only one with no default. Remove it from every source and the application still starts, but GET /api/bank answers null for the name.",
  "legend": [
    { "role": "backend", "label": "record" },
    { "role": "infra", "label": "a value read from settings" },
    { "box": "dashed", "label": "no default" }
  ],
  "root": { "label": "LedgerProperties", "sub": "the ledger block", "role": "backend", "mono": true, "children": [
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

One line in `LedgerApplication` tells Boot to look for such records at all:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java
package dev.ledger;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * The one class that starts everything.
 *
 * <p>{@code @SpringBootApplication} = {@code @Configuration} (this class may declare beans)
 * + {@code @EnableAutoConfiguration} (Boot configures what it finds on the classpath)
 * + {@code @ComponentScan} (find our components in {@code dev.ledger} and below).
 *
 * <p>{@code @ConfigurationPropertiesScan} additionally registers every
 * {@code @ConfigurationProperties} type under this package as a bean.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
public class LedgerApplication {

  public static void main(String[] args) {
    SpringApplication.run(LedgerApplication.class, args);
  }
}
```

**`@ConfigurationPropertiesScan`** is component scanning (lesson 04) for settings records: it finds every class marked `@ConfigurationProperties` under dev.ledger and puts it on the roster. Forget it, and the record is never built; every class that asks for it then fails at start-up with "No qualifying bean of type 'dev.ledger.config.LedgerProperties'", the roster's way of saying "nobody of that kind was hired".

### A clerk for the bank's details

With the record on the roster, any class can receive it through its constructor, exactly as lesson 05's clerk received the officer. The new clerk answers `GET /api/bank`:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankController.java
package dev.ledger.bank;

import dev.ledger.config.LedgerProperties;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Shows the frontend who it is talking to. The values come from configuration, not code. */
@RestController
@RequestMapping("/api/bank")
public class BankController {

  private final LedgerProperties properties;

  public BankController(LedgerProperties properties) {
    this.properties = properties;
  }

  @GetMapping
  public BankInfoResponse info() {
    return new BankInfoResponse(properties.bankName(), properties.currency(), properties.limits().dailyTransfer());
  }
}
```

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankInfoResponse.java
package dev.ledger.bank;

import java.math.BigDecimal;

public record BankInfoResponse(String bankName, String currency, BigDecimal dailyTransferLimit) {}
```

Nothing here is new: a REST controller with one rack entry, and a response record as its reply-slip layout. Run the packaged server and ask:

```terminal
$ curl localhost:8080/api/bank
{"bankName":"Ledger Bank","currency":"CAD","dailyTransferLimit":5000.0}
```

If you know Python's pydantic-settings, `LedgerProperties` is its BaseSettings class: one typed object, filled once from files and the environment, instead of `os.environ["…"]` lookups scattered through the code.

Spring has the scattered style too, an annotation called `@Value` that injects one property into one field. You will see it in older code and in assistants' answers.

:::keyidea Settings are read once, into one typed object
Spring Boot reads every setting at start-up, before your classes exist. Ledger asks for its own settings by describing them as one record with `@ConfigurationProperties`; Boot fills it, puts it on the roster, and hands it to whoever asks through a constructor. The code names a setting; it never says where the value comes from.
:::

:::tryit With your assistant: one record, not many lookups
**Predict first.** Ask an assistant to "add a setting for the bank's support email to Ledger and show it in GET /api/bank". Before reading the answer, decide where the new setting should be declared and what the YAML key should look like.

**Where to look.** A good answer adds one field to `LedgerProperties` (say supportEmail), one key under ledger: in the YAML (support-email), and one value in the response record. Two things to reject: a field annotated with `@Value("${ledger.support-email}")` inside the controller (a second, scattered way of reading settings that this project does not use), and a hard-coded email string in Java (a setting that cannot be changed without recompiling).
:::

## One setting, several places: which value wins

A file inside the jar is a fine place for the defaults, but it is sealed in the box: you cannot edit a jar on a server each time a setting differs. So Boot reads settings from more places than one file. The three you will use are:

- **the settings file**, `application.yaml`, inside the jar: the defaults that ship with the code;
- **environment variables** of the process: settings that belong to the machine it runs on (servers and containers are usually configured this way);
- **command-line arguments**, written after the jar's name as `--name=value`: settings for this one start.

When two of them name the same property, the one higher in a fixed order wins: command line over environment variable over file. Picture notes laid on top of the binder's page. To read a setting, the manager takes the topmost note that mentions it; the page underneath is still there, still says what it said, and is simply not read for that setting. Spring Boot calls the whole pile the **Environment**, and each place in it a property source.

```diagram
{
  "figure": "6.4",
  "type": "stack",
  "width": 468,
  "caption": "Looking up a setting walks the sources from the top and stops at the first one that has it, so the same jar can be given a different value without being rebuilt.",
  "look": "Look at where @DefaultValue sits: below every file. It is not a source at all, only what the record falls back to when no source above it has the setting.",
  "legend": [
    { "role": "infra", "label": "a source of settings" },
    { "role": "backend", "label": "a fallback in Java" },
    { "line": "muted", "label": "not here: look lower" }
  ],
  "layers": [
    { "id": "cli", "label": "Command-line arguments", "sub": "--ledger.bank-name=CLI Bank", "role": "infra" },
    { "id": "env", "label": "Environment variables", "sub": "LEDGER_BANKNAME=Env Bank", "role": "infra", "accent": true },
    { "id": "dev", "label": "application-dev.yaml", "sub": "only on dev days (next section)", "role": "infra", "mono": true },
    { "id": "base", "label": "application.yaml", "sub": "bank-name: Ledger Bank", "role": "infra", "mono": true },
    { "id": "def", "label": "@DefaultValue", "sub": "only if no source has it", "role": "backend", "mono": true }
  ],
  "arrows": [
    { "from": "cli", "to": "env", "label": "not set", "style": "muted" }
  ],
  "side": [
    { "layer": "cli", "text": "highest" },
    { "layer": "env", "text": "answers here" },
    { "layer": "def", "text": "lowest" }
  ]
}
```

The real list has fifteen kinds of source (test settings, Java system properties and others); the documentation's page on externalized configuration gives it in order, and you will look it up rather than learn it. The three above, in this order, are the ones that matter for Ledger.

One spelling problem remains. Shells do not allow dots or dashes in variable names, so `ledger.bank-name` cannot be an environment variable as written. Boot's rule for turning a property name into an environment variable is: replace dots with underscores, remove dashes, write it in capitals. So ledger.bank-name becomes `LEDGER_BANKNAME`, and Boot's relaxed binding maps it back onto the record's bankName.

:::worked Four starts, one setting
Start the packaged jar four times, adding one source per start, and ask `GET /api/bank` each time. Which bank name comes back?

**Solution.** Walk Figure 6.4 from the top and stop at the first source that has the bank's name.

| Start | Sources that name the bank, highest first | First one found | bankName |
|---|---|---|---|
| A | the base file | the base file | Ledger Bank |
| B | the dev file, the base file | the dev file | Ledger Bank (dev) |
| C | environment variable, dev file, base file | the environment variable | Env Bank |
| D | command line, environment variable, both files | the command line | CLI Bank |

Start B turned the dev page on with an environment variable (the next section explains it). Starts C and D added one source each, an environment variable in front of the command and then a command-line argument after the jar's name:

```bash
SPRING_PROFILES_ACTIVE=dev LEDGER_BANKNAME="Env Bank" java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
SPRING_PROFILES_ACTIVE=dev LEDGER_BANKNAME="Env Bank" java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar --ledger.bank-name="CLI Bank"
```

The four answers were exactly the last column. In every start the currency stayed CAD, because only the base file has it: the lookup is per setting, not per file.
:::

```diagram
{
  "figure": "6.5",
  "type": "panels",
  "width": 468,
  "caption": "Three snapshots of the same lookup: each new source that has the setting takes over, and the ones below stop being read for it.",
  "look": "Look at the base file in panel (c): it still says Ledger Bank and is still loaded, but no arrow leaves it. Nothing was deleted; something above it answered first.",
  "legend": [
    { "role": "infra", "label": "a source of settings" },
    { "role": "backend", "label": "the value the record gets" },
    { "box": "dashed", "label": "not present in this start" }
  ],
  "panels": [
    { "title": "(a) base file only", "spec": { "type": "boxes", "nodes": [
      { "id": "e", "label": "env var", "sub": "not set", "x": 0, "y": 0, "w": 112, "h": 38, "dashed": true },
      { "id": "d", "label": "dev file", "sub": "not loaded", "x": 0, "y": 48, "w": 112, "h": 38, "dashed": true },
      { "id": "b", "label": "base file", "sub": "Ledger Bank", "x": 0, "y": 96, "w": 112, "h": 38, "role": "infra" },
      { "id": "r", "label": "bankName", "sub": "Ledger Bank", "x": 0, "y": 170, "w": 112, "h": 40, "role": "backend", "mono": true } ],
      "edges": [ { "from": "b", "to": "r" } ] } },
    { "title": "(b) dev page on", "spec": { "type": "boxes", "nodes": [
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

:::trap A YAML number is not a decimal amount
The YAML line daily-transfer: 5000.00 looks like money, but YAML reads it as a floating-point number, and a float does not remember how many zeros were typed. It reaches the record as 5000.0, and that is what `GET /api/bank` prints. The same setting given as text keeps its two decimals: an environment variable is always text, and `LEDGER_LIMITS_DAILYTRANSFER=750.00` came back as 750.00 on the builder's run. Put quotes around money in YAML ("5000.00") when the decimals matter. Lesson 14 settles how Ledger writes money everywhere.
:::

:::yourturn The currency from the environment
With the dev page on and `LEDGER_CURRENCY=EUR` set in front of the command, what do bankName and currency come back as? Which source answers each one?
---
bankName is "Ledger Bank (dev)": no source above the dev file names the bank, so the dev file answers. currency is "EUR": the environment variable has the currency, so neither file is read for it. The lookup is per setting, not per file. Checked by the builder: dev name, EUR.
:::

## Profiles: a different page of the binder for a different kind of day

Environment variables say "this machine is different". A team also needs "this kind of day is different". On a training day the branch runs with the same staff and the same procedures, but a few things change: the sign over the door says TRAINING, and the clerks write more in the logbook so mistakes can be traced. Rather than rewrite the binder for training days, the branch keeps one extra page, "on training days, change these lines", and opens it only on those days.

A **profile** is such a named kind of day: dev, test, prod. For each active profile, Boot loads one more settings file, named after it, on top of `application.yaml`. For the dev profile that file is `application-dev.yaml`, and it holds only the differences:

```yaml apps/ledger-api/ledger-app/src/main/resources/application-dev.yaml
# Loaded ON TOP of application.yaml when the "dev" profile is active. Only the differences live here.
ledger:
  bank-name: Ledger Bank (dev)

logging:
  level:
    dev.ledger: DEBUG
```

The first block renames the bank. The second is one of Boot's own properties: it makes every class in dev.ledger log at DEBUG level, one step chattier than the usual INFO, so on a dev day the log shows more of what your code is doing. Everything else, the currency, the limit, the port, still comes from the base file. The documentation puts the rule in one line: profile-specific files always override the non-specific ones.

Now the line lesson 01 parked can be read. Every start-up you have run so far printed:

```terminal
INFO … dev.ledger.LedgerApplication : No active profile set, falling back to 1 default profile: "default"
```

It means: nobody said which kind of day it is, so Boot uses a profile called default, for which Ledger has no extra file. With the dev profile on, the same place in the log says:

```terminal
INFO … dev.ledger.LedgerApplication : The following 1 profile is active: "dev"
```

and, because of the DEBUG setting, the very next line is a DEBUG line from Ledger itself (`Running with Spring Boot v4.1.2, Spring v7.0.10`) that a normal start does not show.

A profile is switched on by a property, spring.profiles.active, which, like any other property, can come from any source in Figure 6.4. In practice you will use two forms:

```bash
SPRING_PROFILES_ACTIVE=dev java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar --spring.profiles.active=dev
```

The first sets an environment variable for that one command, the second passes a command-line argument; both mean "today is a dev day".

### Who turns on dev on your laptop

You will start the server with the Maven command almost every day, and you will always want the dev page there. Typing the profile each time would be tedious, so Ledger asks Spring Boot's Maven plugin, the one that does the run job, to do it. In `ledger-app/pom.xml` the plugin from lesson 02 gets a small configuration block:

```xml apps/ledger-api/ledger-app/pom.xml (the plugin, after this lesson)
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
        <configuration>
          <!-- `./mvnw spring-boot:run` starts with the dev profile; override with -Dspring-boot.run.profiles=... -->
          <profiles>
            <profile>dev</profile>
          </profiles>
        </configuration>
      </plugin>
```

Treat the block as "when the plugin starts the app, it starts it on a dev day". When `spring-boot:run` launches Ledger, it adds the command-line argument that activates dev. The XML is plugin configuration, a lookup item; the idea to own is who adds the profile, and when.

That "when" has a consequence. The plugin is only involved when Maven starts the application. The jar that `./mvnw package` produces is started with plain `java -jar`, no plugin anywhere, so nothing adds the profile: the packaged server starts on a default day and calls itself plain Ledger Bank. That is what you want for production, where the server should not announce itself as a dev copy, and it is a surprise the first time you see it.

```diagram
{
  "figure": "6.6",
  "type": "compare",
  "width": 468,
  "caption": "The dev profile is switched on by the Maven plugin, so the same code started with java -jar runs on a default day.",
  "look": "Look at the third layer on each side: spring-boot:run adds one command-line argument, and java -jar has nothing in that place, so Boot falls back to the default profile and never opens application-dev.yaml.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "backend", "label": "the running app" },
    { "role": "infra", "label": "settings files" }
  ],
  "left": { "title": "`./mvnw spring-boot:run`", "spec": { "type": "stack", "layers": [
    { "label": "ledger-app/pom.xml", "sub": "profiles: dev", "role": "build", "mono": true },
    { "label": "spring-boot:run", "sub": "launches LedgerApplication", "role": "build", "mono": true },
    { "label": "command-line argument", "sub": "--spring.profiles.active=dev", "role": "backend", "accent": true },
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
You build the jar with `./mvnw package` and start it on a server with `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar` and nothing else. (a) Which profile is active, and which log line tells you? (b) What is bankName? (c) Name one way to get the dev name without editing any file.
---
(a) default. The log says "No active profile set, falling back to 1 default profile". The dev setting lives in the plugin's configuration and exists only while `spring-boot:run` is launching the app. (b) "Ledger Bank", from the base file; our run returned `{"bankName":"Ledger Bank","currency":"CAD","dailyTransferLimit":5000.0}`. (c) Set the profile through a source the jar does read: `SPRING_PROFILES_ACTIVE=dev` in front of the command, or `--spring.profiles.active=dev` after the jar's name. Both return "Ledger Bank (dev)". A real production setup has its own prod profile and settings outside the jar; lesson 45 builds that.
:::

## Conditions: hire only if the binder says so

One fact is still in Java: `DemoDataLoader` from lesson 04 seeds Alice and Bob at every start. That is right on your laptop and wrong in production. The obvious fix is an if inside its run method: "if the demo switch is on, seed". It works, but it leaves a member of staff on the roster whose only job, on most days, is to do nothing.

Spring has a better tool. A **condition** is a check the manager makes before hiring someone: "hire a demo greeter only if the binder says demo-data is on". If the check fails, the class is never made into a bean at all: no object, no run, nothing to do nothing. On `DemoDataLoader` the condition is one more annotation, under the `@Component` it already has:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java (excerpt)
@Component
@ConditionalOnProperty(name = "ledger.demo-data.enabled", havingValue = "true", matchIfMissing = true)
public class DemoDataLoader implements ApplicationRunner {
```

**`@ConditionalOnProperty`** reads one setting while the manager is still deciding whom to hire. Read its three parts as one sentence: hire this class if ledger.demo-data.enabled is "true", and also if the setting is missing altogether (matchIfMissing), so that a project without the setting still gets its demo accounts. Any other value, and the class is passed over.

Here it is working. The packaged server started once normally and once with the switch turned off on the command line:

```terminal
$ java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
$ curl localhost:8080/api/accounts
[{"id":1,"ownerName":"Alice","balance":100.00,…},{"id":2,"ownerName":"Bob",…}]

$ java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar --ledger.demo-data.enabled=false
$ curl localhost:8080/api/accounts
[]
```

```diagram
{
  "figure": "6.7",
  "type": "panels",
  "width": 468,
  "caption": "The same class meets three settings, and the condition alone decides whether a DemoDataLoader bean is ever created.",
  "look": "Look at panel (c): the bean is not created and then switched off. It is never created at all, so there is nothing to call run() on and nothing seeds the two demo accounts.",
  "legend": [
    { "role": "infra", "label": "the setting" },
    { "role": "backend", "label": "bean created" },
    { "box": "dashed", "label": "no bean" }
  ],
  "panels": [
    { "title": "(a) setting absent", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "no demo-data key", "x": 0, "y": 0, "w": 132, "h": 36, "role": "infra" },
      { "id": "c", "label": "condition", "sub": "matchIfMissing", "x": 0, "y": 90, "w": 132, "h": 40 },
      { "id": "b", "label": "DemoDataLoader", "sub": "seeds Alice, Bob", "x": 0, "y": 184, "w": 132, "h": 42, "role": "backend", "mono": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "missing" }, { "from": "c", "to": "b", "label": "hire" } ] } },
    { "title": "(b) enabled: true", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "enabled = true", "x": 0, "y": 0, "w": 132, "h": 36, "role": "infra" },
      { "id": "c", "label": "condition", "sub": "havingValue true", "x": 0, "y": 90, "w": 132, "h": 40 },
      { "id": "b", "label": "DemoDataLoader", "sub": "seeds Alice, Bob", "x": 0, "y": 184, "w": 132, "h": 42, "role": "backend", "mono": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "equal" }, { "from": "c", "to": "b", "label": "hire" } ] } },
    { "title": "(c) enabled: false", "spec": { "type": "boxes", "nodes": [
      { "id": "v", "label": "enabled = false", "x": 0, "y": 0, "w": 132, "h": 36, "role": "infra" },
      { "id": "c", "label": "condition", "sub": "havingValue true", "x": 0, "y": 90, "w": 132, "h": 40 },
      { "id": "b", "label": "no bean", "sub": "accounts: []", "x": 0, "y": 184, "w": 132, "h": 42, "dashed": true, "accent": true } ],
      "edges": [ { "from": "v", "to": "c", "label": "differs" }, { "from": "c", "to": "b", "label": "pass over", "style": "dashed" } ] } }
  ]
}
```

### This is how head office decides what to fit

The condition you just wrote is the mechanism behind something you have relied on since lesson 01 without seeing it. Head office fits out a standard branch, but it does not fit every part blindly. Each standard part comes with a rule: "fit a web server only if the order included a public counter", "fit the standard JSON copier only if the branch did not bring its own". That is Spring Boot's **auto-configuration**: hundreds of small configuration classes inside Spring Boot's jars, each guarded by conditions like yours.

You can ask Boot to explain every decision. Start the application with the argument `--debug` and, before the server is up, it prints a CONDITIONS EVALUATION REPORT, split into "Positive matches" (fitted) and "Negative matches" (passed over). Three entries from our run with the demo switch off, shortened:

```terminal
Positive matches:
   TomcatServletWebServerAutoConfiguration matched:
      - @ConditionalOnClass found required classes 'jakarta.servlet.ServletRequest', 'org.apache.catalina.startup.Tomcat', …
   JacksonAutoConfiguration#jacksonJsonMapper matched:
      - @ConditionalOnMissingBean (types: tools.jackson.databind.json.JsonMapper; …) did not find any beans

Negative matches:
   DemoDataLoader:
      Did not match:
         - @ConditionalOnProperty (ledger.demo-data.enabled=true) found different value in property 'ledger.demo-data.enabled'
```

Read the three as three kinds of rule.

| Entry | Its condition, in words | Why it decided as it did |
|---|---|---|
| Tomcat's configuration | fit Tomcat if Tomcat's classes are present | lesson 01's web starter brought the Tomcat jars |
| Jackson's JSON mapper | fit the standard JSON copier unless the branch brought its own | no class of yours provides a JSON mapper |
| `DemoDataLoader` | hire only if the demo switch is on | the command line said false |

The middle row is the rule that makes every Boot default replaceable. A condition that says "only if there is no bean of this type yet" means that the moment your code puts its own bean of that type on the roster, Boot's version backs off, with no switch to flip. Lesson 07 does exactly that for Spring's error replies. When a default does not suit you, the question to ask, or to ask your assistant, is "which bean does Boot's auto-configuration back off for?".

:::keyidea Auto-configuration is conditions
Spring Boot's defaults are not hard-wired. Each one is a small configuration guarded by conditions: a library is present, a setting has a value, no bean of this type exists yet. Your own `@ConditionalOnProperty` is the same mechanism in miniature, and `--debug` prints every decision with its reason.
:::

:::trap The record's default is not the condition's default
`LedgerProperties` says the demo switch defaults to true, and the condition says matchIfMissing = true. They look like one setting written twice, and they are two. The condition reads the raw setting while the manager is still deciding whom to hire, before any bean exists, `LedgerProperties` included (Figure 6.8). So changing one default does not change the other; you must keep them in step by hand.

The two can even disagree about one value. Started with `--ledger.demo-data.enabled=yes`, Ledger seeded nobody (the condition compares the text with "true" and finds "yes"), while the record, which converts text to a Java boolean, reported enabled as true. The builder ran exactly that: no accounts, and the record said true.
:::

```diagram
{
  "figure": "6.8",
  "type": "timeline",
  "width": 468,
  "caption": "Start-up happens in a fixed order, and conditions are decided before any bean exists, which is why a condition can read the settings but never LedgerProperties.",
  "look": "Look at where LedgerProperties is filled: in the third row, after every condition has already been decided. Nothing in the second row can depend on it.",
  "legend": [
    { "role": "infra", "label": "settings" },
    { "role": "backend", "label": "the manager's work" }
  ],
  "rows": [
    { "label": "Settings", "segments": [ { "from": 0, "to": 1, "label": "sources collected", "role": "infra" } ] },
    { "label": "Hiring plan", "segments": [ { "from": 1, "to": 2, "label": "conditions", "role": "backend", "accent": true } ] },
    { "label": "Beans", "segments": [ { "from": 2, "to": 3, "label": "records filled", "role": "backend" } ] },
    { "label": "Runners", "segments": [ { "from": 3, "to": 4, "label": "run()", "role": "backend" } ] }
  ],
  "ticks": [ { "t": 0, "label": "start" }, { "t": 4, "label": "ready" } ],
  "axis": "start-up →"
}
```

## How the course checks this lesson

Three tests arrive when you start the lesson. You never edit them, but you should be able to say what each one proves and why it is built the way it is, because each is a different size of container.

**`LedgerPropertiesTest`** starts the whole application three times, like lesson 04's `@SpringBootTest`. Once with two settings given by the test itself (tests are a source above the command line, so they win), once with the dev profile on, and once with nothing, to check the values in the base file. It proves the binding and the dev page.

**`BankControllerTest`** is lesson 05's web slice for the new clerk, with one addition. A slice does not scan for settings records, so the test names the record itself with `@EnableConfigurationProperties(LedgerProperties.class)`, which puts that one record on the slice's roster. Without it, the slice fails with the same "No qualifying bean of type 'dev.ledger.config.LedgerProperties'" as a forgotten scan.

**`DemoDataConditionTest`** proves a bean's absence, and does it in a fraction of a second. It uses a tool called `ApplicationContextRunner`, which builds a tiny throwaway container from only the pieces the test names: here, `DemoDataLoader` and a stand-in officer for its constructor, plus one setting. It checks that the loader is hired by default and passed over when the switch is false.

```java apps/ledger-api/ledger-app/src/test/java/dev/ledger/DemoDataConditionTest.java (excerpt)
  private final ApplicationContextRunner runner = new ApplicationContextRunner()
      .withBean(AccountService.class, () -> mock(AccountService.class))
      .withUserConfiguration(DemoDataLoader.class);

  @Test
  void demoDataLoaderBacksOffWhenDisabled() {
    runner.withPropertyValues("ledger.demo-data.enabled=false")
        .run(context -> assertThat(context).doesNotHaveBean(DemoDataLoader.class));
  }
```

On the builder's run, the first full start in `LedgerPropertiesTest` took 1.9 seconds, the web slice 0.32 seconds and the two condition tests together 0.15 seconds. The condition needs only the settings and the one class, so that is all the test builds.

:::yourturn Which check breaks?
Suppose you forget to create `application-dev.yaml`. Of the three parts of `LedgerPropertiesTest` (the one with the test's own settings, the dev one and the plain one), which fail, and why?
---
Only the dev one. It switches the dev profile on and checks that the bank's name contains "dev"; with no dev file, the base file answers "Ledger Bank" and the check fails. The part with the test's own settings gets its bank name from the test (a source above both files), and the plain part expects the base file's values, so neither depends on the dev file.
:::

:::tryit Stack the sources yourself
From `apps/ledger-api`, start the app through Maven with an environment variable and a command-line argument at once:

```bash
LEDGER_BANKNAME="Env Bank" ./mvnw -pl ledger-app spring-boot:run -Dspring-boot.run.arguments="--ledger.bank-name=CLI --debug"
```

Take the command as given: the part after `-D` is how Maven passes arguments on to the application (the plugin splits them on spaces, so the bank name is one word here).

**Predict first.** Which profile is active, which bankName does `curl localhost:8080/api/bank` print, and is `DemoDataLoader` under "Positive matches" or "Negative matches"?

**Where to look.** The profile line of the start-up log, the JSON from curl, and the CONDITIONS EVALUATION REPORT printed before the server starts. On the builder's run: the dev profile (the plugin added it), "CLI" (the command line beats the environment variable), and `DemoDataLoader` matched, under Positive matches. Stop the app with Ctrl+C.
:::

## Your task

:::recipe Move Ledger's settings out of the code
Work in `practice/` with the IDE tab's terminal. File paths below are relative to `apps/ledger-api`. Java files go under ledger-app/src/main/java/dev/ledger/ and settings files under ledger-app/src/main/resources/.

1. Start the lesson. Press Start lesson in the Build tab's Task tab. This adds the three tests described in "How the course checks this lesson". As in lesson 05, the server will not start until the tests compile, which needs steps 3 to 7.

2. Move into the server folder:

   ```bash
   cd apps/ledger-api
   ```

3. Update `ledger-app/pom.xml` in two places. First, inside the dependencies block, right after the web starter's closing tag, add the configuration processor, which lets your editor suggest and check the ledger setting names (treat the optional line as boilerplate; lesson 09 explains it):

   ```xml apps/ledger-api/ledger-app/pom.xml (inside <dependencies>, after the web starter)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-configuration-processor</artifactId>
         <optional>true</optional>
       </dependency>
   ```

   Second, give the Spring Boot plugin the configuration block shown in "Who turns on dev on your laptop", between its artifactId line and its closing tag. This makes `spring-boot:run` start on a dev day.

4. Create `config/LedgerProperties.java` exactly as listed in "Ledger's own settings, read into one object". This is the record the ledger block is read into.

5. Replace `LedgerApplication.java` with the listing in the same section. It adds the one line that makes Boot look for settings records.

6. Add the ledger block (with its comment line) from the same section to the end of `application.yaml`, and create `application-dev.yaml` next to it with the content from "Profiles". These are the base page and the dev page.

7. Create `bank/BankInfoResponse.java` and `bank/BankController.java` as listed. This is the clerk for `GET /api/bank`.

8. Make the demo seeder conditional. In `DemoDataLoader.java`, add the import line below to the other imports, and the `@ConditionalOnProperty` line from "Conditions" directly under `@Component`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/DemoDataLoader.java (import)
   import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
   ```

9. Run the tests:

   ```bash
   ./mvnw test
   ```

   Expect BUILD SUCCESS, with lines for `LedgerPropertiesTest`, `BankControllerTest` and `DemoDataConditionTest` among the test results and no failures.

10. See it live. Start the server with `./mvnw -pl ledger-app spring-boot:run`, check that the log says the dev profile is active, then in a second terminal:

    ```bash
    curl localhost:8080/api/bank
    ```

    Expect `{"bankName":"Ledger Bank (dev)","currency":"CAD","dailyTransferLimit":5000.0}`. Stop the server with Ctrl+C.

11. Check your work. Press **Check my work** at the top of the lesson. The checks run the three tests and read your files for the record, the scan line, both settings files, the plugin's dev profile, the condition and the bank controller. (From a terminal: `npm run check -- 06` in the course folder.)
:::

## Takeaways

1. Spring Boot reads every setting once, at start-up, from a pile of sources in a fixed order (command line over environment variables over settings files over the Java defaults), and for each setting the highest source that has it wins; Ledger reads its own settings into one `@ConfigurationProperties` record that any class receives through its constructor.
2. A profile is a named kind of day: for each active profile Boot lays `application-{profile}.yaml` over the base file, holding only the differences; `spring-boot:run` switches dev on for Ledger, and a plain `java -jar` start runs on the default profile.
3. A condition decides whether a bean is ever created, before any bean exists; Spring Boot's auto-configuration is hundreds of such conditions, which is why any default backs off when your own bean or setting says otherwise, and `--debug` shows every decision with its reason.

## Suggested reading

- [Spring Boot — Externalized configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html): the full order of sources, the rule for environment-variable names, and records with `@DefaultValue`; read the first section and come back for the rest when you need it.
- [Spring Boot — Profiles](https://docs.spring.io/spring-boot/reference/features/profiles.html): how profiles are switched on and the default profile; short.
- [Spring Boot — Common application properties](https://docs.spring.io/spring-boot/appendix/application-properties/index.html): every property Boot itself understands, such as server.port; a page to search, never to read.
- [Spring Boot — Auto-configuration](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html): why Boot's defaults back off, and the `--debug` report.
- [Spring Boot — Creating your own auto-configuration](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html): the list of conditions (the "Condition Annotations" section) and `ApplicationContextRunner`; lookup material.
- [Spring Boot Maven Plugin — Running your application](https://docs.spring.io/spring-boot/maven-plugin/run.html): the plugin's profiles and arguments settings used in this lesson.
