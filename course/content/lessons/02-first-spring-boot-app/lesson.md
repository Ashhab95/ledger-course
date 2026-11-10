---
id: "02"
slug: "02-first-spring-boot-app"
title: "Your first Spring Boot application — and the build lifecycle"
phase: 1
minutes: 60
concepts:
  - { name: "Spring Boot — Build systems and starters", url: "https://docs.spring.io/spring-boot/reference/using/build-systems.html" }
  - { name: "Spring Boot — Using the @SpringBootApplication annotation", url: "https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html" }
  - { name: "Spring Boot — Auto-configuration", url: "https://docs.spring.io/spring-boot/reference/using/auto-configuration.html" }
  - { name: "Maven — Introduction to the build lifecycle", url: "https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html" }
  - { name: "Maven Enforcer Plugin — Usage", url: "https://maven.apache.org/enforcer/maven-enforcer-plugin/usage.html" }
  - { name: "Spring Boot Maven Plugin — Packaging executable archives", url: "https://docs.spring.io/spring-boot/maven-plugin/packaging.html" }
  - { name: "Spring Boot Maven Plugin — Running your application", url: "https://docs.spring.io/spring-boot/maven-plugin/run.html" }
  - { name: "Spring Boot 4.0 Migration Guide", url: "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
prereqs: ["01"]
figures: 3
---

## The one thing to remember

Spring Boot turns "a web server, a JSON mapper, logging and a container, all configured" into **one dependency and one annotated class**. The dependency (a *starter*) puts the libraries on the classpath; at startup, *auto-configuration* looks at what is on the classpath and configures it. On the Maven side, nothing happens by magic either: `./mvnw package` walks a fixed list of **phases**, and a phase only does something when a plugin **goal** is bound to it.

:::keyidea
**Maven phases do nothing on their own; plugin goals bound to them do the work.** "Why did (or didn't) X run?" always has the same answer: look at which goal is bound to which phase in the effective POM.
:::

## Questions this lesson answers

- What exactly do one starter and `@SpringBootApplication` give you?
- When you type `./mvnw package`, what runs, in what order, and why does it end with a 20 MB jar?
- What changed from Spring Boot 3 to 4, so you can read older tutorials without copying their mistakes?

## What Spring Boot adds to Spring

*Question: what do you get from one starter and one annotated class?*

:::intuition
**Boot is a franchise kit: one order form brings the equipment, and a setup crew installs whatever arrived.** To open a new Ledger branch you don't design a vault. You tick "standard web branch" on one form (the starter); the vault, counters and tills arrive (Tomcat, Spring MVC, Jackson); the setup crew (auto-configuration) installs each piece it finds, *unless you already installed your own*.
:::

**Spring Framework** is the core: the container that creates your objects (lesson 03) and Spring MVC for HTTP (lesson 04). **Spring Boot** adds four things on top:

| Boot adds | What it means for Ledger |
|---|---|
| **Starters** | `spring-boot-starter-webmvc` is a POM with no code that pulls in 34 jars: Spring MVC, Tomcat, Jackson 3, logging |
| **Auto-configuration** | sees Tomcat and Spring MVC on the classpath and configures them; backs off if you define your own |
| **Embedded server** | Tomcat runs inside your JVM process: nothing to install, nothing to deploy into |
| **Executable jar** | one `java -jar` file holding your classes *and* every dependency |

When `main()` calls `SpringApplication.run(LedgerApplication.class, args)`:

1. It creates the **application context**, the container that will hold your objects.
2. It scans `dev.ledger` and its sub-packages for your components (none yet).
3. Auto-configuration checks the classpath: Tomcat and Spring MVC are there, so it creates a `DispatcherServlet` (Spring MVC's single entry point for all HTTP requests), a JSON mapper and an embedded Tomcat.
4. It reads `application.yaml` (`spring.application.name`, `server.port`).
5. It starts Tomcat on port 8080.

```diagram
{
  "figure": "1.4",
  "caption": "A nine-line main class starts a web server, because the starter brings the jars and auto-configuration wires whatever it finds.",
  "look": "Look at the arrow from the starter to auto-configuration: it carries only jars on a classpath, not instructions. Auto-configuration decides what to build by looking at which classes are present.",
  "type": "stack",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "your code / Spring" },
    { "role": "build", "label": "a Maven dependency" },
    { "role": "infra", "label": "runtime server" }
  ],
  "layers": [
    { "id": "app", "label": "ledger-app", "sub": "pom.xml + LedgerApplication", "role": "backend", "mono": true },
    { "id": "starter", "label": "spring-boot-starter-webmvc", "sub": "a POM, no code", "role": "build", "mono": true },
    { "id": "auto", "label": "auto-configuration", "sub": "spring-boot-autoconfigure + friends", "role": "backend", "accent": true },
    { "id": "tomcat", "label": "Embedded Tomcat", "sub": "tomcat-embed-core 11.0.27 · :8080", "role": "infra" }
  ],
  "arrows": [
    { "from": "app", "to": "starter", "label": "pom.xml declares it" },
    { "from": "starter", "to": "auto", "label": "34 jars on the classpath" },
    { "from": "auto", "to": "tomcat", "label": "creates + starts" }
  ],
  "side": [
    { "layer": "app", "text": "LedgerApplication is the only Java you write in this lesson." },
    { "layer": "auto", "text": "Backs off if you define your own bean." },
    { "layer": "tomcat", "text": "Runs inside your JVM; no server to install." }
  ]
}
```

In Python terms: FastAPI plus `uvicorn.run(app, port=8080)`, except the server is a library inside your process and the wiring is done for you.

:::jargon Annotation
`@SpringBootApplication` looks like a Python decorator, but it does nothing by itself. A Java **annotation** is a label stored in the compiled class; a framework reads it at runtime (via reflection) and acts on it. A Python decorator, by contrast, is a function that runs when the code is defined.
:::

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java`**

```java
package dev.ledger;                              // ← the root package: scanning starts here

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * The one class that starts everything.
 *
 * <p>{@code @SpringBootApplication} = {@code @Configuration} (this class may declare beans)
 * + {@code @EnableAutoConfiguration} (Boot configures what it finds on the classpath)
 * + {@code @ComponentScan} (find our components in {@code dev.ledger} and below).
 */
@SpringBootApplication
public class LedgerApplication {

  public static void main(String[] args) {
    SpringApplication.run(LedgerApplication.class, args);  // ← builds the context, starts Tomcat, returns
  }
}
```

:::docs https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html
"`@EnableAutoConfiguration`: enable Spring Boot's auto-configuration mechanism · `@ComponentScan`: enable `@Component` scan on the package where the application is located · `@SpringBootConfiguration`: enable registration of extra beans in the context or the import of additional configuration classes."
:::

**`apps/ledger-api/ledger-app/src/main/resources/application.yaml`**

```yaml
spring:
  application:
    name: ledger      # ← appears as [ledger] in every log line; the test checks this value

server:
  port: 8080          # ← already the default; written down so you know where to change it
```

YAML nests keys by indentation: this file sets the properties `spring.application.name` and `server.port`. Lesson 05 covers configuration properly.

The module POM gains two dependencies and one plugin. No `<version>` anywhere: the parent's managed versions (lesson 01) supply them.

**`apps/ledger-api/ledger-app/pom.xml`** (added inside `<project>`, after `<description>`)

```xml
  <dependencies>
    <!-- Spring MVC + embedded Tomcat + JSON. No <version>: the parent's BOM manages it. -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>   <!-- ← Boot 4 name; "-web" is deprecated -->
    </dependency>

    <!-- JUnit Jupiter, AssertJ, Mockito, Spring's test support. Only on the test classpath. -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>                                    <!-- ← not in the final jar -->
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <!-- Adds the "repackage" goal to the package phase: turns the thin jar into an executable fat jar. -->
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>   <!-- ← declared: no version, no executions needed -->
      </plugin>
    </plugins>
  </build>
```

:::gotcha
**Boot 3 tutorials say `spring-boot-starter-web`. In Boot 4 it is deprecated in favour of `spring-boot-starter-webmvc`.** The old name still resolves, so nothing breaks today. This lesson's check fails if `spring-boot-starter-web:jar` shows up in `dependency:tree`, because the course uses the current names throughout.
:::

## The build lifecycle: phases and goals

*Question: what actually runs when you type `./mvnw package`?*

:::intuition
**A phase is a counter in a fixed queue; a goal is the clerk sitting at it.** Opening an account at Ledger always goes ID check → paperwork → signature → card printed. Ask for "card printed" and you pass every earlier counter first. A counter with no clerk is walked straight past.
:::

The **default lifecycle**'s main phases, in order (a few in-between phases such as `process-resources` and `test-compile` are left out here):

| Phase | Does (per the Maven docs) | Bound in `ledger-app` |
|---|---|---|
| `validate` | project is correct, information available | `enforcer:enforce` (ours) |
| `compile` | compile the source code | `compiler:compile` |
| `test` | run unit tests on compiled code | `surefire:test` |
| `package` | package compiled code, e.g. a JAR | `jar:jar`, then `spring-boot:repackage` |
| `verify` | checks on integration-test results | nothing yet |
| `install` | copy into `~/.m2/repository` | `install:install` |
| `deploy` | copy to a remote repository | `deploy:deploy` |

Calling a phase runs every phase before it. Goals arrive in three ways:

1. **Packaging defaults.** `jar` packaging binds `compiler:compile`, `surefire:test`, `jar:jar` and others with no configuration.
2. **Your own `<execution>`.** The parent binds `maven-enforcer-plugin`'s `enforce` goal to `validate` with a rule: JDK 21 or newer. Because it sits in the parent's `<build><plugins>`, **every module inherits it**, so it runs twice: once `@ ledger-api`, once `@ ledger-app`.
3. **Declared, pre-configured by a parent.** `spring-boot-starter-parent` configures `spring-boot-maven-plugin` with a `repackage` execution inside `<pluginManagement>`. Managed plugins run only in modules that **declare** them, which is why the module lists the plugin with no version and no executions.

```diagram
{
  "figure": "1.5",
  "caption": "./mvnw package in ledger-app runs one goal after another, and the package phase has two goals: jar:jar, then spring-boot:repackage.",
  "look": "Look at the package row: two goals bound to the same phase run in the order the effective POM lists them. jar:jar writes a thin 2.7 KB jar; repackage then replaces it with the executable one. Redrawn from real ./mvnw package output; the two resources goals are omitted.",
  "type": "timeline",
  "width": 640,
  "legend": [ { "role": "build", "label": "plugin goal" } ],
  "rows": [
    { "label": "validate", "mono": true, "segments": [ { "from": 0, "to": 1, "label": "enforcer:enforce", "role": "build" } ] },
    { "label": "compile", "mono": true, "segments": [ { "from": 1, "to": 2, "label": "compiler:compile", "role": "build" } ] },
    { "label": "test-compile", "mono": true, "segments": [ { "from": 2, "to": 3, "label": "compiler:testCompile", "role": "build" } ] },
    { "label": "test", "mono": true, "segments": [ { "from": 3, "to": 4, "label": "surefire:test", "role": "build" } ] },
    { "label": "package", "mono": true, "segments": [ { "from": 4, "to": 5, "label": "jar:jar", "role": "build" }, { "from": 5, "to": 6, "label": "spring-boot:repackage", "role": "build", "accent": true } ] }
  ],
  "ticks": [ { "t": 0, "label": "./mvnw package" }, { "t": 6, "label": "BUILD SUCCESS" }, { "t": 8, "label": " " } ],
  "axis": "execution order →"
}
```

**`apps/ledger-api/pom.xml`** (added after `</modules>`)

```xml
  <build>
    <plugins>
      <!-- A plugin goal bound to a lifecycle phase: every `./mvnw validate` (and everything after it) runs this rule. -->
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-enforcer-plugin</artifactId>   <!-- ← version managed by the starter parent -->
        <executions>
          <execution>
            <id>enforce-java</id>                       <!-- ← shows in the log as enforce (enforce-java) -->
            <phase>validate</phase>                     <!-- ← enforce's default phase anyway; explicit here -->
            <goals>
              <goal>enforce</goal>
            </goals>
            <configuration>
              <rules>
                <requireJavaVersion>
                  <version>[21,)</version>              <!-- ← range: 21 inclusive, no upper bound -->
                </requireJavaVersion>
              </rules>
            </configuration>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
```

:::jargon Plugin, goal, execution
A **plugin** is a Maven artifact that does build work (compile, test, zip). A **goal** is one task in it, written `prefix:goal` (`enforcer:enforce`, `spring-boot:repackage`). An **execution** binds goals to a phase, with an `<id>` and its own `<configuration>`. You can also run a goal directly, outside any phase: `./mvnw spring-boot:run`, `./mvnw dependency:tree`.
:::

:::docs https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html
"If a build phase has no goals bound to it, that build phase will not execute. But if it has one or more goals bound to it, it will execute all those goals. Multiple goals bound to a phase are executed in the same order as they are declared in the POM."
:::

:::gotcha
**Managed is not declared.** Remove the `<plugin>` from `ledger-app/pom.xml` and `package` still succeeds, but the jar is 2,653 bytes and `java -jar` answers `no main manifest attribute, in ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`. The parent's `<pluginManagement>` only says *how* to run the plugin *if* a module asks for it. The opposite mistake, declaring `spring-boot-maven-plugin` in the parent's `<build><plugins>`, makes every module (later including libraries) try to repackage itself.
:::

What `repackage` produces, scaled (if your own compiled code were one page):

| Artifact | Really | Scaled |
|---|---|---|
| `ledger-app-0.1.0-SNAPSHOT.jar.original` (your classes + `application.yaml`) | 2,750 bytes | 1 page |
| `ledger-app-0.1.0-SNAPSHOT.jar` (+ 34 jars in `BOOT-INF/lib`, + launcher) | 19,963,355 bytes | ~7,300 pages, about 15 novels |

The punchline is the second row: **almost everything you ship is other people's code**, which is why lesson 08 is about managing dependencies. The manifest makes it runnable: `Main-Class: org.springframework.boot.loader.launch.JarLauncher` (Boot's launcher, which knows how to load jars nested inside a jar) and `Start-Class: dev.ledger.LedgerApplication` (your `main`).

:::jargon -pl, -am, -DskipTests, -Dgroups
`-pl ledger-app` (*projects*) builds only that module of the reactor; `-am` (*also make*) adds the modules it depends on (none yet; lesson 07 goes deeper). `-DskipTests` sets Surefire's `skipTests` property: tests are compiled but not run. `-Dgroups=lesson-02` sets Surefire's `groups` filter: only JUnit tests tagged `@Tag("lesson-02")` run.
:::

## Boot 3 → 4: what changed

*Question: which parts of a Boot 3 tutorial will mislead you?*

Spring Boot 4.0 requires Java 17+, Spring Framework 7 and Jakarta EE 11 (Servlet 6.1). The changes you will meet in this course:

| Change | Boot 3 | Boot 4 | Lesson |
|---|---|---|---|
| Web starter renamed | `spring-boot-starter-web` | `spring-boot-starter-webmvc` (old name deprecated) | 02 |
| Test starter per technology | `spring-boot-starter-test` covered every slice | `spring-boot-starter-<technology>-test`, e.g. `-webmvc-test` for `@WebMvcTest` | 04, 09 |
| Jackson 3 | `com.fasterxml.jackson` | `tools.jackson` (group and packages) | 04 |
| Mock beans in tests | `@MockBean`, `@SpyBean` | removed: `@MockitoBean`, `@MockitoSpyBean` | 04 |
| Custom JSON serializers | `@JsonComponent` | `@JacksonComponent` | 11 |
| Flyway | `flyway-core` alone was enough | needs `spring-boot-starter-flyway` | 10 |
| Security starters | `spring-boot-starter-oauth2-resource-server` | `spring-boot-starter-security-oauth2-resource-server` | 29 |
| HTTP service clients | manual proxy setup | auto-configured `@HttpExchange` interfaces | not used (Ledger generates its client in 38) |

```diagram
{
  "figure": "1.6",
  "caption": "The Boot 3 names you will see in older tutorials, and the Boot 4 names this course uses instead.",
  "look": "Look at the top row: it is the only rename that affects today's code, and the old name still resolves. That is why it is easy to miss; nothing breaks, you just stay on a deprecated starter.",
  "type": "boxes",
  "width": 640,
  "legend": [ { "role": "backend", "label": "Boot 4 name used in this course" } ],
  "groups": [
    { "label": "Boot 3", "nodes": ["w3", "t3", "m3", "j3", "f3"] },
    { "label": "Boot 4.1", "nodes": ["w4", "t4", "m4", "j4", "f4"], "role": "backend" }
  ],
  "nodes": [
    { "id": "w3", "label": "spring-boot-starter-web", "mono": true, "x": 10, "y": 30, "w": 250, "h": 32 },
    { "id": "t3", "label": "spring-boot-starter-test", "mono": true, "x": 10, "y": 80, "w": 250, "h": 32 },
    { "id": "m3", "label": "@MockBean", "mono": true, "x": 10, "y": 130, "w": 250, "h": 32 },
    { "id": "j3", "label": "com.fasterxml.jackson", "mono": true, "x": 10, "y": 180, "w": 250, "h": 32 },
    { "id": "f3", "label": "flyway-core", "mono": true, "x": 10, "y": 230, "w": 250, "h": 32 },
    { "id": "w4", "label": "spring-boot-starter-webmvc", "role": "backend", "mono": true, "accent": true, "x": 370, "y": 30, "w": 260, "h": 32 },
    { "id": "t4", "label": "spring-boot-starter-webmvc-test", "role": "backend", "mono": true, "x": 370, "y": 80, "w": 260, "h": 32 },
    { "id": "m4", "label": "@MockitoBean", "role": "backend", "mono": true, "x": 370, "y": 130, "w": 260, "h": 32 },
    { "id": "j4", "label": "tools.jackson", "role": "backend", "mono": true, "x": 370, "y": 180, "w": 260, "h": 32 },
    { "id": "f4", "label": "spring-boot-starter-flyway", "role": "backend", "mono": true, "x": 370, "y": 230, "w": 260, "h": 32 }
  ],
  "edges": [
    { "from": "w3", "to": "w4", "label": "L02" },
    { "from": "t3", "to": "t4", "label": "add, L04" },
    { "from": "m3", "to": "m4", "label": "L04" },
    { "from": "j3", "to": "j4", "label": "L04" },
    { "from": "f3", "to": "f4", "label": "L10" }
  ]
}
```

:::docs https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide
"Serveral starter POMs have been renamed to provide better alignment with their corresponding module. The older starters remain, but should be considered deprecated and will be removed in a future release." (sic)
:::

## Your task

:::recipe
Work in `apps/ledger-api`. The start of this lesson added a check file you must not edit: `ledger-app/src/test/java/dev/ledger/LedgerApplicationTests.java`. It boots the application context (`@SpringBootTest`), checks that `LedgerApplication` is a bean, and checks that `spring.application.name` is `ledger`.

1. **Module POM.** In `ledger-app/pom.xml`, after `<description>`, add the `<dependencies>` and `<build>` blocks shown above.
2. **Parent POM.** In `pom.xml`, after `</modules>`, add the `<build>` block with the enforcer. Keep the execution id exactly `enforce-java`.
3. **Main class.** Create `ledger-app/src/main/java/dev/ledger/LedgerApplication.java` as listed above. The package must be `dev.ledger`.
4. **Configuration.** Create `ledger-app/src/main/resources/application.yaml` as listed above.
5. **See the binding.** `./mvnw validate` prints `--- enforcer:3.6.3:enforce (enforce-java) @ ledger-api ---` and the same line `@ ledger-app`.
6. **Run the lesson's test.** `./mvnw -pl ledger-app -am test -Dgroups=lesson-02`, expect `Tests run: 2, Failures: 0, Errors: 0, Skipped: 0`. The Spring banner and log lines come from the test JVM; JDK warnings about Mockito self-attaching or dynamic agent loading are harmless.
7. **Run the app.** `./mvnw -pl ledger-app spring-boot:run`. Wait for `Started LedgerApplication`. In a second terminal, `curl -i http://localhost:8080/` returns a `404` JSON body; there are no endpoints yet (lesson 04). Stop the app with Ctrl+C.
8. **Build the executable jar.** `./mvnw -DskipTests package`, then `ls -l ledger-app/target/*.jar*`: a ~20 MB jar and a 2.7 KB `.original`.
9. **Run the jar.** `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`, wait for `Started LedgerApplication`, Ctrl+C.
10. **Look at the dependencies.** `./mvnw -pl ledger-app dependency:tree` shows `spring-boot-starter-webmvc` at the top and everything it pulled in below it.
11. Press **Check my work**.
:::

Checked: `./mvnw -pl ledger-app spring-boot:run` → `Tomcat started on port 8080 (http) with context path '/'`, `Started LedgerApplication in 0.63 seconds (process running for 0.81)`.
Checked: `curl -i http://localhost:8080/` → `404` with `{"timestamp":"2026-11-10T01:53:38.891Z","status":404,"error":"Not Found","path":"/"}`.
Checked: `./mvnw package` → `jar:3.5.1:jar (default-jar)`, then `spring-boot:4.1.2:repackage (repackage)`: `Replacing main artifact … with repackaged archive, adding nested dependencies in BOOT-INF/.`
Checked: `unzip -p ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar META-INF/MANIFEST.MF` → `Main-Class: org.springframework.boot.loader.launch.JarLauncher`, `Start-Class: dev.ledger.LedgerApplication`, `Spring-Boot-Version: 4.1.2`.
Checked: with `<version>[99,)</version>` the enforcer fails: `Detected JDK … is version 25.0.2 which is not in the allowed range [99,).`

What the automated checks verify:

- **LedgerApplicationTests passes (the Spring context starts)**: the `lesson-02` tests run and pass, and at least one test actually ran.
- **ledger-app depends on spring-boot-starter-webmvc (Boot 4 name, not -web)**: via `dependency:tree`.
- **./mvnw package builds an executable Spring Boot jar**: `BOOT-INF/classes/dev/ledger/LedgerApplication.class`, `BOOT-INF/lib/spring-webmvc-*.jar`, `Main-Class` = `JarLauncher`, `Start-Class` = `dev.ledger.LedgerApplication`.
- **maven-enforcer-plugin's enforce goal is bound to the validate phase (and runs)**: the parent's effective POM has the plugin, `requireJavaVersion` and `<phase>validate</phase>`, and `./mvnw -N validate` prints `enforce (enforce-java)`.

## Where this fits

Lesson 01 gave the backend a parent POM and an empty module; now that module is a running web server, built into one file. Lesson 03 fills the empty application context with Ledger's own objects (accounts, a service, a repository), and lesson 04 puts them behind HTTP endpoints, replacing today's 404.

## Answers to the opening questions

- **One starter + `@SpringBootApplication`** give you 34 libraries on the classpath, auto-configuration that wires Tomcat, Spring MVC and JSON from them, and component scanning from `dev.ledger`.
- **`./mvnw package`** runs every phase up to `package`, executing the goals bound to each: enforcer, compiler, Surefire, `jar:jar`, then `spring-boot:repackage`, which nests all dependencies into the 20 MB executable jar.
- **Boot 3 → 4:** renamed starters (`-webmvc`), per-technology test starters, Jackson 3 (`tools.jackson`), `@MockitoBean`, `@JacksonComponent`, a Flyway starter, renamed security starters, and auto-configured HTTP service clients.
