---
id: "08"
slug: "08-dependency-mechanism"
title: "The dependency mechanism: scopes, transitives, conflicts and BOMs"
phase: 1
minutes: 85
format: 3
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
figures: 10
deferred:
  - { what: "the `runtime` scope in use: the database driver H2", where: "lesson 09" }
  - { what: "reading a failed build in general, and the markers a failed download leaves on the shelf", where: "lesson 43" }
  - { what: "where else jars can come from (company repositories, mirrors), and `install`", where: "lesson 42" }
  - { what: "the Angular app packed into the same jar (`BOOT-INF/classes/static`)", where: "lesson 41" }
  - { what: "overriding one edition on Spring Boot's list with a property, and a parent of your own that carries the list", where: "lesson 45" }
---

After lesson 07, Ledger's server is built from two modules: the core module, which holds the bank's rules (the officer), and the app module, which holds the web part. Every library the server uses so far arrived through a Spring Boot starter, with a version nobody had to write. This lesson adds the first two libraries from outside Spring. Afterwards, an owner name typed as "  alice SMITH " is stored as "Alice Smith", and the officer refuses a negative opening balance even if the web layer's check of lesson 06 is bypassed. Along the way you learn to read a dependency tree line by line, to say who decided each version, which jars are needed only for tests, and what is really inside the jar you ship. Lesson 02 promised all three.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "libraries",
  "builtThrough": "08",
  "figure": "8.1",
  "caption": "This lesson is about the libraries layer: which jars end up under your code, in which version, and which of them ship.",
  "look": "Look at the arrow from Maven into the libraries layer. Everything in this lesson is about what travels along it: which jars, chosen by whom, and for which moments of the build."
}
```

Figure 8.1 is lesson 00's stack. Your code sits on Spring Boot and Spring Framework, and all of them sit on the crimson layer: jars written by other people. In lesson 02 you saw Maven fill that layer with 34 jars from one line of your POM. This lesson looks at how Maven decides what goes into it.

## Two jobs the officer cannot do yet

Start with what fails. When you press Start lesson, the course adds a test to the core module, `AccountServiceNormalisationTest`. Like the officer's test from lesson 03, it builds the officer by hand with a mock repository.

The test asks two things. Opening an account for "  alice SMITH " must store the owner "Alice Smith". Opening one with a balance of -1.00 must throw an `IllegalArgumentException` whose message mentions the opening balance. Run the tests from the server folder and both fail (excerpt):

```terminal
$ ./mvnw test
[ERROR] Tests run: 2, Failures: 2, Errors: 0, Skipped: 0 … <<< FAILURE! -- in dev.ledger.account.AccountServiceNormalisationTest
[ERROR]   AccountServiceNormalisationTest.negativeOpeningBalancesAreRejectedInTheDomainToo:38
Expecting code to raise a throwable.
[ERROR]   AccountServiceNormalisationTest.ownerNamesAreTrimmedAndCapitalised:33
expected: "Alice Smith"
 but was: "  alice SMITH "
[INFO] BUILD FAILURE
```

The officer stores whatever name it is given, and it accepts any balance. Lesson 06 already refuses a negative balance at the window, through validation on the request. But the clerk's check protects only slips that come through the window; later lessons call `openAccount` from other places too, and a rule about money belongs to the officer. Checking twice, at the window and in the officer's rules, is called defence in depth.

Both jobs are a few lines of plain Java. This lesson does them with two well-known libraries instead, because that is the everyday situation it is about: you need one small thing, a library already does it, and adding the library brings consequences in the build that you should be able to read. The two lines in `openAccount` are:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java (excerpt)
import org.apache.commons.text.WordUtils;                   // from Apache Commons Text
import com.google.common.base.Preconditions;                 // from Google Guava

  public Account openAccount(String ownerName, BigDecimal openingBalance) {
    // Defence in depth: the web layer validates the request, the domain still refuses nonsense.
    Preconditions.checkArgument(openingBalance.signum() >= 0, "openingBalance must not be negative: %s", openingBalance);
    String normalisedOwner = WordUtils.capitalizeFully(ownerName.trim());
    Account account = new Account(normalisedOwner, openingBalance, Instant.now(clock));
    return repository.save(account);
  }
```

The Guava line throws an `IllegalArgumentException` with the given message when its condition is false; the condition says "the balance is not negative".

The Commons Text line makes every word start with a capital and lowers the rest, after plain Java's `trim()` has removed the spaces at both ends. That is all you need to know about either library; their other methods are lookup.

Type those lines before touching any POM and the test run stops earlier, while compiling your own code:

```terminal
[ERROR] …/AccountService.java:[9,31] package org.apache.commons.text does not exist
[ERROR] …/AccountService.java:[10,30] package com.google.common.base does not exist
[ERROR] …/AccountService.java:[42,5] cannot find symbol
[INFO] BUILD FAILURE
```

You have seen this shape in lesson 01 and lesson 02: code mentions a library and no POM names it. The fix is to name both libraries in `ledger-core/pom.xml`. What happens when you do is the rest of the lesson.

## One line in a POM brings a box of boxes

