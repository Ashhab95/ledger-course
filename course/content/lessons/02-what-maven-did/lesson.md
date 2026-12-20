---
id: "02"
slug: "02-first-spring-boot-app"
title: "Your first Spring Boot application — and the build lifecycle"
phase: 1
minutes: 70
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
figures: 6
---

:::questions
1. **Nine lines, a web server.** `LedgerApplication` is nine lines and never mentions HTTP, yet `java -jar` prints `Tomcat started on port 8080`. Swap one dependency, `spring-boot-starter-webmvc` for `spring-boot-starter`, and the same class starts in 0.48 s and exits. What decided?
2. **2,750 bytes and 19,963,355.** After `./mvnw package`, `target/` holds two jars of the same name, one with `.original` on the end. What turned the first into the second, and what is in the other 99.99 %?
3. **Twice and never.** You add one enforcer `<execution>` to the parent POM and `./mvnw validate` runs it twice. Spring Boot's parent configures `spring-boot-maven-plugin` for you, yet it runs zero times until the module names it. Why the difference?

*Write a guess for each before you read on. The first answer is a list of classes. The second is a plugin goal you never typed. The third is the difference between a plan and an order.*
:::

Lesson 01 left Ledger's backend with two POMs, a pinned Maven and nothing to build: `./mvnw validate` succeeds on a module with no code. This lesson makes `ledger-app` a running program. It gains two dependencies, one Java class and one configuration file, and comes out as a web server on port 8080, packaged as a single file you can copy to any machine with Java 21 and start with `java -jar`. The server has no endpoints yet, so it answers every request with a JSON 404; lesson 03 fills it with Alice's and Bob's accounts and lesson 04 puts them behind `GET /api/accounts`. Two questions run through the lesson: what Spring Boot does at startup, and what Maven does when you type `./mvnw package`.

## One dependency brings the server

Spring Framework is the core: a container that creates your objects (lesson 03) and Spring MVC for HTTP (lesson 04). **Spring Boot** sits on top and removes the setup. Its first tool is the **starter**, a POM with no code whose only job is to depend on a set of libraries that work together. Ledger needs one, added to `ledger-app/pom.xml` after `<description>`:

```xml
  <dependencies>
    <!-- Spring MVC + embedded Tomcat + JSON. No <version>: the parent's BOM manages it. -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>

    <!-- JUnit Jupiter, AssertJ, Mockito, Spring's test support. Only on the test classpath. -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
```

Neither dependency has a `<version>`: `spring-boot-dependencies`, two levels up the chain from lesson 01, manages it. `<scope>test</scope>` keeps the test libraries out of the application you ship. `./mvnw -pl ledger-app dependency:tree` shows what the first line brought:

```text
+- org.springframework.boot:spring-boot-starter-webmvc:jar:4.1.2:compile
|  +- org.springframework.boot:spring-boot-starter:jar:4.1.2:compile
|  +- org.springframework.boot:spring-boot-starter-jackson:jar:4.1.2:compile
|  +- org.springframework.boot:spring-boot-starter-tomcat:jar:4.1.2:compile
|  +- org.springframework.boot:spring-boot-http-converter:jar:4.1.2:compile
|  \- org.springframework.boot:spring-boot-webmvc:jar:4.1.2:compile
```

(Trimmed to the first level; the full tree has 34 runtime jars.)

