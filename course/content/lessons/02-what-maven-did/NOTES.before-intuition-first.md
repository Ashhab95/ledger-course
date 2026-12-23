# Lesson 02 — writer notes

## Sources of truth used
- `git -C reference diff lesson-02-start lesson-02-solution` (parent `<build>` with enforcer, module dependencies + `spring-boot-maven-plugin`, `LedgerApplication.java`, `application.yaml`); start delta `lesson-01-solution..lesson-02-start` adds `LedgerApplicationTests.java` (`@SpringBootTest`, `@Tag("lesson-02")`).
- `checks.json` + `checks/jar-structure.mjs`. Note the enforcer check greps `enforce (enforce-java)`, so the recipe tells the learner to keep that exact execution id.

## Real output captured (worktree of reference @ lesson-02-solution, JDK 25.0.2, Maven 3.9.15 via mvnw)
- `./mvnw -B package` goal order: `enforcer:3.6.3:enforce (enforce-java) @ ledger-api`, then in ledger-app `enforcer … @ ledger-app`, `resources:3.5.0:resources`, `compiler:3.15.0:compile`, `resources:3.5.0:testResources`, `compiler:3.15.0:testCompile`, `surefire:3.5.6:test` (`Tests run: 2, Failures: 0, Errors: 0, Skipped: 0`), `jar:3.5.1:jar (default-jar)`, `spring-boot:4.1.2:repackage (repackage)` → `Replacing main artifact … with repackaged archive, adding nested dependencies in BOOT-INF/.` Figure 1.5 is redrawn from this (resources goals omitted, said so in the figure text).
- Jar: 19,963,355 bytes; `.original` 2,750 bytes; 34 jars in `BOOT-INF/lib` (spring-webmvc-7.0.10, tomcat-embed-core-11.0.27, jackson-databind-3.1.7 …); MANIFEST `Main-Class: org.springframework.boot.loader.launch.JarLauncher`, `Start-Class: dev.ledger.LedgerApplication`, `Spring-Boot-Version: 4.1.2`. Scaled table: 19,963,355 / 2,750 ≈ 7,259 → "~7,300 pages, about 15 novels" (at ~500 pages per novel).
- `timeout 30 ./mvnw -B -pl ledger-app spring-boot:run` → `Tomcat started on port 8080 (http) with context path '/'`, `Started LedgerApplication in 0.63 seconds (process running for 0.81)`; `curl -i http://localhost:8080/` → `404` + `{"timestamp":"2026-11-10T01:53:38.891Z","status":404,"error":"Not Found","path":"/"}`. Log lines carry `[ledger]` (Boot logging docs: application name is logged when `spring.application.name` is set).
- Experiments: module without `spring-boot-maven-plugin` → 2,653-byte jar, `java -jar` → `no main manifest attribute, in ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`; enforcer range `[99,)` → `Detected JDK … is version 25.0.2 which is not in the allowed range [99,).`
- `./mvnw -q … test` still prints the Spring banner/log of the test JVM and JDK 25 warnings (Mockito self-attach, dynamic agent loading); recipe step 6 tells the learner these are harmless.
- `dependency:tree` top: `spring-boot-starter-webmvc:jar:4.1.2:compile` → `spring-boot-starter`, `-starter-jackson` (`tools.jackson.core:jackson-databind:3.1.7`), `-starter-tomcat`, `spring-boot-http-converter`, …

## Deviations / decisions
- Figure order in the lesson: stack (1.4), timeline (1.5), Boot 3→4 boxes (1.6); CURRICULUM's diagram plan lists the timeline first. Numbering follows appearance.
- The enforcer's `enforce` goal binds to `validate` by default (enforce-mojo page: "Binds by default to the lifecycle phase: validate"); the answer key states the phase explicitly, and the lesson says so in a `←` comment.
- Boot 3→4 table, "HTTP service clients" row: Boot 4 release notes confirm auto-configuration for HTTP Service Clients, but Ledger never uses `@HttpExchange` (L41 uses an openapi-generator `RestClient` client), so the "Lesson" cell says "not used". Security-starter row points to L32 (CURRICULUM L32 adds `spring-boot-starter-security-oauth2-resource-server`).
- The docs quote from the migration guide keeps its typo "Serveral" and marks it (sic).
- `-am` and `-Dgroups` appear in the check command, so the JARGON box defines them here (lesson 08 deepens `-pl/-am`).

## Unverified
- Nothing load-bearing. "Boot 3's spring-boot-starter-test covered every slice" is from general Boot 3 knowledge (slices lived in `spring-boot-test-autoconfigure`, a transitive of the test starter), consistent with the migration guide's per-technology test starters; not quoted from a Boot 3 page.