Lesson 02 opened the web starter and found that one line in your POM became 34 jars. Here is the same thing happening from scratch, with a library you can follow to the end.

Picture ordering a part from the supplier's warehouse. The box arrives with a packing list inside, and the list says "this part also needs these two parts". The contractor orders those too, opens their boxes, reads their packing lists, and keeps going until no list names anything new. You ordered one box; your stockroom now has a small tree of them.

In Maven, the packing list is the POM file that sits next to every jar on the shelf (lesson 02 showed one beside the starter). When you add a dependency, Maven downloads its POM, reads that POM's dependencies, downloads theirs, and so on.

The libraries you name in your own POM are your **direct dependencies**. The ones that arrive because a library you named needs them are the transitive dependencies lesson 02 named: a dependency of a dependency.

Here is the start of `ledger-core`'s dependency list after this lesson's change:

```xml apps/ledger-api/ledger-core/pom.xml (excerpt, inside <dependencies>)
    <dependency>
      <groupId>org.apache.commons</groupId>
      <artifactId>commons-text</artifactId>
      <version>1.15.0</version>
    </dependency>
```

That is one product with one edition. Lesson 02's tree command, pointed at the one module as in lesson 07, prints what it turned into:

```terminal
$ ./mvnw -pl ledger-core dependency:tree
[INFO] +- org.apache.commons:commons-text:jar:1.15.0:compile
[INFO] |  \- org.apache.commons:commons-lang3:jar:3.20.0:compile
[INFO] +- com.google.guava:guava:jar:33.8.0-jre:compile
[INFO] |  +- com.google.guava:failureaccess:jar:1.0.3:compile
[INFO] |  +- com.google.guava:listenablefuture:jar:9999.0-empty-to-avoid-conflict-with-guava:compile
[INFO] |  +- org.jspecify:jspecify:jar:1.0.1:compile
[INFO] |  \- com.google.errorprone:error_prone_annotations:jar:2.52.0:compile
```

Indentation is the packing-list chain: a line indented under another arrived because the line above asked for it. `commons-text` asked for `commons-lang3`, a bigger Apache library of general helpers; Guava asked for four small jars of its own. Nothing in Ledger names any of those five.

```diagram
{
  "figure": "8.2",
  "caption": "Two lines in ledger-core's POM become seven jars, because Maven reads each library's own POM and follows it.",
  "look": "Look at the second column: none of those boxes appears in any Ledger POM. commons-lang3, in crimson, is there only because commons-text's packing list names it.",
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

In Python terms, pip does the same: installing the requests package also installs the packages that requests declares. One difference matters below. pip fills one environment for everything, while Maven works out a separate list of jars for each module and for each moment of the build: compiling, testing, running.

That list has a name you will see in error messages. The **classpath** is the list of jars and folders the compiler and the JVM may look in for classes. A class that is not on the classpath does not exist as far as Java is concerned, which is exactly what "package … does not exist" was saying.

### How to read one line of the tree

Lesson 02 showed that each tree line is a set of coordinates with two extra words, and parked the last word. Take one line apart:

| Part | `org.apache.commons:commons-text:jar:1.15.0:compile` |
|---|---|
| groupId (who publishes it) | `org.apache.commons` |
| artifactId (what it is called) | `commons-text` |
| type (what kind of file) | `jar` |
| version (which edition) | `1.15.0` |
| scope (when it is needed) | `compile` |

The scope is the subject of a later section. For now, `compile` means "needed to compile your code and also when it runs", and `test`, which you see under `spring-boot-starter-test`, means "needed only while the tests run".

:::trap A jar on your classpath is not a dependency you declared
`commons-lang3` is on `ledger-core`'s classpath, so code in `ledger-core` could import its classes and it would compile. Do not rely on that. It is there because `commons-text` 1.15.0 happens to need it; a later edition of `commons-text` may stop needing it, and your code would break on an upgrade you did not think touched it. The rule: if your own code imports a class from a library, your POM names that library. Assistants often skip this step because the code compiles without it; when you review their change, compare the imports with the POM.
:::

### Crossing one item off a packing list

Sometimes a packing list names a part you never use. Guava's POM also names `com.google.j2objc:j2objc-annotations`, a jar of markers for a tool that translates Java to Objective-C. Ledger has no use for it, so `ledger-core` crosses it off Guava's list. That is an **exclusion**: a note on one dependency saying "do not follow this one line of its packing list".

```xml apps/ledger-api/ledger-core/pom.xml (excerpt)
    <dependency>
      <groupId>com.google.guava</groupId>
      <artifactId>guava</artifactId>
      <exclusions>
        <exclusion>
          <groupId>com.google.j2objc</groupId>
          <artifactId>j2objc-annotations</artifactId>
        </exclusion>
      </exclusions>
    </dependency>
