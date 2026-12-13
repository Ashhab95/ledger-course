# Lesson 03 — writer notes

## Sources of truth used
- `git -C reference diff lesson-03-start lesson-03-solution` (7 new classes, all shown verbatim in the lesson); start delta `lesson-02-solution..lesson-03-start` adds `BeanWiringTest` and `AccountServiceTest` (check files; the lesson quotes three lines of `AccountServiceTest`).
- `checks.json` + `checks/di-style.mjs` (rules repeated in recipe step 5).

## Real output captured (worktree of reference @ lesson-03-solution)
- `./mvnw test -Dgroups=lesson-03` → `Tests run: 4 … Time elapsed: 1.084 s -- in dev.ledger.BeanWiringTest`, `Tests run: 3 … Time elapsed: 0.061 s -- in dev.ledger.account.AccountServiceTest`, `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0`. Scaled table: 1.084 / 0.061 ≈ 17.8 → "~18 minutes" when the unit-test class = 1 minute.
- Test log: `ReferenceGenerator ready (prefix LDG-DBEA)` and `(prefix LDG-9EBA)` (used as labels in Figure 1.8; the lesson says prefixes are random per run).
- `timeout 25 ./mvnw -B -pl ledger-app spring-boot:run` → `DemoDataLoader wired …` before `Tomcat started on port 8080`, `Started LedgerApplication in 0.601 seconds (process running for 0.744)`, then `Seeded 2 demo accounts`; no `ReferenceGenerator ready` line at all (WORKED EXAMPLE).
- Experiments (reverted): removing `@Repository` → `Parameter 0 of constructor in dev.ledger.account.AccountService required a bean of type 'dev.ledger.account.AccountRepository' that could not be found.` / `Consider defining a bean of type 'dev.ledger.account.AccountRepository' in your configuration.`; adding a second `@Repository` → `… required a single bean, but 2 were found: - inMemoryAccountRepository … - otherAccountRepository …`.

## Deviations from the answer key
- `Account.java`'s Javadoc in the answer key says "it becomes a JPA entity in lesson 08"; CURRICULUM v2 makes JPA lesson 09. The lesson listing says "lesson 09". This is a comment-only difference (no check reads it); the reference file still says 08 and should be fixed there by whoever owns reference/.
- The `←` comments are additions for teaching; code is otherwise verbatim.
- CURRICULUM lists `InitializingBean` and callback order: the answer key does not use `InitializingBean`, so the lesson only states the documented order (`@PostConstruct` → `afterPropertiesSet()` → custom init) and the docs' recommendation of `@PostConstruct`.
- Figure 1.7 is drawn as three stacked full-width panels (`columns: 1`) so no text is scaled down in the 70ch column.

## Unverified
- "`@Service`/`@Controller` are specialisations of `@Component`; `@Repository` adds persistence exception translation" — from classpath-scanning.html; whether translation is active depends on a `PersistenceExceptionTranslationPostProcessor`, which the lesson does not claim.
- FastAPI comparison ("resolves dependencies per request") is from general FastAPI knowledge, not fetched.

## Docs fetched (live, 2026-11-09; curl + text extraction)
- https://docs.spring.io/spring-framework/reference/core/beans/introduction.html (IoC/DI definition, bean definition)
- https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html (FROM THE DOCS quote on constructor injection)
- https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html (scope table; FROM THE DOCS quote on prototypes)
- https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html (combining lifecycle mechanisms: order; recommendation of @PostConstruct)
- https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html (stereotypes, @Repository exception translation)
- https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html (@Bean / @Configuration)
- https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Configuration.html (`proxyBeanMethods`)
- https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html (constructor injection, single constructor needs no @Autowired)
- https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html (main class in root package)
- https://docs.spring.io/spring-boot/reference/features/spring-application.html (ApplicationRunner "called just before SpringApplication.run(…) completes")