```diagram
{
  "figure": "2.1",
  "caption": "A starter is a POM with no code: one line in Ledger's POM fans out into a web server, a JSON library and Spring MVC.",
  "look": "Look at the crimson box: Tomcat, the web server, arrives as an ordinary jar dependency. Nothing is installed on the machine; the server will run inside Ledger's own Java process.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Ledger" },
    { "role": "build", "label": "starter or Boot module (POM or jar)" }
  ],
  "nodes": [
    { "id": "app", "label": "ledger-app", "sub": "pom.xml", "role": "backend", "mono": true, "x": 0, "y": 128, "w": 92, "h": 44 },
    { "id": "st", "label": "spring-boot-starter-webmvc", "sub": "no code", "role": "build", "mono": true, "x": 112, "y": 128, "w": 200, "h": 44 },
    { "id": "core", "label": "spring-boot-starter", "sub": "autoconfigure · logging · YAML", "role": "build", "mono": true, "x": 340, "y": 0, "w": 180, "h": 44 },
    { "id": "tom", "label": "…-starter-tomcat", "sub": "tomcat-embed-core 11.0.27", "role": "build", "mono": true, "accent": true, "x": 340, "y": 64, "w": 180, "h": 44 },
    { "id": "jack", "label": "…-starter-jackson", "sub": "jackson-databind 3.1.7", "role": "build", "mono": true, "x": 340, "y": 128, "w": 180, "h": 44 },
    { "id": "mvc", "label": "spring-boot-webmvc", "sub": "spring-webmvc 7.0.10", "role": "build", "mono": true, "x": 340, "y": 192, "w": 180, "h": 44 },
    { "id": "conv", "label": "…-http-converter", "sub": "spring-web 7.0.10", "role": "build", "mono": true, "x": 340, "y": 256, "w": 180, "h": 44 }
  ],
  "edges": [
    { "from": "app", "to": "st" },
    { "from": "st", "to": "core", "style": "muted", "via": [ { "x": 326, "y": 150 }, { "x": 326, "y": 22 } ] },
    { "from": "st", "to": "tom", "style": "muted", "via": [ { "x": 326, "y": 150 }, { "x": 326, "y": 86 } ] },
    { "from": "st", "to": "jack", "style": "muted" },
    { "from": "st", "to": "mvc", "style": "muted", "via": [ { "x": 326, "y": 150 }, { "x": 326, "y": 214 } ] },
    { "from": "st", "to": "conv", "style": "muted", "via": [ { "x": 326, "y": 150 }, { "x": 326, "y": 278 } ] }
  ]
}
```

:::trap spring-boot-starter-web is not spring-boot-starter-webmvc
Boot 3 tutorials say `spring-boot-starter-web`. Boot 4 renamed it `spring-boot-starter-webmvc` and deprecated the old name, which still resolves, so nothing breaks and you quietly stay on a starter due for removal. This lesson's check fails if `spring-boot-starter-web:jar` appears in `dependency:tree`.
:::

## Nine lines start it, because Boot reads the classpath

Jars on a classpath do nothing until something uses them. The something is this class, in `ledger-app/src/main/java/dev/ledger/LedgerApplication.java`:

```java
package dev.ledger;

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
    SpringApplication.run(LedgerApplication.class, args);
  }
}
```

:::jargon Annotation
`@SpringBootApplication` looks like a Python decorator but does nothing by itself. A Java **annotation** is a label stored in the compiled class; a framework reads it at runtime through reflection and acts on it. A Python decorator, by contrast, is a function that runs when the code is defined.
:::

:::docs https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html
"`@EnableAutoConfiguration`: enable Spring Boot's auto-configuration mechanism · `@ComponentScan`: enable `@Component` scan on the package where the application is located · `@SpringBootConfiguration`: enable registration of extra beans in the context or the import of additional configuration classes."
:::

`SpringApplication.run` creates the **application context**, the container that will hold Ledger's objects, and scans `dev.ledger` and its sub-packages for Ledger's own classes (none yet). Then comes **auto-configuration**: Boot ships many configuration classes, each guarded by conditions such as "only if class `DispatcherServlet` is on the classpath" or "only if the application has not defined its own web server". Those whose conditions hold create objects; the rest are skipped. With the webmvc starter present, the conditions for Spring MVC's `DispatcherServlet` (the single entry point for every HTTP request), a JSON mapper and an embedded Tomcat all hold, so Boot creates them and starts Tomcat. The port comes from the second file, `ledger-app/src/main/resources/application.yaml`:

```yaml
spring:
  application:
    name: ledger

server:
  port: 8080
```

