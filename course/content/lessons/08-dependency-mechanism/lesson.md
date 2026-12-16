---
id: "08"
slug: "08-dependency-mechanism"
title: "The dependency mechanism: scopes, transitives, conflicts and BOMs"
phase: 1
minutes: 90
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
figures: 8
---

:::questions
1. **The jar you never asked for.** You add one library, `commons-text`, to `ledger-core`. The packaged app now contains `commons-lang3-3.20.0.jar`, which no POM of yours mentions, and the dependency tree says `(version managed from 3.20.0)`. Who added it, and who chose 3.20.0 when the number did not change?
2. **Two versions, one jar.** Guava asks for `failureaccess` 1.0.3. Declare `failureaccess` 1.0.2 yourself and the build ships 1.0.2; put 1.0.2 in the parent's `<dependencyManagement>` instead and it also ships 1.0.2, but the tree prints the two cases differently. What rule produces each line?
3. **53 in, 46 out.** `ledger-app` resolves 53 compile-scope artifacts, yet `BOOT-INF/lib` in its executable jar holds 46 jars, and none of the 33 test-scope artifacts. Which eight compile artifacts stay out, and which one jar appears that you never declared?

*The first answer is a shopping list inside a shopping list. The second is one rule with an exception that beats it. The third is the scope, plus two decisions Boot's packager makes for you.*
:::

Lesson 07 split the backend: `ledger-core` holds the domain and depends only on `spring-boot-starter`; `ledger-app` depends on `ledger-core` and the web starter. So far every dependency was a Spring Boot starter with its version managed by the parent. Ledger now needs two outside libraries: owner names should be normalised (`"  alice SMITH "` must become `"Alice Smith"`), and the domain should refuse a negative opening balance even if the web layer's `@Valid` (lesson 06) is bypassed. Adding them is two short POM entries; understanding what those entries pull in, which versions win and what ends up in the shipped jar is the rest of this lesson. After it, `AccountService.openAccount` uses both libraries, and you can read every line of `dependency:tree -Dverbose`.

## One Declaration Brings a Whole Tree

The domain change is two lines in `openAccount`:

```java
public Account openAccount(String ownerName, BigDecimal openingBalance) {
  // Defence in depth: the web layer validates the request, the domain still refuses nonsense.
  Preconditions.checkArgument(openingBalance.signum() >= 0, "openingBalance must not be negative: %s", openingBalance);
  String normalisedOwner = WordUtils.capitalizeFully(ownerName.trim());   // ← "  alice SMITH " → "Alice Smith"
  Account account = new Account(normalisedOwner, openingBalance, Instant.now(clock));
  return repository.save(account);
}
```

`WordUtils` comes from Apache `commons-text` (import `org.apache.commons.text.WordUtils`) and `Preconditions` from Google Guava (import `com.google.common.base.Preconditions`). `ledger-core/pom.xml` declares them after `spring-boot-starter`:

```xml
<!-- Not managed by any BOM we import, so WE pick the version. It pulls commons-lang3 transitively —
     and Spring Boot's BOM overrides that transitive version (see `dependency:tree -Dverbose`). -->
<dependency>
  <groupId>org.apache.commons</groupId>
  <artifactId>commons-text</artifactId>
  <version>1.15.0</version>                          <!-- ← comments marked ← are ours -->
</dependency>

<!-- Version comes from guava-bom (imported in the parent). We exclude an annotation-only transitive we never use. -->
<dependency>
  <groupId>com.google.guava</groupId>
  <artifactId>guava</artifactId>                     <!-- ← no <version>: section "Borrowing a Rulebook" -->
  <exclusions>
    <exclusion>
      <groupId>com.google.j2objc</groupId>
      <artifactId>j2objc-annotations</artifactId>
    </exclusion>
  </exclusions>
</dependency>
```

A declared dependency is not one jar. Maven downloads `commons-text`'s own POM, finds that it needs `commons-lang3`, downloads that POM, and so on until nothing new appears. Dependencies reached this way are **transitive dependencies**; the ones you write are **direct**. Every dependency arrives with its own shopping list. `pip install requests` does the same (it also installs `urllib3`, `idna`, `certifi`), with one difference: pip fills one flat environment, while Maven computes a separate classpath for each module and each scope.

