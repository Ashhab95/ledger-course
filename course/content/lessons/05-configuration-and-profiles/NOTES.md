# Lesson 05 — writer notes (P4, W2)

## Sources of truth
- Diff: `git -C reference diff lesson-05-start lesson-05-solution` (8 files) + start delta `lesson-04-solution..lesson-05-start` (3 tests).
- Real output captured in a throwaway worktree of `lesson-05-solution` (removed afterwards); reference/ untouched.

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-boot/reference/features/external-config.html (4.1.2): 15-item PropertySource order, "Later property sources can override the values defined in earlier ones", config-data file order, "profile-specific files always overriding the non-specific ones", relaxed-binding table, env-var rules (quoted), `@Value` vs `@ConfigurationProperties` table (quoted sentence), records + `@DefaultValue` (nested instance null when absent), `@ConfigurationPropertiesScan`.
- https://docs.spring.io/spring-boot/reference/features/profiles.html (4.1.2): `spring.profiles.active`, `default` profile.
- https://docs.spring.io/spring-boot/reference/using/auto-configuration.html (4.1.2): non-invasive auto-config, `--debug` conditions report.
- https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html (4.1.2): `@ConditionalOnProperty` (havingValue, matchIfMissing), `ApplicationContextRunner`.
- https://docs.spring.io/spring-boot/maven-plugin/run.html and /maven-plugin/using.html (4.1.2): `profiles` parameter, user property `spring-boot.run.profiles`, the `${app.profiles}` pattern.
- https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide: "Optional dependencies are no longer included in uber jars."

## Checked outputs used in the text
- `curl /api/bank` under spring-boot:run (dev): `{"bankName":"Ledger Bank (dev)","currency":"CAD","dailyTransferLimit":5000.0}`.
- `LEDGER_BANK_NAME="Env Bank"` → `"bankName":"Env Bank"` with dev active.
- `java -jar … --ledger.limits.daily-transfer=5000.00` → `5000.00`; YAML `5000.00` → `5000.0` (YAML float loses the scale).
- `java -jar …` → default profile, "Ledger Bank"; `SPRING_PROFILES_ACTIVE=dev LEDGER_CURRENCY=EUR java -jar …` → dev name, EUR.
- `-Dspring-boot.run.profiles=foo` → `-X` shows `(f) profiles = [foo]`, `Application arguments: --spring.profiles.active=foo`, log `The following 1 profile is active: "foo"`.
- `--debug --ledger.demo-data.enabled=false` → `DemoDataLoader: Did not match: - @ConditionalOnProperty (ledger.demo-data.enabled=true) found different value in property 'ledger.demo-data.enabled'`.
- Removing `@EnableConfigurationProperties(LedgerProperties.class)` from BankControllerTest (temporarily, in the worktree) → `No qualifying bean of type 'dev.ledger.config.LedgerProperties' available`.
- `./mvnw -q -B test -Dgroups=lesson-05 …` → `Checked: 7 test(s) in 3 class(es) ran in this invocation.`