YAML nests keys by indentation, so this sets `spring.application.name` and `server.port` (8080 is already the default). Lesson 05 covers configuration properly. In Python terms, the result is FastAPI plus `uvicorn.run(app, port=8080)`, except that the server is a library inside your process and nobody wrote the wiring.

```diagram
{
  "figure": "2.2",
  "caption": "`SpringApplication.run` builds the context, lets auto-configuration decide what to create from the classpath, and starts Tomcat; only the first call is Ledger's code.",
  "look": "Look at message 3, the crimson one: auto-configuration asks the classpath, not Ledger's code, what to build. Ledger never mentions Tomcat; Tomcat starts because its classes are present.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Ledger / Spring Boot" },
    { "role": "infra", "label": "embedded server" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "main", "label": "main()", "role": "backend", "mono": true, "sub": "LedgerApplication" },
    { "id": "boot", "label": "SpringApplication", "role": "backend" },
    { "id": "auto", "label": "auto-config", "role": "backend", "sub": "conditions" },
    { "id": "tomcat", "label": "Tomcat", "role": "infra", "sub": "port 8080" }
  ],
  "messages": [
    { "from": "main", "to": "boot", "label": "run(…)", "mono": true, "step": 1 },
    { "from": "boot", "to": "boot", "label": "context + scan dev.ledger", "step": 2 },
    { "from": "boot", "to": "auto", "label": "which classes exist?", "style": "accent", "step": 3 },
    { "from": "auto", "to": "tomcat", "label": "create + start", "step": 4 },
    { "from": "tomcat", "to": "boot", "label": "Tomcat started", "style": "dashed" },
    { "from": "boot", "to": "main", "label": "context", "style": "dashed", "step": 5 }
  ]
}
```

:::keyidea Auto-configuration follows the classpath
Boot configures what it finds on the classpath and steps back where you have configured something yourself. Choosing dependencies is therefore choosing behaviour: add a jar and something new may start; remove one and it quietly does not.
:::

:::worked Swap the starter
Replace `spring-boot-starter-webmvc` with plain `spring-boot-starter` in `ledger-app/pom.xml`, run `./mvnw -q -DskipTests package` and `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`. What happens, and why?

**Solution.** Compare the two runs:

| | `starter-webmvc` | `spring-boot-starter` |
|---|---|---|
| jars in `BOOT-INF/lib` | 34 | 20 |
| executable jar | 19,963,355 bytes | 9,112,481 bytes |
| `DispatcherServlet` class on the classpath | yes | no |
| Tomcat created | yes: `Tomcat started on port 8080` | no |
| after `Started LedgerApplication` | process keeps running | `main` returns, process exits |

When we ran the second version it printed `Started LedgerApplication in 0.476 seconds` and the shell prompt came back 0.68 s after launch. Nothing failed: without the web classes, every web condition was false, no server was created, and a Java program with nothing left to do ends. If you try it, commit first and revert with `git checkout -- apps/ledger-api/ledger-app/pom.xml`.
:::

```diagram
{
  "figure": "2.3",
  "caption": "The same nine-line class becomes a server or a program that exits, depending only on which classes the starter put on the classpath.",
  "look": "Look at the one box that changes between (a) and (b), the classpath. Every other difference, Tomcat or no Tomcat, follows from that box through a condition Ledger never wrote.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "Ledger / Spring Boot" },
    { "role": "infra", "label": "classpath and server" },
    { "role": "failure", "label": "condition false" }
  ],
  "panels": [
    { "title": "(a) spring-boot-starter-webmvc", "spec": { "type": "boxes",
      "nodes": [
        { "id": "cp", "label": "classpath", "sub": "DispatcherServlet, Tomcat", "role": "infra", "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "cond", "label": "web conditions", "sub": "true", "role": "backend", "x": 180, "y": 0, "w": 120, "h": 44 },
        { "id": "srv", "label": "Tomcat :8080", "sub": "process stays up", "role": "infra", "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "cp", "to": "cond" }, { "from": "cond", "to": "srv", "label": "creates" } ]
    } },
    { "title": "(b) spring-boot-starter only", "spec": { "type": "boxes",
      "nodes": [
        { "id": "cp", "label": "classpath", "sub": "no web classes", "role": "infra", "accent": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "cond", "label": "web conditions", "sub": "false", "role": "failure", "x": 180, "y": 0, "w": 120, "h": 44 },
        { "id": "srv", "label": "no server", "sub": "exits after 0.68 s", "role": "failure", "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "cp", "to": "cond" }, { "from": "cond", "to": "srv", "style": "muted" } ]
    } }
  ]
}
```

