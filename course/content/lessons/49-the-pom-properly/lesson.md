---
id: "49"
slug: "49-the-pom-properly"
title: "The POM, properly: parents and inheritance, the wrapper, and plugins bound to phases"
phase: 1
minutes: 75
format: 3
concepts:
  - { name: "Maven — Introduction to the POM", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html" }
  - { name: "Maven — POM Reference (Inheritance, Plugin Management)", url: "https://maven.apache.org/pom.html" }
  - { name: "Maven — Introduction to the build lifecycle", url: "https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html" }
  - { name: "Maven Wrapper", url: "https://maven.apache.org/wrapper/" }
  - { name: "Maven Enforcer — Require Java Version", url: "https://maven.apache.org/enforcer/enforcer-rules/requireJavaVersion.html" }
  - { name: "Spring Boot Maven Plugin — Inheriting the starter parent", url: "https://docs.spring.io/spring-boot/maven-plugin/using.html" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/.mvn/wrapper/maven-wrapper.properties"
prereqs: ["02"]
figures: 8
deferred:
  - { what: "the `<modules>` list, the reactor, and `-pl` in commands", where: "lesson 07" }
  - { what: "the list of library versions behind the parent (`spring-boot-dependencies` as a BOM, `<dependencyManagement>`)", where: "lesson 08" }
  - { what: "the `install` and `deploy` phases used for real, and releasing a SNAPSHOT as a fixed version", where: "lesson 42" }
  - { what: "a parent POM of your own, published and shared by several projects", where: "lesson 45" }
  - { what: "writing a new `<execution>` from scratch (code generation bound to a phase)", where: "lesson 24" }
  - { what: "reading a failed build systematically, Maven's `-e` and `-X` switches", where: "lesson 43" }
---

After lesson 02, Ledger's server builds, tests and packs itself into a jar that starts with plain Java. Two promises are still open from that lesson and the one before it: you have used a scaffold nobody explained (two POM files that each name a "parent", and a launcher called `./mvnw`), and you have watched plugins do every job of the build without being told how a job gets attached to a phase. This lesson reads the scaffold properly. It ends with a real diagnosis: the server's POM now contains a rule that is supposed to stop the build on an old Java, the build is green, and the rule has never once run. By the end you will know why, and you will have made it run.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "maven",
  "builtThrough": "49",
  "figure": "49.1",
  "caption": "This lesson stays in the crimson box beside the stack: Maven, the plan it reads, and the workers it sends to each phase.",
  "look": "Look at what does not change: no layer of the stack is touched. Everything in this lesson happens before the program runs, which is why a mistake here can hide behind a green build."
}
```

Figure 49.1 is the same stack as in lessons 00 to 02. Maven is still beside it, the contractor who fits out the branch before it opens. Lesson 02 showed the contractor at work: the plan says what, the contractor knows how, the phases come in a fixed order, and tradespeople (plugins) do the jobs. This lesson looks at three things lesson 02 had to take on trust: where the plan's missing lines come from, which contractor actually turns up, and how a tradesperson ends up booked into a phase.

## A rule that never runs

Start with the symptom, because it is the reason for everything else in this lesson. When you press Start lesson, the course adds a block to the server's outer POM, `apps/ledger-api/pom.xml`. Its comment says what it is for:

```xml apps/ledger-api/pom.xml (the given block, at the end of the file)
  <build>
    <pluginManagement>
      <plugins>
        <!-- The build must run on Java 21 or newer. This rule is meant to check that on every build. -->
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
    </pluginManagement>
  </build>
```

Do not read it line by line yet. Read it as one sentence: "use a plugin called the **enforcer**, whose job is to stop the build when a rule is broken, and give it one rule: Java must be version 21 or newer". Ledger is built for Java 21 (lesson 01 said so), so a build on Java 17 should fail at once with a clear message instead of failing later with a confusing one.

Now run the earliest phase there is, `validate`, in the server folder (output cut to the lines that matter):

```terminal
$ ./mvnw validate
[INFO] Reactor Build Order:
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger App                                                         [jar]
[INFO] -----------------------< dev.ledger:ledger-api >------------------------
[INFO] Building Ledger API (parent) 0.1.0-SNAPSHOT                        [1/2]
[INFO] -----------------------< dev.ledger:ledger-app >------------------------
[INFO] Building Ledger App 0.1.0-SNAPSHOT                                 [2/2]
[INFO] BUILD SUCCESS
```

Lesson 02 taught you how to read this: every job that runs announces itself with a `---` line. There is not one. Maven built both parts of the server (the reactor lines belong to lesson 07), did nothing in either, and said `BUILD SUCCESS`. The rule was written, and nothing checked anything.

That is the most dangerous kind of build result: green, and empty. To explain it you need three ideas, in this order. Where a POM's content really comes from (its parents). Which program reads it (the wrapper). And how a job gets into a phase, including the difference between a plugin that is described and a plugin that is booked. The diagnosis at the end uses all three.

## The standard opening, read once

Lesson 02 asked you to treat the first five lines of every POM like `public static void main` and promised to say what they are. Here they are, from the outer POM:

```xml apps/ledger-api/pom.xml (lines 1-5)
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
```

The first line says "this file is XML, in UTF-8". The `<project …>` line opens the POM and points at the official description of which elements a POM may contain; Maven does not need it, but your editor uses it to offer completions and to underline a misspelt element before you ever run a build. `<modelVersion>4.0.0</modelVersion>` says which edition of the POM format the file is written in. The POM reference is blunt about it: 4.0.0 "is currently the only supported POM version, and is always required."

That is all there is to them. You copy them, you never change them, and when an assistant writes a new POM you check only that they are present. The interesting part of a POM starts after them.

## Why the server has two POM files

Lesson 01 noticed two `pom.xml` files and lesson 02 noticed that the inner one, `ledger-app/pom.xml`, is short and says almost nothing about versions or Java. Both facts have one cause.

Think of head office's standard plan for a branch. It says the things every branch has: the opening hours, the brand of safe, the standard window layout. A branch's own plan does not repeat any of that. It says "as head office's plan, except: three windows instead of two". To know what the branch actually gets, you read head office's plan and lay the branch's changes over it, line by line, the branch's line winning wherever both say something.

A POM works the same way. The `<parent>` block names another POM, the plan this one builds on. The POM that contains the block **inherits** everything that parent says, and may override any of it.

Ledger has a chain of these, and the chain is longer than the two files you can see.

```diagram
{
  "figure": "49.2",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "caption": "Ledger's inner POM sits at the bottom of a five-level chain of parents, and almost everything it knows is written in POMs you never edit.",
  "look": "Look at the two green boxes at the bottom: those are the only files in your repository. The three above them were downloaded to your shelf, or are built into Maven itself, and the crimson one is the file that holds this lesson's rule.",
  "legend": [
    { "role": "build", "label": "a POM you inherit (not in your repository)" },
    { "role": "backend", "label": "a POM in your repository" },
    { "box": "dashed", "label": "built into Maven, never named" }
  ],
  "root": { "label": "Super POM", "sub": "built into Maven", "role": "build", "dashed": true, "children": [
    { "label": "spring-boot-dependencies", "sub": "versions for ~1,900 libraries", "role": "build", "mono": true, "children": [
      { "label": "spring-boot-starter-parent", "sub": "Java 17 default · plugin settings", "role": "build", "mono": true, "children": [
        { "label": "ledger-api", "sub": "apps/ledger-api/pom.xml", "role": "backend", "mono": true, "accent": true, "children": [
          { "label": "ledger-app", "sub": "ledger-app/pom.xml", "role": "backend", "mono": true }
        ] }
      ] }
    ] }
  ] }
}
```

Read it from the bottom up, the way Maven does.

- **`ledger-app`** is the inner file, the part that holds your Java code. Its `<parent>` is `ledger-api`.
- **`ledger-api`** is the outer file. It describes the server as a whole: Ledger's own coordinates, the Java version, the list of parts it is made of. It builds no jar of its own (its `<packaging>pom</packaging>` line says "this project only holds settings for others"). Its `<parent>` is Spring Boot's.
- **`spring-boot-starter-parent`** is published by the Spring Boot team. It says things like "compile for Java 17 unless told otherwise", "files are UTF-8", and, as you will see, how several plugins should be set up.
- **`spring-boot-dependencies`** is its parent: the list of versions for about 1,900 libraries that Spring Boot has tested together. This is where the missing version of your web starter came from in lesson 02. Lesson 08 opens the list.
- The **Super POM** is built into Maven and is the parent of every POM, whether it says so or not. It is where `src/main/java` and the address of Maven Central come from, the "Maven knows how" of lesson 02.

So why two files of your own, instead of one? Because the server will not stay one part. Lesson 07 splits it into several modules, and every one of them needs the same coordinates, the same Java version and the same rules. Those go once in the outer file, and each module's file says only what is special about it. Today there is one module and the split looks like overkill; it is the shape the project will need. How the outer file lists its modules, and how Maven builds them in order, is lesson 07's subject.

If you know Python classes, you already know the rule Maven uses to combine the chain:

```python
class SpringBootStarterParent:
    java_version = 17
    @property
    def compiler_release(self): return self.java_version   # written once, in the parent

class LedgerApi(SpringBootStarterParent):
    java_version = 21                                       # Ledger's one override

LedgerApi().compiler_release   # 21: the lookup happens late, and finds the child's value
```

Maven does the same with its settings, which a POM calls properties. The starter parent really is written like the Python above: one property says Java is 17, and the property the compiler reads is written as a reference to it, `${java.version}`, which Maven fills in only after the whole chain has been merged. Ledger's outer POM sets the Java property to 21, and so the compiler is told 21 without any Ledger file mentioning the compiler.

```diagram
{
  "figure": "49.3",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A child overrides one value, and a setting written in the parent picks it up, because references like `${java.version}` are filled in after the merge.",
  "look": "Look at `maven.compiler.release` in all three panels: Ledger never edits it, yet it reads 21 in (c). The only box that changes between (a) and (b) is `java.version`.",
  "legend": [
    { "role": "build", "label": "set by spring-boot-starter-parent" },
    { "role": "backend", "label": "set by ledger-api" }
  ],
  "panels": [
    { "title": "(a) after reading spring-boot-starter-parent", "spec": { "type": "boxes",
      "nodes": [
        { "id": "jv", "label": "java.version = 17", "role": "build", "mono": true, "x": 0, "y": 0, "w": 190, "h": 40 },
        { "id": "rel", "label": "maven.compiler.release", "sub": "= ${java.version}", "role": "build", "mono": true, "x": 290, "y": 0, "w": 230, "h": 40 }
      ],
      "edges": [ { "from": "rel", "to": "jv", "label": "refers to", "style": "muted" } ]
    } },
    { "title": "(b) after laying ledger-api over it: the child wins", "spec": { "type": "boxes",
      "nodes": [
        { "id": "jv", "label": "java.version = 21", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 0, "w": 190, "h": 40 },
        { "id": "rel", "label": "maven.compiler.release", "sub": "= ${java.version}", "role": "build", "mono": true, "x": 290, "y": 0, "w": 230, "h": 40 }
      ],
      "edges": [ { "from": "rel", "to": "jv", "label": "refers to", "style": "muted" } ]
    } },
    { "title": "(c) after the references are filled in", "spec": { "type": "boxes",
      "nodes": [
        { "id": "jv", "label": "java.version = 21", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 190, "h": 40 },
        { "id": "rel", "label": "maven.compiler.release", "sub": "= 21", "role": "build", "mono": true, "accent": true, "x": 290, "y": 0, "w": 230, "h": 40 }
      ]
    } }
  ]
}
```

### The effective POM: the plan Maven actually uses

Maven never builds from the file you wrote. It walks the chain to the top, merges everything downward, the lower POM winning wherever two say the same thing, and builds from the result. That merged plan is called the **effective POM**, and Maven will print it for you. The command below writes the outer POM's merged plan to a file in `target`; treat the whole line as "show me the plan Maven really uses for the parent", and look its options up when you need different ones:

```terminal
$ ./mvnw -q -N help:effective-pom -Doutput=target/effective-pom.xml
$ wc -l pom.xml target/effective-pom.xml
      58 pom.xml
   10426 target/effective-pom.xml
```

Fifty-eight lines written, 10,426 lines used. Almost all of the difference is the version list from `spring-boot-dependencies` and the plugin settings from the starter parent. You will not read the effective POM top to bottom. You search it, the way you search a log, for the one thing you have a question about. That is exactly how this lesson's diagnosis will go.

:::keyidea Maven builds the effective POM, not your file
A POM inherits from its parent, which inherits from its own, up to the Super POM built into Maven. Maven merges the chain into one plan, the effective POM, with the lowest file winning, and builds from that. When the build does something no line of yours asked for, or ignores a line you wrote, search the effective POM before you stare at your file.
:::

:::yourturn Where does it come from?
For each value, name the POM in Figure 49.2 where it is written. (a) The group of `ledger-app`, which its own file never states. (b) The compiler's Java level, 21. (c) The version 4.1.2 of the web starter, which your POM names without a version.
---
(a) `ledger-api`. A child inherits its parent's group and version; only its name, the `artifactId`, must be its own, because that is what makes it a different project.

(b) The setting is written in `spring-boot-starter-parent`, as a reference; the number 21 comes from `ledger-api`, which overrides the starter parent's 17 (Figure 49.3).

(c) `spring-boot-dependencies`, the version list two levels up. Lesson 08 shows how that list is consulted.
:::

## Where Maven finds a parent: `<relativePath>`

A `<parent>` block names the parent by its coordinates, the three-part catalogue number from lesson 02. Coordinates say *which* POM, not *where* it is, so Maven has to find it. Here are the two `<parent>` blocks side by side:

```xml ledger-app/pom.xml (excerpt)
  <parent>
    <groupId>dev.ledger</groupId>
    <artifactId>ledger-api</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <relativePath>../pom.xml</relativePath>
  </parent>
```

```xml apps/ledger-api/pom.xml (excerpt)
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.1.2</version>
    <relativePath/> <!-- look the parent up in the repository, not on disk -->
  </parent>
```

`<relativePath>` is a hint: "before searching the shelf and the warehouse, look in this file on disk". The inner POM's hint is `../pom.xml`, the file one folder up, which is where its parent really lives.

The outer POM's hint is empty, written `<relativePath/>`, which means "do not look on disk at all; this parent only ever comes from a repository". Spring Boot's parent is never a file in your project; lesson 02's first build downloaded it to your shelf like any jar.

There is one condition on the hint, and it is the part that bites. Maven uses the file at the hint only if its coordinates match the `<parent>` block exactly, all three parts. A file in the right place with the wrong version is treated as no file at all.

:::worked One character breaks the parent
In `ledger-app`'s `<parent>` block, change the version's `0.1.0` to `0.2.0` and run the build again. Where does Maven look, and what does it print?

**Solution.** Follow the search for `dev.ledger:ledger-api:0.2.0-SNAPSHOT`:

| Try | Where | What is there | Result |
|---|---|---|---|
| 1 | `../pom.xml`, the hint | `ledger-api`, version `0.1.0-SNAPSHOT` | versions differ: refused |
| 2 | `~/.m2/repository/dev/ledger/ledger-api/0.2.0-SNAPSHOT/` | nothing | not found |
| 3 | Maven Central | nothing; nobody published it | not found |

When we ran it, Maven printed (shortened):

```terminal
[ERROR] The project dev.ledger:ledger-app:0.2.0-SNAPSHOT (…/ledger-app/pom.xml) has 1 error
[ERROR]   Non-resolvable parent POM for dev.ledger:ledger-app:0.2.0-SNAPSHOT: … Could not find artifact dev.ledger:ledger-api:pom:0.2.0-SNAPSHOT and 'parent.relativePath' points at wrong local POM @ line 8, column 11
```

Two details are worth reading. The child already calls itself `0.2.0-SNAPSHOT`: it takes its own version from what it believes its parent is. And the message names the real cause at its end: the hint pointed at a POM, and it was the wrong one. Put the version back before you continue (`git checkout -- ledger-app/pom.xml`).
:::

```diagram
{
  "figure": "49.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "`<relativePath>` only says where to look first; a POM found there is used only if all three coordinates match.",
  "look": "Look at the crimson arrow in (b): Maven reached the right file and refused it. With nothing in the repositories either, a one-character typo shows up as a missing parent, not as a visible mismatch.",
  "legend": [
    { "role": "backend", "label": "Ledger's POMs" },
    { "role": "infra", "label": "repositories" },
    { "role": "failure", "label": "build stops" }
  ],
  "panels": [
    { "title": "(a) parent version 0.1.0-SNAPSHOT", "spec": { "type": "boxes",
      "nodes": [
        { "id": "child", "label": "ledger-app", "sub": "parent ledger-api 0.1.0-SNAPSHOT", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
        { "id": "par", "label": "../pom.xml", "sub": "ledger-api 0.1.0-SNAPSHOT", "role": "backend", "mono": true, "x": 320, "y": 0, "w": 200, "h": 44 }
      ],
      "edges": [ { "from": "child", "to": "par", "label": "match" } ]
    } },
    { "title": "(b) parent version 0.2.0-SNAPSHOT", "spec": { "type": "boxes",
      "nodes": [
        { "id": "child", "label": "ledger-app", "sub": "parent ledger-api 0.2.0-SNAPSHOT", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
        { "id": "par", "label": "../pom.xml", "sub": "ledger-api 0.1.0-SNAPSHOT", "role": "backend", "mono": true, "x": 320, "y": 0, "w": 200, "h": 44 },
        { "id": "repo", "label": "~/.m2 and Central", "sub": "no 0.2.0-SNAPSHOT", "role": "infra", "x": 320, "y": 84, "w": 200, "h": 44 },
        { "id": "err", "label": "Non-resolvable parent POM", "role": "failure", "x": 0, "y": 84, "w": 220, "h": 44 }
      ],
      "edges": [
        { "from": "child", "to": "par", "label": "refused", "style": "accent", "step": 1 },
        { "from": "par", "to": "repo", "step": 2 },
        { "from": "repo", "to": "err", "label": "nothing", "step": 3 }
      ]
    } }
  ]
}
```

:::trap An empty relativePath is not a missing relativePath
Leaving the element out does not mean "no hint". Without it, Maven assumes `../pom.xml`; with an empty `<relativePath/>`, Maven 3 skips the disk and goes straight to the repositories. Today, deleting the outer POM's empty element changes nothing you can see, because there is no POM in `apps/`. The day someone puts an unrelated `pom.xml` there, every build starts warning that `'parent.relativePath' … points at …` the wrong POM before falling back to the repository. If an assistant "tidies up" the empty element, put it back.
:::

### SNAPSHOT: a version still being worked on

Every coordinate in this section carried the version `0.1.0-SNAPSHOT`, and lesson 02 promised to say what the word promises. Maven's own guide puts it in one sentence: a SNAPSHOT version "refers to the 'latest' code along a development branch, and provides no guarantee the code is stable or unchanging", while a version without the suffix, a **release**, is unchanging.

In the branch picture, a SNAPSHOT is the plan still on the drafting table: anyone who asks for it gets today's draft, and tomorrow's may differ. A release is a plan that has been signed and filed; edition 4.1.2 of Spring Boot's parent will be the same file forever, which is what makes it safe for you to build on. That is why every Spring Boot coordinate you have used is a release, and Ledger's own is a SNAPSHOT: Ledger is the thing being drafted. Lesson 42 turns Ledger into its first release, and only then does the difference start to matter in practice.

## The project carries its own Maven: the wrapper

The POMs pin the Spring Boot version and the Java version. They do not pin the program that reads them, and Maven versions differ in their defaults and in the plugin versions they bring. A README that says "install Maven 3.9.15 first" fails the way such sentences always fail: a teammate has 3.8.1, and the build behaves differently on their laptop for reasons nobody can see.

So the plan comes with a note stapled to it, naming the exact contractor to hire and where to call them from. That is the **Maven Wrapper**: a small script committed next to the POM, `mvnw`, plus a three-line file that names one Maven version:

```properties apps/ledger-api/.mvn/wrapper/maven-wrapper.properties
wrapperVersion=3.3.4
distributionType=only-script
distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.15/apache-maven-3.9.15-bin.zip
```

The last line is the whole pin: the address of Maven 3.9.15 on Maven Central. The other two lines describe the wrapper itself and are lookup. If you know Python, this is a `.python-version` file whose tool downloads the interpreter for you.

When you type `./mvnw`, the script reads that address, looks for that Maven in a folder on your machine, downloads it there once if it is missing (a 9 MB zip), and then runs it with whatever you typed after `./mvnw`. Every later run finds it already there.

```diagram
{
  "figure": "49.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "`./mvnw` downloads the pinned Maven once per machine and runs that copy every time, so git holds two scripts and a text file instead of Maven itself.",
  "look": "Look at the crimson arrow in (a): the download is the only step missing from (b). Reading the pin and running the pinned Maven happen on every run.",
  "legend": [
    { "role": "build", "label": "Maven and its launcher" },
    { "role": "infra", "label": "files and repositories" },
    { "box": "dashed", "label": "not used on this run" }
  ],
  "panels": [
    { "title": "(a) first run on a machine", "spec": { "type": "boxes",
      "nodes": [
        { "id": "mvnw", "label": "./mvnw", "sub": "in git", "role": "build", "mono": true, "x": 0, "y": 0, "w": 150, "h": 42 },
        { "id": "props", "label": "maven-wrapper.properties", "sub": "in git", "role": "infra", "mono": true, "x": 300, "y": 0, "w": 220, "h": 42 },
        { "id": "central", "label": "Maven Central", "sub": "apache-maven-3.9.15-bin.zip", "role": "infra", "x": 0, "y": 92, "w": 200, "h": 42 },
        { "id": "dists", "label": "~/.m2/wrapper/dists/", "sub": "apache-maven-3.9.15", "role": "infra", "mono": true, "x": 300, "y": 92, "w": 220, "h": 42 },
        { "id": "mvn", "label": "Maven 3.9.15", "sub": "reads pom.xml", "role": "build", "x": 300, "y": 184, "w": 220, "h": 42 }
      ],
      "edges": [
        { "from": "mvnw", "to": "props", "label": "reads the pin", "step": 1 },
        { "from": "mvnw", "to": "central", "label": "download", "style": "accent", "step": 2 },
        { "from": "central", "to": "dists", "label": "unpack", "step": 3 },
        { "from": "dists", "to": "mvn", "label": "runs it", "step": 4 }
      ]
    } },
    { "title": "(b) every later run", "spec": { "type": "boxes",
      "nodes": [
        { "id": "mvnw", "label": "./mvnw", "sub": "in git", "role": "build", "mono": true, "x": 0, "y": 0, "w": 150, "h": 42 },
        { "id": "props", "label": "maven-wrapper.properties", "sub": "in git", "role": "infra", "mono": true, "x": 300, "y": 0, "w": 220, "h": 42 },
        { "id": "central", "label": "Maven Central", "sub": "not contacted", "role": "infra", "dashed": true, "x": 0, "y": 92, "w": 200, "h": 42 },
        { "id": "dists", "label": "~/.m2/wrapper/dists/", "sub": "already there", "role": "infra", "mono": true, "x": 300, "y": 92, "w": 220, "h": 42 },
        { "id": "mvn", "label": "Maven 3.9.15", "sub": "reads pom.xml", "role": "build", "x": 300, "y": 184, "w": 220, "h": 42 }
      ],
      "edges": [
        { "from": "mvnw", "to": "props", "label": "reads the pin", "step": 1 },
        { "from": "mvnw", "to": "dists", "label": "finds it", "step": 2 },
        { "from": "dists", "to": "mvn", "label": "runs it", "step": 3 }
      ]
    } }
  ]
}
```

Two more files belong to the same family. `mvnw.cmd` is the same script for Windows.

The other is `.mvn/maven.config`, which holds options Maven adds to every command typed in this project. Ledger's has one, which hides the download progress bars that would otherwise fill the log.

Your machine downloaded Maven 3.9.15 the first time anything ran `./mvnw`, which was lesson 00's readiness check.

:::tryit Find the Maven you are really running
**Predict first.** In `apps/ledger-api`, run `./mvnw -v`. Which line of its output proves that the wrapper's Maven is running, and not one installed on your system?

**Where to look.** The `Maven home:` line. On our machine it read `Maven home: ~/.m2/wrapper/dists/apache-maven-3.9.15/9925cc1d` (shortened), under `Apache Maven 3.9.15`. A system Maven would name its own folder instead (Homebrew's, on a Mac). That wrapper folder holds one complete Maven per pinned version, shared by every project on the machine, like the shelf in lesson 02.
:::

:::trap ./mvnw is not a command on your PATH
`./mvnw` means "the file `mvnw` in this folder". The wrapper lives in `apps/ledger-api`, not at the top of your copy of Ledger, so from the top the shell answers that there is no such file. Change into `apps/ledger-api` first.

And once the wrapper exists, type `./mvnw`, never plain `mvn`: a plain `mvn` runs whatever Maven happens to be installed, which is the problem the wrapper exists to remove.
:::

:::keyidea Pin the tool as well as the parts
A build is reproducible only when everything that reads the plan is pinned too. The POMs pin Spring Boot and Java; `maven-wrapper.properties` pins Maven itself, and `./mvnw` fetches and runs exactly that version on every machine.
:::

## Every phase's work is a plugin goal

Back to the contractor's schedule. Lesson 02 drew the phases as slots and the plugins as the tradespeople sent to fill them, and promised to say which plugin fills which slot. Maven's word for one job of one plugin is a **goal**: what lesson 02 called a job.

You have been writing goals since lesson 01. `spring-boot:run` is the plugin's short name, a colon, and the goal; the same plugin has a second goal, the `repackage` of lesson 02.

A phase does nothing by itself. It is an empty slot, and the work done "in" it is whichever goals are **bound** to it. Some bindings come with Maven: for a project that produces a jar, Maven already knows that the compile phase runs the compiler's `compile` goal, and so on. You can ask Maven for that default table. The command below asks the help plugin to describe the `package` phase for `ledger-app`; the answer lists every phase of the lifecycle and what Maven binds to it by default (excerpt; the version numbers it prints are Maven's own defaults, and Spring Boot's parent replaces them with newer ones, which is what the build log shows):

```terminal
$ ./mvnw -pl ledger-app help:describe -Dcmd=package
* validate: Not defined
* initialize: Not defined
* process-resources: org.apache.maven.plugins:maven-resources-plugin:…:resources
* compile: org.apache.maven.plugins:maven-compiler-plugin:…:compile
* process-test-resources: org.apache.maven.plugins:maven-resources-plugin:…:testResources
* test-compile: org.apache.maven.plugins:maven-compiler-plugin:…:testCompile
* test: org.apache.maven.plugins:maven-surefire-plugin:…:test
* package: org.apache.maven.plugins:maven-jar-plugin:…:jar
* verify: Not defined
* install: org.apache.maven.plugins:maven-install-plugin:…:install
* deploy: org.apache.maven.plugins:maven-deploy-plugin:…:deploy
```

Each line is a phase, then the goal bound to it, written as the plugin's full coordinates and the goal after the last colon. You have met almost all of them in lesson 02's log. The full list has 23 phases; the ones cut from the excerpt are all "Not defined" for a jar. A few of the phases that were only names until now:

- **`validate`** is the very first phase: "check the project is correct before doing anything". Look at its line. Maven binds nothing to it. On its own it is an empty slot.
- **`verify`** comes after `package` and is where checks on the packed result go; Ledger binds nothing to it.
- **`install`** copies the finished jar onto your own shelf, `~/.m2/repository`, so that other projects on your machine can use it as a dependency. Ledger never needs that; you will not run it in this course.
- **`deploy`** uploads the jar to a shared repository, a company's own warehouse. That is lesson 42.

```diagram
{
  "figure": "49.6",
  "type": "boxes",
  "width": 520,
  "caption": "A phase is a slot and does nothing by itself: the work is whichever plugin goals are bound to it, and for a jar Maven binds nothing at all to validate.",
  "look": "Look at the crimson slot at the top. `./mvnw validate` ran exactly the goals bound there, which is none, and that is why this lesson's first build printed no `---` line and still said BUILD SUCCESS.",
  "legend": [
    { "role": "build", "label": "a phase (slot)" },
    { "role": "infra", "label": "a goal bound to it" },
    { "box": "dashed", "label": "nothing bound" }
  ],
  "nodes": [
    { "id": "v", "label": "validate", "role": "build", "mono": true, "x": 0, "y": 0, "w": 140, "h": 36, "accent": true },
    { "id": "c", "label": "compile", "role": "build", "mono": true, "x": 0, "y": 58, "w": 140, "h": 36 },
    { "id": "t", "label": "test", "role": "build", "mono": true, "x": 0, "y": 116, "w": 140, "h": 36 },
    { "id": "p", "label": "package", "role": "build", "mono": true, "x": 0, "y": 174, "w": 140, "h": 36 },
    { "id": "gv", "label": "(nothing)", "role": "neutral", "dashed": true, "x": 270, "y": 0, "w": 230, "h": 36 },
    { "id": "gc", "label": "compiler:compile", "role": "infra", "mono": true, "x": 270, "y": 58, "w": 230, "h": 36 },
    { "id": "gt", "label": "surefire:test", "role": "infra", "mono": true, "x": 270, "y": 116, "w": 230, "h": 36 },
    { "id": "gp", "label": "jar:jar, spring-boot:repackage", "role": "infra", "mono": true, "x": 270, "y": 174, "w": 230, "h": 36 }
  ],
  "edges": [
    { "from": "v", "to": "c", "style": "muted" },
    { "from": "c", "to": "t", "style": "muted" },
    { "from": "t", "to": "p", "style": "muted" },
    { "from": "v", "to": "gv", "style": "dashed", "label": "runs" },
    { "from": "c", "to": "gc", "style": "muted", "label": "runs" },
    { "from": "t", "to": "gt", "style": "muted", "label": "runs" },
    { "from": "p", "to": "gp", "style": "muted", "label": "runs" }
  ]
}
```

(Figure 49.6 leaves out the small preparation phases such as `process-resources`, as lesson 02 did. Maven also has two smaller lifecycles beside this one, which is why `./mvnw clean` is a separate command and not a phase on this line.)

### How a goal is booked into a phase

The default table is only the starting point. A POM can book further goals into any phase, and the booking has a name in Maven: an **execution**. Now the given block can be read, in three bands, as a booking form:

| Band | Lines | In plain words |
|---|---|---|
| which worker | `<groupId>`, `<artifactId>maven-enforcer-plugin` | the enforcer plugin; no version, because Spring Boot's version list supplies 3.6.3 |
| when | `<execution>` with `<id>enforce-java</id>`, `<phase>validate</phase>`, `<goal>enforce</goal>` | book the goal `enforce` into the `validate` slot, and call this booking `enforce-java` |
| with what instructions | `<configuration>` … `<requireJavaVersion>` `[21,)` | the rule: Java 21 or anything newer |

That is how much of the XML you need to own: a plugin, a booking (which goal, which phase), and its instructions. The exact element names, the enforcer's other rules and the `[21,)` range notation (mathematics' "21 up to infinity") are lookup.

Bookings are also what the brackets in Maven's log were all along. In lesson 02's log, `compiler:3.15.0:compile (default-compile)` reads: plugin, version, goal, and in brackets the booking's name. A name starting with "default" is a booking Maven made itself from the table above.

Lesson 02's packing log also showed `spring-boot:4.1.2:repackage (repackage)`: a booking named `repackage`, and you did not write it. So who did?

## Described is not booked: `<pluginManagement>` versus `<plugins>`

Here is the answer to that question, and it is also the answer to this lesson's mystery. Open Spring Boot's starter parent on your shelf (`~/.m2/repository/org/springframework/boot/spring-boot-starter-parent/4.1.2/spring-boot-starter-parent-4.1.2.pom`) and find the Spring Boot plugin. It is there, with a booking named `repackage` for the goal `repackage`, inside a section called `<pluginManagement>`. Yet before lesson 02's task, nothing repackaged your jar. The booking existed and did not run.

A POM's `<build>` section can mention a plugin in two different places, and they mean different things.

- **`<plugins>`** is the crew booked for this job. A plugin listed there runs: its bookings go into their phases.
- **`<pluginManagement>`** is head office's list of approved tradespeople, each with standard instructions: "if you ever book the Spring Boot plugin, use version 4.1.2 and have it repackage". The list books nobody. It only fills in the details for a plugin that some `<plugins>` section, in this POM or in a child, actually names.

The POM reference says the same thing in its own words: plugin management is "intended to configure project builds that inherit from this one. However, this only configures plugins that are actually referenced within the plugins element in the children or in the current POM."

That explains lesson 02's four-line plugin block, which had no version, no phase and no booking. It did not need any. Naming `spring-boot-maven-plugin` under `<plugins>` booked the worker, and the details came from head office's list: the version, and the `repackage` booking. (That booking names no phase at all; the `repackage` goal carries its own default, `package`. Which goals carry a default phase is lookup.)

If you think in Python, `<pluginManagement>` is a dictionary of default settings and `<plugins>` is the list of calls actually made. A default nobody calls with never runs.

```diagram
{
  "figure": "49.7",
  "type": "compare",
  "width": 510,
  "caption": "The same plugin block does nothing under `<pluginManagement>` and runs under `<plugins>`: the first describes a worker, the second books one.",
  "look": "Look at the validate slot on each side. The block's contents are identical, and only the section it sits in decides whether anything is bound to the slot.",
  "legend": [
    { "role": "build", "label": "the enforcer block" },
    { "role": "infra", "label": "the validate phase" },
    { "box": "dashed", "label": "nothing bound" }
  ],
  "left": { "title": "under <pluginManagement>", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "enforcer", "sub": "validate · Java 21+", "role": "build", "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "s", "label": "validate", "sub": "nothing runs", "role": "neutral", "dashed": true, "x": 0, "y": 120, "w": 200, "h": 44, "accent": true } ],
    "edges": [ { "from": "b", "to": "s", "label": "only if booked", "style": "dashed" } ] } },
  "right": { "title": "under <plugins>", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "enforcer", "sub": "validate · Java 21+", "role": "build", "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "s", "label": "validate", "sub": "enforcer:enforce runs", "role": "infra", "x": 0, "y": 120, "w": 200, "h": 44, "accent": true } ],
    "edges": [ { "from": "b", "to": "s", "label": "bound" } ] } },
  "verdict": "Described is not booked."
}
```

:::keyidea Configured is not run
A plugin runs only if a `<plugins>` section names it, in this POM or in a parent. `<pluginManagement>` only supplies versions and settings for plugins that are named elsewhere. A block that sits in the wrong one of the two is silently ignored: no error, no warning, a green build that checked nothing. The proof that a goal ran is its `---` line in the log, never the block in the file.
:::

### The diagnosis

Now the given block can be diagnosed with evidence rather than by squinting at the file.

:::worked Where is the rule in the plan Maven uses?
At the start of this lesson, `./mvnw validate` printed no enforcer line. Using the effective POM, show where the rule ended up and why it did not run.

**Solution.** Write the parent's effective POM and search it for the plugin and the two sections:

```terminal
$ ./mvnw -q -N help:effective-pom -Doutput=target/effective-pom.xml
$ grep -n "pluginManagement\|maven-enforcer-plugin</artifactId>\|^    <plugins>" target/effective-pom.xml
9967:    <pluginManagement>
10095:          <artifactId>maven-enforcer-plugin</artifactId>
10333:    </pluginManagement>
10334:    <plugins>
```

| Line | What it is | What it tells you |
|---|---|---|
| 9,967 | start of the merged `<pluginManagement>` | head office's list begins |
| 10,095 | the enforcer, with your rule | the rule arrived; it was merged into the list's existing enforcer entry |
| 10,333 | end of `<pluginManagement>` | the rule is inside the list |
| 10,334 onward | `<plugins>`, the booked crew | no enforcer here |

The rule is in the plan, in the section that books nobody. Nothing names the enforcer under `<plugins>`, so its booking for `validate` never enters the schedule, and Figure 49.6's empty slot stays empty. The fix is to move the block from the list to the crew: delete the `<pluginManagement>` wrapper so that `<plugins>` sits directly inside `<build>`.
:::

After the fix, the same build looks like this:

```terminal
$ ./mvnw validate
[INFO] Building Ledger API (parent) 0.1.0-SNAPSHOT                        [1/2]
[INFO] --- enforcer:3.6.3:enforce (enforce-java) @ ledger-api ---
[INFO] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion passed
[INFO] Building Ledger App 0.1.0-SNAPSHOT                                 [2/2]
[INFO] --- enforcer:3.6.3:enforce (enforce-java) @ ledger-app ---
[INFO] BUILD SUCCESS
```

Read the first `---` line with what you now know: plugin, version, goal, booking, and after the `@` the project it ran in. Then look at the second one. It runs in `ledger-app` too, although `ledger-app/pom.xml` does not mention the enforcer anywhere. The `<plugins>` section is inherited like everything else, so a plugin booked in the parent is booked in every child. That is exactly where a rule like "Java 21 or newer" belongs: written once, applied to every module the server will ever have.

```diagram
{
  "figure": "49.8",
  "type": "boxes",
  "width": 500,
  "size": "compact",
  "caption": "A plugin booked in the parent's `<plugins>` is inherited, so the rule runs once in every project of the server.",
  "look": "Look at `ledger-app`: its file names no plugin of this kind, and the enforcer runs there anyway.",
  "legend": [
    { "role": "backend", "label": "Ledger's POMs" },
    { "role": "infra", "label": "a goal that ran" }
  ],
  "nodes": [
    { "id": "p", "label": "ledger-api", "sub": "<plugins>: enforcer", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "c", "label": "ledger-app", "sub": "names no enforcer", "role": "backend", "mono": true, "x": 0, "y": 110, "w": 200, "h": 44 },
    { "id": "r1", "label": "enforce @ ledger-api", "role": "infra", "mono": true, "x": 290, "y": 4, "w": 210, "h": 36 },
    { "id": "r2", "label": "enforce @ ledger-app", "role": "infra", "mono": true, "x": 290, "y": 114, "w": 210, "h": 36, "accent": true }
  ],
  "edges": [
    { "from": "p", "to": "c", "label": "inherited" },
    { "from": "p", "to": "r1", "style": "muted" },
    { "from": "c", "to": "r2", "style": "muted" }
  ]
}
```

Because `validate` is the first phase, and asking for a phase runs every phase before it (lesson 02), the rule now runs at the start of every build you ask for: `compile`, `test`, `package` all begin with it. Here is `./mvnw -pl ledger-app compile` after the fix, cut to the job lines:

```terminal
[INFO] --- enforcer:3.6.3:enforce (enforce-java) @ ledger-app ---
[INFO] --- resources:3.5.0:resources (default-resources) @ ledger-app ---
[INFO] --- compiler:3.15.0:compile (default-compile) @ ledger-app ---
[INFO] BUILD SUCCESS
```

:::tryit Make the rule bite
**Predict first.** After the fix, change `[21,)` in the rule to `[99,)`, a Java that does not exist yet, and run `./mvnw validate`. Which project fails, and does `ledger-app` get built at all?

**Where to look.** The `[ERROR]` lines. On our machine:

```terminal
[ERROR] Failed to execute goal org.apache.maven.plugins:maven-enforcer-plugin:3.6.3:enforce (enforce-java) on project ledger-api:
[ERROR] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion failed with message:
[ERROR] Detected JDK … is version 25.0.2 which is not in the allowed range [99,).
```

The parent fails first, and Maven stops there, so `ledger-app` is never reached. This is the message a teammate on Java 17 would now get, in the first second of the build. Put `[21,)` back before you continue, and run `./mvnw validate` once more to see it pass.
:::

:::yourturn Three proposed fixes
At the start state, before your fix, a colleague and an assistant suggest three ways to make the rule run. For each, predict what happens.

(a) "The plugin has no version, so Maven ignores it. Add `<version>3.6.3</version>`." (b) "Run the goal directly: `./mvnw -N enforcer:enforce`." (c) "Copy the whole `<pluginManagement>` block into `ledger-app/pom.xml` as well."
---
(a) Nothing changes. The version was never the problem: Spring Boot's version list already supplied 3.6.3, as the `---` line after the real fix shows. The block would still sit in the list that books nobody. (b) The goal runs, and fails. When we ran it at the start state, the `---` line named a booking called `default-cli`, and the error said `No rules are configured`. Calling a goal by hand makes a new booking of its own, and the rule belongs to the booking `enforce-java`, so the hand-made booking has no rule. It also would not run on anyone else's build. (c) Nothing changes either: `<pluginManagement>` in the child is still a list, not a crew. Only moving the block under `<plugins>` books it. Spotting (a) is worth practising: "add a version" is the most common plausible-sounding answer to a plugin that does nothing.
:::

:::tryit With your assistant: is it really running?
**Predict first.** Ask an assistant: "Add a Maven rule to `apps/ledger-api/pom.xml` that fails the build below Java 21." Before you paste its answer in, decide which of the two sections it should go in.

**Where to look.** First at where the answer puts the plugin block: under `<plugins>` it runs; under `<pluginManagement>` it does not, and this lesson's start state is exactly that plausible wrong answer. Then trust neither of you: run `./mvnw validate` and look for the enforcer's `---` line in the log. A rule you cannot find in the log has not run.
:::

## Your task

:::recipe Make the Java rule run
Work in `practice/` with the IDE tab's terminal (lesson 00, "How you work in this course").

1. Start the lesson. Open the Build tab and press Start lesson in its Task tab. This adds the enforcer block at the end of `apps/ledger-api/pom.xml`.

2. Move into the server folder, where every command below runs (skip this if your terminal is already there):

   ```bash
   cd apps/ledger-api
   ```

3. Run `./mvnw validate`. This runs the first phase for both parts of the server; expect `BUILD SUCCESS` and no line containing `enforcer`.

4. Run `./mvnw -v`. This shows the Maven the wrapper runs; expect `Apache Maven 3.9.15` and a `Maven home:` under `.m2/wrapper/dists`.

5. Write the parent's effective POM and find the rule in it:

   ```bash
   ./mvnw -q -N help:effective-pom -Doutput=target/effective-pom.xml
   grep -n "pluginManagement\|maven-enforcer-plugin</artifactId>" target/effective-pom.xml
   ```

   This shows the enforcer's line number between the two `pluginManagement` lines: the rule is in the list that books nobody.

6. Fix it. In `apps/ledger-api/pom.xml`, delete the line `<pluginManagement>` and the line `</pluginManagement>`, and nothing else, so that `<plugins>` sits directly inside `<build>`. The end of the file then reads (indentation does not matter to Maven; tidy it if you like, and you may also update the comment):

   ```xml apps/ledger-api/pom.xml (end of the file)
     <build>
       <plugins>
         <!-- The build must run on Java 21 or newer. This rule is meant to check that on every build. -->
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
   </project>
   ```

   This moves the rule from head office's list into the booked crew.

7. Run `./mvnw validate` again. Expect two lines `--- enforcer:3.6.3:enforce (enforce-java)`, one `@ ledger-api` and one `@ ledger-app`, and `BUILD SUCCESS`.

8. Optional: do the "Make the rule bite" experiment above, and put `[21,)` back afterwards.

9. Press **Check my work** at the top of the lesson. The checks confirm that the enforcer is booked into `validate` and runs, that the coordinates, parent and Java version are unchanged, that the wrapper still pins Maven 3.9.15, and that `./mvnw validate` passes. (From a terminal: `npm run check -- 49` in the course folder.)
:::

## Takeaways

1. A POM inherits from its parent up a chain that ends in Maven's built-in Super POM; Maven merges the chain into the effective POM, the lowest file winning, and builds from that, while `<relativePath>` only says where to look for a parent first and is used only when all three coordinates match.
2. The wrapper pins Maven itself: `./mvnw` reads one address in `.mvn/wrapper/maven-wrapper.properties`, downloads that Maven once per machine, and runs it, so everyone builds with the same tool.
3. A phase is an empty slot; its work is the plugin goals bound to it by Maven's defaults or by a booking (an execution) in a POM, and a plugin runs only if a `<plugins>` section names it, because `<pluginManagement>` describes workers without booking any; the proof that a goal ran is its `---` line in the log.

## Suggested reading

- [Maven — Introduction to the POM](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html): the Super POM printed in full and the official account of inheritance; read "Project Inheritance" and skip "Project Aggregation" until lesson 07.
- [Maven — POM Reference](https://maven.apache.org/pom.html): look up, do not read through; its "Inheritance" section holds the `relativePath` rules and "Plugin Management" the sentence quoted above.
- [Maven — Introduction to the build lifecycle](https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html): the full phase list and the default bindings table for each packaging; this lesson's Figure 49.6 is its short version.
- [Maven Wrapper](https://maven.apache.org/wrapper/): what the wrapper is for and its script-only type; the page for upgrading the pinned Maven when the day comes.
- [Maven Enforcer — Require Java Version](https://maven.apache.org/enforcer/enforcer-rules/requireJavaVersion.html): the rule used in this lesson and the range notation, for lookup.
- [Spring Boot — Inheriting the starter parent](https://docs.spring.io/spring-boot/maven-plugin/using.html): what the starter parent sets for you (the Java 17 default, UTF-8, plugin settings) and how to override a value.
