# Lesson 41 — answer-key notes (P2)

**What the app can do after this lesson:** it ships. `npx nx run ledger-api:package-prod` produces ONE jar that serves the Angular app, the API and (by forwarding) the notifications endpoints from a single origin, starts in the `prod` Spring profile on a file database without any flag, and refuses to start without a JWT secret from the environment. Verified by really running the jar (output below).

## Start delta (`lesson-40-solution..lesson-41-start`, 3 new test classes, `@Tag("lesson-41")`)
- `ledger-app/src/test/java/dev/ledger/ProdProfileTest.java` — `@SpringBootTest @ActiveProfiles("prod")`, `@DynamicPropertySource` sets `ledger.data-dir` (a temp dir) and `ledger.security.jwt-secret`; asserts active profiles = `[prod]`, JDBC URL starts with `jdbc:h2:file:<dir>`, `<dir>/ledger.mv.db` exists, `select count(*) from accounts` ≥ 2, the secret does not contain `dev-only`.
- `…/web/SpaForwardTest.java` — `@WebMvcTest(SpaForwardController.class)` + `@Import(SecurityConfig.class)`: `/login`, `/accounts`, `/accounts/1`, `/accounts/1/transactions`, `/transfer` → 200 with forwarded URL `/index.html` for an anonymous request; `/api/accounts` → 401; `/actuator` → 401 (deny by default still holds).
- `…/notifications/NotifyGatewayTest.java` — `@SpringBootTest @AutoConfigureMockMvc @AutoConfigureMockRestServiceServer`: `GET /notify/notifications?accountId=1` is sent on as `GET http://localhost:3001/notifications?accountId=1` with the caller's `X-Request-Id`, and the JSON answer comes back unchanged; a statement keeps `Content-Type: text/plain` and `Content-Disposition`; a 400 problem from the service is passed through as 400 problem+json; `withException(IOException)` → 502 problem+json.
- **Fixed names:** `dev.ledger.web.SpaForwardController`, property `ledger.data-dir`, database file name `ledger` (→ `ledger.mv.db`), gateway path `/notify/**`. Start state: `SpaForwardTest` does not compile (`cannot find symbol SpaForwardController`), so the whole test module fails.