:::tryit Read the conditions report
Package the app and run `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar --debug`, then search the output for `DispatcherServletAutoConfiguration`.

**Predict first.** It is listed under "Positive matches". Which class must the condition have found, and what does the second condition check?

**Where to look.** The `CONDITIONS EVALUATION REPORT` printed before `Started LedgerApplication`. On our machine: `DispatcherServletAutoConfiguration matched: - @ConditionalOnClass found required class 'org.springframework.web.servlet.DispatcherServlet'`, then `found 'session' scope (OnWebApplicationCondition)`. Further down, `TomcatServletWebServerAutoConfiguration#tomcatServletWebServerFactory matched: - @ConditionalOnMissingBean … did not find any beans`: that is the "steps back if you defined your own" rule, in the log.
:::

:::yourturn Rename the bank
`ledger-app/src/test/java/dev/ledger/LedgerApplicationTests.java` arrived with this lesson. It is a `@SpringBootTest`: it boots the whole context as `main()` would, then asserts that `ledgerApplication` is a bean and that `spring.application.name` is `ledger`. Commit first, change the name in `application.yaml` to `bank` and run `./mvnw -q -pl ledger-app -am test -Dgroups=lesson-02`. Which test fails, and with what message?

---

`applicationIsNamedLedger` fails; `contextLoads` passes, because a context with any name still starts. Surefire printed `Tests run: 2, Failures: 1` and `expected: "ledger" but was: "bank"`. Revert with `git checkout -- apps/ledger-api/ledger-app/src/main/resources/application.yaml`. (`-pl ledger-app -am` builds that module plus what it depends on; `-Dgroups=lesson-02` runs only tests tagged `@Tag("lesson-02")`.)
:::

## A phase is a slot; a goal does the work

Now the build side. `./mvnw package` is not a command that packages. It names a **phase** in Maven's **default lifecycle**, a fixed, ordered list of phases, and asking for one runs every phase before it.

| Phase | Purpose (Maven docs) | Goals bound in `ledger-app` |
|---|---|---|
| `validate` | project is correct | `enforcer:enforce` (added below) |
| `compile` | compile the source | `resources:resources`, `compiler:compile` |
| `test` | run unit tests | `compiler:testCompile`, `surefire:test` |
| `package` | package compiled code | `jar:jar`, `spring-boot:repackage` |
| `verify`, `install`, `deploy` | checks, local repo, remote repo | lesson 08 and later |

(`test-compile` and the resources phases are folded into the rows above.) A phase does nothing by itself. The work is done by **goals**, tasks provided by plugins and **bound** to phases.

:::jargon Plugin, goal, execution
A **plugin** is a Maven artifact that does build work. A **goal** is one task in it, written `prefix:goal` (`compiler:compile`, `spring-boot:repackage`). An **execution** binds goals to a phase, with an `<id>` and its own `<configuration>`. A goal can also be run directly, outside the lifecycle: `./mvnw dependency:tree`, `./mvnw spring-boot:run`.
:::

:::docs https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html
"If a build phase has no goals bound to it, that build phase will not execute. But if it has one or more goals bound to it, it will execute all those goals. Multiple goals bound to a phase are executed in the same order as they are declared in the POM."
:::

:::keyidea Phases do nothing; goals do the work
A phase is a slot in a fixed queue; plugin goals bound to it are what run. "Why did X run, or not?" always has the same answer: which goal is bound to which phase in the effective POM.
:::

:::worked What package runs
Trace `./mvnw -DskipTests package` in `apps/ledger-api`, goal by goal.

**Solution.** Maven prints one `---` line per goal. In order, from our run:

