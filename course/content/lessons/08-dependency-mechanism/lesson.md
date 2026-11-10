---
id: "08"
slug: "08-dependency-mechanism"
title: "The dependency mechanism: scopes, transitives, conflicts and BOMs"
phase: 1
minutes: 65
concepts:
  - { name: "Maven — Introduction to the dependency mechanism", url: "https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html" }
  - { name: "Maven — Optional dependencies and dependency exclusions", url: "https://maven.apache.org/guides/introduction/introduction-to-optional-and-excludes-dependencies.html" }
  - { name: "Maven Dependency Plugin — dependency:tree", url: "https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html" }
  - { name: "Spring Boot — Dependency management", url: "https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.dependency-management" }
  - { name: "Spring Boot Maven Plugin — Using the plugin (BOM, version properties)", url: "https://docs.spring.io/spring-boot/maven-plugin/using.html" }
  - { name: "Spring Boot Maven Plugin — Packaging executable archives", url: "https://docs.spring.io/spring-boot/maven-plugin/packaging.html" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-core/pom.xml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java"
prereqs: ["07"]
figures: 2
---

## The one thing to remember

You declare a handful of dependencies; Maven computes the whole graph. It reads each dependency's own POM and pulls in *its* dependencies (**transitives**), then keeps **exactly one version per artifact**: the version a `<dependencyManagement>` entry (often an imported **BOM**) dictates, or otherwise the declaration **nearest** to your project. Finally the **scope** decides where each jar is visible: compiling, testing, and inside the executable jar. `dependency:tree -Dverbose` prints every one of those decisions.

:::keyidea
**One artifact, one version.** When the graph mentions an artifact twice, Maven keeps one: the managed version if any BOM or `<dependencyManagement>` names it, otherwise the nearest declaration.
:::

## Questions this lesson answers

1. You add `commons-text`. Why does the jar end up containing `commons-lang3`, which you never declared, and who chose its version?
2. Guava is not in Spring Boot's BOM. How can `ledger-core` declare it without a `<version>`?
3. Why do JUnit and Mockito never end up inside `ledger-app-0.1.0-SNAPSHOT.jar`?

## Transitive dependencies

*Where do jars you never declared come from?*

:::intuition
**Every dependency arrives with its own shopping list.** You order `commons-text`; its POM says it needs `commons-lang3`; Maven fetches that too, and that jar's list, and so on. Python comparison: `pip install requests` also installs `urllib3`, `idna` and `certifi`. The difference: pip has one flat environment, while Maven computes a separate classpath per module and per scope.
:::

Ledger now normalises owner names and refuses negative balances inside the domain itself (defence in depth: lesson 06 already validates the HTTP request):

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java`** (changed method and imports)
```java
import org.apache.commons.text.WordUtils;              // ← from commons-text
import org.springframework.stereotype.Service;

import com.google.common.base.Preconditions;           // ← from Guava

// …

public Account openAccount(String ownerName, BigDecimal openingBalance) {
  // Defence in depth: the web layer validates the request, the domain still refuses nonsense.
  Preconditions.checkArgument(openingBalance.signum() >= 0, "openingBalance must not be negative: %s", openingBalance);
  String normalisedOwner = WordUtils.capitalizeFully(ownerName.trim());   // ← "  alice SMITH " → "Alice Smith"
  Account account = new Account(normalisedOwner, openingBalance, Instant.now(clock));
  return repository.save(account);
}
```

**`apps/ledger-api/ledger-core/pom.xml`** (new dependencies, after `spring-boot-starter`)
```xml
<!-- Not managed by any BOM we import, so WE pick the version. It pulls commons-lang3 transitively —
     and Spring Boot's BOM overrides that transitive version (see `dependency:tree -Dverbose`). -->
<dependency>
  <groupId>org.apache.commons</groupId>
  <artifactId>commons-text</artifactId>
  <version>1.15.0</version>                          <!-- ← explicit: Boot's BOM does not list commons-text -->
</dependency>

<!-- Version comes from guava-bom (imported in the parent). We exclude an annotation-only transitive we never use. -->
<dependency>
  <groupId>com.google.guava</groupId>
  <artifactId>guava</artifactId>                     <!-- ← no <version>: the imported BOM supplies it -->
  <exclusions>
    <exclusion>
      <groupId>com.google.j2objc</groupId>            <!-- ← groupId + artifactId only, never a version -->
      <artifactId>j2objc-annotations</artifactId>
    </exclusion>
  </exclusions>
</dependency>
```

Checked: `./mvnw -pl ledger-app -am dependency:tree -Dverbose`, in `ledger-app`'s section:

```text
+- dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT:compile
|  +- org.apache.commons:commons-text:jar:1.15.0:compile
|  |  \- org.apache.commons:commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)
|  \- com.google.guava:guava:jar:33.8.0-jre:compile (version managed from 33.8.0-jre)
|     +- com.google.guava:failureaccess:jar:1.0.3:compile
|     +- com.google.guava:listenablefuture:jar:9999.0-empty-to-avoid-conflict-with-guava:compile
|     +- org.jspecify:jspecify:jar:1.0.1:compile (version managed from 1.0.1; scope not updated to compile)
|     \- com.google.errorprone:error_prone_annotations:jar:2.52.0:compile
```

Each line is `groupId:artifactId:type:version:scope`. `ledger-app` never mentions any of these; they all ride in through `ledger-core`.

## Which version wins: mediation and dependency management

*Two paths ask for different versions of the same jar. Which one ships?*

:::intuition
**The nearest relative decides, unless the bank's rulebook already fixed the answer.** Without rules, the requester closest to your project in the family tree wins. A `<dependencyManagement>` entry is the rulebook: it overrides every request for that artifact, however deep. Spring Boot's BOM is a rulebook with about 1,900 entries.
:::

:::docs https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html
"Maven picks the "nearest definition". … if two dependency versions are at the same depth in the dependency tree, the first declaration wins." Example: "A -> B -> C -> D 2.0 and A -> E -> D 1.0, then D 1.0 will be used when building A because the path from A to D through E is shorter." And: "A second, and very important use of the dependency management section is to control the versions of artifacts used in transitive dependencies."
:::

In order, for every artifact in the graph:

1. **Managed?** If `<dependencyManagement>` (your own, inherited, or imported from a BOM) lists it, that version is used everywhere. The verbose tree records the version that was *asked for*: `(version managed from X)`.
2. **Otherwise, mediation:** nearest declaration wins; at equal depth, the first declared.
3. Losers stay in the verbose tree in parentheses: `omitted for conflict with …` (another version won) or `omitted for duplicate` (same artifact already in the tree).

```diagram
{
  "figure": "1.18",
  "caption": "In ledger-core's tree, Boot's BOM decides commons-lang3's version even though nobody asked for a different one.",
  "look": "Look at the crimson box: commons-text asked for 3.20.0 and got 3.20.0, yet Maven still writes \"managed from 3.20.0\". The note records who decided, not that the number changed.",
  "type": "tree",
  "direction": "right",
  "legend": [
    { "role": "backend", "label": "our module" },
    { "role": "infra", "label": "dependency jar" },
    { "box": "accent", "label": "managed transitive" },
    { "box": "dashed", "label": "excluded" }
  ],
  "root": { "label": "ledger-core", "role": "backend", "mono": true, "children": [
    { "label": "commons-text", "sub": "1.15.0 · you chose it", "role": "infra", "mono": true, "children": [
      { "label": "commons-lang3", "sub": "3.20.0 (managed from 3.20.0)", "role": "infra", "mono": true, "accent": true }
    ] },
    { "label": "guava", "sub": "33.8.0-jre · guava-bom", "role": "infra", "mono": true, "children": [
      { "label": "failureaccess", "sub": "1.0.3", "role": "infra", "mono": true },
      { "label": "j2objc-annotations", "sub": "excluded", "mono": true, "dashed": true }
    ] }
  ] }
}
```

What `(version managed from X)` means exactly: **X is the version the declaring POM requested; the version printed before it is the one `<dependencyManagement>` imposed.** Maven prints the note whenever management was applied to a transitive dependency, even if the numbers coincide. Real lines from the same tree where they do not:

- `(org.slf4j:slf4j-api:jar:2.0.20:compile - version managed from 2.0.17; omitted for duplicate)`: logback asked for 2.0.17, Boot's BOM says 2.0.20.
- `(org.junit.jupiter:junit-jupiter-api:jar:6.0.3:test - version managed from 5.13.4; omitted for duplicate)`: Mockito's JUnit integration asked for JUnit 5, the BOM ships 6.

Guava gets the note in `ledger-app`'s tree (it is transitive there) but not in `ledger-core`'s own tree: a *direct* dependency's missing version is filled in from `<dependencyManagement>` before resolution starts, so nothing was "requested" to override.

:::jargon Reading -Dverbose
`-Dverbose` sets the tree goal's `verbose` parameter: "Whether to include omitted nodes in the serialized dependency tree." Lines in parentheses are those omitted nodes. `scope not updated to …` records scope bookkeeping between two paths to the same jar; this lesson does not need it. `-DoutputFile=target/deptree.txt` writes the tree to a file instead of the console (the check does that).
:::

## BOMs: importing someone else's rulebook

*How does a module get versions for a library that Spring Boot does not manage?*

A **BOM** ("bill of materials") is a POM whose only job is a `<dependencyManagement>` section. Ledger already uses one: `spring-boot-starter-parent` inherits from `spring-boot-dependencies`. A project can have only **one parent**, but it can **import** any number of BOMs, like copying another bank's published price list into your own rulebook.

**`apps/ledger-api/pom.xml`** (inside `<dependencyManagement><dependencies>`)
```xml
<!-- A second BOM, imported next to Spring Boot's: Guava's versions now flow to every module. -->
<dependency>
  <groupId>com.google.guava</groupId>
  <artifactId>guava-bom</artifactId>
  <version>33.8.0-jre</version>                  <!-- ← the only Guava version number in the build -->
  <type>pom</type>                               <!-- ← import needs a POM artifact… -->
  <scope>import</scope>                          <!-- ← …and copies its entries into this section -->
