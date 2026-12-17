---
id: "41"
slug: "41-profiles-filtering-spa-jar"
title: "Profiles and resource filtering: one jar that serves the SPA"
phase: 8
minutes: 110
concepts:
  - { name: "Maven — Introduction to build profiles", url: "https://maven.apache.org/guides/introduction/introduction-to-profiles.html" }
  - { name: "Maven — Building for different environments", url: "https://maven.apache.org/guides/mini/guide-building-for-different-environments.html" }
  - { name: "Maven Resources Plugin — Filtering", url: "https://maven.apache.org/plugins/maven-resources-plugin/examples/filter.html" }
  - { name: "Maven Resources Plugin — Copy resources", url: "https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html" }
  - { name: "Spring Boot — Properties and configuration (how-to)", url: "https://docs.spring.io/spring-boot/how-to/properties-and-configuration.html" }
  - { name: "Spring Boot Maven Plugin — Using the plugin (starter parent)", url: "https://docs.spring.io/spring-boot/maven-plugin/using.html" }
  - { name: "Spring Boot — Externalized configuration", url: "https://docs.spring.io/spring-boot/reference/features/external-config.html" }
  - { name: "Spring Boot — Servlet web applications: static content", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Spring Framework — View resolution: forward:", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/viewresolver.html" }
  - { name: "Nx — Project configuration: dependsOn", url: "https://nx.dev/docs/reference/project-configuration" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/resources/application-prod.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/SpaForwardController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java"
  - "apps/ledger-api/project.json"
prereqs: ["40", "39", "34", "28", "27", "08", "05", "01"]
figures: 8
---

:::questions
1. **One file, three values.** `src/main/resources/application.yaml` contains `default: '@activated.profile@'`. After `./mvnw process-resources` the copy in `target/classes` reads `default: 'default'`; after `./mvnw -Pprod package` it reads `default: 'prod'`. Who rewrote it, and why does `${ledger.data-dir:./data}` next door come through untouched?
2. **A page that is not a file.** The jar contains no file called `accounts`, yet `GET /accounts/1` answers `200 text/html`, while `GET /nope` answers `401`. Where does the HTML for `/accounts/1` come from, and why does `/nope` not get Angular's Not found page?
3. **The secret that was not there.** Started without `LEDGER_SECURITY_JWT_SECRET`, the prod jar creates `data/ledger.mv.db`, applies all 7 migrations, then dies with `ledger.security.jwt-secret must be at least 32 bytes (256 bits) for HS256`. Why does it complain about length instead of saying the variable is missing?

*Write a guess down. The answers: a parent that changed Maven's syntax, a forward inside the server, and a placeholder nobody resolved.*
:::

After lesson 40, Ledger works only on a developer's machine: `ng serve` with lesson 17's proxy, `spring-boot:run` in the `dev` profile on an in-memory database, and Express. Stop Spring and Alice's deposit is gone; tokens are signed with a secret committed to git. After this lesson, `npx nx run ledger-api:package-prod` produces one jar that serves the Angular app, the API and the notifications panel from one origin, keeps its data in a file, and refuses to start without a secret from the environment.

## Two things are called "profile", and this lesson needs both

Lesson 05 met the **Spring profile**: a name such as `dev` that, when active at run time, adds `application-dev.yaml` on top of `application.yaml`. A **Maven profile** is a named block inside a POM that joins the build only when activated, usually with `-P`. The Maven guide: profiles "modify the POM at build time, and are meant to be used in complementary sets to give equivalent-but-different parameters for a set of target environments".

`ledger-app/pom.xml` will contain the word in both senses. Lesson 05's `<profiles><profile>dev</profile></profiles>` sits *inside* the Boot plugin's `<configuration>`: a list of Spring profiles for `spring-boot:run`. The new `<profiles>` sits directly under `<project>`: Maven profiles. Same element name, different parent, different machine.

```diagram
{
  "figure": "41.1",
  "type": "timeline",
  "width": 520,
  "caption": "The Maven profile acts while the jar is being built and is gone when the build ends; the Spring profile acts when the jar starts, and the only thing that travels between them is one word written into a file.",
  "look": "Look at the marker between the rows: the jar on disk is the only link. Nothing in the Spring row knows that Maven had a profile.",
  "legend": [
    { "role": "build", "label": "build time (Maven)" },
    { "role": "backend", "label": "run time (Spring)" }
  ],
  "rows": [
    { "label": "Maven -Pprod", "segments": [
      { "from": 0, "to": 3, "label": "filter yaml", "role": "build" },
      { "from": 3, "to": 5, "label": "copy SPA", "role": "build" }
    ] },
    { "label": "Spring prod", "segments": [
      { "from": 5, "to": 7, "label": "pick profile", "role": "backend" },
      { "from": 7, "to": 9, "label": "load prod yaml", "role": "backend" }
    ] }
  ],
  "ticks": [ { "t": 0, "label": "mvnw" }, { "t": 5, "label": "jar" }, { "t": 9, "label": "ready" } ],
  "markers": [ { "t": 5, "label": "one word: prod", "accent": true } ]
}
```

:::keyidea A Maven profile edits the build; a Spring profile edits the configuration
A Maven profile is a patch applied to the POM before the build is planned, chosen with `-P` and forgotten when the build ends. A Spring profile is chosen when the application starts and decides which `application-<name>.yaml` files join the `Environment`. One filtered property connects them.
:::

:::trap A Maven profile is not a Spring profile
`./mvnw -Pprod spring-boot:run` still starts Spring in `dev`: the plugin passes `--spring.profiles.active=dev`, which beats the file. And `java -jar … --spring.profiles.active=prod` cannot add what the build left out: a jar built without `-Pprod` has no Angular app inside.
:::

## A Maven profile is a patch the POM applies to itself

Here is the profile, at the bottom of `ledger-app/pom.xml`, with the default value of its property declared near the top:

```xml
<properties>
  <activated.profile>default</activated.profile>          <!-- the value every build gets -->
</properties>

<profiles>
  <profile>
    <id>prod</id>                                           <!-- chosen with -Pprod -->
    <properties>
      <activated.profile>prod</activated.profile>         <!-- overrides the value above -->
    </properties>
    <build>
      <plugins>
        <plugin>
          <groupId>org.apache.maven.plugins</groupId>
          <artifactId>maven-resources-plugin</artifactId>
          <executions>
            <execution>
              <id>copy-spa</id>
              <phase>prepare-package</phase>
              <goals>
                <goal>copy-resources</goal>
              </goals>
              <configuration>
                <outputDirectory>${project.build.outputDirectory}/static</outputDirectory>
                <resources>
                  <resource>
                    <directory>${project.basedir}/../../../dist/apps/ledger-web/browser</directory>
                  </resource>
                </resources>
              </configuration>
            </execution>
          </executions>
        </plugin>
      </plugins>
    </build>
  </profile>
</profiles>
```

(Excerpt, comments replaced.) A profile may change only some elements (`<properties>`, `<dependencies>`, `<modules>`, `<build><plugins>` and a few more); touching other `<build>` elements "will fail the build with a 'malformed POM' error". Lesson 01's key idea still holds: Maven builds the **effective POM**, and a profile is one more input to that merge. `-P` decides whether it takes part. The alternative, `<activeByDefault>true</activeByDefault>`, switches a profile on whenever no other profile of that POM is activated; Ledger avoids it, so a plain build never becomes a production build by accident:

```text
$ ./mvnw -B -Pprod -pl ledger-app help:active-profiles
Active Profiles for Project 'dev.ledger:ledger-app:jar:0.1.0-SNAPSHOT':
The following profiles are active:
 - prod (source: dev.ledger:ledger-app:0.1.0-SNAPSHOT)
```

Without `-Pprod` the list under "The following profiles are active:" is empty.

```diagram
{
  "figure": "41.2",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same ledger-app/pom.xml gives two different effective POMs: -Pprod changes one property value and adds one plugin execution, and nothing else.",
  "look": "Look at what does not change between (a) and (b): the contract copy and the repackage step are identical. The profile only adds; it never removes lesson 27's execution.",
  "legend": [
    { "role": "build", "label": "effective POM entry" },
    { "role": "neutral", "label": "property" }
  ],
  "panels": [
    { "title": "(a) ./mvnw package", "spec": { "type": "boxes",
      "nodes": [
        { "id": "prop", "label": "activated.profile", "sub": "default", "role": "neutral", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "oapi", "label": "copy-openapi-contract", "sub": "generate-resources", "role": "build", "mono": true, "x": 180, "y": 0, "w": 180, "h": 44 },
        { "id": "rep", "label": "repackage", "sub": "package", "role": "build", "mono": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ]
    } },
    { "title": "(b) ./mvnw -Pprod package", "spec": { "type": "boxes",
      "nodes": [
        { "id": "prop", "label": "activated.profile", "sub": "prod", "role": "neutral", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "oapi", "label": "copy-openapi-contract", "sub": "generate-resources", "role": "build", "mono": true, "x": 180, "y": 0, "w": 180, "h": 44 },
        { "id": "rep", "label": "repackage", "sub": "package", "role": "build", "mono": true, "x": 390, "y": 0, "w": 130, "h": 44 },
        { "id": "spa", "label": "copy-spa", "sub": "prepare-package", "role": "build", "mono": true, "accent": true, "x": 180, "y": 70, "w": 180, "h": 44 }
      ]
    } }
  ]
}
```

:::yourturn A typo in -P
You type `./mvnw -B -Pprd -DskipTests package` (missing the `o`). (a) Does the build fail? (b) What does `target/classes/application.yaml` say afterwards? (c) Which profile would the resulting jar start in, and with which database?

---

(a) No. Maven prints `[WARNING] The requested profile "prd" could not be activated because it does not exist.` and ends with `BUILD SUCCESS` (checked). An unknown profile id is a warning, not an error. (b) `default: 'default'`: no profile was active, so the property kept its top-level value. (c) Spring's profile named `default`: no `application-prod.yaml`, so the in-memory database and the committed dev secret. The jar also contains no Angular app, because `copy-spa` never ran. This is why the check runs `help:active-profiles` and why the Nx target in the last section types `-Pprod` for you.
:::

## Filtering carries one word from the build into the jar

The property must reach a file the application reads, `application.yaml`:

```yaml
spring:
  application:
    name: ledger
  profiles:
    # Filled in by MAVEN, not by Spring: resource filtering replaces @activated.profile@ while copying this file
    # into target/classes. A normal build writes "default"; `./mvnw -Pprod package` writes "prod" — so the jar
    # built for production starts in the prod profile without any command-line flag.
    default: '@activated.profile@'
```

(Excerpt.) Lesson 02 showed `resources:resources` running on the way to `compile`; bound to `process-resources`, it copies `src/main/resources` into `target/classes`. **Resource filtering** turns that copy into a search-and-replace that "replaces variables in your resource files with values known at build time", taken from project properties, system properties or `-D`. Ledger never switched it on; `spring-boot-starter-parent`, our parent's parent since lesson 01, did:

```xml
<resources>
  <resource>
    <filtering>true</filtering>
    <directory>…/ledger-app/src/main/resources</directory>
    <includes>
      <include>**/application*.yml</include>
      <include>**/application*.yaml</include>
      <include>**/application*.properties</include>
    </includes>
  </resource>
  <resource>
    <directory>…/ledger-app/src/main/resources</directory>
    <excludes> <!-- the same three patterns: everything else is copied unfiltered --> </excludes>
  </resource>
</resources>
…
<delimiters>
  <delimiter>@</delimiter>
</delimiters>
<useDefaultDelimiters>false</useDefaultDelimiters>
```

(Excerpt of `./mvnw -pl ledger-app help:effective-pom`.) The two resource sets explain the log pair `Copying 3 resources from src/main/resources` (the three filtered `application*.yaml`) and `Copying 0 resource` (nothing else lives there). The delimiters answer the second half of question 1: Spring files are full of `${…}` placeholders meant for run time, so the parent restricts Maven to `@…@`. The Boot plugin docs: "Since the `application.properties` and `application.yml` files accept Spring style placeholders (`${…}`), the Maven filtering is changed to use `@..@` placeholders."

:::keyidea Two placeholder languages, two moments
`@name@` is Maven's: replaced once, while the file is copied into `target/classes`, from POM properties. `${name}` is Spring's: left alone by the build and resolved every time the application starts, from the `Environment`. The same file can hold both because the parent gave each tool its own delimiter.
:::

```diagram
{
  "figure": "41.3",
  "type": "stack",
  "width": 520,
  "caption": "One Maven property becomes one word in a copied file, and that word decides which Spring profile file joins the Environment when the jar starts.",
  "look": "Look at the third layer: it is the only artefact both halves touch. Change it by hand in target/classes and the next build quietly writes it again.",
  "legend": [
    { "role": "build", "label": "Maven, build time" },
    { "role": "infra", "label": "file" },
    { "role": "backend", "label": "Spring, run time" }
  ],
  "layers": [
    { "id": "pom", "label": "ledger-app/pom.xml", "sub": "-Pprod: activated.profile = prod", "role": "build", "mono": true },
    { "id": "res", "label": "resources:resources", "sub": "process-resources, replaces @…@ only", "role": "build", "mono": true },
    { "id": "out", "label": "target/classes/application.yaml", "sub": "default: 'prod'", "role": "infra", "mono": true, "accent": true },
    { "id": "env", "label": "Environment at startup", "sub": "spring.profiles.default = prod", "role": "backend" },
    { "id": "prod", "label": "application-prod.yaml", "sub": "loaded on top of application.yaml", "role": "infra", "mono": true }
  ],
  "arrows": [
    { "from": "pom", "to": "res", "label": "property value", "step": 1 },
    { "from": "res", "to": "out", "label": "filtered copy", "step": 2 },
    { "from": "out", "to": "env", "label": "inside the jar", "step": 3 },
    { "from": "env", "to": "prod", "label": "profile prod", "step": 4 }
  ]
}
```

Why `spring.profiles.default` rather than `active`? "The default profile is a profile that is enabled if no profile is active" (Spring how-to). It is a fallback, so `spring-boot:run`'s `dev`, a test's `@ActiveProfiles` and an operator's `SPRING_PROFILES_ACTIVE` all still win. The `-Pprod` jar started without flags has nothing stronger, so it falls back to `prod`.

:::worked Three builds, one line
Run `help:evaluate -Dexpression=activated.profile` and then a build three ways. What does Maven think the property is, what does the copied file say, and what would the application log at startup?

**Solution.** Maven resolves the property, filtering writes the file, Spring logs the result.

| Command | `help:evaluate` | `target/classes/application.yaml` | Startup log |
|---|---|---|---|
| `./mvnw -pl ledger-app process-resources` | `default` | `default: 'default'` | `… falling back to 1 default profile: "default"` |
| `… process-resources -Dactivated.profile=staging` | `staging` | `default: 'staging'` | (not started) |
| `./mvnw -Pprod -DskipTests package` | `prod` | `default: 'prod'` | `No active profile set, falling back to 1 default profile: "prod"` |

Row two: "A value given on the command line with `-D` replaces the project's value" (plugin docs). Row three's log line is what the jar printed when we started it.
:::

:::yourturn Why the quotes
The source file says `default: '@activated.profile@'`, in quotes. After filtering, `default: prod` without quotes would be fine YAML. (a) Why must the source file still be quoted? (b) Name one situation in which Spring would read the unfiltered source file. (c) The check also rejects `activeByDefault` on the profile. What would that break?

---

(a) `@` is a reserved indicator in YAML and cannot start a plain scalar, so `default: @activated.profile@` is not valid YAML (checked: SnakeYAML 2.6, the parser Spring Boot uses, stops "while scanning for the next token" at column 10). The file in `src/main/resources` must be valid for every tool that reads it before Maven does: the IDE's YAML support and its Spring configuration assistance, for a start. (b) Spring's how-to warns that with the Boot plugin's `addResources` flag, "the `spring-boot:run` goal can add `src/main/resources` directly to the classpath … Doing so circumvents the resource filtering". Then Spring would read the profile name `@activated.profile@` literally; quoted, the file at least parses. (c) Every plain `./mvnw package` and every test run would get `activated.profile = prod` and the SPA copy, so tests would boot in the prod profile with a file database and no secret. We tried it: `BeanWiringTest` logged `falling back to 1 default profile: "prod"` and failed on the 32-byte check. Explicit `-Pprod` keeps production a deliberate choice.
:::

## The prod profile moves the data into a file and the secret out of git

`application-prod.yaml` is new and short:

```yaml
# Loaded ON TOP of application.yaml when the "prod" profile is active (a jar built with -Pprod makes it the default).
spring:
  datasource:
    # A FILE database: the data survives a restart. ${ledger.data-dir:./data} = "use ledger.data-dir, or ./data".
    # Same PostgreSQL-mode flags as the in-memory URL, so the same Flyway migrations run unchanged.
    url: jdbc:h2:file:${ledger.data-dir:./data}/ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000

ledger:
  security:
    # No default on purpose: without the environment variable the application refuses to start,
    # instead of quietly signing tokens with the secret that is committed for development.
    jwt-secret: ${LEDGER_SECURITY_JWT_SECRET}

logging:
  level:
    dev.ledger: INFO
```

Lesson 05's overlay rule applies: profile-specific files are loaded "always overriding the non-specific ones", so only three keys differ. `jdbc:h2:file:` keeps the database in `ledger.mv.db`; `${ledger.data-dir:./data}` is a Spring placeholder with a default after the colon, relative to the directory the jar is started from. Flyway (lesson 10) applies all seven migrations to the empty file on the first start and logs `No migration necessary` on the next.

```diagram
{
  "figure": "41.4",
  "type": "compare",
  "width": 520,
  "caption": "The same jar answers the same API in both profiles; the prod profile changes where the rows live and where the signing secret comes from.",
  "look": "Look at the database box on the right: it is the only one that outlives the process. The left one disappears at exit, which is why lesson 40's e2e runs always start from Alice's 100.00.",
  "legend": [
    { "role": "backend", "label": "Spring" },
    { "role": "infra", "label": "storage or secret" }
  ],
  "left": { "title": "(a) profile default or dev", "spec": { "type": "boxes",
    "nodes": [
      { "id": "sec", "label": "application.yaml", "sub": "dev-only secret in git", "role": "infra", "mono": true, "x": 20, "y": 0, "w": 200, "h": 44 },
      { "id": "app", "label": "LedgerApplication", "role": "backend", "mono": true, "x": 20, "y": 100, "w": 200, "h": 44 },
      { "id": "db", "label": "jdbc:h2:mem:ledger", "sub": "gone at exit", "role": "infra", "mono": true, "x": 20, "y": 200, "w": 200, "h": 44 }
    ],
    "edges": [ { "from": "sec", "to": "app", "label": "jwt-secret" }, { "from": "app", "to": "db", "label": "JDBC" } ]
  } },
  "right": { "title": "(b) profile prod", "spec": { "type": "boxes",
    "nodes": [
      { "id": "sec", "label": "LEDGER_SECURITY_JWT_SECRET", "sub": "environment", "role": "infra", "mono": true, "x": 20, "y": 0, "w": 200, "h": 44 },
      { "id": "app", "label": "LedgerApplication", "role": "backend", "mono": true, "x": 20, "y": 100, "w": 200, "h": 44 },
      { "id": "db", "label": "data/ledger.mv.db", "sub": "survives a restart", "role": "infra", "mono": true, "accent": true, "x": 20, "y": 200, "w": 200, "h": 44 }
    ],
    "edges": [ { "from": "sec", "to": "app", "label": "jwt-secret" }, { "from": "app", "to": "db", "label": "JDBC" } ]
  } }
}
```

:::tryit Alice's deposit survives a restart
Build with `npx nx run ledger-api:package-prod`. In an empty scratch folder, `export LEDGER_SECURITY_JWT_SECRET=$(openssl rand -base64 48)` and run `java -jar "<repo>/apps/ledger-api/ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar" --server.port=8141` (quoted: the course folder's path contains a space). Log in as `alice` at `http://localhost:8141/` and deposit 25.00 into account 1. Stop the jar and start it again in the same shell.

**Predict first.** Alice's balance after the restart, whether the old token still works, and how many `Migrating schema` lines the second start prints.

**Where to look.** `GET /api/accounts/1` with the old token: on our run, `"balance":"125.00"` (same secret, so the signature still verifies). The second log has no `Migrating schema` line. Delete `data/` to begin again.
:::

The secret line is subtler than it looks. Relaxed binding already maps an environment variable `LEDGER_SECURITY_JWT_SECRET` to `ledger.security.jwt-secret`, above any file (lesson 05). So the line does not enable the variable; it **removes the dev secret** inherited from `application.yaml`. Without it, a prod jar started without the variable would sign tokens with `ledger-dev-only-secret-…` from git.

With the line and no variable, Spring cannot resolve `${LEDGER_SECURITY_JWT_SECRET}` and keeps the text as written. We checked on an unrelated key: started with `--ledger.currency='${NOPE_NOT_SET}'`, the jar answered `"currency":"${NOPE_NOT_SET}"`. The literal secret placeholder is 29 characters, and lesson 29's guard in `JwtConfig` rejects anything under 32 bytes. The jar refuses to start by luck of length, after creating and migrating the database file.

:::trap An unresolved placeholder is not an error
`${NAME}` with no value and no default stays as literal text, and the application starts with it. Ledger fails safely only because 29 characters are too short for an HS256 key; an unguarded key such as a URL would fail later, on first use.
:::

:::yourturn Three ways to get the secret wrong
(a) Start the prod jar with `LEDGER_SECURITY_JWT_SECRET=short`. What happens? (b) Delete the `jwt-secret` line from `application-prod.yaml` and run lesson 41's `ProdProfileTest`. Does `theDevSecretIsNotUsedInProd` catch it? (c) Restore the line and start the jar without the variable but with `--ledger.security.jwt-secret=$(openssl rand -base64 48)`. Does it start, and is that a good idea? Revert with `git checkout -- apps/ledger-api/ledger-app/src/main/resources/application-prod.yaml`.

---

(a) The same failure as question 3: `short` is 5 bytes, under the 32-byte minimum, so `jwtSecretKey` throws and the context does not start. (b) No. The test's `@DynamicPropertySource` supplies `ledger.security.jwt-secret` itself, as an operator would, so the property has a non-dev value whether the line exists or not. The test proves the prod profile *can* run with an operator's secret; the jar smoke check and the line itself are what keep the dev secret out. A test that sets what it asserts proves little about that value. (c) It starts: a command-line argument outranks every file. It works, but the secret is now visible in `ps` output and shell history to anyone on the machine; an environment variable (or a secrets manager feeding one) is the usual place.
:::

## The jar must carry the browser app, so Maven copies it in before packaging

"By default, Spring Boot serves static content from a directory called `/static` (or `/public` or `/resources` or `/META-INF/resources`) in the classpath or from the root of the `ServletContext`." Lesson 27 published the contract that way. The Angular build writes to `dist/apps/ledger-web/browser`, outside the Maven module, so `copy-spa` copies it into `target/classes/static` with lesson 27's goal, `copy-resources`, made to "copy resources which are not in the default maven layout … and attach it to a phase". For `/`, Boot "first looks for an `index.html` file in the configured static content locations" and serves it as the welcome page.

```text
$ ./mvnw -B -Pprod -DskipTests package          # in apps/ledger-api, after ledger-web was built
[INFO] --- resources:3.5.0:copy-resources (copy-openapi-contract) @ ledger-app ---
[INFO] --- resources:3.5.0:resources (default-resources) @ ledger-app ---
[INFO] Copying 3 resources from src/main/resources to target/classes
[INFO] --- resources:3.5.0:copy-resources (copy-spa) @ ledger-app ---
[INFO] Copying 7 resources from ../../../dist/apps/ledger-web/browser to target/classes/static
[INFO] Building jar: …/ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
[INFO] --- spring-boot:4.1.2:repackage (repackage) @ ledger-app ---
$ unzip -l ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar | grep static/
  BOOT-INF/classes/static/index.html             BOOT-INF/classes/static/main-ZZIYLDGS.js
  BOOT-INF/classes/static/chunk-DNFTvfly.js      BOOT-INF/classes/static/styles-OKSQ5VK5.css   …
```

(Trimmed; listing in two columns.) Three of the seven are lesson 34's lazy chunks.

```diagram
{
  "figure": "41.5",
  "type": "stack",
  "width": 520,
  "caption": "Five of the phases the -Pprod build runs in ledger-app (the test phases are left out): copy-spa is booked into prepare-package, the last phase before the jar is zipped.",
  "look": "Look at the order of the last two layers: the copy must finish before jar:jar reads target/classes. One phase later and the jar is built without the app.",
  "legend": [
    { "role": "build", "label": "lifecycle phase and its executions" }
  ],
  "layers": [
    { "label": "generate-resources", "sub": "copy-openapi-contract (lesson 27)", "role": "build", "mono": true },
    { "label": "process-resources", "sub": "default-resources: filter application*.yaml", "role": "build", "mono": true },
    { "label": "compile", "sub": "default-compile", "role": "build", "mono": true },
    { "label": "prepare-package", "sub": "copy-spa: dist/…/browser → static/", "role": "build", "mono": true, "accent": true },
    { "label": "package", "sub": "jar:jar, then repackage", "role": "build", "mono": true }
  ]
}
```

:::keyidea A plugin execution is booked into a phase, and the phase decides what the jar sees
Lesson 24 called an execution a booking on the build's calendar. `jar:jar` zips whatever `target/classes` holds when it runs, so anything the jar needs must be booked into an earlier phase; `prepare-package` exists for that.
:::

:::yourturn One phase too late, and no app at all
Commit first. (a) Change `copy-spa`'s phase from `prepare-package` to `package` and run `./mvnw -B clean -Pprod -DskipTests package`. Is `static/index.html` in the jar? Is it in `target/classes/static`? What happens on a second build without `clean`? (b) Restore the phase, delete `dist/` and run the same command. Does the build fail? Restore with `git checkout -- apps/ledger-api/ledger-app/pom.xml`.

---

(a) The log shows `Building jar` *before* `copy-resources (copy-spa)`: within one phase, the executions that come from the packaging's default bindings (`jar:jar`) run before the ones the POM adds. `unzip -l … | grep -c static/index.html` printed `0`, while `target/classes/static` did contain the seven files. A second build without `clean` zips those leftovers (checked: the count became `1`), so the jar looks right and contains the *previous* build's app: the worst kind of bug, one that depends on what was on disk. (b) It succeeds. The plugin logs `skip non existing resourceDirectory …/dist/apps/ledger-web/browser`, prints `BUILD SUCCESS`, and the jar has no `index.html` (checked: `0`). Maven cannot know that `dist/` should exist; making sure it does is the next section's job.
:::

## A deep link is a route, not a file

A bookmark of `/accounts/1` is a route that Angular's router invents in the browser (lesson 18); no file in the jar has that name. The dev server hid this by answering unknown paths with `index.html` (lesson 39's worked example). The jar needs its own rule:

```java
@Controller
public class SpaForwardController {

  /** The Angular route prefixes. SecurityConfig permits exactly these (the page is public; the data behind /api is not). */
  public static final String[] ROUTES = {"/login", "/accounts", "/accounts/**", "/transfer"};

  @GetMapping({"/login", "/accounts", "/accounts/**", "/transfer"})
  public String forwardToIndex() {
    return "forward:/index.html";
  }
}
```

(Excerpt, class comment left out.) A plain **`@Controller`**, unlike lesson 04's `@RestController`, returns a **view name**, not a body. The `forward:` prefix "creates an `InternalResourceView`, which does a `RequestDispatcher.forward()`" (Spring Framework docs): the server re-dispatches the request internally as `GET /index.html`. The address bar keeps `/accounts/1`, and Angular renders the account page. A `@RestController` would send the 19 characters `forward:/index.html` as the body; with that one annotation swapped, `SpaForwardTest` failed and printed `Body = forward:/index.html`.

Lesson 28's rules end with `anyRequest().authenticated()`, so the app needs permits before that line:

```java
.requestMatchers(HttpMethod.GET, "/", "/index.html", "/favicon.ico", "/*.js", "/*.css", "/media/**").permitAll()
.requestMatchers(HttpMethod.GET, SpaForwardController.ROUTES).permitAll()
.requestMatchers(HttpMethod.GET, "/notify/**").permitAll()
.anyRequest().authenticated())
```

(Excerpt of `SecurityConfig`.) The page is public; its data still needs the token.

```diagram
{
  "figure": "41.6",
  "type": "sequence",
  "width": 520,
  "caption": "A reload of /accounts/1 passes the security filters, reaches SpaForwardController, and is forwarded inside the server to index.html; the browser never sees a second URL.",
  "look": "Look at message 3: it travels between two parts of the same server and never reaches the network, which is why the address bar keeps /accounts/1.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "Spring" },
    { "role": "infra", "label": "static file" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "br", "label": "Browser", "role": "frontend" },
    { "id": "sec", "label": "Security", "sub": "filter chain", "role": "backend" },
    { "id": "ctl", "label": "SpaForward", "sub": "@Controller", "role": "backend" },
    { "id": "st", "label": "static/", "sub": "index.html", "role": "infra", "mono": true }
  ],
  "messages": [
    { "from": "br", "to": "sec", "label": "GET /accounts/1", "mono": true, "step": 1 },
    { "from": "sec", "to": "ctl", "label": "permitAll", "mono": true, "step": 2 },
    { "from": "ctl", "to": "st", "label": "forward", "style": "accent", "step": 3 },
    { "from": "st", "to": "br", "label": "200 text/html", "style": "dashed", "step": 4 },
    { "from": "br", "to": "br", "label": "router renders", "step": 5 }
  ]
}
```

:::worked Ten URLs against the packaged jar
The prod jar runs on port 8141 with no notifications service behind it. Predict status and content type for each request made without a token.

**Solution.** First matching security rule, then the handler.

| Request | Rule that matches | Handler | Answer |
|---|---|---|---|
| `GET /` | static permit | welcome page | `200 text/html` |
| `GET /login`, `/accounts/1`, `/transfer` | `ROUTES` permit | `SpaForwardController` → `index.html` | `200 text/html` |
| `GET /main-ZZIYLDGS.js` | `/*.js` permit | static | `200 text/javascript` |
| `GET /favicon.ico` | static permit | static | `200 image/x-icon` |
| `GET /api/bank` | `/api/bank` permit (lesson 28) | `BankController` | `200`, `"bankName":"Ledger Bank"` |
| `GET /api/accounts` | `anyRequest().authenticated()` | none: the entry point | `401` |
| `GET /nope` | `anyRequest().authenticated()` | none | `401` |
| `GET /notify/health` | `/notify/**` permit | gateway, nothing on the other side | `502 application/problem+json` |

Every row is what the jar answered when we ran it; `"Ledger Bank"` without "(dev)" confirms the prod profile. `/nope` is the price of an explicit route list.
:::

:::yourturn A new page in two places
Suppose a later version adds an Angular route `settings` to `app.routes.ts`. (a) In `ng serve`, does a reload of `/settings` work? (b) In the jar, unchanged otherwise? (c) Which two lines must change on the server, and why not replace the list with `@GetMapping("/**")`?

---

(a) Yes: the dev server falls back to `index.html` for any unknown path. (b) No: `/settings` matches no permit, so the anonymous reload gets `401` with an empty body before any controller runs. Clicking a link *inside* the running app still works, because the router changes the URL without asking the server. That difference is why the bug survives testing that never reloads. (c) `"/settings"` in `ROUTES` and in the `@GetMapping` list (they are written twice because an annotation value must be a constant expression, and an array field is not one). `/**` would also match `/api/**` paths that have no controller and `/nope`, and permitting it would dismantle lesson 28's deny-by-default. The duplication is a deliberate trade: one more line per new route in exchange for keeping every unknown path closed.
:::

## One origin means the jar answers /notify as well

Lesson 39's panel calls `/notify/notifications?accountId=1`, which only the dev proxy knew how to route. `NotifyGatewayController` does the same rewrite in Java: `@GetMapping("/notify/**")`, strip `/notify`, keep the query string, call `ledger.notifications.base-url`, copy back status, `Content-Type`, `Content-Disposition` and body. `NotificationsClientConfig` now exposes its `RestClient` (with lesson 44's interceptor) as a bean the gateway shares. When nothing answers, the gateway returns `502`, the panel's error state.