| # | Goal line | Phase | Effect |
|---|---|---|---|
| 1 | `enforcer:3.6.3:enforce (enforce-java) @ ledger-api` | validate | checks the JDK |
| 2 | `enforcer:3.6.3:enforce (enforce-java) @ ledger-app` | validate | again, in the module |
| 3–4 | `resources:resources`, `compiler:compile` | compile | `LedgerApplication.class` |
| 5–6 | `resources:testResources`, `compiler:testCompile` | test-compile | test classes compiled |
| 7 | `surefire:3.5.6:test` | test | prints `Tests are skipped.` |
| 8 | `jar:3.5.1:jar (default-jar)` | package | thin jar, 2,750 bytes |
| 9 | `spring-boot:4.1.2:repackage (repackage)` | package | `Replacing main artifact … adding nested dependencies in BOOT-INF/` |

`-DskipTests` sets Surefire's `skipTests` property: the tests are compiled (row 6) but not run (row 7). Rows 8 and 9 share a phase and run in the order the effective POM lists them.
:::

```diagram
{
  "figure": "2.4",
  "caption": "`./mvnw package` in `ledger-app` runs one goal after another, and the `package` phase holds two: `jar:jar`, then `spring-boot:repackage`.",
  "look": "Look at the package row: two goals bound to one phase. `jar:jar` writes the thin jar; `repackage` replaces it with the executable one. Redrawn from real output; the resources goals are omitted.",
  "type": "timeline",
  "width": 520,
  "legend": [ { "role": "build", "label": "plugin goal" } ],
  "rows": [
    { "label": "validate", "mono": true, "segments": [ { "from": 0, "to": 1.4, "label": "enforce", "role": "build", "mono": true } ] },
    { "label": "compile", "mono": true, "segments": [ { "from": 1.4, "to": 2.8, "label": "compile", "role": "build", "mono": true } ] },
    { "label": "test-compile", "mono": true, "segments": [ { "from": 2.8, "to": 5.1, "label": "testCompile", "role": "build", "mono": true } ] },
    { "label": "test", "mono": true, "segments": [ { "from": 5.1, "to": 6.1, "label": "test", "role": "build", "mono": true } ] },
    { "label": "package", "mono": true, "segments": [ { "from": 6.1, "to": 7.6, "label": "jar:jar", "role": "build", "mono": true }, { "from": 7.6, "to": 9.6, "label": "repackage", "role": "build", "accent": true, "mono": true } ] }
  ],
  "ticks": [ { "t": 0, "label": "start" }, { "t": 9.6, "label": "BUILD SUCCESS" } ],
  "axis": "execution order →"
}
```

## Goals arrive by packaging, by inheritance, or by declaration

Where did those nine bindings come from? Ledger wrote one of them. They arrive in three ways.

**Packaging defaults.** `jar` packaging binds `compiler:compile`, `surefire:test`, `jar:jar` and the rest with no configuration at all.

**An execution in `<build><plugins>`.** The parent POM gains this block after `</modules>`:

```xml
  <build>
    <plugins>
      <!-- A plugin goal bound to a lifecycle phase: every `./mvnw validate` (and everything after it) runs this rule. -->
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-enforcer-plugin</artifactId>
        <executions>
          <execution>
            <id>enforce-java</id>
            <phase>validate</phase>
            <goals>
              <goal>enforce</goal>
            </goals>
            <configuration>
              <rules>
                <requireJavaVersion>
                  <version>[21,)</version>
                </requireJavaVersion>
              </rules>
            </configuration>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
```

`[21,)` is a version range: 21 inclusive, no upper bound. A plugin in `<build><plugins>` is part of the model every child inherits, so the execution runs once for the parent and once for `ledger-app`: rows 1 and 2 above.

**A declaration of a managed plugin.** `spring-boot-starter-parent` configures `spring-boot-maven-plugin`, with a `repackage` execution, inside `<pluginManagement>`. **Plugin management** is a recipe, not an order: it says how to run a plugin in any module that asks for it, and runs nothing by itself. `ledger-app` asks by naming the plugin, with no version and no executions:

