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
- (resolved) "Spring Boot 4's minimum is Java 17" (quiz 01-q2) is verified by the Boot 4.0 Migration Guide: "Spring Boot 4.0 requires Java 17 or later."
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

## Prof-notes rewrite (2026-12-12)
- **What changed:** body rewritten in the prof-notes style (D-019): `:::questions` opener, connecting paragraph, claim-titled sections, one example carried through (Ledger's two POMs), `:::answers`, three takeaways, annotated reading. Boxes: 3 keyidea, 2 worked (Where 21 comes from; One character breaks the parent), 5 yourturn, 3 trap, 1 tryit, 1 jargon, 1 docs. Figures 3 → 8 (all width 520, per-lesson numbering 1.1–1.8; the old 640-px figures are gone). Phase-opener refresher (Python ↔ Maven table) and the Ledger map (Figure 1.1) kept. "Where this fits" became the section "Nx starts Maven; it does not replace it". The old "What the automated checks verify" list was dropped for length (the recipe says how to run the checks).
- **Re-verified by running** (throwaway worktree of reference @ lesson-01-solution, JDK 25, Maven 3.9.15 via the wrapper):
  - `./mvnw validate` → reactor order `Ledger API (parent) [pom]`, `Ledger App [jar]`, BUILD SUCCESS.
  - `help:evaluate` on the parent: `project.build.sourceEncoding` = UTF-8, `maven.compiler.release` = 21, **`java.version` = 25.0.2** (the JVM system property, not the POM property; used in the new trap; the check script already documents this). On `-pl ledger-app`: groupId dev.ledger, version 0.1.0-SNAPSHOT, packaging jar.
  - `-N help:effective-pom` = 10,410 lines (unchanged).
  - Without `<module>ledger-app</module>`: only `Building Ledger API (parent) 0.1.0-SNAPSHOT`, BUILD SUCCESS, no reactor order; `-f ledger-app/pom.xml help:evaluate project.groupId` still `dev.ledger`.
  - Parent packaging `jar`: `'packaging' with value 'jar' is invalid. Aggregator projects require 'pom' as packaging. @ line 19, column 14`.
  - Without `<java.version>`: `maven.compiler.release` = 17. Child parent version 0.2.0-SNAPSHOT: `The project dev.ledger:ledger-app:0.2.0-SNAPSHOT (…) has 1 error`.
  - `./mvnw` from the workspace root: `no such file or directory: ./mvnw`; system `mvn` there: `The goal you specified requires a project to execute but there is no POM in this directory`.
  - `./mvnw -q wrapper:wrapper -Dmaven=3.9.15` runs through the wrapper and leaves the files unchanged (basis for the "Upgrading Maven" Your turn; 3.9.16 is hypothetical in that exercise).
  - `~/.m2/repository/org/springframework/boot/spring-boot-starter-parent/4.1.2/spring-boot-starter-parent-4.1.2.pom` exists (Figure 1.2).
- **Docs re-checked:** https://docs.spring.io/spring-boot/maven-plugin/using.html (the starter parent sets `maven.compiler.release`; Java 17 default). It does NOT say "override java.version rather than the compiler property"; the lesson presents that as Ledger's choice, not as a docs rule.
- **Unverified / inferred:** why `help:evaluate` prefers the system property (the lesson states only the observed behaviour). "Maven versions differ in defaults and bundled plugins" is general knowledge, not quoted.
- **Figures and the kit:** Figure 1.5 uses step badges, 1.6 curved edges (the lens), 1.7 step badges; panels use one accent per panel (allowed by the kit README of 2026-12-12). No further kit features needed.
- **Validator:** `validate-content.mjs --lesson 01` → 0 errors, 0 warnings, 2,514 words, links 8/8 ok. **Render-check pending** (no course server on :4300); every figure was rendered with the kit in both palettes by a local Playwright preview and inspected (no clipping, no overlapping labels).
- quiz.json and hints.json unchanged (consistent with the new text).

**Figure pass (2026-12-12).** Figure 1.6: the two lens pills collided (render-check ✘); staggered them along their arcs (`labelPos` 0.3) and labelled the muted edge to ledger-core "lesson 07". Figure 1.7: (a) now shows step 4 (dists → Maven 3.9.15, "runs bin/mvn") so the Look paragraph's "running bin/mvn happens on every run" is visible in both panels; (b) uses the same layout with Maven Central kept as a dashed "not contacted" box (legend entry added) and numbered steps 1–3; caption code in backticks. Render-check ✔ (8 figures, all layouts, both themes); validator 0 errors, 0 warnings.