## Deviations / observations
- The Boot plugin docs imply a literal `<profiles>` list cannot be overridden from the command line (they recommend `${app.profiles}`); empirically `-Dspring-boot.run.profiles` DID override it with Maven 3.9.15 + plugin 4.1.2. The lesson states the observed behaviour (the answer key's POM comment relies on it).
- `files:` uses plain practice-relative paths (module visible in the path) because the build drawer opens them in the IDE and the validator checks they exist at the solution tag.
- The YAML-float scale loss (`5000.0`) is real answer-key behaviour; the lesson flags it as a gotcha rather than changing the key.

## Unverified
- Nothing load-bearing. The statement that Boot's own auto-configuration classes are guarded by the same kind of conditions is from the developing-auto-configuration page (paraphrased, not quoted).

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style: `:::questions`/`:::answers`, claim-titled sections, one example carried through (the `bankName` lookup and the demo seeder). Boxes: 2 keyidea, 3 worked, 5 yourturn, 2 trap, 1 tryit, 3 docs, 1 jargon. 7 figures (5.1–5.7), was 3. Code listings unchanged from the solution tag; `← ` comments are marked as ours.
- Fixed: old figure 3 (condition panels) rendered at 10.3px; redrawn as 5.6 with 132px nodes and sans labels (min text now 11.0px). Old figure 2 scrolled (536px); the side notes were shortened.
- Re-verified in a throwaway worktree of `lesson-05-solution` (port 8471, removed afterwards):
  - runs A–D: `Ledger Bank`, `Ledger Bank (dev)`, `Env Bank`, `CLI Bank` (worked example 5.1).
  - `LEDGER_LIMITS_DAILYTRANSFER=750.00` → `"dailyTransferLimit":750.00` (scale kept; YAML float gives 5000.0).
  - `--ledger.demo-data.enabled=yes` → `GET /api/accounts` `[]`; a throwaway `@SpringBootTest(properties="ledger.demo-data.enabled=yes")` printed `enabled()=true beans=0` (worked example 5.2, the trap). `=TRUE` seeded both accounts.
  - Surefire times for `-Dgroups=lesson-05`: Defaults 1.916 s, DevProfile 0.201 s, Binding 0.175 s, BankControllerTest 0.319 s, DemoDataConditionTest 0.148 s.
  - Try-it command `LEDGER_BANK_NAME="Env Bank" ./mvnw -pl ledger-app spring-boot:run -Dspring-boot.run.arguments="--ledger.bank-name=CLI --debug"` → dev profile, `"bankName":"CLI"`, `DemoDataLoader matched` under Positive matches. A value with a space is split by the plugin, so the try-it uses one word.
- Docs re-fetched 2026-12-12 (external-config): "Later property sources can override…", "profile-specific files always overriding the non-specific ones", "If the `security` property is not present at all, then the `Security` instance will be `null`."
- Render check: the course server was not running on 4300, so I ran `course/tools/render-check.mjs --base http://localhost:4391` against a scratch server that serves the server's own `devDiagramsHtml` (course/server/src/dev-diagrams.ts). Result: pass, min text 11.0px, all 484px.
- Validator passes with no errors (the validator already accepts the new directives).
- Kit wishes: 5.2 would read better with curved edges (the routed right-side edges stand in for them), and 5.7 would be better drawn as a `sequence` diagram (Environment → conditions → binding → runners).
- Unverified: "the condition compares without regard to case" is inferred from the `TRUE` run, not quoted from docs.

**Figure pass (2026-12-12).** Figure 5.5: the accent sat on `dailyTransfer` while caption and Look paragraph point at `bankName`; the accent now marks `bankName` (Look says "the crimson leaf"). Figures 5.4–5.7: code in captions, Look paragraphs and panel titles in backticks. Kit wishes reconsidered: 5.2's routed right-side edges read cleanly (curves would cross the stacked sources), and 5.7 stays a timeline because its point is the order of phases, which a sequence diagram would not show better. Render-check ✔ (7 figures); validator 0 errors, 0 warnings.

## Format 3 rewrite: intuition first (2026-12-22)

**Ideas, in order:** (1) the settings binder you already have: `application.yaml` from lesson 02, property, YAML, `server.port` (the window number, = Boot's default) and `spring.application.name` (the `[ledger]` in every log line; lesson 02's test); Boot's own properties are lookup; (2) Ledger's own settings read into one record: the `ledger:` block, `LedgerProperties`, `@ConfigurationProperties`, binding, relaxed names, `@DefaultValue`, `@ConfigurationPropertiesScan`, `BankController`/`GET /api/bank`; pydantic-settings comparison; `@Value` named once as the style we do not use (With-your-assistant try-it); (3) one setting, several places: file / environment variables / command line, "notes laid on the binder", the Environment; env-var spelling rule; four-starts worked example; YAML-float trap; (4) profiles: a different page for a different kind of day, `application-dev.yaml`, the parked `No active profile set` line read, `The following 1 profile is active: "dev"` + the DEBUG line, the plugin's `<profiles>` vs plain `java -jar`; (5) conditions: hire only if, `@ConditionalOnProperty` on `DemoDataLoader`, accounts `[]`; auto-configuration = conditions, read from a real `--debug` report (Tomcat `@ConditionalOnClass`, Jackson `@ConditionalOnMissingBean`, our `DemoDataLoader` negative match); trap record default vs condition default; (6) how the course checks it: the three tests as three sizes of container.

**Pictures used (pictures.md, lesson 05 mappings):** settings binder read once at opening = configuration properties; training day vs business day, a different page of the binder = profile; head office fits a standard part only if you did not bring your own = conditional beans / overriding a Boot default. Additions within the family: higher sources = "notes laid on top of the binder's page" (the topmost note that mentions a setting is the one read); a condition = "a check the manager makes before hiring". Where the picture stops fitting: environment variables are not really "notes on the binder" but properties of the machine; the text says "settings that belong to the machine".

**Book/doc sequencing modelled on:** the Spring Boot reference, Externalized Configuration (the file first, then type-safe properties, then the source order, then profiles) and "Creating your own auto-configuration" for conditions; Spilcă, *Spring Start Here*, ch. 4–5 for "the context decides which beans exist" framing. Wording ours.

**Deferrals picked up:** from lesson 01: `No active profile set` (section "Profiles"). From lesson 02: `application.yaml`, `spring.application.name`, `server.port` (section "The settings binder you already have").

**Deferral ledger (frontmatter):** `<optional>true</optional>` → 08; a Boot default replaced by our own bean (ProblemDetail error handling; Boot's handler is `@ConditionalOnMissingBean(ResponseEntityExceptionHandler)`) → 06; money with exact decimals → 11; prod profile and settings outside the jar → 41; demo accounts moving to migrations (the demo switch disappears) → 10. Marked lookup (no lesson): the 15-source order, Boot's property list, condition annotation list, plugin XML, `ApplicationContextRunner` API, `-Dspring-boot.run.arguments`.

**What was run (scratch worktree of reference @ lesson-05-solution, packaged jar, port 18050; the lesson shows 8080):**
- A `java -jar` → `No active profile set, falling back to 1 default profile: "default"`, `{"bankName":"Ledger Bank","currency":"CAD","dailyTransferLimit":5000.0}`.
- B `SPRING_PROFILES_ACTIVE=dev` → `The following 1 profile is active: "dev"`, `Ledger Bank (dev)`; the next line is `DEBUG … Running with Spring Boot v4.1.2, Spring v7.0.10`.
- C + `LEDGER_BANKNAME="Env Bank"` → `Env Bank`; D + `--ledger.bank-name=CLI Bank` → `CLI Bank`.
- E `--ledger.demo-data.enabled=false` → `GET /api/accounts` → `[]`.
- F `--spring.application.name=teller` → log lines show `[teller]` instead of `[ledger]`.
- `--debug` with demo-data off: Positive matches include `TomcatServletWebServerAutoConfiguration matched: @ConditionalOnClass found required classes 'jakarta.servlet.ServletRequest', 'org.apache.catalina.startup.Tomcat', …` and `JacksonAutoConfiguration#jacksonJsonMapper matched: @ConditionalOnMissingBean (types: tools.jackson.databind.json.JsonMapper; SearchStrategy: all) did not find any beans`; Negative matches `DemoDataLoader: Did not match: @ConditionalOnProperty (ledger.demo-data.enabled=true) found different value in property 'ledger.demo-data.enabled'`.
- Reused from the earlier notes (same answer key): `LEDGER_LIMITS_DAILYTRANSFER=750.00` → 750.00; dev + `LEDGER_CURRENCY=EUR`; `=yes` → no accounts while the record says true; the try-it command's results; test timings 1.916 s / 0.319 s / 0.148 s; `spring-boot:run` → dev profile and `Ledger Bank (dev)`. These are labelled "the builder's run" in the text.
- Task followed from the text alone (listings extracted from lesson.md, POM edits at the stated places, import + annotation added to `DemoDataLoader`) in a fresh `lesson-05-start` worktree; all new/changed files identical to `lesson-05-solution` except POM and `DemoDataLoader` comments; `npm run check -- 05 --repo …/wt-05` → 2/2 passed.

**Unverified:** "change server.port to 8081 and the log says Tomcat started on port 8081" (observed with the port given on the command line, 18050, not by editing the file). "The condition compares without regard to case" is no longer claimed.

**Lost its home:** the numeric ranks of the sources (3/5/11/12) and the full source list (now a link: lookup); the relaxed-binding spelling table and the legacy `LEDGER_BANK_NAME` form; the Your turn on a missing nested section (the rule stays in one sentence); the jargon box on annotation processors (one sentence in the task); the `:::docs` quotes; the "Where the 1.9 seconds go" worked example (reduced to one sentence); opening questions/answers.

**Split:** not recommended (~4,200 prose words). If ever needed, cut before "Conditions: hire only if the binder says so" (configuration and profiles | conditions and auto-configuration).

**Map/kit needs:** none.

**Validation:** validator 0 errors 0 warnings; terms-first-use reviewed (fixed an unexplained `curl -s`); render-check ✔ (8 figures).