```xml
  <build>
    <plugins>
      <!-- Adds the "repackage" goal to the package phase: turns the thin jar into an executable fat jar. -->
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
    </plugins>
  </build>
```

```diagram
{
  "figure": "2.5",
  "caption": "A plugin in `<build><plugins>` runs in the parent and every child; a plugin in `<pluginManagement>` runs only in modules that declare it.",
  "look": "Look at the crimson arrow in (b): the only module where `repackage` runs is the one that named the plugin. The parent, which never declares it, builds no executable jar.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "where the plugin is configured" },
    { "role": "backend", "label": "Ledger module" },
    { "box": "dashed", "label": "goal does not run" },
    { "line": "dashed", "label": "managed, not declared" }
  ],
  "panels": [
    { "title": "(a) enforcer in `ledger-api`'s `<build><plugins>`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "cfg", "label": "<build><plugins>", "sub": "ledger-api pom.xml", "role": "build", "mono": true, "x": 0, "y": 20, "w": 170, "h": 44 },
        { "id": "p", "label": "ledger-api", "sub": "enforce runs", "role": "backend", "mono": true, "x": 330, "y": 0, "w": 190, "h": 40 },
        { "id": "a", "label": "ledger-app", "sub": "enforce runs (inherited)", "role": "backend", "mono": true, "x": 330, "y": 52, "w": 190, "h": 40 }
      ],
      "edges": [ { "from": "cfg", "to": "p", "label": "runs", "step": 1 }, { "from": "cfg", "to": "a", "label": "inherited", "style": "accent", "step": 2 } ]
    } },
    { "title": "(b) repackage in the starter parent's `<pluginManagement>`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "cfg", "label": "<pluginManagement>", "sub": "starter parent", "role": "build", "mono": true, "x": 0, "y": 20, "w": 170, "h": 44 },
        { "id": "p", "label": "ledger-api", "sub": "not declared", "role": "backend", "mono": true, "dashed": true, "x": 330, "y": 0, "w": 190, "h": 40 },
        { "id": "a", "label": "ledger-app", "sub": "declared: repackage runs", "role": "backend", "mono": true, "x": 330, "y": 52, "w": 190, "h": 40 }
      ],
      "edges": [ { "from": "cfg", "to": "p", "label": "no run", "style": "dashed" }, { "from": "cfg", "to": "a", "label": "declared", "style": "accent" } ]
    } }
  ]
}
```

:::trap Managed is not declared
Remove the `<plugin>` from `ledger-app/pom.xml` and `package` still reports success, but the jar is 2,653 bytes and `java -jar` answers `no main manifest attribute, in ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`. The opposite mistake, putting `spring-boot-maven-plugin` in the parent's `<build><plugins>`, makes every module, including the libraries of later lessons, try to repackage itself.
:::

:::yourturn One module, how many enforcers?
Run `./mvnw -pl ledger-app compile`. (a) How many `enforcer:enforce` lines do you expect? (b) Which goals follow it?

---

(a) One, `@ ledger-app`. `-pl ledger-app` selects only that module, so the parent project is not in this build and its own validate phase never runs; the module still runs the execution it inherited. (b) `resources:3.5.0:resources (default-resources)` and `compiler:3.15.0:compile (default-compile)`, which is what our run printed. Nothing after `compile` runs, because you asked for `compile`.
:::

:::yourturn An impossible rule
Commit first, change the enforcer's range to `[99,)` and run `./mvnw -q validate`. Predict what happens.

---

The build fails in the first phase, before anything compiles: `Detected JDK … is version 25.0.2 which is not in the allowed range [99,).` That is the point of binding a rule to `validate`: a teammate on an older JDK gets one clear message instead of a compiler error several phases later. Revert with `git checkout -- apps/ledger-api/pom.xml`.
:::

## The jar carries its dependencies