## Nx builds the app first, because Maven cannot know it should

Maven does not know that `dist/apps/ledger-web/browser` comes from `nx build ledger-web`, and packages happily without it. Nx can express the order, in `apps/ledger-api/project.json`:

```json
"package-prod": {
  "executor": "nx:run-commands",
  "dependsOn": [
    {
      "projects": [
        "ledger-web"
      ],
      "target": "build"
    }
  ],
  "outputs": [
    "{projectRoot}/ledger-app/target/*.jar"
  ],
  "options": {
    "cwd": "apps/ledger-api",
    "command": "./mvnw -B -ntp -Pprod -DskipTests package"
  }
}
```

Lesson 32's `^build` means "my dependencies' build", and `ledger-api` does not depend on `ledger-web`, so there is no graph edge for `^` to follow. The object form names the project instead: "when using the expanded object syntax, you can specify individual projects" (Nx docs). `ledger-web:build` brings its own `dependsOn` from lessons 26 and 39, so one command runs four tasks:

```text
$ npx nx run ledger-api:package-prod --output-style=static
 NX   Successfully ran target package-prod for project ledger-api and 3 tasks it depends on
```

```diagram
{
  "figure": "41.7",
  "type": "boxes",
  "width": 520,
  "caption": "package-prod depends on another project's build target by name, and that build pulls in both client generators, so one command runs four tasks in the right order.",
  "look": "Look at the crimson arrow: it is the only dependency here that the project graph does not contain. It exists because project.json says so, not because ledger-api imports ledger-web.",
  "legend": [
    { "role": "build", "label": "generator task" },
    { "role": "frontend", "label": "Angular build" },
    { "role": "backend", "label": "Maven package" }
  ],
  "nodes": [
    { "id": "g1", "label": "api-client", "sub": "generate", "role": "build", "mono": true, "x": 0, "y": 0, "w": 160, "h": 44 },
    { "id": "g2", "label": "notifications-client", "sub": "generate", "role": "build", "mono": true, "x": 0, "y": 100, "w": 160, "h": 44 },
    { "id": "web", "label": "ledger-web", "sub": "build", "role": "frontend", "mono": true, "x": 210, "y": 50, "w": 110, "h": 44 },
    { "id": "api", "label": "ledger-api", "sub": "package-prod", "role": "backend", "mono": true, "x": 400, "y": 50, "w": 120, "h": 44 }
  ],
  "edges": [
    { "from": "g1", "to": "web", "style": "muted" },
    { "from": "g2", "to": "web", "style": "muted" },
    { "from": "web", "to": "api", "label": "dist/", "mono": true, "style": "accent" }
  ]
}
```