```

An exclusion names a groupId and an artifactId, never a version: it removes the part whatever edition was asked for. (The `guava` dependency has no `<version>` either. That is not a mistake; the next section explains it.)

```diagram
{
  "figure": "8.3",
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

Without the exclusion the tree really does show `com.google.j2objc:j2objc-annotations:jar:3.1:compile` under guava (we removed it in a scratch copy to see). With it, the jar is gone from the tree and from the packaged application. (Both panels leave out guava's other children to fit.)

The note is attached to one box, and that is its limit. If a library added later also lists `j2objc-annotations` on its own packing list, the part comes back through that path: Maven's documentation says the excluded artifact is not added "by way of the dependency in which the exclusion was declared", and says nothing about other paths. Maven has no global "never this jar".

## One part, one edition: who chooses the version

A tree can reach the same part by two paths that ask for different editions. The JVM can load only one class of a given name, so two editions of the same jar on one classpath would mean whichever happened to come first wins, silently. Maven prevents that: for every artifact it keeps exactly one version. The question is who chooses it.

Picture head office's approved-editions list. It names products and the edition of each that head office has tested together. It orders nothing by itself. But whenever any order, or any supplier's packing list, mentions a product that is on the list, the contractor uses the list's edition, no matter what the order or the packing list said. You name the product; the list supplies the edition.

In Maven that list is a POM section called **`<dependencyManagement>`**. Each entry in it is a groupId, an artifactId and a version, and nothing else: it adds no jar to any classpath. A dependency that names a product on the list may leave out its version, and every transitive request for that product, however deep, gets the list's version too.

You have used one already. In lesson 07 the parent POM got a `<dependencyManagement>` entry for `ledger-core`, so that `ledger-app` could name `ledger-core` without a version. That entry is one line of the list. The list Spring Boot gives you is much longer.

### The list behind the parent: a BOM

Lesson 49 followed Ledger's parent chain: the server's parent POM inherits from Spring Boot's starter parent, whose own parent is `spring-boot-dependencies`. Lesson 02 promised a look at "the list of versions behind the parent", and that last POM is the list.

It is a POM whose only job is to publish a `<dependencyManagement>` section. Such a POM is called a **BOM**, for "bill of materials". The file on your shelf is 3,761 lines long: about 200 lines name version numbers, and the rest is a `<dependencyManagement>` section of 652 entries, 46 of which pull in other projects' lists (Jackson's, JUnit's and so on). Taken together, Spring Boot 4.1.2 fixes the edition of about 1,900 artifacts. That is what lesson 02 meant by "a list of versions that Spring Boot has tested together", and it is why a Spring Boot upgrade is one number in one file.

`commons-lang3` is on the list. Here are its lines in `spring-boot-dependencies-4.1.2.pom` (excerpt):

```xml ~/.m2/repository/org/springframework/boot/spring-boot-dependencies/4.1.2/spring-boot-dependencies-4.1.2.pom (excerpt)
    <commons-lang3.version>3.20.0</commons-lang3.version>
    …
      <dependency>
        <groupId>org.apache.commons</groupId>
        <artifactId>commons-lang3</artifactId>
        <version>${commons-lang3.version}</version>
      </dependency>
```

`commons-text`, by contrast, is not on it. That is why your POM writes its version and why Ledger is responsible for keeping it current.

### Seeing the list at work: "version managed from"

The plain tree hides who decided. Add `-Dverbose` (it asks the tree to show every decision, not only the result) and the `commons-text` branch of `ledger-core`'s tree reads:

```terminal
$ ./mvnw -pl ledger-core dependency:tree -Dverbose
[INFO] +- org.apache.commons:commons-text:jar:1.15.0:compile
[INFO] |  \- org.apache.commons:commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)
```

Read the note as: **`(version managed from X)` means the packing list asked for X, and the approved-editions list set the version printed before it.** Here both are 3.20.0: `commons-text` 1.15.0 asks for 3.20.0, and Spring Boot's list also says 3.20.0. The note records who decided, not that anything changed. Elsewhere in Ledger's tree the numbers differ, and then the list really did override a request:

```terminal
io.micrometer:micrometer-observation:jar:1.17.2:compile (version managed from 1.16.8)
com.fasterxml:classmate:jar:1.7.3:compile (version managed from 1.7.1)
```

Spring Framework asked for micrometer 1.16.8 and Hibernate Validator for classmate 1.7.1; Spring Boot ships 1.17.2 and 1.7.3. This is where the picture needs one honest caveat: the list can force an edition that the supplier who asked never tested against. Spring Boot did test it, which is the point of using Spring Boot's list rather than whatever each library happened to ask for.

:::trap "Managed from" is not "changed from"
Reading `commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)` as "Maven changed the version" sends you looking for a conflict that does not exist. Compare the two numbers: only when they differ did the list override a request. A dependency you declare directly never gets the note in its own module's tree (`guava` in `ledger-core`'s tree has none), because its missing version is filled in from the list before Maven starts following packing lists.
:::

### Without the list: the nearest edition wins

When an artifact is not on any list and two paths ask for different editions, Maven uses a fallback rule the documentation calls **dependency mediation**: the edition named nearest to your project wins. Nearest means fewest steps along the tree from your own POM; at equal distance, the one declared first in the POM wins. Maven never compares the numbers; the newer edition does not win because it is newer.

:::docs https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html
"Maven picks the "nearest definition". … if two dependency versions are at the same depth in the dependency tree, the first declaration wins."
:::

Ledger's tree has no real conflict of this kind, because Spring Boot's list already covers everything that collides there. So we made one, in a scratch copy.

:::worked Nearest, then managed
Guava asks for `failureaccess` 1.0.3. Try two edits in a scratch copy of `ledger-core` and read `./mvnw -pl ledger-core dependency:tree -Dverbose` each time. Edit 1: `ledger-core` declares `failureaccess` 1.0.2 directly. Edit 2: instead, the parent's `<dependencyManagement>` lists `failureaccess` 1.0.2. Which version ships, and what does the tree print?

**Solution.** Count the steps from `ledger-core`, then check the list.

| Edit | Paths to `failureaccess` | Rule that decides | Tree line (real output) |
|---|---|---|---|
| none | guava → 1.0.3 (2 steps) | only one path | `failureaccess:jar:1.0.3:compile` under guava |
| direct, 1.0.2 | direct 1.0.2 (1 step); guava → 1.0.3 (2 steps) | nearest wins | `+- …failureaccess:jar:1.0.2:compile` at the top, and under guava `(…failureaccess:jar:1.0.3:compile - omitted for conflict with 1.0.2)` |
| on the list, 1.0.2 | guava → 1.0.3 (2 steps) | the list wins | `failureaccess:jar:1.0.2:compile (version managed from 1.0.3)` under guava |

Both edits ship 1.0.2, by different rules. The direct declaration won a contest, and the loser stays in the verbose tree in parentheses, marked **omitted for conflict**. The list replaced the request before any contest, and the note records what was asked for. Revert both edits.
:::

```diagram
{
  "figure": "8.4",
  "caption": "The same failureaccess dependency in three snapshots: Guava's request alone, a nearer declaration winning, and the approved-editions list replacing the request.",
  "look": "Look at panel (b) against panel (c): both end at 1.0.2, but in (b) the 1.0.3 request is still in the tree as a loser, while in (c) it was rewritten before resolution and nothing was omitted.",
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

The verbose tree uses one more word you will meet constantly: **omitted for duplicate** means the same artifact at the same version was already placed elsewhere in the tree, so this mention is only a pointer back to it. Duplicates are normal and harmless; most of the parenthesised lines in a verbose tree are duplicates.

:::keyidea The list beats the path
For every artifact, Maven asks in order: is it on an approved-editions list that applies to this project (its own `<dependencyManagement>`, one inherited from a parent, or one imported)? Then that edition, everywhere in the tree. If not, the edition named nearest to your project wins; at equal distance, the one declared first. In a Spring Boot project the first question settles almost every jar.
:::

```diagram
{
  "figure": "8.5",
  "caption": "Version selection is a short decision list, and the first question already settles almost every artifact in a Spring Boot build.",
  "look": "Look at the first layer: in Ledger's tree nearly every line carries \"version managed from\", so the lower two layers decide only the few artifacts that no list names.",
  "type": "stack",
  "width": 468,
  "legend": [
    { "role": "build", "label": "the approved-editions list" },
    { "role": "infra", "label": "mediation" },
    { "line": "muted", "label": "not decided: next rule" }
  ],
  "layers": [
    { "id": "m", "label": "1. Is the artifact on a list?", "sub": "own, inherited or imported", "role": "build", "accent": true },
    { "id": "n", "label": "2. Nearest declaration", "sub": "fewest steps from the project", "role": "infra" },
    { "id": "f", "label": "3. First declared", "sub": "only when depths tie", "role": "infra" }
  ],
  "arrows": [
    { "from": "m", "to": "n", "label": "not on a list", "style": "muted" },
    { "from": "n", "to": "f", "label": "same depth", "style": "muted" }
  ],
  "side": [
    { "layer": "m", "text": "\"version managed from X\"" },
    { "layer": "n", "text": "\"omitted for conflict\"" },
    { "layer": "f", "text": "order in <dependencies>" }
  ]
}
```

:::yourturn Depth and order
No list mentions artifact D. For each tree, which version of D does project A get? (a) A → B → D 2.0 and A → C → E → D 1.0. (b) A → B → D 2.0 and A → C → D 1.0, with B declared before C in A's POM. (c) As (b), and A also declares D 3.0 directly. (d) As (b), and A's parent lists D 1.5 in its `<dependencyManagement>`.
---
(a) 2.0: two steps beat three. (b) 2.0: equal distance, and B's path was declared first. (c) 3.0: one step beats everything; the verbose tree shows 2.0 and 1.0 as `omitted for conflict with 3.0`. (d) 1.5, everywhere: the list is consulted before any distance is counted, and both paths print `D:1.5 (version managed from …)`. None of these answers looks at which number is larger.
:::

### A second list: importing Guava's BOM

Guava is not on Spring Boot's list: the effective POM at lesson 07 (lesson 49's `help:effective-pom`) had 1,913 managed entries and none with the groupId `com.google.guava`. So the `guava` dependency without a version must get its version from somewhere else.

You could write `<version>33.8.0-jre</version>` on the dependency, as `commons-text` does. Google offers a better option: it publishes its own list, `com.google.guava:guava-bom`, which names the edition of each of its Guava artifacts. The obvious way to use a list is to make it your parent, but a POM has exactly one parent, and Ledger's is already Spring Boot's.

So Maven lets you **import** a list instead: copy another supplier's approved-editions list into your own. In the picture, you staple Google's list to head office's. The parent POM gets one entry in its `<dependencyManagement>`:

```xml apps/ledger-api/pom.xml (inside <dependencyManagement><dependencies>, after the ledger-core entry)
      <!-- A second BOM, imported next to Spring Boot's: Guava's versions now flow to every module. -->
      <dependency>
        <groupId>com.google.guava</groupId>
        <artifactId>guava-bom</artifactId>
        <version>33.8.0-jre</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
```

Read the whole entry as "copy the list from `guava-bom` 33.8.0-jre into this one". The last two lines are what make it an import; they are the standard spelling, and you will copy them, not memorise them. This is the only Guava version number in the whole build. While Maven builds the model it replaces the entry with the list's contents; the effective POM afterwards has 1,916 managed entries, three more than before (one per Guava artifact Google lists), and no import line left.

```diagram
{
  "figure": "8.6",
  "caption": "ledger-core's managed versions come from two lists by two routes, inheritance through the parent chain and import into the parent, and merge into one list of 1,916 entries.",
  "look": "Look at the two arrows into the merged list: Spring Boot's list arrives because ledger-api has a parent, Guava's because ledger-api imports it. A project can have only one of the first kind, and any number of the second.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "build", "label": "POM / BOM" },
    { "role": "backend", "label": "module" },
    { "line": "dashed", "label": "inherited" }
  ],
  "nodes": [
    { "id": "sb", "label": "spring-boot-dependencies", "sub": "≈1,900 entries", "x": 0, "y": 0, "w": 220, "h": 44, "role": "build", "mono": true },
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

Why two styles in one POM? `commons-text` is one artifact from a project that publishes no list, so a version on the dependency is the simple answer. Guava publishes a list, and importing it means every Guava artifact any module ever names, and every transitive request for one, gets the same edition from one number.

Lesson 02's trap said "libraries that are not on Spring Boot's list do need a version; lesson 08 shows how to tell". Here is how: leave the version out and run `./mvnw validate`. If no list covers the library, Maven refuses to read the POM at all:

```terminal
[ERROR] 'dependencies.dependency.version' for org.apache.commons:commons-text:jar is missing. @ line 32, column 17
```

That message means "no list names this product, so you must give an edition". If validate is green without a version, some list supplied one, and `dependency:tree` shows which edition.

:::yourturn Removing the import
A teammate deletes the `guava-bom` import from the parent and leaves `guava` without a `<version>` in `ledger-core/pom.xml`. (a) What does `./mvnw validate` print? (b) Name two fixes and what each costs.
---
(a) Maven cannot build the model: `'dependencies.dependency.version' for com.google.guava:guava:jar is missing.` (we checked in a scratch copy). Nothing lists Guava any more, so the declaration has no edition at all. (b) Put `<version>33.8.0-jre</version>` on the dependency: it works, but every module that uses Guava must repeat and update the number, and transitive requests for other Guava artifacts are not covered. Or restore the import: one number for the whole build, and every Guava request is managed.
:::

:::tryit With your assistant: adding a library
**Predict first.** Ask your assistant to "add Apache Commons Text to ledger-core so AccountService can use WordUtils". Before you read the answer, write down what the POM change must look like in this project.

**Where to look.** Check three things. The dependency goes into `ledger-core/pom.xml`, the module whose code imports it, not into `ledger-app` or the parent's `<dependencies>`. It has a `<version>`, because no list covers `commons-text` (an answer without one fails `./mvnw validate` with the message above). And it does not also add `commons-lang3` "to be safe": nothing in Ledger imports it, and Spring Boot's list already decides its edition.
:::

## Who needs the part, and when: scope

Lesson 02 added the test starter with a line it did not explain, `<scope>test</scope>`, and parked the last word of every tree line. They are the same thing.

Not every part is needed at every moment. Think of the inspector who checks the branch before it opens. The inspector's instruments are needed during the inspection and never shipped with the branch; the counters and safes are built in and opened on day one. A dependency's **scope** says which moments of the build need it: compiling your code, running the tests, or running the application. Maven uses it to decide which classpaths the jar is on, and Spring Boot's packager uses it to decide whether the jar ships.

Three scopes cover nearly everything you will write:

| Scope | On the classpath when compiling your code | When running tests | Ships in the runnable jar | In Ledger |
|---|---|---|---|---|
| `compile` (the default, when no scope is written) | yes | yes | yes | `commons-text`, `guava`, the web starter |
| `test` | no (only when compiling tests) | yes | **no** | `spring-boot-starter-test`: JUnit, AssertJ, Mockito |
| `runtime` | no | yes | yes | the database driver H2, in lesson 09 |

`runtime` is for a jar your code never mentions by name but that must be present when the program runs; lesson 09's database driver is the standard example, and lesson 09 uses it. There is also `provided` (on the compile classpath, expected to be supplied by whatever runs the program); no Ledger dependency uses it, so treat it as lookup.

One more marker is not a scope. Lesson 05 added `spring-boot-configuration-processor` with `<optional>true</optional>`, which means "needed to build this module, not passed on to modules that depend on it". Spring Boot 4 also leaves optional dependencies out of the runnable jar, as the jar listing later in this lesson shows.

```diagram
{
  "figure": "8.7",
  "caption": "Each scope is a set of moments when the jar is on the classpath, and only compile and runtime jars are still there when the application ships.",
  "look": "Look at the test row: it ends before the packaging column. JUnit, Mockito and AssertJ exist while ./mvnw test runs and nowhere after.",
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

Scopes also travel, and the rule follows from the picture: one module's inspector instruments are not handed to the next module. `ledger-app` depends on `ledger-core` at `compile` scope, so `ledger-core`'s compile jars (`commons-text`, Guava) reach `ledger-app` as compile jars, and its runtime jars arrive as runtime jars. `ledger-core`'s test jars reach nobody. That is why `ledger-app/pom.xml` declares `spring-boot-starter-test` again for its own tests.

```diagram
{
  "figure": "8.8",
  "caption": "Scopes travel along dependencies: what ledger-core needs to compile or run reaches ledger-app, while ledger-core's test jars stop at its own module.",
  "look": "Look at the dashed edge to junit-jupiter: ledger-app's tests run with their own JUnit, declared in ledger-app's POM. Nothing in ledger-core's test scope is passed on.",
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

:::trap A line's place in the tree is not its only reason to be there
In `ledger-core`'s plain tree, the line for `spring-core` (Spring's own core jar) is printed under the test starter, a test-only branch, yet its last word is `compile`. Nothing is wrong.

That jar is reached by two paths: through the test starter, two steps from `ledger-core`, and through the main starter, much deeper. Maven prints the one copy where the nearest path put it, and gives it the widest scope any path needs. The plain tree shows one place per jar; the verbose tree shows the others as `omitted for duplicate`. When a scope looks wrong for its branch, look for the jar's other paths before you "fix" anything.
:::

:::yourturn Where does H2 go?
Lesson 09 adds the H2 database driver to the core module with runtime scope. (a) Can the officer's class import a class from H2? (b) Is H2 on the classpath when `ledger-core`'s tests run? (c) When `ledger-app`'s tests run? (d) Is it in the runnable jar?
---
(a) No: runtime jars are not on the classpath used to compile your code, which is the point; Ledger's code talks to the database through standard interfaces, never through H2's own classes. (b) Yes: runtime jars are on the test classpath. (c) Yes: `ledger-app` depends on `ledger-core` at compile scope, and a runtime dependency of a compile dependency arrives as runtime. (d) Yes, runtime jars ship. Lesson 09 lets you check every answer with this lesson's commands.
:::

## Inside the runnable jar

Lesson 02 ended with a jar that starts with `java -jar` and described it as a shipping container: the whole fitted-out branch, staff and equipment included, with a foreman who unpacks it on arrival. It parked what the inside looks like. Now that you know which jars belong to which moment, you can open the container and check that only the right ones are in it.

A jar is a zip file, so any zip tool lists it. `unzip -l` prints every entry; grouped by top folder, Ledger's runnable jar after this lesson holds:

| Folder in the jar | What is in it | In the container picture |
|---|---|---|
| `META-INF/MANIFEST.MF` | the label: `Main-Class`, `Start-Class` and where the rest is | the label on the container |
| `org/springframework/boot/loader/` | 113 entries: Spring Boot's **launcher** | the foreman |
| `BOOT-INF/classes/` | `ledger-app`'s own classes and its settings files (`application.yaml`, `application-dev.yaml`) | your own staff |
| `BOOT-INF/lib/` | 46 jars, each still a sealed jar: `ledger-core-0.1.0-SNAPSHOT.jar`, `commons-text-1.15.0.jar`, `guava-33.8.0-jre.jar`, Tomcat, Spring … | the outside agencies' boxes, unopened |

`ledger-core`'s classes are not in `BOOT-INF/classes`. To `ledger-app`, `ledger-core` is a dependency like any other, so it arrives as a jar in `BOOT-INF/lib`, built by the reactor of lesson 07.

The manifest says where everything is (`unzip -p` prints one file from inside the zip; two of these lines you met in lesson 02):

```terminal
$ unzip -p ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar META-INF/MANIFEST.MF
Main-Class: org.springframework.boot.loader.launch.JarLauncher
Start-Class: dev.ledger.LedgerApplication
Spring-Boot-Classes: BOOT-INF/classes/
Spring-Boot-Lib: BOOT-INF/lib/
```

(The real file has a few more lines, such as the Spring Boot version and two index files, `classpath.idx` and `layers.idx`, which record the order of the jars and how to split them for container images. Those are lookup; this course never needs them.)

```diagram
{
  "figure": "8.9",
  "caption": "java -jar reads the label, starts Spring Boot's launcher, and the launcher puts BOOT-INF/classes and every jar in BOOT-INF/lib on the classpath before it calls your main.",
  "look": "Look at the launcher in crimson: the JVM never looks inside BOOT-INF by itself. Without the launcher, the 46 nested jars would be invisible, which is the plain jar's problem from lesson 02.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "infra", "label": "the jar and the JVM" },
    { "role": "backend", "label": "Ledger's code" },
    { "box": "accent", "label": "the launcher" }
  ],
  "nodes": [
    { "id": "jvm", "label": "java -jar", "sub": "the JVM", "role": "infra", "x": 0, "y": 0, "w": 130, "h": 44 },
    { "id": "man", "label": "MANIFEST.MF", "sub": "Main-Class, Start-Class", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 140, "h": 44 },
    { "id": "lau", "label": "JarLauncher", "sub": "boot/loader", "role": "infra", "mono": true, "x": 215, "y": 110, "w": 130, "h": 44, "accent": true },
    { "id": "cls", "label": "BOOT-INF/classes", "sub": "ledger-app's classes", "role": "backend", "mono": true, "x": 390, "y": 40, "w": 130, "h": 44 },
    { "id": "lib", "label": "BOOT-INF/lib", "sub": "46 jars", "role": "infra", "mono": true, "x": 390, "y": 180, "w": 130, "h": 44 },
    { "id": "main", "label": "LedgerApplication", "sub": "main", "role": "backend", "mono": true, "x": 215, "y": 240, "w": 130, "h": 44 }
  ],
  "edges": [
    { "from": "jvm", "to": "man", "label": "reads" },
    { "from": "man", "to": "lau", "label": "starts" },
    { "from": "lau", "to": "cls", "label": "adds" },
    { "from": "lau", "to": "lib", "label": "adds" },
    { "from": "lau", "to": "main", "label": "calls" }
  ]
}
```

Step by step, when you run `java -jar ledger-app-0.1.0-SNAPSHOT.jar`:

| Step | What happens | Who does it |
|---|---|---|
| 1 | The JVM opens the jar and reads `Main-Class` from the manifest | the JVM |
| 2 | It starts `JarLauncher`, the one class it can see at the top of the zip | the JVM |
| 3 | The launcher builds a classpath from `BOOT-INF/classes` and each jar in `BOOT-INF/lib` | Spring Boot's launcher |
| 4 | It reads `Start-Class` and calls `LedgerApplication.main` | the launcher |
| 5 | From here it is lesson 01's start-up: Spring Boot, the container, Tomcat | your code and Spring |

Step 3 is the one the plain JVM cannot do: ordinary Java does not load classes from a jar inside a jar. The launcher exists for that one job.

### What reaches BOOT-INF/lib, and what does not

The scope table predicts what the packager copies in. Checking the prediction against the real jar shows two decisions the table does not mention.

:::worked 53 in, 46 out
Maven's flat list of `ledger-app`'s dependencies (the `dependency:list` job, the tree without its shape) has 53 compile-scope and 33 test-scope artifacts.

Listing the runnable jar's `BOOT-INF/lib` gives 46 jars. Account for the difference.

**Solution.** Compare the two lists name by name.

| Group | Count | In `BOOT-INF/lib`? |
|---|---|---|
| test-scope artifacts (JUnit, Mockito, AssertJ, …) | 33 | none |
| compile-scope artifacts | 53 | 45 of them |
| `spring-boot-configuration-processor` (optional) | 1 of the 53 | no |
| the seven `spring-boot-starter-*` jars | 7 of the 53 | no |
| `spring-boot-jarmode-tools-4.1.2.jar` | not declared anywhere | yes, added by the plugin |

53 − 1 − 7 + 1 = 46. The starters are left out because they are empty: lesson 02 found that the web starter's jar holds no code, only its POM's packing list matters, so there is nothing in them to run. The jarmode-tools jar is a helper Spring Boot adds for tools that take the jar apart (lookup). Present: Ledger's core module, Commons Text with the transitive Commons Lang, and Guava with its helpers. Absent: every testing library, and the excluded `j2objc-annotations`.
:::

```diagram
{
  "figure": "8.10",
  "caption": "The repackage job copies compile and runtime jars into BOOT-INF/lib and leaves out test jars, optional jars and the empty starters.",
  "look": "Look at the test group: its only arrows go to the test classpath. Nothing connects JUnit or Mockito to the jar you ship.",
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

The jar grew. Lesson 02's runnable jar was 19,963,194 bytes with 34 libraries; after lessons 03 to 08 it is 25,732,814 bytes with 46. Guava alone accounts for a good part of the difference, which is a fair reminder that "add a library for one method" has a size cost too.

:::tryit Read the box before you ship it
**Predict first.** After the task, step 10 of the recipe package the jar and list the library lines inside it.

Before it prints, write down for four names whether they will be there: `commons-lang3`, which no Ledger POM names; JUnit; `j2objc-annotations`; the web starter.

**Where to look.** The four names in the listing. `commons-lang3-3.20.0.jar` is there: it is a compile-scope transitive dependency, and transitive jars ship like direct ones. JUnit is not (test scope), `j2objc-annotations` is not (excluded), and no `spring-boot-starter-*` jar is there (empty).
:::

## Your task

:::recipe Add two libraries to the officer, then read the tree and the jar
Work in `practice/` with the IDE tab's terminal.

1. Start the lesson: open the Build tab and press **Start lesson**. This adds `ledger-core/src/test/java/dev/ledger/account/AccountServiceNormalisationTest.java`, a course-owned test you read but never edit.

2. Move into the server folder, where every command below runs:

   ```bash
   cd apps/ledger-api
   ```

3. Run `./mvnw test`. It runs every module's tests; expect two failures in the new test and a failed build, as shown at the start of the lesson.

4. In `ledger-core/src/main/java/dev/ledger/account/AccountService.java`, add the two imports after the other imports:

   ```java
   import org.apache.commons.text.WordUtils;
   import com.google.common.base.Preconditions;
   ```

   and replace the body of `openAccount` with:

   ```java
       // Defence in depth: the web layer validates the request, the domain still refuses nonsense.
       Preconditions.checkArgument(openingBalance.signum() >= 0, "openingBalance must not be negative: %s", openingBalance);
       String normalisedOwner = WordUtils.capitalizeFully(ownerName.trim());
       Account account = new Account(normalisedOwner, openingBalance, Instant.now(clock));
       return repository.save(account);
   ```

   This is the officer's new rule and its tidy owner name.

5. Run `./mvnw test` again. Expect a compile error, `package org.apache.commons.text does not exist`: the code names libraries no POM names yet.

6. In the parent POM, `pom.xml`, inside `<dependencyManagement>` → `<dependencies>`, after the `ledger-core` entry, add the import of Guava's list:

   ```xml apps/ledger-api/pom.xml
         <dependency>
           <groupId>com.google.guava</groupId>
           <artifactId>guava-bom</artifactId>
           <version>33.8.0-jre</version>
           <type>pom</type>
           <scope>import</scope>
         </dependency>
   ```

   This staples Google's approved-editions list to Spring Boot's.

7. In `ledger-core/pom.xml`, inside `<dependencies>`, right after the `spring-boot-starter` dependency, add:

   ```xml apps/ledger-api/ledger-core/pom.xml
       <dependency>
         <groupId>org.apache.commons</groupId>
         <artifactId>commons-text</artifactId>
         <version>1.15.0</version>
       </dependency>

       <dependency>
         <groupId>com.google.guava</groupId>
         <artifactId>guava</artifactId>
         <exclusions>
           <exclusion>
             <groupId>com.google.j2objc</groupId>
             <artifactId>j2objc-annotations</artifactId>
           </exclusion>
         </exclusions>
       </dependency>
   ```

   This names both libraries: `commons-text` with its edition, because no list covers it; `guava` without one, because the imported list does, and with one packing-list line crossed off.

8. Run `./mvnw test`. Expect `BUILD SUCCESS`; the earlier lessons' tests still pass (`"Alice"` stays `"Alice"`).

9. Run `./mvnw -pl ledger-core dependency:tree -Dverbose` and find the line `org.apache.commons:commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)`. This shows the transitive jar and who chose its edition.

10. Build the runnable jar, then list the libraries inside it (the second command lists the names in the zip and keeps the library lines):

    ```bash
    ./mvnw package
    unzip -Z1 ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar | grep BOOT-INF/lib/
    ```

    Check the four names from the Try it.

11. Press **Check my work** at the top of the lesson (from a terminal: `npm run check -- 08` in the course folder). The checks run the two lesson-08 tests, read `ledger-app`'s verbose tree (commons-text at compile scope, commons-lang3 at the managed 3.20.0, a Guava version from the imported list, no `j2objc-annotations`), read the two POMs, then package and look inside `BOOT-INF/lib` for `commons-text` and for test jars that should not be there.
:::

## Takeaways

1. A dependency is a box with a packing list: Maven reads each library's own POM and follows it, so a few lines in your POM become a tree of transitive jars, and `dependency:tree` shows that tree with each jar's coordinates, version and scope.
2. Each artifact gets one version: if an approved-editions list applies (`<dependencyManagement>`, inherited like Spring Boot's BOM or imported like Guava's), its edition wins everywhere and the verbose tree says "version managed from"; otherwise the nearest declaration wins.
3. Scope says which moments need a jar: `compile` and `runtime` jars ship in `BOOT-INF/lib` of the runnable jar, next to your classes in `BOOT-INF/classes` and Spring Boot's launcher that loads them; `test` jars never leave the inspection.

## Suggested reading

- [Maven — Introduction to the dependency mechanism](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html): transitive dependencies, mediation, the scope table, dependency management and importing a BOM. Read it now as a recap; the scope table there includes the two scopes this lesson left as lookup.
- [Maven — Optional dependencies and exclusions](https://maven.apache.org/guides/introduction/introduction-to-optional-and-excludes-dependencies.html): what `<optional>` and `<exclusions>` do, and their limits.
- [Maven Dependency Plugin — dependency:tree](https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html): the options of the command you used; `verbose` and `outputFile` are the useful ones.
- [Spring Boot — Dependency management](https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.dependency-management): Spring Boot's own description of the curated list behind the parent.
- [Spring Boot Maven Plugin — Using the plugin](https://docs.spring.io/spring-boot/maven-plugin/using.html): inheriting the parent versus importing Spring Boot's BOM; skip the configuration details.
- [Spring Boot Maven Plugin — Packaging executable archives](https://docs.spring.io/spring-boot/maven-plugin/packaging.html): what `repackage` puts in `BOOT-INF/lib`.
