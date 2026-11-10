# Lesson 01 — writer notes

## Sources of truth used
- `git -C reference diff lesson-01-start lesson-01-solution` (wrapper files, `apps/ledger-api/pom.xml`, `apps/ledger-api/ledger-app/pom.xml`); `lesson-01-start:apps/ledger-api/project.json` and `.mvn/maven.config`.
- `checks.json` + `checks/pom-structure.mjs` (check titles quoted verbatim in "What the automated checks verify").

## Real output captured (throwaway worktrees of reference @ lesson-01-start / lesson-01-solution, JDK 25, Maven 3.9.15)
- `mvn wrapper:wrapper -Dmaven=3.9.15` in an empty `apps/ledger-api` (no POM): `Building Maven Stub Project (No POM) 1` … `Configuring .mvn/wrapper/maven-wrapper.properties to use Maven 3.9.15 and download from https://repo.maven.apache.org/maven2` … `BUILD SUCCESS`; produced byte-identical properties to the answer key.
- `./mvnw -v` → `Apache Maven 3.9.15 (98b2cdbfdb5f1ac8781f537ea9acccaed7922349)`, `Maven home: ~/.m2/wrapper/dists/apache-maven-3.9.15/9925cc1d`.
- `./mvnw validate` → reactor build order `Ledger API (parent) [pom]`, `Ledger App [jar]`.
- `./mvnw -N help:effective-pom -Dverbose` → origin comments quoted in the WORKED EXAMPLE; `-N` effective POM is 10,410 lines (pom.xml is 30 lines); its `dependencyManagement` contains 1,912 `<dependency>` entries (lesson says "~1,900 managed versions").
- Experiments: removing `<relativePath/>` → still BUILD SUCCESS; adding a foreign `apps/pom.xml` → `'parent.relativePath' of POM dev.ledger:ledger-api:0.1.0-SNAPSHOT (…) points at x:apps instead of org.springframework.boot:spring-boot-starter-parent, please verify your project structure`; child parent version 0.2.0-SNAPSHOT → `Non-resolvable parent POM for dev.ledger:ledger-app:0.2.0-SNAPSHOT: … 'parent.relativePath' points at wrong local POM`; removing `<java.version>` → `maven.compiler.release` evaluates to `17`.
- `spring-boot-starter-parent-4.1.2.pom` (from Maven Central): line 14 `<java.version>17</java.version>`, line 16 `<maven.compiler.release>${java.version}</maven.compiler.release>`.
- `npx nx run ledger-api:validate --output-style=static` → `Successfully ran target validate for project ledger-api`.
- `apache-maven-3.9.15-bin.zip` Content-Length 9,348,861 bytes ("9 MB").

## Deviations / decisions
- Frontmatter `files` are full practice-root-relative paths (not "[module] path"): the build drawer opens them in the IDE and the content validator checks they exist at `lesson-01-solution`.
- CURRICULUM's step says "run `./mvnw help:effective-pom`"; the lesson uses `./mvnw -N help:effective-pom -Dverbose -Doutput=target/effective-pom.xml` (one POM, with origin comments, into a file) plus `help:evaluate` (the same command the check uses). `target/` is git-ignored.
- The Ledger map (Figure 1.3) is a compact 640-px redraw of `course/content/ledger-map.json` (fewer nodes and edges so it is readable in the 70ch column); Phase-1 parts (`ledger-app`, `ledger-core`, parent POM + mvnw) use `state: active`, the rest `muted`.
- Analogy: "family recipe card" (from the brief) tied to a bank's head-office terms vs branch rules.

## Unverified / approximations
- "Spring Boot 4's minimum is Java 17" (quiz 01-q2 explanation) rests on the starter-parent's documented default ("Java 17 as the default compiler level", using.html) and the 4.1.2 POM; I did not fetch the Boot system-requirements page.
- The Super POM description (default `src/main/java`, Central repository) is from the Super POM listing on introduction-to-the-pom.html (checked by grepping the page for `src/main/java` and `repo.maven.apache.org/maven2`).

## Docs fetched (all live, 2026-11-09)
- https://maven.apache.org/guides/introduction/introduction-to-the-pom.html
- https://maven.apache.org/pom.html (FROM THE DOCS quotes: coordinates; relativePath)
- https://maven.apache.org/guides/getting-started/index.html
- https://maven.apache.org/wrapper/ (FROM THE DOCS quote)
- https://maven.apache.org/wrapper/maven-wrapper-plugin/wrapper-mojo.html (`maven` parameter, `only-script` default)
- https://maven.apache.org/plugins/maven-help-plugin/effective-pom-mojo.html (`output`, `verbose`)
- https://maven.apache.org/ref/3.9.15/maven-embedder/cli.html (`-q`, `-B`, `-N`, `-f`, `-ntp`, `-D`)
- https://maven.apache.org/configure.html (`.mvn/maven.config`)
- https://docs.spring.io/spring-boot/maven-plugin/using.html (starter-parent features)
- https://nx.dev/docs/getting-started/how-nx-works
- https://nx.dev/docs/features/run-tasks and https://nx.dev/docs/reference/nx/executors (WebFetch returned 502/404 for these; fetched with curl, 200, and read the extracted text: `npx nx test header` syntax, `nx:run-commands` with `cwd`).
