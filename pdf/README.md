# Lesson PDFs

Every lesson of the Ledger course as a PDF, in two editions: `light/` (white page, ink text) and `dark/` (true black, for OLED screens; the page is #000000 edge to edge).

Generated 2026-12-22 from course commit `b16e3f1` by `npm run pdf` (do not edit by hand).

- **File names** are `OO-lesson-NN-slug.pdf`: `OO` is the place in the READING order, `NN` the lesson number. They differ where the course reads out of numeric order (lesson 43 is 9th, after lesson 08; lesson 44 follows 39), so the files sort the way the course is read.
- **Layout:** A4, text is real text (selectable, searchable), figures are vector. Each lesson has the lesson itself, then *Solutions* (every "Your turn" solution; the exercise says which page), then the quiz, then the quiz's answer key on a new page. Hints are not printed.
- **Whole course in one file:** [light/ledger-course.pdf](light/ledger-course.pdf) (1561 pages, 36.8 MB) · [dark/ledger-course.pdf](dark/ledger-course.pdf) (1561 pages, 36.8 MB), with a cover, contents by phase and PDF bookmarks.

## Regenerating

```
npm run pdf                    # only lessons whose content or layout changed, both themes
npm run pdf -- --all           # everything
npm run pdf -- --lesson 13     # one lesson          --theme light|dark|both
npm run pdf -- --combined      # also the whole-course PDFs
npm run pdf -- --solutions inline|end|none   # where the Your-turn solutions go (default: end)
npm run pdf -- --check         # verify: a PDF per lesson and theme, nothing wider than the page, dark pages black to the edge, nothing stale
```

## Lessons (52; light 62.5 MB, dark 62.5 MB)

| Order | Lesson | Title | Pages | Light | Dark |
|---|---|---|---|---|---|
| 13 | 10 | Schema migrations with Flyway | 24 | [light](light/13-lesson-10-flyway-migrations.pdf) 1.0 MB | [dark](dark/13-lesson-10-flyway-migrations.pdf) 1.0 MB |
| 14 | 11 | A deposit is two writes: the journal, a transaction, @Transactional and the proxy | 27 | [light](light/14-lesson-11-deposits-transactions-money.pdf) 1.1 MB | [dark](dark/14-lesson-11-deposits-transactions-money.pdf) 1.1 MB |
| 16 | 12 | Transfers | 31 | [light](light/16-lesson-12-transfers.pdf) 1.3 MB | [dark](dark/16-lesson-12-transfers.pdf) 1.3 MB |
| 17 | 13 | Locking: making transfers safe under concurrency | 28 | [light](light/17-lesson-13-locking.pdf) 1.2 MB | [dark](dark/17-lesson-13-locking.pdf) 1.2 MB |
| 18 | 14 | Transaction history with paging and queries | 27 | [light](light/18-lesson-14-transaction-history-paging.pdf) 1.1 MB | [dark](dark/18-lesson-14-transaction-history-paging.pdf) 1.1 MB |
| 19 | 15 | Standalone components and templates | 33 | [light](light/19-lesson-15-components-and-templates.pdf) 1.2 MB | [dark](dark/19-lesson-15-components-and-templates.pdf) 1.2 MB |
| 20 | 16 | Signals, services, DI — and events | 30 | [light](light/20-lesson-16-signals-services-di.pdf) 1.2 MB | [dark](dark/20-lesson-16-signals-services-di.pdf) 1.2 MB |
| 21 | 17 | HttpClient, the dev proxy, and your first project.json edit | 36 | [light](light/21-lesson-17-httpclient-and-proxy.pdf) 1.4 MB | [dark](dark/21-lesson-17-httpclient-and-proxy.pdf) 1.4 MB |
| 22 | 18 | Routing | 27 | [light](light/22-lesson-18-routing.pdf) 1.1 MB | [dark](dark/22-lesson-18-routing.pdf) 1.1 MB |
| 23 | 19 | Reactive forms: the deposit form | 30 | [light](light/23-lesson-19-reactive-forms-deposit.pdf) 1.3 MB | [dark](dark/23-lesson-19-reactive-forms-deposit.pdf) 1.3 MB |
| 24 | 20 | Signal Forms: the transfer form | 30 | [light](light/24-lesson-20-signal-forms-transfer.pdf) 1.2 MB | [dark](dark/24-lesson-20-signal-forms-transfer.pdf) 1.2 MB |
| 25 | 21 | httpResource and the transaction history view | 29 | [light](light/25-lesson-21-httpresource-history.pdf) 1.3 MB | [dark](dark/25-lesson-21-httpresource-history.pdf) 1.3 MB |
| 26 | 22 | Testing Angular: TestBed, fixtures, harnesses | 27 | [light](light/26-lesson-22-angular-testing.pdf) 1.2 MB | [dark](dark/26-lesson-22-angular-testing.pdf) 1.2 MB |
| 27 | 23 | Writing the OpenAPI contract | 33 | [light](light/27-lesson-23-openapi-contract.pdf) 1.2 MB | [dark](dark/27-lesson-23-openapi-contract.pdf) 1.2 MB |
| 28 | 24 | Plugins and executions: generating Spring interfaces | 27 | [light](light/28-lesson-24-generate-spring-interfaces.pdf) 1.2 MB | [dark](dark/28-lesson-24-generate-spring-interfaces.pdf) 1.2 MB |
| 29 | 25 | Implementing the contract | 30 | [light](light/29-lesson-25-implement-the-contract.pdf) 1.3 MB | [dark](dark/29-lesson-25-implement-the-contract.pdf) 1.3 MB |
| 30 | 26 | Generating the Angular client as a cached Nx target | 24 | [light](light/30-lesson-26-generate-angular-client.pdf) 1.2 MB | [dark](dark/30-lesson-26-generate-angular-client.pdf) 1.2 MB |
| 31 | 27 | Swagger UI with springdoc and drift detection | 22 | [light](light/31-lesson-27-swagger-ui-springdoc.pdf) 1.1 MB | [dark](dark/31-lesson-27-swagger-ui-springdoc.pdf) 1.1 MB |
| 32 | 28 | Spring Security fundamentals and users | 33 | [light](light/32-lesson-28-spring-security-users.pdf) 1.2 MB | [dark](dark/32-lesson-28-spring-security-users.pdf) 1.2 MB |
| 33 | 29 | Issuing and validating JWTs | 31 | [light](light/33-lesson-29-jwt-login-resource-server.pdf) 1.2 MB | [dark](dark/33-lesson-29-jwt-login-resource-server.pdf) 1.2 MB |
| 34 | 30 | Angular authentication: login, interceptor, guard | 36 | [light](light/34-lesson-30-angular-auth.pdf) 1.4 MB | [dark](dark/34-lesson-30-angular-auth.pdf) 1.4 MB |
| 35 | 31 | Authorization: ownership and method security | 35 | [light](light/35-lesson-31-authorization-ownership.pdf) 1.3 MB | [dark](dark/35-lesson-31-authorization-ownership.pdf) 1.3 MB |
| 36 | 32 | The project graph, caching and affected | 31 | [light](light/36-lesson-32-nx-graph-cache-affected.pdf) 1.2 MB | [dark](dark/36-lesson-32-nx-graph-cache-affected.pdf) 1.2 MB |
| 37 | 33 | Libraries and generators I: ui and data-access | 26 | [light](light/37-lesson-33-nx-libraries-ui-data-access.pdf) 1.0 MB | [dark](dark/37-lesson-33-nx-libraries-ui-data-access.pdf) 1.0 MB |
| 38 | 34 | Libraries and generators II: feature libraries and the thin shell | 25 | [light](light/38-lesson-34-nx-feature-libraries.pdf) 1.1 MB | [dark](dark/38-lesson-34-nx-feature-libraries.pdf) 1.1 MB |
| 39 | 35 | Module boundaries | 24 | [light](light/39-lesson-35-nx-module-boundaries.pdf) 1.1 MB | [dark](dark/39-lesson-35-nx-module-boundaries.pdf) 1.1 MB |
| 40 | 36 | Plugins and inferred tasks (incl. the experimental @nx/maven) | 24 | [light](light/40-lesson-36-nx-plugins-inferred-tasks.pdf) 1.1 MB | [dark](dark/40-lesson-36-nx-plugins-inferred-tasks.pdf) 1.1 MB |
| 41 | 37 | A contract-first Express 5 microservice (generated TypeScript models) | 44 | [light](light/41-lesson-37-express-notifications.pdf) 1.5 MB | [dark](dark/41-lesson-37-express-notifications.pdf) 1.5 MB |
| 42 | 38 | Calling the microservice from Spring with a generated Java client, after the commit | 33 | [light](light/42-lesson-38-http-interface-clients-events.pdf) 1.3 MB | [dark](dark/42-lesson-38-http-interface-clients-events.pdf) 1.3 MB |
| 43 | 39 | Statements and a notifications panel through a second generated Angular client | 34 | [light](light/43-lesson-39-statements-notifications-panel.pdf) 1.3 MB | [dark](dark/43-lesson-39-statements-notifications-panel.pdf) 1.3 MB |
| 45 | 40 | End-to-end tests with Playwright | 34 | [light](light/45-lesson-40-playwright-e2e.pdf) 1.3 MB | [dark](dark/45-lesson-40-playwright-e2e.pdf) 1.3 MB |
| 46 | 41 | Profiles and resource filtering: one jar that serves the SPA | 32 | [light](light/46-lesson-41-profiles-filtering-spa-jar.pdf) 1.3 MB | [dark](dark/46-lesson-41-profiles-filtering-spa-jar.pdf) 1.3 MB |
| 47 | 42 | Repositories, settings.xml, and SNAPSHOT vs release | 26 | [light](light/47-lesson-42-repositories-settings-release.pdf) 1.1 MB | [dark](dark/47-lesson-42-repositories-settings-release.pdf) 1.1 MB |
| 11 | 43 | Maven troubleshooting lab: reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh | 24 | [light](light/11-lesson-43-maven-troubleshooting-lab.pdf) 1.0 MB | [dark](dark/11-lesson-43-maven-troubleshooting-lab.pdf) 1.0 MB |
| 44 | 44 | One transfer end to end: generated models in three tiers and a correlation id | 35 | [light](light/44-lesson-44-one-transfer-end-to-end.pdf) 1.4 MB | [dark](dark/44-lesson-44-one-transfer-end-to-end.pdf) 1.4 MB |
| 48 | 45 | A shared parent POM: published, inherited, overridden, bumped | 40 | [light](light/48-lesson-45-shared-parent-pom.pdf) 1.4 MB | [dark](dark/48-lesson-45-shared-parent-pom.pdf) 1.4 MB |
| 49 | 46 | A second microservice: its own contract, a generated server on its side and a generated client on the caller's | 34 | [light](light/49-lesson-46-presentation-service-over-microservices.pdf) 1.3 MB | [dark](dark/49-lesson-46-presentation-service-over-microservices.pdf) 1.3 MB |
| 51 | 47 | Security across services: token relay, and every microservice checks the token itself | 38 | [light](light/51-lesson-47-security-across-services.pdf) 1.4 MB | [dark](dark/51-lesson-47-security-across-services.pdf) 1.4 MB |
| 52 | 48 | One feature through the whole workspace: a transfer memo from the contract to the browser | 34 | [light](light/52-lesson-48-one-feature-through-the-whole-workspace.pdf) 1.3 MB | [dark](dark/52-lesson-48-one-feature-through-the-whole-workspace.pdf) 1.3 MB |
| 4 | 49 | The POM, properly: parents and inheritance, the wrapper, and plugins bound to phases | 29 | [light](light/04-lesson-49-the-pom-properly.pdf) 1.2 MB | [dark](dark/04-lesson-49-the-pom-properly.pdf) 1.1 MB |
| 15 | 50 | Exact money: BigDecimal, NUMERIC(19,4), money as a JSON string, and the deposit endpoint | 26 | [light](light/15-lesson-50-exact-money-and-the-deposit-endpoint.pdf) 1.0 MB | [dark](dark/15-lesson-50-exact-money-and-the-deposit-endpoint.pdf) 1.0 MB |
| 50 | 51 | Composing one reply from several services: the overview, parallel calls, timeouts and partial answers | 34 | [light](light/50-lesson-51-composing-one-reply-from-several-services.pdf) 1.4 MB | [dark](dark/50-lesson-51-composing-one-reply-from-several-services.pdf) 1.4 MB |
| 1 | 00 | The map: what you are going to build and what sits on what | 23 | [light](light/01-lesson-00-the-map.pdf) 839 KB | [dark](dark/01-lesson-00-the-map.pdf) 839 KB |
| 2 | 01 | A running web server: your first Spring Boot application | 25 | [light](light/02-lesson-01-first-running-server.pdf) 1015 KB | [dark](dark/02-lesson-01-first-running-server.pdf) 1019 KB |
| 3 | 02 | What Maven did: the POM, where jars come from, the lifecycle and a jar you can run | 24 | [light](light/03-lesson-02-what-maven-did.pdf) 1009 KB | [dark](dark/03-lesson-02-what-maven-did.pdf) 1009 KB |
| 5 | 03 | Inversion of Control: beans, the ApplicationContext and DI | 32 | [light](light/05-lesson-03-beans-and-di.pdf) 1.4 MB | [dark](dark/05-lesson-03-beans-and-di.pdf) 1.4 MB |
| 6 | 04 | REST controllers: exposing accounts over HTTP | 32 | [light](light/06-lesson-04-rest-controllers.pdf) 1.1 MB | [dark](dark/06-lesson-04-rest-controllers.pdf) 1.1 MB |
| 7 | 05 | Configuration, profiles and conditional beans | 28 | [light](light/07-lesson-05-configuration-and-profiles.pdf) 1.1 MB | [dark](dark/07-lesson-05-configuration-and-profiles.pdf) 1.1 MB |
| 8 | 06 | Validation and error handling with ProblemDetail | 29 | [light](light/08-lesson-06-validation-and-problemdetail.pdf) 1.2 MB | [dark](dark/08-lesson-06-validation-and-problemdetail.pdf) 1.2 MB |
| 9 | 07 | The reactor: multi-module builds and module selection | 27 | [light](light/09-lesson-07-maven-reactor.pdf) 1.2 MB | [dark](dark/09-lesson-07-maven-reactor.pdf) 1.2 MB |
| 10 | 08 | The dependency mechanism: scopes, transitives, conflicts and BOMs | 29 | [light](light/10-lesson-08-dependency-mechanism.pdf) 1.2 MB | [dark](dark/10-lesson-08-dependency-mechanism.pdf) 1.2 MB |
| 12 | 09 | Spring Data JPA and H2 | 32 | [light](light/12-lesson-09-jpa-and-h2.pdf) 1.2 MB | [dark](dark/12-lesson-09-jpa-and-h2.pdf) 1.2 MB |