## Docs fetched (live, 2026-11-09)
- https://docs.spring.io/spring-boot/reference/using/build-systems.html (starters definition; `-webmvc` row; `-web` "deprecated in favor of spring-boot-starter-webmvc")
- https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html (FROM THE DOCS quote)
- https://docs.spring.io/spring-boot/reference/using/auto-configuration.html (non-invasive, backs away, `--debug`)
- https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html (phases; FROM THE DOCS quote on goals; jar bindings)
- https://maven.apache.org/enforcer/maven-enforcer-plugin/usage.html and https://maven.apache.org/enforcer/maven-enforcer-plugin/enforce-mojo.html (default phase validate), https://maven.apache.org/enforcer/enforcer-rules/requireJavaVersion.html
- https://docs.spring.io/spring-boot/maven-plugin/packaging.html ("pre-configured with a repackage execution ID so that only the plugin definition should be added"; `.original`)
- https://docs.spring.io/spring-boot/maven-plugin/run.html (forked process; `spring-boot.run.skip`)
- https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide (Java 17+, Jakarta EE 11, Framework 7, deprecated-starter table, test starters, Jackson 3, `@JacksonComponent`, `@MockitoBean`, Flyway starter, FROM THE DOCS quote) and https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes (HTTP Service Clients)
- https://maven.apache.org/surefire/maven-surefire-plugin/test-mojo.html (`groups`, `skipTests`), https://maven.apache.org/surefire/maven-surefire-plugin/examples/skipping-tests.html
- https://docs.spring.io/spring-boot/reference/features/logging.html (application name in log lines)

## Prof-notes rewrite (2026-12-12)
- **What changed:** body rewritten in the prof-notes style: `:::questions` (real numbers: 0.48 s exit, 2,750 vs 19,963,355 bytes, enforcer twice), connecting paragraph from lesson 01, six claim-titled sections, `:::answers`, three takeaways, annotated reading. Boxes: 2 keyidea, 2 worked (Swap the starter; What package runs), 3 yourturn, 2 trap, 1 tryit (conditions report), 2 jargon, 3 docs. Figures 3 → 6, numbered 2.1–2.6 (per-lesson), all width 520; the old 640-px figures and the Boot 3→4 boxes figure are gone (the table stays). Figure 2.2 is a `sequence` diagram, 2.5/2.6 use step badges. "What the automated checks verify" and "Where this fits" sections dropped for length; their content moved into the connecting paragraph and the recipe.
- **Re-verified by running** (worktree of reference @ lesson-02-solution, JDK 25.0.2, Maven 3.9.15):
  - `./mvnw validate` → `enforcer:3.6.3:enforce (enforce-java) @ ledger-api` and `@ ledger-app`.
  - `./mvnw -pl ledger-app compile` → only `enforce … @ ledger-app`, `resources:3.5.0:resources`, `compiler:3.15.0:compile` (used in Your turn "One module, how many enforcers?").
  - `./mvnw -DskipTests package` goal order (9 goal lines, `Tests are skipped.` after testCompile), jar 19,963,355 bytes, `.original` 2,750, 34 jars in `BOOT-INF/lib`; MANIFEST `Main-Class`/`Start-Class` as quoted.
  - `dependency:tree` first level (starter, -jackson, -tomcat, -http-converter, spring-boot-webmvc; versions jackson-databind 3.1.7, tomcat-embed-core 11.0.27, spring-webmvc/spring-web 7.0.10) for Figure 2.1.
  - `java -jar … --server.port=8091 --debug`: `DispatcherServletAutoConfiguration matched: - @ConditionalOnClass found required class 'org.springframework.web.servlet.DispatcherServlet'`, `found 'session' scope (OnWebApplicationCondition)`; `TomcatServletWebServerAutoConfiguration#tomcatServletWebServerFactory matched: - @ConditionalOnMissingBean … did not find any beans`; `Started LedgerApplication in 1.118 seconds`; curl → 404 JSON `{"timestamp":…,"status":404,"error":"Not Found","path":"/"}`.
  - Swap `spring-boot-starter-webmvc` → `spring-boot-starter`: jar 9,112,481 bytes, 20 nested jars, `Started LedgerApplication in 0.476 seconds`, process exits (0.684 s total wall time). Restored.
  - `spring.application.name: bank` → `applicationIsNamedLedger` fails: `expected: "ledger" but was: "bank"`, `Tests run: 2, Failures: 1`. Restored.
  - Earlier writer's measurements reused unchanged: no-plugin jar 2,653 bytes + `no main manifest attribute`; enforcer `[99,)` message; `spring-boot:run` `Started LedgerApplication in 0.63 seconds (process running for 0.81)`.
- **Docs re-checked:** auto-configuration page ("Gradually Replacing Auto-configuration", "non-invasive", `--debug`).
- **Unverified / softened:** "Boot ships many configuration classes" (no count claimed). The Your turn "An impossible rule" says an older JDK would otherwise fail "several phases later" at compile time (general knowledge, not run on an old JDK). Scaled table: 19,963,355 / 2,750 ≈ 7,259 pages; "some 15 novels" assumes ~500 pages per novel.
- **Figures and the kit:** no further kit features needed. Figure 2.4's `testCompile` label is placed beside its segment by the kit (segment too short for the mono label); acceptable. One validator warning remains (Figure 2.6 "Start-Class" pill lifted above its edge, by design of the kit).
- **Validator:** 0 errors, 1 warning (above), 2,351 words, links 8/8 ok. **Render-check pending** (no course server on :4300); all six figures were rendered with the kit in both palettes by a local Playwright preview and inspected.
- quiz.json and hints.json unchanged (consistent with the new text).

**Figure pass (2026-12-12).** Figure 2.4: test-compile segment widened so `testCompile` sits inside its bar (other bars re-spaced, order and total unchanged). Figure 2.5: the bare muted arrow into the dashed ledger-api box in (b) is now a labelled dashed "no run" arrow with a legend entry; panel titles and caption use backticks. Figure 2.6: launcher narrowed and centred under the manifest so the "Start-Class" pill sits on its arrow (validator warning gone). Captions of 2.2, 2.4, 2.6 put code in backticks. Render-check ✔ (6 figures); validator 0 errors, 0 warnings.