The tool that shows the result is `dependency:tree`. With `-Dverbose` (the goal's `verbose` parameter: "Whether to include omitted nodes in the serialized dependency tree") it also prints every decision Maven made. In `ledger-app`'s section of `./mvnw -pl ledger-app -am dependency:tree -Dverbose`:

```text
+- dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT:compile
|  +- …  (spring-boot-starter and its subtree, 14 lines, left out)
|  +- org.apache.commons:commons-text:jar:1.15.0:compile
|  |  \- org.apache.commons:commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)
|  \- com.google.guava:guava:jar:33.8.0-jre:compile (version managed from 33.8.0-jre)
|     +- com.google.guava:failureaccess:jar:1.0.3:compile
|     +- com.google.guava:listenablefuture:jar:9999.0-empty-to-avoid-conflict-with-guava:compile
|     +- org.jspecify:jspecify:jar:1.0.1:compile (version managed from 1.0.1; scope not updated to compile)
|     \- com.google.errorprone:error_prone_annotations:jar:2.52.0:compile
```

Each line is `groupId:artifactId:type:version:scope`, and indentation is depth. `ledger-app` declares none of these; they all ride in through `ledger-core`.

```diagram
{
  "figure": "8.1",
  "caption": "Two lines in ledger-core's POM become seven artifacts on the classpath, because each dependency's own POM is read and followed.",
  "look": "Look at the second level of the tree: none of those boxes appears in any Ledger POM. They are there because commons-text and guava asked for them.",
  "type": "tree",
  "direction": "right",
  "width": 468,
  "legend": [
    { "role": "backend", "label": "our module" },
    { "role": "infra", "label": "direct dependency" },
    { "role": "neutral", "label": "transitive" }
  ],
  "root": { "label": "ledger-core", "role": "backend", "mono": true, "children": [
    { "label": "commons-text", "sub": "1.15.0", "role": "infra", "mono": true, "children": [
      { "label": "commons-lang3", "sub": "3.20.0", "mono": true, "accent": true }
    ] },
    { "label": "guava", "sub": "33.8.0-jre", "role": "infra", "mono": true, "children": [
      { "label": "failureaccess", "sub": "1.0.3", "mono": true },
      { "label": "listenablefuture", "sub": "9999.0-empty…", "mono": true },
      { "label": "jspecify", "sub": "1.0.1", "mono": true },
      { "label": "error_prone…", "sub": "2.52.0", "mono": true }
    ] }
  ] }
}
```

## One Artifact, One Version

A tree can mention the same artifact twice, at different versions. Two copies of `failureaccess` on one classpath would be two versions of the same classes, and the JVM would load whichever came first, so Maven keeps exactly one. The first rule for choosing is **dependency mediation**: the nearest declaration wins.

:::docs https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html
"Maven picks the "nearest definition". … if two dependency versions are at the same depth in the dependency tree, the first declaration wins." The page's example: "A -> B -> C -> D 2.0 and A -> E -> D 1.0, then D 1.0 will be used when building A because the path from A to D through E is shorter."
:::

Nearest means fewest steps from your project, not newest: mediation never compares version numbers. The rule is cheap and predictable, and it can pick an older version than some library needs. So there is a second, stronger rule: if a **`<dependencyManagement>`** section that applies to the project (its own, inherited from a parent, or imported) names the artifact, that version is used everywhere in the graph, however deep, and mediation is never consulted. The docs call this "a second, and very important use of the dependency management section": to "control the versions of artifacts used in transitive dependencies."

:::worked Nearest, then managed
Guava asks for `failureaccess` 1.0.3. In a scratch copy of `ledger-core`, try two edits and read `./mvnw -pl ledger-core dependency:tree -Dverbose`. What does each print?

**Solution.** Count depths, then check for management.

| edit | paths to `failureaccess` | rule that decides | tree line (real output) |
|---|---|---|---|
| none | guava → 1.0.3 (depth 2) | only one path | `failureaccess:jar:1.0.3:compile` under guava |
| direct dependency, 1.0.2 | direct 1.0.2 (depth 1), guava → 1.0.3 (depth 2) | nearest wins | `+- …failureaccess:jar:1.0.2:compile` at the top level, and under guava `(…failureaccess:jar:1.0.3:compile - omitted for conflict with 1.0.2)` |
| parent `dependencyManagement`, 1.0.2 | guava → 1.0.3 (depth 2) | managed version | `failureaccess:jar:1.0.2:compile (version managed from 1.0.3)` under guava |

Both edits ship 1.0.2, by different rules. The direct declaration *won a contest*, and the loser stays in the tree in parentheses. The managed version *replaced the request* before any contest, and the note records what was asked for. Revert both edits.
:::

```diagram
{
  "figure": "8.2",
  "caption": "The same failureaccess dependency in three snapshots: Guava's request alone, a nearer declaration winning by mediation, and a managed version replacing the request.",
  "look": "Look at panel (b) versus panel (c): both end at 1.0.2, but in (b) the 1.0.3 request is still in the tree as a loser, while in (c) it was rewritten before resolution and nothing was omitted.",
  "type": "panels",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "dependency" },
    { "role": "build", "label": "dependencyManagement" },
    { "role": "backend", "label": "Ledger module" },
    { "box": "dashed", "label": "omitted" }
  ],
  "panels": [
    { "title": "(a) guava alone", "spec": { "type": "boxes", "nodes": [
      { "id": "g", "label": "guava", "x": 0, "y": 0, "w": 132, "h": 34, "role": "infra", "mono": true },
      { "id": "f", "label": "failureaccess", "sub": "1.0.3", "x": 0, "y": 110, "w": 132, "h": 40, "role": "infra", "mono": true } ],
      "edges": [ { "from": "g", "to": "f", "label": "asks 1.0.3" } ] } },
    { "title": "(b) direct 1.0.2", "spec": { "type": "boxes", "nodes": [
      { "id": "g", "label": "guava", "x": 0, "y": 0, "w": 132, "h": 34, "role": "infra", "mono": true },
      { "id": "o", "label": "1.0.3", "sub": "omitted: conflict", "x": 0, "y": 68, "w": 132, "h": 40, "dashed": true, "mono": true },
      { "id": "f", "label": "failureaccess", "sub": "1.0.2, depth 1", "x": 0, "y": 150, "w": 132, "h": 40, "role": "infra", "mono": true, "accent": true },
      { "id": "c", "label": "ledger-core", "x": 0, "y": 250, "w": 132, "h": 34, "role": "backend", "mono": true } ],
      "edges": [ { "from": "g", "to": "o", "label": "asks" }, { "from": "c", "to": "f", "label": "declares" } ] } },
    { "title": "(c) managed 1.0.2", "spec": { "type": "boxes", "nodes": [
      { "id": "m", "label": "managed", "sub": "failureaccess 1.0.2", "x": 0, "y": 0, "w": 132, "h": 40, "role": "build" },
      { "id": "f", "label": "failureaccess", "sub": "managed from 1.0.3", "x": 0, "y": 150, "w": 132, "h": 40, "role": "infra", "mono": true } ],
      "edges": [ { "from": "m", "to": "f", "label": "rewrites" } ] } }
  ]
}
```

:::keyidea The rulebook beats the family tree
For every artifact in the graph Maven asks, in order: is its version managed (own, inherited or imported `<dependencyManagement>`)? Then that version, everywhere. If not, the nearest declaration wins; at equal depth, the first declared. Nearest relative decides, unless the bank's rulebook already fixed the answer.
:::

```diagram
{
  "figure": "8.3",
  "caption": "Version selection is a short decision list, and the first question already settles almost every artifact in a Spring Boot build.",
  "look": "Look at the first layer: in Ledger's tree nearly every line carries \"version managed from\", so the lower two layers decide only the few artifacts Boot's BOM does not list.",
  "type": "stack",
  "width": 468,
  "legend": [
    { "role": "build", "label": "dependencyManagement" },
    { "role": "infra", "label": "mediation" },
    { "line": "muted", "label": "not decided: next rule" }
  ],
  "layers": [
    { "id": "m", "label": "1. Is the artifact managed?", "sub": "own, inherited or imported BOM", "role": "build", "accent": true },
    { "id": "n", "label": "2. Nearest declaration", "sub": "fewest steps from the project", "role": "infra" },
    { "id": "f", "label": "3. First declared", "sub": "only when depths tie", "role": "infra" }
  ],
  "arrows": [
    { "from": "m", "to": "n", "label": "not managed", "style": "muted" },
    { "from": "n", "to": "f", "label": "same depth", "style": "muted" }
  ],
  "side": [
    { "layer": "m", "text": "\"version managed from X\"" },
    { "layer": "n", "text": "\"omitted for conflict\"" },
    { "layer": "f", "text": "order in <dependencies>" }
  ]
}
```

Now the `commons-lang3` line makes sense. **`(version managed from X)`: X is the version the declaring POM asked for; the version printed before it is the one management imposed.** Maven prints the note whenever management was applied to a transitive dependency, even if the numbers coincide. `commons-text` 1.15.0 asked for 3.20.0, and Spring Boot's managed list also says 3.20.0. The note records who decided, not that anything changed. Elsewhere in the same tree the numbers differ: `io.micrometer:micrometer-observation:jar:1.17.2:compile (version managed from 1.16.8)` (Spring asked for 1.16.8; Boot ships 1.17.2), and `(org.slf4j:slf4j-api:jar:2.0.20:compile - version managed from 2.0.17; omitted for duplicate)` under logback. **Omitted for duplicate** means the same artifact was already in the tree at the winning version; **omitted for conflict** means another version won.

:::trap "Managed from" is not "changed from"
Reading `commons-lang3:jar:3.20.0 (version managed from 3.20.0)` as "Maven changed the version" sends you looking for a conflict that does not exist. The note says that `<dependencyManagement>` had a say. Compare the two numbers; only when they differ did management override a request. A *direct* dependency never gets the note in its own module's tree: `guava` in `ledger-core`'s tree has no note, because its missing version is filled in before resolution starts, so nothing was "requested" to override. In `ledger-app`'s tree, where Guava is transitive, it does get one.
:::

:::yourturn Depth and order
No `<dependencyManagement>` mentions artifact D. For each graph, which version of D does A get? (a) `A → B → D 2.0` and `A → C → E → D 1.0`. (b) `A → B → D 2.0` and `A → C → D 1.0`, with B declared before C. (c) As (b), and A also declares D 3.0 directly.
---
(a) 2.0: depth 2 beats depth 3. (b) 2.0: equal depth, and B's path was declared first. (c) 3.0: depth 1 beats everything. In (c) the verbose tree shows both 2.0 and 1.0 as `omitted for conflict with 3.0`. None of these choices looks at which number is larger.
:::

## Borrowing a Rulebook: BOMs

`guava` is declared without a `<version>`, yet Spring Boot's managed list does not mention Guava: the effective POM at lesson 07 had 1,913 managed entries and zero with groupId `com.google.guava`. Something else must supply the version.

A **BOM** ("bill of materials") is a POM whose only job is a `<dependencyManagement>` section. Ledger has been using one since lesson 01: `spring-boot-starter-parent` inherits from `spring-boot-dependencies`, which is a BOM. But a project has only **one parent**. To use a second vendor's list, you **import** it into your own `<dependencyManagement>`, like copying another bank's published price list into your rulebook. The parent gains one entry:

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

`import` is a scope with no classpath meaning at all: the entry is replaced by the BOM's entries while the model is built. `./mvnw -pl ledger-core help:effective-pom` lists `com.google.guava:guava` at `33.8.0-jre` inside `<dependencyManagement>`, and no `import` entry is left. The section grew from 1,913 entries to 1,916: `guava`, `guava-gwt`, `guava-testlib`.

```diagram
{
  "figure": "8.4",
  "caption": "ledger-core's managed versions come from two BOMs by two routes, inheritance through the parent chain and import into the parent, and merge into one table of 1,916 entries.",
  "look": "Look at the two arrows into the table: Spring Boot's list arrives because ledger-api has a parent, Guava's because ledger-api imports it. A project can have only one of the first kind, and any number of the second.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "build", "label": "POM / BOM" },
    { "role": "backend", "label": "module" },
    { "line": "dashed", "label": "inherited" }
  ],
  "nodes": [
    { "id": "sb", "label": "spring-boot-dependencies", "sub": "1,912 entries", "x": 0, "y": 0, "w": 220, "h": 44, "role": "build", "mono": true },
    { "id": "gb", "label": "guava-bom", "sub": "3 entries", "x": 290, "y": 0, "w": 170, "h": 44, "role": "build", "mono": true },
    { "id": "p", "label": "ledger-api dependencyManagement", "sub": "+ ledger-core itself", "x": 60, "y": 110, "w": 340, "h": 44, "role": "build", "mono": true },
    { "id": "c", "label": "ledger-core", "sub": "guava: no version", "x": 140, "y": 220, "w": 180, "h": 44, "role": "backend", "mono": true }
  ],
  "edges": [
    { "from": "sb", "to": "p", "label": "via parent chain", "style": "dashed" },
    { "from": "gb", "to": "p", "label": "import", "style": "accent" },
    { "from": "p", "to": "c", "label": "1,916 managed versions", "style": "dashed" }
  ]
}
```

The 1,912 is ours, by subtraction: 1,913 entries at lesson 07, one of which is our own `ledger-core` entry from the parent.

:::yourturn Removing the import
A teammate deletes the `guava-bom` import from the parent and leaves `guava` without a `<version>` in `ledger-core/pom.xml`. (a) What does `./mvnw validate` print? (b) Name two different fixes and what each costs.
---
(a) The model cannot be built: `'dependencies.dependency.version' for com.google.guava:guava:jar is missing.` (checked in a scratch copy). Nothing manages Guava any more, so the declaration has no version at all. (b) Put `<version>33.8.0-jre</version>` back on the dependency: works, but every module that uses Guava must repeat and update the number. Or restore the import (or a plain `guava` entry in the parent's `<dependencyManagement>`): one number for the whole build, and transitive requests for Guava are managed too.
:::

When two imported BOMs manage the same artifact, the docs' example says the BOM declared first wins, and an entry written directly in your own `<dependencyManagement>` beats every import. For artifacts in the parent's BOM, Boot's docs show a gentler override: a version property such as `<slf4j.version>` in `<properties>`, "with care".

## Crossing One Item Off a List

`j2objc-annotations` is an annotation-only jar that Guava's POM declares; Ledger never uses it. An **exclusion** on the `guava` dependency (shown in the first listing) removes it from that path. An exclusion names `groupId` and `artifactId` only, never a version: it removes the artifact, whatever version was asked for.

```diagram
{
  "figure": "8.5",
  "caption": "An exclusion cuts one edge of the tree, the one from guava to j2objc-annotations, and nothing else.",
  "look": "Look at failureaccess in panel (b): it is untouched. An exclusion is attached to one declared dependency and prunes only the one artifact it names, below that dependency.",
  "type": "compare",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "dependency" },
    { "box": "dashed", "label": "excluded" }
  ],
  "left": { "title": "(a) no exclusion", "spec": { "type": "boxes", "nodes": [
    { "id": "g", "label": "guava", "x": 0, "y": 0, "w": 150, "h": 34, "role": "infra", "mono": true },
    { "id": "f", "label": "failureaccess", "x": 40, "y": 70, "w": 170, "h": 34, "role": "infra", "mono": true },
    { "id": "j", "label": "j2objc-annotations", "sub": "3.1", "x": 40, "y": 130, "w": 170, "h": 40, "role": "infra", "mono": true } ],
    "edges": [ { "from": "g", "to": "f", "via": [ { "x": 16, "y": 87 } ] }, { "from": "g", "to": "j", "via": [ { "x": 16, "y": 150 } ] } ] } },
  "right": { "title": "(b) with exclusion", "spec": { "type": "boxes", "nodes": [
    { "id": "g", "label": "guava", "x": 0, "y": 0, "w": 150, "h": 34, "role": "infra", "mono": true },
    { "id": "f", "label": "failureaccess", "x": 40, "y": 70, "w": 170, "h": 34, "role": "infra", "mono": true },
    { "id": "j", "label": "j2objc-annotations", "sub": "excluded", "x": 40, "y": 130, "w": 170, "h": 40, "mono": true, "dashed": true, "accent": true } ],
    "edges": [ { "from": "g", "to": "f", "via": [ { "x": 16, "y": 87 } ] } ] } }
}
```

Without the exclusion the tree really does show `com.google.j2objc:j2objc-annotations:jar:3.1:compile` under guava (we removed it in a scratch copy to see); with it, no non-omitted `j2objc-annotations` line appears and the jar does not contain it. (Both panels leave out guava's other two children to fit.)

:::trap An exclusion is not a ban
The docs: the excluded artifact "will not be added to your project's classpath *by way of the dependency in which the exclusion was declared*". If a library added in a later lesson also depends on `j2objc-annotations`, it is back, through that path. To control an artifact everywhere, manage its version; Maven has no global "never this jar".
:::

## The Scope Decides Where a Jar Is Visible

Not every resolved jar belongs everywhere. JUnit is needed to run tests and must not ship to production. A dependency's **scope** says on which classpaths it appears. Scopes are access badges: `compile` opens every room, `test` only the training room.

| scope | compile classpath | test classpath | `BOOT-INF/lib` | Ledger example |
|---|---|---|---|---|
| `compile` (default) | yes | yes | yes | `commons-text`, `guava` |
| `runtime` | no | yes | yes | `h2` (lesson 09) |
| `test` | no | yes | **no** | `spring-boot-starter-test` |
| `provided` | yes | yes | yes, Boot packs it by default | none |
| `<optional>true</optional>` (a flag, not a scope) | yes | yes | no (Boot 4) | `spring-boot-configuration-processor` |

Scopes also propagate: a dependency's own `test` dependencies never reach you at all, which is why Mockito's test-only needs do not appear in Ledger's tree.

```diagram
{
  "figure": "8.6",
  "caption": "Each scope is a set of moments when the jar is on the classpath, and only compile and runtime jars are still there when the application ships.",
  "look": "Look at the test row: it ends before the packaging column. JUnit, Mockito and AssertJ exist while `./mvnw test` runs and nowhere after.",
  "type": "timeline",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "on the classpath" },
    { "box": "accent", "label": "test-only jars" }
  ],
  "rows": [
    { "label": "compile", "mono": true, "segments": [ { "from": 0, "to": 3, "label": "compile, test, jar", "role": "infra" } ] },
    { "label": "runtime", "mono": true, "segments": [ { "from": 1, "to": 3, "label": "test, jar", "role": "infra" } ] },
    { "label": "test", "mono": true, "segments": [ { "from": 1, "to": 2, "label": "test", "role": "infra", "accent": true } ] },
    { "label": "optional", "mono": true, "segments": [ { "from": 0, "to": 2, "label": "compile, test", "role": "infra" } ] }
  ],
  "ticks": [ { "t": 0.5, "label": "compile" }, { "t": 1.5, "label": "test" }, { "t": 2.5, "label": "BOOT-INF/lib" } ],
  "axis": "where the jar is visible →"
}
```

:::worked 53 in, 46 out
`./mvnw -pl ledger-app -am compile dependency:list` resolves 53 compile-scope and 33 test-scope artifacts for `ledger-app`. (The `compile` matters: without a phase, `ledger-core` has no build output in the run, and on a clean `~/.m2` the goal fails with lesson 07's `Could not find artifact dev.ledger:ledger-core`.) `unzip -Z1 ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar | grep BOOT-INF/lib` lists 46 jars. Account for the difference.

**Solution.** Compare the two lists name by name.

| group | count | in `BOOT-INF/lib`? |
|---|---|---|
| test-scope artifacts (JUnit, Mockito, AssertJ, …) | 33 | none |
| compile-scope artifacts | 53 | 45 of them |
| `spring-boot-configuration-processor` (optional) | 1 of the 53 | no |
| the seven `spring-boot-starter-*` jars | 7 of the 53 | no |
| `spring-boot-jarmode-tools-4.1.2.jar` | not declared | yes, added by the plugin |

53 − 1 − 7 + 1 = 46. The starters are empty jars (a manifest, `LICENSE.txt` and `NOTICE.txt`; the manifest says `Spring-Boot-Jar-Type: dependencies-starter`): their whole job is the dependency list in their POM, so nothing in them is needed at run time, and the packager leaves them out. Present: `ledger-core-0.1.0-SNAPSHOT.jar`, `commons-text-1.15.0.jar`, `commons-lang3-3.20.0.jar`, `guava-33.8.0-jre.jar`, `failureaccess-1.0.3.jar`. Absent: every `junit-*`, `mockito-*`, `assertj-*` and `j2objc-*`.
:::

```diagram
{
  "figure": "8.7",
  "caption": "`spring-boot:repackage` copies compile and runtime jars into `BOOT-INF/lib` and leaves out test jars, the optional processor and the empty starters.",
  "look": "Look at the test group: its only arrows go to the test classpath. Nothing connects JUnit, Mockito or AssertJ to the jar you ship.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "dependency jar" },
    { "role": "build", "label": "build output" },
    { "box": "dashed", "label": "left out" }
  ],
  "groups": [
    { "label": "compile scope", "nodes": ["c1", "c2", "c3"], "role": "infra" },
    { "label": "test scope", "nodes": ["t1", "t2"], "role": "infra" }
  ],
  "nodes": [
    { "id": "c1", "label": "commons-text", "x": 10, "y": 28, "w": 200, "h": 30, "role": "infra", "mono": true },
    { "id": "c2", "label": "guava", "x": 10, "y": 66, "w": 200, "h": 30, "role": "infra", "mono": true },
    { "id": "c3", "label": "starter-webmvc", "sub": "empty: left out", "x": 10, "y": 104, "w": 200, "h": 38, "mono": true, "dashed": true },
    { "id": "t1", "label": "junit-jupiter", "x": 10, "y": 190, "w": 200, "h": 30, "role": "infra", "mono": true },
    { "id": "t2", "label": "mockito-core", "x": 10, "y": 228, "w": 200, "h": 30, "role": "infra", "mono": true },
    { "id": "jar", "label": "BOOT-INF/lib", "sub": "46 jars", "x": 300, "y": 50, "w": 160, "h": 50, "role": "build", "mono": true, "accent": true },
    { "id": "tests", "label": "test classpath", "sub": "./mvnw test only", "x": 300, "y": 200, "w": 160, "h": 50, "role": "build" }
  ],
  "edges": [
    { "from": "c1", "to": "jar" },
    { "from": "c2", "to": "jar", "label": "packaged" },
    { "from": "t1", "to": "tests" },
    { "from": "t2", "to": "tests", "label": "test only" }
  ]
}
```

:::yourturn Where does h2 go?
Lesson 09 adds `com.h2database:h2` to `ledger-core` with `<scope>runtime</scope>`. (a) Can `AccountService` import `org.h2.Driver`? (b) Is H2 on the classpath of `ledger-core`'s tests? (c) Of `ledger-app`'s? (d) Is it in `BOOT-INF/lib`?
---
(a) No: `runtime` jars are not on the compile classpath, which is the point (the code talks to JDBC, not to H2's classes). (b) Yes: runtime jars are on the test classpath. (c) Yes: `ledger-app` depends on `ledger-core` at `compile` scope, and a `runtime` dependency of a compile dependency arrives as `runtime`. (d) Yes, `runtime` jars are packaged. Lesson 09 lets you check each answer with this lesson's commands.
:::

```diagram
{
  "figure": "8.8",
  "caption": "Scopes travel along dependencies: what ledger-core needs at compile or run time reaches ledger-app, while ledger-core's test jars stop at its own module.",
  "look": "Look at the dashed edge to junit-jupiter: ledger-app's tests run with their own JUnit, declared in ledger-app's POM. Nothing of ledger-core's test scope is passed on.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "backend", "label": "our module" },
    { "role": "infra", "label": "dependency" },
    { "line": "dashed", "label": "not passed on" }
  ],
  "nodes": [
    { "id": "a", "label": "ledger-app", "x": 0, "y": 0, "w": 150, "h": 40, "role": "backend", "mono": true },
    { "id": "c", "label": "ledger-core", "x": 0, "y": 110, "w": 150, "h": 40, "role": "backend", "mono": true },
    { "id": "t", "label": "commons-text", "sub": "app sees: compile", "x": 290, "y": 30, "w": 170, "h": 42, "role": "infra", "mono": true },
    { "id": "h", "label": "h2 (lesson 09)", "sub": "app sees: runtime", "x": 290, "y": 110, "w": 170, "h": 42, "role": "infra", "mono": true },
    { "id": "j", "label": "junit-jupiter", "sub": "app sees: nothing", "x": 290, "y": 190, "w": 170, "h": 42, "role": "infra", "mono": true, "accent": true }
  ],
  "edges": [
    { "from": "a", "to": "c", "label": "compile" },
    { "from": "c", "to": "t", "label": "compile" },
    { "from": "c", "to": "h", "label": "runtime" },
    { "from": "c", "to": "j", "label": "test", "style": "dashed" }
  ]
}
```

:::trap The packaging page disagrees with itself
Boot's packaging page says in its introduction that "optional dependencies are not included by default" (the `includeOptional` parameter defaults to `false`), while its "Dependency Exclusion" section says optional dependencies "too will be included by the `repackage` and `run` goals". The Boot 4.0 migration guide sides with the first: "Optional dependencies are no longer included in uber jars." So does the real jar in worked example 8.2.
:::

:::tryit Find every decision in the tree
From `apps/ledger-api`, run `./mvnw -pl ledger-app -am dependency:tree -Dverbose -DoutputFile=target/deptree.txt` and open `ledger-app/target/deptree.txt`.

**Predict first.** How many lines contain `omitted for conflict`? Will any `version managed from` note show two different numbers? Is there a `j2objc` line?

**Where to look.** Search the file for `omitted for conflict`, `managed from`, and `j2objc`. (In our run: no `omitted for conflict` at all, because Boot's BOM manages everything that collides; several differing `managed from` pairs, such as micrometer's 1.16.8 → 1.17.2; no `j2objc` line.)
:::

## Your task

:::recipe
Run from `apps/ledger-api`. The start tag added `ledger-core/src/test/java/dev/ledger/account/AccountServiceNormalisationTest.java` (tagged `lesson-08`): `"  alice SMITH "` must become `"Alice Smith"`, and `-1.00` must throw `IllegalArgumentException` mentioning `openingBalance`.

1. **`pom.xml`** (parent): add the `guava-bom` import inside `<dependencyManagement><dependencies>`, after the `ledger-core` entry.
2. **`ledger-core/pom.xml`**: add `commons-text` (version `1.15.0`) and `guava` (no version, with the `j2objc-annotations` exclusion) after `spring-boot-starter`, exactly as shown.
3. **`ledger-core/src/main/java/dev/ledger/account/AccountService.java`**: add `import org.apache.commons.text.WordUtils;` after the `java.util` imports, `import com.google.common.base.Preconditions;` in its own group after `org.springframework.stereotype.Service` (the answer key's order; import order never affects compilation, so your IDE's order is fine), and the two new lines in `openAccount`.
4. Tests: `./mvnw -q -B test -Dgroups=lesson-08 -Dsurefire.failIfNoSpecifiedTests=false`, then `./mvnw -q -B test` (earlier lessons still pass: `"Alice"` stays `"Alice"`). Or press **Check**, or run `npm run check -- 08 --repo practice` from the course root.
5. Read the decisions: `./mvnw -pl ledger-app -am dependency:tree -Dverbose`; find the `commons-lang3` line.
6. Read the jar: `./mvnw -q -DskipTests package`, then `unzip -Z1 ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar | grep BOOT-INF/lib`.
:::

Checked: step 4's commands print nothing on success, and **Check** ends with `Checked: 2 test(s) in 1 class(es) ran in this invocation.`; step 5 shows `commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)`.

**Check** runs the two `lesson-08` tests, then a script that writes `ledger-app`'s verbose tree to a file and requires `commons-text` at compile scope, `commons-lang3` at the BOM's 3.20.0, a `-jre` Guava, and no non-omitted `j2objc-annotations`; it reads the POMs for the import (`type pom`, `scope import`), a version-less `guava` and a versioned `commons-text`; then it packages and checks `BOOT-INF/lib` for `commons-text` and the absence of test jars.

:::answers
1. Maven added it: `commons-text` 1.15.0's POM declares `commons-lang3`, so it is a transitive dependency. Spring Boot's BOM, inherited through the parent chain, manages `commons-lang3` at 3.20.0, so management chose the version; it happens to equal what `commons-text` asked for, and the note records the decision, not a change.
2. The direct declaration wins by mediation (depth 1 beats depth 2), so the tree keeps guava's 1.0.3 request as `omitted for conflict with 1.0.2`. The managed entry replaces the request before mediation, so the tree prints `1.0.2 (version managed from 1.0.3)` and omits nothing.
3. Out: the optional `spring-boot-configuration-processor` and the seven `spring-boot-starter-*` jars, which hold no classes. In: `spring-boot-jarmode-tools`, added by the Boot plugin. Test-scope artifacts never reach the packager at all.

*Declare a few, let Maven compute the rest, and keep the rulebook in one place.*
:::

## Takeaways

1. A dependency brings its own dependencies; `dependency:tree -Dverbose` shows the whole graph and every decision, line by line.
2. One artifact gets one version: a managed version (own, inherited or imported BOM) if there is one, otherwise the nearest declaration, otherwise the first declared. "Managed from X" names the version that was asked for.
3. Scope decides visibility: `compile` and `runtime` jars ship in `BOOT-INF/lib`, `test` jars never do, and exclusions prune one path, not the whole build.

## Suggested reading

- [Maven — Introduction to the dependency mechanism](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html): transitive dependencies, mediation, the scope table and propagation, dependency management and importing BOMs.
- [Maven — Optional dependencies and exclusions](https://maven.apache.org/guides/introduction/introduction-to-optional-and-excludes-dependencies.html): what `<optional>` and `<exclusions>` do, and their limits.
- [Maven Dependency Plugin — dependency:tree](https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html): `verbose`, `outputFile`, `includes`.
- [Spring Boot — Dependency management](https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.dependency-management): the curated list behind `spring-boot-dependencies`.
- [Spring Boot Maven Plugin — Using the plugin](https://docs.spring.io/spring-boot/maven-plugin/using.html): inheriting the parent versus importing the BOM, and version properties.
- [Spring Boot Maven Plugin — Packaging executable archives](https://docs.spring.io/spring-boot/maven-plugin/packaging.html): what `repackage` puts in `BOOT-INF/lib`.