`jar:jar` produces an ordinary jar holding Ledger's classes and `application.yaml`. Java can run that only if every one of the 34 dependency jars is also on the classpath, listed by hand. `repackage` removes the problem: it moves Ledger's files to `BOOT-INF/classes`, copies the 34 jars into `BOOT-INF/lib`, adds Boot's **launcher** (code that can load jars nested inside a jar, which plain Java cannot), and writes a manifest naming two classes:

```text
Main-Class: org.springframework.boot.loader.launch.JarLauncher
Start-Class: dev.ledger.LedgerApplication
```

```diagram
{
  "figure": "2.6",
  "caption": "`java -jar` starts Boot's launcher, not Ledger: the launcher builds a classpath from the nested jars and then calls Ledger's main.",
  "look": "Look at the two manifest lines: `Main-Class` is what Java starts, `Start-Class` is what the launcher starts. The thin jar from `jar:jar` has neither, which is the `no main manifest attribute` error.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "infra", "label": "file inside the jar" },
    { "role": "build", "label": "Boot's launcher" },
    { "role": "backend", "label": "Ledger" }
  ],
  "groups": [ { "label": "ledger-app-0.1.0-SNAPSHOT.jar · 19,963,355 bytes", "nodes": ["mf", "launch", "lib", "cls"] } ],
  "nodes": [
    { "id": "mf", "label": "META-INF/MANIFEST.MF", "role": "infra", "mono": true, "x": 0, "y": 30, "w": 170, "h": 36 },
    { "id": "launch", "label": "JarLauncher", "sub": "Boot's loader", "role": "build", "mono": true, "x": 10, "y": 120, "w": 150, "h": 44 },
    { "id": "lib", "label": "BOOT-INF/lib/", "sub": "34 jars · Tomcat, Spring, Jackson", "role": "infra", "mono": true, "x": 286, "y": 30, "w": 206, "h": 44 },
    { "id": "cls", "label": "BOOT-INF/classes/", "sub": "LedgerApplication · application.yaml", "role": "backend", "mono": true, "x": 286, "y": 120, "w": 206, "h": 44 }
  ],
  "edges": [
    { "from": "mf", "to": "launch", "label": "Main-Class", "mono": true, "step": 1 },
    { "from": "launch", "to": "lib", "label": "classpath", "step": 2 },
    { "from": "launch", "to": "cls", "label": "Start-Class", "style": "accent", "mono": true, "step": 3 }
  ]
}
```

The sizes are worth one scaled comparison. If Ledger's own compiled code were one printed page:

| Artifact | Really | Scaled |
|---|---|---|
| `….jar.original`: Ledger's classes and YAML | 2,750 bytes | 1 page |
| `….jar`: plus 34 jars and the launcher | 19,963,355 bytes | about 7,260 pages, some 15 novels |

Almost everything Ledger ships is other people's code, which is why lesson 08 is about managing dependencies.

## Boot 4 renamed what older tutorials teach

Most Spring material online was written for Boot 3. Boot 4 requires Java 17 or later, Spring Framework 7 and Jakarta EE 11, and renames several things this course uses:

| Boot 3 | Boot 4 | Lesson |
|---|---|---|
| `spring-boot-starter-web` | `spring-boot-starter-webmvc` | 02 |
| one test starter for every slice | `spring-boot-starter-webmvc-test` and friends | 04 |
| `com.fasterxml.jackson` | `tools.jackson` (Jackson 3) | 04 |
| `@MockBean` | `@MockitoBean` | 04 |
| `@JsonComponent` | `@JacksonComponent` | 11 |
| `flyway-core` alone | `spring-boot-starter-flyway` | 10 |
| `spring-boot-starter-oauth2-resource-server` | `spring-boot-starter-security-oauth2-resource-server` | 29 |

:::docs https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide
"Serveral starter POMs have been renamed to provide better alignment with their corresponding module. The older starters remain, but should be considered deprecated and will be removed in a future release." (sic)
:::

## Your task

:::recipe
Work in `apps/ledger-api`. `ledger-app/src/test/java/dev/ledger/LedgerApplicationTests.java` arrived with this lesson; do not edit it.