</dependency>
```

:::docs https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html
"This scope is only supported on a dependency of type `pom` in the `<dependencyManagement>` section."
:::

Checked: `./mvnw -pl ledger-core help:effective-pom` (the POM after inheritance and imports) lists `com.google.guava:guava` at `33.8.0-jre` inside `<dependencyManagement>`, with no `import` entry left. The section grew from 1,913 entries (lesson 07) to 1,916: `guava`, `guava-gwt`, `guava-testlib`. Before this lesson it had zero `com.google.guava` entries, which is why Guava needed a BOM and `commons-text` needs a literal version.

:::gotcha
**Who wins between two BOMs?** For an artifact listed in both, the docs' example says the BOM "declared first" wins, and an entry written directly in your own `<dependencyManagement>` beats every import. With the parent's BOM, use its property instead: Boot's docs show overriding with e.g. `<slf4j.version>…</slf4j.version>` in `<properties>`, "with care".
:::

## Exclusions: crossing an item off the list

`j2objc-annotations` is an annotation-only jar that Guava's POM declares; Ledger never uses it, so `ledger-core` excludes it on the `guava` dependency (shown above). Checked: the verbose tree for `ledger-app` has no non-omitted `j2objc-annotations` line, and the jar does not contain it.

:::gotcha
**An exclusion is per path, not global.** The docs: the excluded artifact "will not be added to your project's classpath *by way of the dependency in which the exclusion was declared*". If another dependency later brings `j2objc-annotations`, it is back. To ban a version everywhere, manage it instead.
:::

## Scopes: what lands in BOOT-INF/lib

*Why is JUnit on the test classpath but never in the jar?*

:::intuition
**Scopes are access badges.** `compile`: every room, including the shop floor. `runtime`: not needed to build the vault, needed once it opens. `test`: the training room only. `provided`: the building supplies it. Badges also fade with distance: your dependencies' `test` jars never reach you at all.
:::

| Scope | compile classpath | test classpath | `BOOT-INF/lib` | Ledger example |
|---|---|---|---|---|
| `compile` (default) | yes | yes | yes | `commons-text`, `guava` |
| `runtime` | no | yes | yes | `h2` (lesson 09) |
| `test` | no | yes | **no** | `spring-boot-starter-test` |
| `provided` | yes | yes | yes, Boot packs it by default | none |
| `<optional>true</optional>` (a flag, not a scope) | yes | yes | no (Boot 4) | `spring-boot-configuration-processor` |

```diagram
{
  "figure": "1.19",
  "caption": "spring-boot:repackage copies compile and runtime jars into BOOT-INF/lib; test jars exist only while the tests run.",
  "look": "Look at the test group: no arrow reaches the jar. JUnit, Mockito and AssertJ are on the classpath during ./mvnw test and nowhere else.",
  "type": "boxes",
  "legend": [
    { "role": "infra", "label": "dependency jar" },
    { "role": "build", "label": "build output" },
    { "box": "dashed", "label": "optional" }
  ],
  "groups": [
    { "label": "compile scope", "nodes": ["c1", "c2", "c3"], "role": "infra" },
    { "label": "test scope", "nodes": ["t1", "t2", "t3"], "role": "infra" }
  ],
  "nodes": [
    { "id": "c1", "label": "commons-text", "x": 10, "y": 28, "w": 260, "h": 32, "role": "infra", "mono": true },
    { "id": "c2", "label": "guava", "x": 10, "y": 68, "w": 260, "h": 32, "role": "infra", "mono": true },
    { "id": "c3", "label": "spring-boot-starter-webmvc", "x": 10, "y": 108, "w": 260, "h": 32, "role": "infra", "mono": true },
    { "id": "t1", "label": "junit-jupiter", "x": 10, "y": 190, "w": 260, "h": 32, "role": "infra", "mono": true },
    { "id": "t2", "label": "mockito-core", "x": 10, "y": 230, "w": 260, "h": 32, "role": "infra", "mono": true },
    { "id": "t3", "label": "assertj-core", "x": 10, "y": 270, "w": 260, "h": 32, "role": "infra", "mono": true },
    { "id": "opt", "label": "spring-boot-configuration-processor", "x": 10, "y": 334, "w": 260, "h": 36, "mono": true, "dashed": true },
    { "id": "jar", "label": "BOOT-INF/lib", "sub": "46 jars: compile + runtime", "x": 350, "y": 52, "w": 170, "h": 64, "role": "build", "mono": true, "accent": true },
    { "id": "tests", "label": "test classpath", "sub": "only during ./mvnw test", "x": 350, "y": 214, "w": 170, "h": 64, "role": "build" }
  ],
  "edges": [
    { "from": "c2", "to": "jar", "label": "packaged" },
    { "from": "t2", "to": "tests", "label": "test only" }
  ],
  "notes": [ { "x": 350, "y": 334, "w": 170, "text": "optional: compiles, is not passed on, left out of the jar" } ]
}
```

Checked: `unzip -Z1 ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar | grep BOOT-INF/lib` lists 46 jars, including `ledger-core-0.1.0-SNAPSHOT.jar`, `commons-text-1.15.0.jar`, `commons-lang3-3.20.0.jar`, `guava-33.8.0-jre.jar`, `failureaccess-1.0.3.jar`; none named `junit-*`, `mockito-*`, `assertj-*`, `j2objc-*` or `spring-boot-configuration-processor-*`.

:::gotcha
**The Boot packaging page contradicts itself on optional dependencies.** Its introduction says "optional dependencies are not included by default" (the `includeOptional` parameter defaults to `false`), while its "Dependency Exclusion" section says optional dependencies "too will be included by the `repackage` and `run` goals". The Boot 4.0 migration guide sides with the first: "Optional dependencies are no longer included in uber jars." So does the real jar above.
:::

## Your task

:::recipe
Run from `apps/ledger-api`. The start tag added `ledger-core/src/test/java/dev/ledger/account/AccountServiceNormalisationTest.java` (tagged `lesson-08`): `"  alice SMITH "` must become `"Alice Smith"`, and `-1.00` must throw `IllegalArgumentException` mentioning `openingBalance`.

1. **`pom.xml`** (parent): add the `guava-bom` import shown above inside `<dependencyManagement><dependencies>`, after the `ledger-core` entry.
2. **`ledger-core/pom.xml`**: add `commons-text` (version `1.15.0`) and `guava` (no version, with the `j2objc-annotations` exclusion) after `spring-boot-starter`, exactly as shown.
3. **`ledger-core/src/main/java/dev/ledger/account/AccountService.java`**: add the two imports and the two new lines in `openAccount`, as shown.
4. Tests: `./mvnw -q -B test -Dgroups=lesson-08 -Dsurefire.failIfNoSpecifiedTests=false`, then `./mvnw -q -B test` (earlier lessons still pass: `"Alice"` stays `"Alice"`).
5. Look at the decisions: `./mvnw -pl ledger-app -am dependency:tree -Dverbose`; find the `commons-lang3` line.
6. Look at the jar: `./mvnw -q -DskipTests package`, then `unzip -Z1 ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar | grep BOOT-INF/lib`.
:::

Checked: step 4's first command ends with `Checked: 2 test(s) in 1 class(es) ran in this invocation.`; step 5 shows `commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)`.

What **Check my work** runs:

- **AccountServiceNormalisationTest passes (commons-text + Guava in use)**: the two `lesson-08` tests.
- **dependency:tree -Dverbose shows the BOM managing commons-lang3, Guava from the imported BOM, the exclusion applied; only compile/runtime jars in BOOT-INF/lib**: writes `ledger-app`'s verbose tree to a file and requires `commons-text` at compile scope, `commons-lang3` resolved to 3.20.0 (the BOM's version), a `-jre` Guava at compile scope, and no non-omitted `j2objc-annotations`. It reads the POMs for the `guava-bom` import (`type pom`, `scope import`), `guava` without a version and `commons-text` with one. Then it packages and inspects `BOOT-INF/lib`: `commons-text` present; no `junit-jupiter`, `mockito-core`, `assertj-core` or `j2objc-annotations` jars.

## Where this fits

Lesson 09 adds the first `runtime`-scoped dependency (`h2`) and test-only starters to `ledger-core`; watch where they land with this lesson's commands. Lesson 24 adds `openapi-generator`'s Maven plugin and its dependencies, and lesson 42 covers where artifacts come from: repositories, mirrors and `settings.xml`.

## Answers to the opening questions

1. **It is transitive.** `commons-text` 1.15.0's POM declares `commons-lang3` 3.20.0, so Maven adds it. The version was decided by Spring Boot's BOM (inherited through the parent), which manages `commons-lang3` at 3.20.0: hence `version managed from 3.20.0`, even though the numbers match.
2. **The parent imports `guava-bom`** (`<type>pom</type><scope>import</scope>`) into `<dependencyManagement>`, so every module inherits a managed Guava version and declares the dependency without one.
3. **They are `test`-scoped.** `spring-boot-starter-test` and everything under it exist only on the test classpath; the repackaged jar's `BOOT-INF/lib` holds `compile` and `runtime` jars only (46 of them, checked).