The target has no `"cache": true`, on purpose: a cache hit is correct only when the inputs describe everything that changes the output (lesson 32), and this command's real input is another task's output in a git-ignored folder. A wrongly cached jar would carry an old app.

```diagram
{
  "figure": "41.8",
  "type": "boxes",
  "width": 520,
  "caption": "The packaged jar is one origin: the browser talks to one port, and the jar answers the app's files, the API and, by forwarding, the notifications service.",
  "look": "Look at what is missing compared with Figure 39.1: there is no dev server box. The jar took over both of its jobs, serving index.html and rewriting /notify.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "server processes" },
    { "role": "infra", "label": "file" }
  ],
  "nodes": [
    { "id": "br", "label": "Browser", "sub": "one origin :8080", "role": "frontend", "x": 180, "y": 0, "w": 160, "h": 44 },
    { "id": "jar", "label": "ledger-app.jar", "sub": "prod profile", "role": "backend", "mono": true, "x": 180, "y": 130, "w": 160, "h": 44, "accent": true },
    { "id": "db", "label": "ledger.mv.db", "role": "infra", "mono": true, "x": 0, "y": 270, "w": 140, "h": 40 },
    { "id": "ex", "label": "Express", "sub": "port 3001", "role": "backend", "x": 380, "y": 270, "w": 140, "h": 44 }
  ],
  "edges": [
    { "from": "br", "to": "jar", "label": "/, /api, /notify", "mono": true },
    { "from": "jar", "to": "db", "label": "JDBC" },
    { "from": "jar", "to": "ex", "label": "/notifications", "mono": true }
  ]
}
```

