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
