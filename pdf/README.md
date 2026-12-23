# Lesson PDFs

Every lesson of the Ledger course as a PDF, in two editions: `light/` (white page, ink text) and `dark/` (true black, for OLED screens; the page is #000000 edge to edge).

Generated 2026-12-23 from course commit `bf8b4c2` by `npm run pdf` (do not edit by hand).

- **File names** are `lesson-NN-slug.pdf`; lesson numbers follow the reading order, so the files sort the way the course is read.
- **Layout:** A4, text is real text (selectable, searchable), figures are vector. Each lesson has the lesson itself, then *Solutions* (every "Your turn" solution; the exercise says which page), then the quiz, then the quiz's answer key on a new page. Hints are not printed.
- **Whole course in one file:** [light/ledger-course.pdf](light/ledger-course.pdf) (1561 pages, 36.8 MB) · [dark/ledger-course.pdf](dark/ledger-course.pdf) (1561 pages, 36.8 MB), with a cover, contents by phase and PDF bookmarks.

## Regenerating

```
npm run pdf                    # only lessons whose content or layout changed, both themes
npm run pdf -- --all           # everything
npm run pdf -- --lesson 16     # one lesson          --theme light|dark|both
npm run pdf -- --combined      # also the whole-course PDFs
npm run pdf -- --solutions inline|end|none   # where the Your-turn solutions go (default: end)
npm run pdf -- --check         # verify: a PDF per lesson and theme, nothing wider than the page, dark pages black to the edge, nothing stale
```

## Lessons (52; light 62.5 MB, dark 62.5 MB)

| Order | Lesson | Title | Pages | Light | Dark |
|---|---|---|---|---|---|
| 11 | 10 | Maven troubleshooting lab: reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh | 24 | [light](light/lesson-10-maven-troubleshooting-lab.pdf) 1.0 MB | [dark](dark/lesson-10-maven-troubleshooting-lab.pdf) 1.0 MB |
| 12 | 11 | Spring Data JPA and H2 | 32 | [light](light/lesson-11-jpa-and-h2.pdf) 1.2 MB | [dark](dark/lesson-11-jpa-and-h2.pdf) 1.2 MB |
| 13 | 12 | Schema migrations with Flyway | 24 | [light](light/lesson-12-flyway-migrations.pdf) 1.0 MB | [dark](dark/lesson-12-flyway-migrations.pdf) 1.0 MB |
| 14 | 13 | A deposit is two writes: the journal, a transaction, @Transactional and the proxy | 27 | [light](light/lesson-13-deposits-transactions-money.pdf) 1.1 MB | [dark](dark/lesson-13-deposits-transactions-money.pdf) 1.1 MB |
| 15 | 14 | Exact money: BigDecimal, NUMERIC(19,4), money as a JSON string, and the deposit endpoint | 26 | [light](light/lesson-14-exact-money-and-the-deposit-endpoint.pdf) 1.0 MB | [dark](dark/lesson-14-exact-money-and-the-deposit-endpoint.pdf) 1.0 MB |
| 16 | 15 | Transfers | 31 | [light](light/lesson-15-transfers.pdf) 1.2 MB | [dark](dark/lesson-15-transfers.pdf) 1.2 MB |
| 17 | 16 | Locking: making transfers safe under concurrency | 28 | [light](light/lesson-16-locking.pdf) 1.2 MB | [dark](dark/lesson-16-locking.pdf) 1.2 MB |
| 18 | 17 | Transaction history with paging and queries | 27 | [light](light/lesson-17-transaction-history-paging.pdf) 1.1 MB | [dark](dark/lesson-17-transaction-history-paging.pdf) 1.1 MB |
| 19 | 18 | Standalone components and templates | 33 | [light](light/lesson-18-components-and-templates.pdf) 1.2 MB | [dark](dark/lesson-18-components-and-templates.pdf) 1.2 MB |
| 20 | 19 | Signals, services, DI — and events | 30 | [light](light/lesson-19-signals-services-di.pdf) 1.2 MB | [dark](dark/lesson-19-signals-services-di.pdf) 1.2 MB |
| 21 | 20 | HttpClient, the dev proxy, and your first project.json edit | 36 | [light](light/lesson-20-httpclient-and-proxy.pdf) 1.4 MB | [dark](dark/lesson-20-httpclient-and-proxy.pdf) 1.4 MB |
| 22 | 21 | Routing | 27 | [light](light/lesson-21-routing.pdf) 1.1 MB | [dark](dark/lesson-21-routing.pdf) 1.1 MB |
| 23 | 22 | Reactive forms: the deposit form | 30 | [light](light/lesson-22-reactive-forms-deposit.pdf) 1.3 MB | [dark](dark/lesson-22-reactive-forms-deposit.pdf) 1.3 MB |
| 24 | 23 | Signal Forms: the transfer form | 30 | [light](light/lesson-23-signal-forms-transfer.pdf) 1.2 MB | [dark](dark/lesson-23-signal-forms-transfer.pdf) 1.2 MB |
| 25 | 24 | httpResource and the transaction history view | 29 | [light](light/lesson-24-httpresource-history.pdf) 1.3 MB | [dark](dark/lesson-24-httpresource-history.pdf) 1.3 MB |
| 26 | 25 | Testing Angular: TestBed, fixtures, harnesses | 27 | [light](light/lesson-25-angular-testing.pdf) 1.2 MB | [dark](dark/lesson-25-angular-testing.pdf) 1.2 MB |
| 27 | 26 | Writing the OpenAPI contract | 33 | [light](light/lesson-26-openapi-contract.pdf) 1.2 MB | [dark](dark/lesson-26-openapi-contract.pdf) 1.2 MB |
| 28 | 27 | Plugins and executions: generating Spring interfaces | 27 | [light](light/lesson-27-generate-spring-interfaces.pdf) 1.2 MB | [dark](dark/lesson-27-generate-spring-interfaces.pdf) 1.2 MB |
| 29 | 28 | Implementing the contract | 30 | [light](light/lesson-28-implement-the-contract.pdf) 1.3 MB | [dark](dark/lesson-28-implement-the-contract.pdf) 1.3 MB |
| 30 | 29 | Generating the Angular client as a cached Nx target | 24 | [light](light/lesson-29-generate-angular-client.pdf) 1.2 MB | [dark](dark/lesson-29-generate-angular-client.pdf) 1.2 MB |
| 31 | 30 | Swagger UI with springdoc and drift detection | 22 | [light](light/lesson-30-swagger-ui-springdoc.pdf) 1.1 MB | [dark](dark/lesson-30-swagger-ui-springdoc.pdf) 1.1 MB |
| 32 | 31 | Spring Security fundamentals and users | 33 | [light](light/lesson-31-spring-security-users.pdf) 1.2 MB | [dark](dark/lesson-31-spring-security-users.pdf) 1.2 MB |
| 33 | 32 | Issuing and validating JWTs | 31 | [light](light/lesson-32-jwt-login-resource-server.pdf) 1.2 MB | [dark](dark/lesson-32-jwt-login-resource-server.pdf) 1.2 MB |
| 34 | 33 | Angular authentication: login, interceptor, guard | 36 | [light](light/lesson-33-angular-auth.pdf) 1.4 MB | [dark](dark/lesson-33-angular-auth.pdf) 1.4 MB |
| 35 | 34 | Authorization: ownership and method security | 35 | [light](light/lesson-34-authorization-ownership.pdf) 1.3 MB | [dark](dark/lesson-34-authorization-ownership.pdf) 1.3 MB |
| 36 | 35 | The project graph, caching and affected | 31 | [light](light/lesson-35-nx-graph-cache-affected.pdf) 1.2 MB | [dark](dark/lesson-35-nx-graph-cache-affected.pdf) 1.2 MB |
| 37 | 36 | Libraries and generators I: ui and data-access | 26 | [light](light/lesson-36-nx-libraries-ui-data-access.pdf) 1.0 MB | [dark](dark/lesson-36-nx-libraries-ui-data-access.pdf) 1.0 MB |
| 38 | 37 | Libraries and generators II: feature libraries and the thin shell | 25 | [light](light/lesson-37-nx-feature-libraries.pdf) 1.1 MB | [dark](dark/lesson-37-nx-feature-libraries.pdf) 1.1 MB |
| 39 | 38 | Module boundaries | 24 | [light](light/lesson-38-nx-module-boundaries.pdf) 1.1 MB | [dark](dark/lesson-38-nx-module-boundaries.pdf) 1.1 MB |
| 40 | 39 | Plugins and inferred tasks (incl. the experimental @nx/maven) | 24 | [light](light/lesson-39-nx-plugins-inferred-tasks.pdf) 1.1 MB | [dark](dark/lesson-39-nx-plugins-inferred-tasks.pdf) 1.1 MB |
| 41 | 40 | A contract-first Express 5 microservice (generated TypeScript models) | 44 | [light](light/lesson-40-express-notifications.pdf) 1.5 MB | [dark](dark/lesson-40-express-notifications.pdf) 1.5 MB |
| 42 | 41 | Calling the microservice from Spring with a generated Java client, after the commit | 33 | [light](light/lesson-41-http-interface-clients-events.pdf) 1.3 MB | [dark](dark/lesson-41-http-interface-clients-events.pdf) 1.3 MB |
| 43 | 42 | Statements and a notifications panel through a second generated Angular client | 34 | [light](light/lesson-42-statements-notifications-panel.pdf) 1.3 MB | [dark](dark/lesson-42-statements-notifications-panel.pdf) 1.3 MB |
| 44 | 43 | One transfer end to end: generated models in three tiers and a correlation id | 35 | [light](light/lesson-43-one-transfer-end-to-end.pdf) 1.4 MB | [dark](dark/lesson-43-one-transfer-end-to-end.pdf) 1.4 MB |
| 45 | 44 | End-to-end tests with Playwright | 34 | [light](light/lesson-44-playwright-e2e.pdf) 1.3 MB | [dark](dark/lesson-44-playwright-e2e.pdf) 1.3 MB |
| 46 | 45 | Profiles and resource filtering: one jar that serves the SPA | 32 | [light](light/lesson-45-profiles-filtering-spa-jar.pdf) 1.3 MB | [dark](dark/lesson-45-profiles-filtering-spa-jar.pdf) 1.3 MB |
| 47 | 46 | Repositories, settings.xml, and SNAPSHOT vs release | 26 | [light](light/lesson-46-repositories-settings-release.pdf) 1.1 MB | [dark](dark/lesson-46-repositories-settings-release.pdf) 1.1 MB |
| 48 | 47 | A shared parent POM: published, inherited, overridden, bumped | 40 | [light](light/lesson-47-shared-parent-pom.pdf) 1.4 MB | [dark](dark/lesson-47-shared-parent-pom.pdf) 1.4 MB |
| 49 | 48 | A second microservice: its own contract, a generated server on its side and a generated client on the caller's | 34 | [light](light/lesson-48-presentation-service-over-microservices.pdf) 1.3 MB | [dark](dark/lesson-48-presentation-service-over-microservices.pdf) 1.3 MB |
| 50 | 49 | Composing one reply from several services: the overview, parallel calls, timeouts and partial answers | 34 | [light](light/lesson-49-composing-one-reply-from-several-services.pdf) 1.4 MB | [dark](dark/lesson-49-composing-one-reply-from-several-services.pdf) 1.4 MB |
| 51 | 50 | Security across services: token relay, and every microservice checks the token itself | 38 | [light](light/lesson-50-security-across-services.pdf) 1.4 MB | [dark](dark/lesson-50-security-across-services.pdf) 1.4 MB |
| 52 | 51 | One feature through the whole workspace: a transfer memo from the contract to the browser | 34 | [light](light/lesson-51-one-feature-through-the-whole-workspace.pdf) 1.3 MB | [dark](dark/lesson-51-one-feature-through-the-whole-workspace.pdf) 1.3 MB |
| 1 | 00 | The map: what you are going to build and what sits on what | 23 | [light](light/lesson-00-the-map.pdf) 839 KB | [dark](dark/lesson-00-the-map.pdf) 839 KB |
| 2 | 01 | A running web server: your first Spring Boot application | 25 | [light](light/lesson-01-first-running-server.pdf) 1015 KB | [dark](dark/lesson-01-first-running-server.pdf) 1019 KB |
| 3 | 02 | What Maven did: the POM, where jars come from, the lifecycle and a jar you can run | 24 | [light](light/lesson-02-what-maven-did.pdf) 1009 KB | [dark](dark/lesson-02-what-maven-did.pdf) 1009 KB |
| 4 | 03 | The POM, properly: parents and inheritance, the wrapper, and plugins bound to phases | 29 | [light](light/lesson-03-the-pom-properly.pdf) 1.1 MB | [dark](dark/lesson-03-the-pom-properly.pdf) 1.1 MB |
| 5 | 04 | Inversion of Control: beans, the ApplicationContext and DI | 32 | [light](light/lesson-04-beans-and-di.pdf) 1.4 MB | [dark](dark/lesson-04-beans-and-di.pdf) 1.4 MB |
| 6 | 05 | REST controllers: exposing accounts over HTTP | 32 | [light](light/lesson-05-rest-controllers.pdf) 1.1 MB | [dark](dark/lesson-05-rest-controllers.pdf) 1.1 MB |
| 7 | 06 | Configuration, profiles and conditional beans | 28 | [light](light/lesson-06-configuration-and-profiles.pdf) 1.1 MB | [dark](dark/lesson-06-configuration-and-profiles.pdf) 1.1 MB |
| 8 | 07 | Validation and error handling with ProblemDetail | 29 | [light](light/lesson-07-validation-and-problemdetail.pdf) 1.2 MB | [dark](dark/lesson-07-validation-and-problemdetail.pdf) 1.2 MB |
| 9 | 08 | The reactor: multi-module builds and module selection | 27 | [light](light/lesson-08-maven-reactor.pdf) 1.2 MB | [dark](dark/lesson-08-maven-reactor.pdf) 1.2 MB |
| 10 | 09 | The dependency mechanism: scopes, transitives, conflicts and BOMs | 29 | [light](light/lesson-09-dependency-mechanism.pdf) 1.2 MB | [dark](dark/lesson-09-dependency-mechanism.pdf) 1.2 MB |