## Solution delta
1. `ledger-app/pom.xml`: `<properties><activated.profile>default</activated.profile></properties>`; `<profiles><profile><id>prod</id>` with `<activated.profile>prod</activated.profile>` and a `maven-resources-plugin` execution `copy-spa` (phase `prepare-package`, goal `copy-resources`, from `${project.basedir}/../../../dist/apps/ledger-web/browser` to `${project.build.outputDirectory}/static`).
2. `application.yaml`: `spring.profiles.default: '@activated.profile@'`. NEW `application-prod.yaml`: `spring.datasource.url: jdbc:h2:file:${ledger.data-dir:./data}/ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000`, `ledger.security.jwt-secret: ${LEDGER_SECURITY_JWT_SECRET}` (no default), `logging.level.dev.ledger: INFO`.
3. `dev.ledger.web.SpaForwardController` (`@Controller`; `@GetMapping({"/login", "/accounts", "/accounts/**", "/transfer"})` → `"forward:/index.html"`; `public static final String[] ROUTES`).
4. `SecurityConfig`: three new permit rules before `anyRequest().authenticated()`: `requestMatchers(HttpMethod.GET, "/", "/index.html", "/favicon.ico", "/*.js", "/*.css", "/media/**")`, `requestMatchers(HttpMethod.GET, SpaForwardController.ROUTES)`, `requestMatchers(HttpMethod.GET, "/notify/**")`.
5. `dev.ledger.notifications.NotifyGatewayController` (`@RestController @Hidden`, `@GetMapping("/notify/**")`): strips `/notify`, keeps the query string, `restClient.get().uri(target).exchange(…)` copies status, `Content-Type`, `Content-Disposition` and body; `ResourceAccessException` → `ResponseStatusException(BAD_GATEWAY)`. `NotificationsClientConfig` now exposes ONE `RestClient notificationsRestClient` bean (builder + the lesson-44 interceptor) used by both the generated `ApiClient` and the gateway.
6. `apps/ledger-api/project.json`: target `package-prod` — `./mvnw -B -ntp -Pprod -DskipTests package`, `dependsOn: [{ "projects": ["ledger-web"], "target": "build" }]`, outputs `{projectRoot}/ledger-app/target/*.jar`, NOT cached (its real input is another task's output in a git-ignored folder; keeping it uncached avoids teaching `dependentTasksOutputFiles` here).

## Deviations from CURRICULUM.md (D-P2M-05)
- **`NotifyGatewayController` is an addition.** The curriculum's jar "serves the SPA", but since lesson 39 the SPA also calls `/notify/**`, which only the dev-server proxy answered. Without a gateway the packaged app's notifications panel is dead. The gateway is the production twin of the proxy rule (same prefix, same rewrite) and makes "one origin" literally true. GET only; open like the service itself.
- **Explicit SPA route list instead of a catch-all forward**, to keep lesson 28's `anyRequest().authenticated()` (its check demands it, and deny-by-default is worth keeping). Cost: an unknown URL such as `/nope` gets Spring's 401 instead of Angular's NotFound page; a new Angular route must be added in two places (`app.routes.ts` and `SpaForwardController.ROUTES`). Say so in a trap box.
- `spring.profiles.default` (not `active`) carries the filtered value: `active` would switch every test run to a named profile; `default` only applies when nothing else is chosen, so tests (`default`), `spring-boot:run` (`dev`, set in the plugin configuration since lesson 5) and the prod jar (`prod`) each get what they should.
- The file DB lives in `${ledger.data-dir:./data}` — relative to the directory the jar is started FROM. `data/` is already git-ignored.

## Real output
- `npx nx run ledger-api:package-prod`: `Successfully ran target package-prod for project ledger-api and 3 tasks it depends on` (api-client:generate, notifications-client:generate, ledger-web:build). Maven: `--- resources:3.5.0:copy-resources (copy-spa) @ ledger-app ---` / `Copying 7 resources from ../../../dist/apps/ledger-web/browser to target/classes/static`.
- `unzip -l ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`: `BOOT-INF/classes/static/index.html`, `…/static/main-ZZIYLDGS.js`, `…/static/chunk-*.js` (the lazy feature chunks from lesson 34), `…/static/favicon.ico`, `BOOT-INF/classes/application.yaml`, `application-dev.yaml`, `application-prod.yaml`.
- `unzip -p …jar BOOT-INF/classes/application.yaml | grep default:` → `default: 'prod'`; after a plain `./mvnw process-resources` the file in `target/classes` says `default: 'default'` again (filtered resources are rewritten on every build — no stale profile; the copied `static/` files do stay in `target/classes` until `clean`, harmless).
- `./mvnw -B -Pprod -pl ledger-app help:active-profiles`:
  ```
  Active Profiles for Project 'dev.ledger:ledger-app:jar:0.1.0-SNAPSHOT':
  The following profiles are active:
   - prod (source: dev.ledger:ledger-app:0.1.0-SNAPSHOT)
  ```
- The jar, run by the check (`java -jar … --server.port=<free> --ledger.data-dir=<tmp> --ledger.notifications.base-url=http://127.0.0.1:<closed port>`, env `LEDGER_SECURITY_JWT_SECRET`), all ✔: started without `--spring.profiles.active`; log shows the prod profile; `ledger.mv.db` created; `GET /`, `/login`, `/accounts/1`, `/transfer` → 200 HTML containing `<ledger-root`; `GET /main-ZZIYLDGS.js` → 200; `GET /api/bank` → `"Ledger Bank"` (not "(dev)"); `GET /api/accounts` → 401; `POST /api/auth/login` (alice) → 200; `GET /notify/health` with nothing behind it → 502.
- A full browser run against the packaged jar + the Express bundle is recorded in lesson 42's notes (the final-state verification).

## Facts for boxes
- Two different things are both called "profile": a **Maven profile** changes the BUILD (which POM fragments apply; chosen with `-P` at build time), a **Spring profile** changes CONFIGURATION at run time (which `application-<name>.yaml` is loaded). This lesson connects them with one filtered property. "A Maven profile is not a Spring profile" is the trap title.
- Filtering uses `@…@`, not `${…}`, because spring-boot-starter-parent reconfigures the resources plugin (`<delimiter>@</delimiter>`, `useDefaultDelimiters=false`) so that Spring's own `${placeholder}`s survive the build. The value must be quoted in YAML (`'@activated.profile@'`). Only `src/main/resources/application*` files are filtered by the parent.
- `@Controller` vs `@RestController` for the forward: with `@RestController` the browser would receive the 23 characters `forward:/index.html` (not run; standard MVC behaviour).
- Lazy chunks need the `"/*.js"` permit: without it the shell loads and the first route change fails with 401 on `chunk-….js` (not run).
- My own bug while writing the check: a regex that strips `/* … */` comments from Java source ate half of `SecurityConfig`, because `"/*.js", "/*.css", "/media/**"` contain `/*` and `*/`-like sequences. Dry aside material at most.

## Checks (4)
`profile-shape` · `active-profiles` (`-Pprod` lists `prod` with its source; without `-P` it does not) · `junit-lesson-41` (`-Dgroups=lesson-41,lesson-28,lesson-38,lesson-44`, ≥20 tests) · `package-prod` (`nx run ledger-api:package-prod`, then `checks/jar-smoke.mjs`: jar listing, filtered yaml, then the real run above on a free port with a temp data dir; SIGTERM, SIGKILL after 10 s; temp dir removed).

## Docs fetched live (2026-12-13)
- https://docs.spring.io/spring-boot/how-to/properties-and-configuration.html — "You can automatically expand properties in the Maven project by using resource filtering. If you use the spring-boot-starter-parent, you can then refer to your Maven 'project properties' with @..@ placeholders"; "Only production configuration is filtered that way (in other words, no filtering is applied on src/test/resources)."; "The useDefaultDelimiters property is important if you use standard Spring placeholders (such as ${placeholder}) in your configuration. If that property is not set to false, these may be expanded by the build."
- NOT fetched: maven.apache.org introduction-to-profiles, guide-building-for-different-environments, resources-plugin filter example (CURRICULUM links); Spring's documentation of `spring.profiles.default` in a config file (it works — the jar run proves it — but no doc sentence was read). Fetch before quoting.

## Lesson writer (2026-12-16) — lesson.md, quiz.json, hints.json

Prof-notes style; 2,578 prose words (validator), 8 figures (timeline, panels, stack ×2, compare, sequence, boxes ×2), 3 key concepts, 2 worked examples, 4 Your turns, 2 traps, 1 Try it. Validator: 0 errors, 0 warnings; links 10/10 ok; render-check ✔ (all target viewports, both themes, IDE open/closed).

**Re-verified by running the lesson-41-solution tag** (scratch worktree, removed afterwards; `dist/` copied from reference/; no `install`):
- Effective POM of ledger-app: two resource sets (filtered `**/application*.{yml,yaml,properties}` / the rest unfiltered), `<delimiter>@</delimiter>`, `useDefaultDelimiters=false`. Build log: `Copying 3 resources from src/main/resources` + `Copying 0 resource`.
- `help:evaluate -Dexpression=activated.profile`: `prod` with -Pprod, `default` without. `process-resources -Dactivated.profile=staging` → `default: 'staging'`.
- `-Pprd` (typo): `[WARNING] The requested profile "prd" could not be activated because it does not exist.` and BUILD SUCCESS.
- Lifecycle order in ledger-app with -Pprod: copy-openapi-contract → default-resources → copy-spa → `Building jar` → repackage.
- copy-spa bound to `package` instead: `Building jar` runs BEFORE copy-spa (default-binding executions first); jar has 0 `static/index.html`, but `target/classes/static` has the files (a later build without clean would zip stale ones — reasoning, not run).
- `dist/` missing: `skip non existing resourceDirectory …/dist/apps/ledger-web/browser`, BUILD SUCCESS, jar without index.html.
- Jar without `LEDGER_SECURITY_JWT_SECRET`: log `No active profile set, falling back to 1 default profile: "prod"`, creates `./data/ledger.mv.db`, applies 7 migrations, then fails with `IllegalStateException: ledger.security.jwt-secret must be at least 32 bytes (256 bits) for HS256`. Cause: an unresolvable `${…}` is kept literally (29 chars). Proven on another key: `--ledger.currency='${NOPE_NOT_SET}'` → `GET /api/bank` returned `"currency":"${NOPE_NOT_SET}"`.
- Jar with a secret, port 8141: `/`, `/login`, `/accounts/1`, `/transfer` → 200 text/html; `/main-ZZIYLDGS.js` → 200 text/javascript; `/favicon.ico` → 200 image/x-icon; `/api/bank` → `Ledger Bank`; `/api/accounts` and `/nope` → 401; `/notify/health` → 502 application/problem+json.
- Persistence: alice (password `password`) deposits 25.00 → 125.00; after restart with the same secret the OLD token still works and balance is 125.00; second start logs `Schema "public" is up to date. No migration necessary.`

**Docs fetched live (2026-12-16) and quoted:** maven.apache.org introduction-to-profiles (definition, `-P`, activeByDefault, elements a profile may modify, malformed POM); resources-plugin filter.html and copy-resources.html (v3.5.0); Spring Boot how-to properties-and-configuration (@..@, default profile); Boot maven-plugin using.html (the page served is 4.2.0's; the @..@ sentence matches the effective POM of 4.1.2); external-config (profile-specific files override; `${name:default}`); web/servlet static content + welcome page; Spring Framework viewresolver `forward:`; nx.dev project-configuration (object-form dependsOn).

**Corrections to the builder notes:** `forward:/index.html` is 19 characters, not 23. `/api/bank` was permitted in lesson 28, not 29.

**Unverified (reasoning, marked as such or phrased conservatively):** with `@RestController` the body would be the text `forward:/index.html` (standard MVC, not run); Your turn "Why the quotes" (c): an `activeByDefault` prod profile would make tests boot in prod (not run); YAML `@` as a reserved indicator (YAML spec, not fetched); `ProdProfileTest.theDevSecretIsNotUsedInProd` would still pass without the jwt-secret line because the test's `@DynamicPropertySource` sets the property (read from the test source, not run).

**Kit:** no limitation hit. Figure 41.6 uses the label `forward` instead of `forward:/index.html` (too wide for a 4-actor column).

**Answer-key observation (not a bug in the checks, worth knowing):** the prod jar migrates the file database BEFORE failing on the missing secret, and the refusal depends on the placeholder text being shorter than 32 bytes. A startup check (e.g. `@NotBlank`/a pattern rejecting `${` on `ledger.security.jwt-secret`) would make the failure intentional; left as is, and taught as a trap.
