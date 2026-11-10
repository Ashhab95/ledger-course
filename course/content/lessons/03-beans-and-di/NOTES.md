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