Lesson 42 takes this jar and gives it a version number that means something.

## Your task

:::recipe
The start tag added `ProdProfileTest`, `SpaForwardTest` and `NotifyGatewayTest` (tag `lesson-41`); `SpaForwardTest` does not compile until `SpaForwardController` exists.
1. **`ledger-app/pom.xml`:** `<activated.profile>default</activated.profile>` in `<properties>`; a `prod` profile that sets it to `prod` and adds the `copy-spa` execution as listed (`prepare-package`, `copy-resources`, `dist/apps/ledger-web/browser` → `${project.build.outputDirectory}/static`).
2. **`application.yaml`:** `spring.profiles.default: '@activated.profile@'` (quoted). **`application-prod.yaml`:** as listed.
3. **Deep links:** `dev.ledger.web.SpaForwardController` and the three GET permits in `SecurityConfig` before `anyRequest().authenticated()`.
4. **Gateway:** a `RestClient notificationsRestClient` bean in `NotificationsClientConfig`, the `ApiClient` built from it, and `dev.ledger.notifications.NotifyGatewayController` (`@RestController @Hidden`, `exchange(…)`, `502` on `ResourceAccessException`).
5. **Nx:** the `package-prod` target in `apps/ledger-api/project.json`; run it once.
6. Press **Check my work** (or `npm run check -- 41 --repo practice`). The last check starts the jar on a free port with a temporary data folder.
:::