## Prof-notes rewrite (2026-12-12)
- **What changed:** body rewritten in the prof-notes style: `:::questions` with this run's numbers, connecting paragraph from lesson 02, five claim-titled sections ("Wiring by hand works until the graph grows" → composition root and why IoC; "The container reads constructors as a shopping list"; "Constructor injection is what makes the fast test possible"; "One vault, many deposit slips"; "Seeding waits for the finished context"), `:::answers`, three takeaways, annotated reading. Boxes: 1 keyidea (the old one-thing sentence + the teller analogy), 2 worked (None, one, or two candidates; The order in the log), 3 yourturn, 2 trap, 1 tryit, 3 docs. Figures 2 → 5, numbered 3.1–3.5, width 520 (the old 640-px panels/compare are redrawn smaller): 3.1 who-needs-whom graph (new), 3.2 snapshot panels (a)/(b)/(c), 3.3 unit test vs `@SpringBootTest` compare (new), 3.4 singleton vs prototype compare, 3.5 startup timeline (new).
- **Code listings are now verbatim** from `lesson-03-solution` (the old version added `←` teaching comments inside the code). `Account.java` is shown with its class Javadoc omitted and the text says so, because that Javadoc in the answer key says "it becomes a JPA entity in lesson 08" while JPA is lesson 09. **Answer-key nit (not fixed, reference/ is not mine):** `apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/Account.java` Javadoc should say lesson 09.
- **Re-verified by running** (worktree of reference @ lesson-03-solution):
  - `./mvnw test -Dgroups=lesson-03` → `Tests run: 4 … Time elapsed: 0.937 s -- in dev.ledger.BeanWiringTest`, `Tests run: 3 … 0.055 s -- in dev.ledger.account.AccountServiceTest`, `Tests run: 7, Failures: 0`; prefixes `LDG-6AAF`, `LDG-EC88` (questions, Figure 3.4, Try it). Scaled table: 0.937 / 0.055 = 17.0 → "17 minutes".
  - `spring-boot:run` (port 8092): `DemoDataLoader wired …`, `Tomcat started on port 8092`, `Started LedgerApplication in 0.483 seconds (process running for 0.594)`, `Seeded 2 demo accounts`; no `ReferenceGenerator ready`. The lesson's worked example shows port 8080 (the learner's port) with this run's timings.
  - `LedgerConfig.java` removed → `Parameter 1 of constructor in dev.ledger.account.AccountService required a bean of type 'java.time.Clock' that could not be found.` / `Consider defining a bean of type 'java.time.Clock' in your configuration.` (Your turn "Where the clock comes from").
  - Zero/two-candidate messages for `AccountRepository` reused from the previous writer's run (above).
- **Unverified / reasoned:** Your turn "References for Alice and Bob" (a prototype injected into the singleton gives `LDG-xxxx-1`/`-2` and one `ready` line) is reasoned from the scopes docs ("Singleton Beans with Prototype-bean Dependencies"), not run. "0.1 + 0.2 must equal 0.3" is the standard floating-point example, not run here. Python comparison (module-level `create_app()` as a composition root) is general knowledge.
- **Kit:** no further features needed; Figure 3.2 (c) uses step badges.
- **Validator:** 0 errors, 0 warnings, 2,408 words, links 9/9 ok. **Render-check pending** (no server on :4300); figures inspected in both palettes with a local Playwright render of the kit.
- quiz.json and hints.json unchanged (consistent with the new text).

**Figure pass (2026-12-12).** Figure 3.2: the (a) edges were bare dashed arrows; now labelled "needs" with a legend entry for the dashed line; (c) puts the one accent on the repository (the only change, as the Look paragraph says); panel titles use backticks; Look wording matches the arrow directions. Figure 3.4: "getBean #1" wrapped onto two lines in an 84px box; now `getBean` with a "call 1/2" sub-line. Figure 3.5: caption code in backticks. Render-check ✔ (5 figures); validator 0 errors, 0 warnings.
