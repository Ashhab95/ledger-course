# Lesson 08 — writer notes (P4, W2)

## Sources of truth
- Diff: `git -C reference diff lesson-08-start lesson-08-solution` (parent guava-bom import, ledger-core commons-text + guava with exclusion, AccountService). Start delta: `AccountServiceNormalisationTest`.
- Real output from a throwaway worktree of `lesson-08-solution` (removed afterwards).

## Docs fetched (2026-11-09)
- https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html: mediation (quoted, incl. A/B/C/D example), dependency management of transitives (quoted), scope definitions and propagation table, import scope (quoted), first-declared BOM wins (example X/Y/Z).
- https://maven.apache.org/guides/introduction/introduction-to-optional-and-excludes-dependencies.html: optional semantics, exclusions per declared dependency (quoted "by way of the dependency in which the exclusion was declared").
- https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html (3.11.0 docs; the build runs 3.10.0): `verbose` ("Whether to include omitted nodes in the serialized dependency tree."), `outputFile`.
- https://docs.spring.io/spring-boot/reference/using/build-systems.html (4.1.2): curated dependency list, override "if you need to do so".
- https://docs.spring.io/spring-boot/maven-plugin/using.html (4.1.2): parent features, `<slf4j.version>` override "with care", import-scope BOM without parent.
- https://docs.spring.io/spring-boot/maven-plugin/packaging.html (4.1.2): provided included by default; the page contradicts itself on optional dependencies (intro + `includeOptional` default false vs "Dependency Exclusion" section) — flagged as a GOTCHA.
- https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide: "Optional dependencies are no longer included in uber jars."

## Checked outputs used in the text
- Verbose tree (ledger-app): `commons-text:jar:1.15.0:compile` → `commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)`; `guava:jar:33.8.0-jre:compile (version managed from 33.8.0-jre)`; no j2objc line. In ledger-core's own tree guava has NO note (direct dependency).
- Same tree, differing versions: `(org.slf4j:slf4j-api:jar:2.0.20:compile - version managed from 2.0.17; omitted for duplicate)` under logback-classic (logback-parent 1.5.38 pins slf4j 2.0.17, verified in its POM); `(org.junit.jupiter:junit-jupiter-api:jar:6.0.3:test - version managed from 5.13.4; omitted for duplicate)` under mockito-junit-jupiter. commons-text 1.15.0's POM pins `commons.lang3.version` 3.20.0 (verified).
- No "omitted for conflict" line exists in Ledger's tree (Boot's BOM manages everything that collides), so mediation is taught with the docs' example.
- Effective POM dependencyManagement: 1,913 entries at lesson-07-solution (0 `com.google.guava`), 1,916 at lesson-08-solution (guava, guava-gwt, guava-testlib at 33.8.0-jre); no import entry remains.
- `BOOT-INF/lib`: 46 jars; includes ledger-core, commons-text-1.15.0, commons-lang3-3.20.0, guava-33.8.0-jre, failureaccess-1.0.3; no junit/mockito/assertj/j2objc/configuration-processor.
- Import removed (scratch copy): `'dependencies.dependency.version' for com.google.guava:guava:jar is missing.` (used in quiz q3).
- `./mvnw -q -B test -Dgroups=lesson-08 …` → `Checked: 2 test(s) in 1 class(es) ran in this invocation.`

## Deviations from CURRICULUM.md
- CURRICULUM says "exclude commons-text's unused transitive"; the answer key excludes `com.google.j2objc:j2objc-annotations` from **guava**. The lesson follows the answer key.
- Fig 1.18 shows ledger-core's tree (not ledger-app's) so it fits the 520px column; the text quotes ledger-app's lines.

## Unverified / inferred
- "A direct dependency's missing version is filled in from dependencyManagement before resolution, so no 'managed from' note": inferred from the observed output (note absent in core's tree, present in app's) plus Maven's model-building behaviour; not quoted from a doc page.
- Quiz q2 mentions the Enforcer plugin's dependency-convergence rule as an example of failing on conflicts; not fetched in this pass.

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style around one carried example: `commons-text` and `guava` entering `ledger-core`. 8 figures (8.1–8.8), was 2: the transitive tree; mediation before/after in panels (guava alone / direct 1.0.2 / managed 1.0.2); the version-selection decision list; two BOMs merging into one table; the exclusion before/after; scope visibility as a timeline; what reaches BOOT-INF/lib; scope propagation. Boxes: 1 keyidea (plus the decision list), 2 worked, 3 yourturn, 3 trap, 1 tryit, 2 docs.
- Fixed the known issue: the old scopes figure's note overflowed its viewBox. It is redrawn without the note as 8.7. Every figure is now 484px wide, min text 11.0px (render check, scratch server on 4391, both palettes).
- New real output, from a throwaway worktree of `lesson-08-solution` (removed afterwards), all via `./mvnw -pl ledger-core dependency:tree -Dverbose`:
  - direct `failureaccess` 1.0.2 → `+- com.google.guava:failureaccess:jar:1.0.2:compile` at the top level and `(com.google.guava:failureaccess:jar:1.0.3:compile - omitted for conflict with 1.0.2)` under guava. This is the real mediation example the old notes said Ledger lacked.
  - `failureaccess` 1.0.2 in the parent's dependencyManagement → `failureaccess:jar:1.0.2:compile (version managed from 1.0.3)`.
  - exclusion removed → `com.google.j2objc:j2objc-annotations:jar:3.1:compile` under guava.
  - ledger-core tree: `io.micrometer:micrometer-observation:jar:1.17.2:compile (version managed from 1.16.8)`.
  - `-pl ledger-app -am dependency:list`: 53 compile-scope and 33 test-scope artifacts for ledger-app; BOOT-INF/lib has 46 jars. The difference: the configuration processor (optional) and 7 `spring-boot-starter-*` jars are left out, and `spring-boot-jarmode-tools-4.1.2.jar` is added. The starter jars contain only the manifest and licence files; their manifest has `Spring-Boot-Jar-Type: dependencies-starter`.
  - Warning: `-pl ledger-app dependency:list` WITHOUT `-am` resolved a later-lesson ledger-core from `~/.m2` (89 compile+runtime artifacts, including H2/JPA). See the lesson 07 NOTES about the stale `~/.m2/repository/dev/ledger` install.
- Inferred, not quoted: "1,912 entries from spring-boot-dependencies" is 1,913 (measured at lesson 07) minus our own ledger-core entry. The claim that the packager leaves out starters *because* of `dependencies-starter` is inferred from the manifest plus the observed jar; no docs sentence was fetched.
- Kit wishes: 8.2 wants arrows between panels; 8.4 would read better with curved edges.
- Validator: 0 errors, 0 warnings.

**Figure pass (2026-12-12).** Figure 8.2: in (b) the winning failureaccess 1.0.2 box floated with no arrow into it; a `ledger-core` node now "declares" it (legend entry added), which is what "direct" and "depth 1" mean. Figure 8.6: the test row was filled pale red, the course's error/failure role, though nothing fails; it is now an ordinary classpath bar with the accent, legend "test-only jars". Figure 8.7: the "packaged" and "test only" arrows started from one jar each, implying only guava is packaged; every non-left-out jar now has its arrow (labels kept on one per group), Look wording adjusted to "arrows". Captions/Look of 8.6–8.7 put code in backticks. 8.4 curved edges considered; the straight layout already has no crossings. Render-check ✔ (8 figures); validator 0 errors, 0 warnings.