1. In `ledger-app/pom.xml`, after `<description>`, add the `<dependencies>` block from *One dependency brings the server* and the `<build>` block from *Goals arrive by packaging, by inheritance, or by declaration*.
2. In `pom.xml`, after `</modules>`, add the enforcer `<build>` block. Keep the execution id `enforce-java`; the check looks for it.
3. Create `ledger-app/src/main/java/dev/ledger/LedgerApplication.java` and `ledger-app/src/main/resources/application.yaml` as listed. The package must be `dev.ledger`.
4. `./mvnw validate` prints `enforce (enforce-java)` twice, `@ ledger-api` and `@ ledger-app`.
5. `./mvnw -pl ledger-app -am test -Dgroups=lesson-02` reports `Tests run: 2, Failures: 0`. JDK warnings about Mockito self-attaching are harmless.
6. `./mvnw -pl ledger-app spring-boot:run`, wait for `Started LedgerApplication`, and in a second terminal `curl -i http://localhost:8080/`: a JSON 404. Stop with Ctrl+C.
7. `./mvnw -DskipTests package`, then `ls -l ledger-app/target/*.jar*` and `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`.
8. Press **Check my work**, or run `npm run check -- 02 --repo practice`.
:::

Checked: `./mvnw -pl ledger-app spring-boot:run` → `Tomcat started on port 8080 (http) with context path '/'`, `Started LedgerApplication in 0.63 seconds (process running for 0.81)`.
Checked: `curl -i http://localhost:8080/` → `404` with `{"timestamp":"…","status":404,"error":"Not Found","path":"/"}`.

:::answers
1. The classpath. The webmvc starter put `DispatcherServlet` and Tomcat's classes there, and auto-configuration's conditions found them, so Boot created a servlet, a JSON mapper and an embedded Tomcat. With plain `spring-boot-starter` those classes are absent, every web condition is false, no server starts, and `main` returns.
2. `spring-boot:repackage`, bound to `package` by the plugin you declared in `ledger-app`. It replaced the thin jar from `jar:jar` (kept as `.original`) with one holding Ledger's classes, all 34 dependency jars in `BOOT-INF/lib`, and Boot's launcher, named as `Main-Class` with Ledger's class as `Start-Class`.
3. The enforcer sits in the parent's `<build><plugins>`, which every child inherits, so it runs in `ledger-api` and again in `ledger-app`. The starter parent configures `spring-boot-maven-plugin` only in `<pluginManagement>`, a recipe that runs nothing until a module declares the plugin.

*Boot decides by looking at what is there, and so does Maven: the classpath for one, the bindings in the effective POM for the other.*
:::

## Takeaways

1. A starter is a POM that brings a tested set of jars; auto-configuration creates objects from whatever classes it finds and steps back where you define your own.
2. Maven phases run in a fixed order and do nothing themselves; plugin goals bound to them do the work, arriving from packaging defaults, inherited `<build><plugins>`, or a module's declaration of a managed plugin.
3. `spring-boot:repackage` turns the thin jar into an executable one: nested dependency jars plus a launcher named in the manifest.

## Suggested reading

- [Spring Boot — Build systems and starters](https://docs.spring.io/spring-boot/reference/using/build-systems.html): the starter table, including the `-webmvc` row and the deprecated `-web`.
- [Using @SpringBootApplication](https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html): the three annotations it combines.
- [Spring Boot — Auto-configuration](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html): "gradually replacing" auto-configuration and the `--debug` report.
- [Maven — Introduction to the build lifecycle](https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html): all phases and the default bindings for `jar` packaging.
- [Maven Enforcer Plugin — Usage](https://maven.apache.org/enforcer/maven-enforcer-plugin/usage.html): executions and rules.
- [Spring Boot Maven Plugin — Packaging](https://docs.spring.io/spring-boot/maven-plugin/packaging.html) and [Running](https://docs.spring.io/spring-boot/maven-plugin/run.html): `repackage`, the `.original` file, and `spring-boot:run`.
- [Spring Boot 4.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide): the renamed starters and the other changes in the table above.
