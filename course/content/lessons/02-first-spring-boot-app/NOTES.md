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
- Boot 3→4 table, "HTTP service clients" row: Boot 4 release notes confirm auto-configuration for HTTP Service Clients, but Ledger never uses `@HttpExchange` (L38 uses an openapi-generator `RestClient` client), so the "Lesson" cell says "not used". Security-starter row points to L29 (CURRICULUM L29 adds `spring-boot-starter-security-oauth2-resource-server`).
- The docs quote from the migration guide keeps its typo "Serveral" and marks it (sic).
- `-am` and `-Dgroups` appear in the check command, so the JARGON box defines them here (lesson 07 deepens `-pl/-am`).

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