:::answers
1. `maven-resources-plugin`, in `process-resources`. The starter parent filters `application*` files with `@…@` only (`useDefaultDelimiters` is `false`), so Maven writes `activated.profile` and leaves Spring's `${…}` for run time.
2. From `static/index.html`, by an internal forward: `SpaForwardController` returns `forward:/index.html` for the Angular routes, and Angular's router renders `/accounts/1`. `/nope` matches no permit, so `anyRequest().authenticated()` answers `401` first.
3. An unresolvable `${…}` stays as literal text; those 29 characters fail lesson 29's 32-byte check. Without the line, the jar would have signed tokens with the dev secret from git.

*Build once with the right word in the file; let the environment supply the rest at run time.*
:::

## Takeaways

1. A Maven profile patches the effective POM when activated (`-Pprod`); a Spring profile chooses configuration files at startup. A filtered property, `@activated.profile@`, bridges them.
2. The starter parent filters only `application*` files and only `@…@`, so `${…}` survives the build; an unresolved `${…}` also survives startup, as literal text, so secrets need a guard.
3. One jar serves the SPA when `copy-spa` runs before `package`, deep links are forwarded to `index.html` and permitted, `/notify` has a gateway, and Nx's object-form `dependsOn` builds `ledger-web` first.

## Suggested reading

- [Maven — Introduction to build profiles](https://maven.apache.org/guides/introduction/introduction-to-profiles.html): `-P`, `activeByDefault`.
- [Maven — Building for different environments](https://maven.apache.org/guides/mini/guide-building-for-different-environments.html): profiles per environment.
- [Maven Resources Plugin — Filtering](https://maven.apache.org/plugins/maven-resources-plugin/examples/filter.html) and [Copy resources](https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html).
- [Spring Boot Maven Plugin — Using the plugin](https://docs.spring.io/spring-boot/maven-plugin/using.html): the starter parent's defaults.
- [Spring Boot — Properties and configuration](https://docs.spring.io/spring-boot/how-to/properties-and-configuration.html): property expansion with Maven; the default profile name.
- [Spring Boot — Externalized configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html): profile-specific files and `${name:default}`.
- [Spring Boot — Static content](https://docs.spring.io/spring-boot/reference/web/servlet.html) and [Spring Framework — forward:](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/viewresolver.html).
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): `dependsOn` with `projects` and `target`.
