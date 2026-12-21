# Lesson PDFs

Every lesson of the Ledger course as a PDF, in two editions: `light/` (white page, ink text) and `dark/` (true black, for OLED screens; the page is #000000 edge to edge).

Generated 2026-12-21 from course commit `5599126` by `npm run pdf` (do not edit by hand).

- **File names** are `OO-lesson-NN-slug.pdf`: `OO` is the place in the READING order, `NN` the lesson number. They differ where the course reads out of numeric order (lesson 43 is 9th, after lesson 08; lesson 44 follows 39), so the files sort the way the course is read.
- **Layout:** A4, text is real text (selectable, searchable), figures are vector. Each lesson has the lesson itself, then *Solutions* (every "Your turn" solution; the exercise says which page), then the quiz, then the quiz's answer key on a new page. Hints are not printed.
- **Whole course in one file:** [light/ledger-course.pdf](light/ledger-course.pdf) (1012 pages, 27.0 MB) · [dark/ledger-course.pdf](dark/ledger-course.pdf) (1012 pages, 27.0 MB), with a cover, contents by phase and PDF bookmarks.

## Regenerating

```
npm run pdf                    # only lessons whose content or layout changed, both themes
npm run pdf -- --all           # everything
npm run pdf -- --lesson 13     # one lesson          --theme light|dark|both
npm run pdf -- --combined      # also the whole-course PDFs
npm run pdf -- --solutions inline|end|none   # where the Your-turn solutions go (default: end)
npm run pdf -- --check         # verify: a PDF per lesson and theme, nothing wider than the page, dark pages black to the edge, nothing stale
```

## Lessons (45; light 50.5 MB, dark 50.5 MB)

| Order | Lesson | Title | Pages | Light | Dark |
|---|---|---|---|---|---|
| 11 | 10 | Schema migrations with Flyway | 19 | [light](light/11-lesson-10-flyway-migrations.pdf) 1017 KB | [dark](dark/11-lesson-10-flyway-migrations.pdf) 1017 KB |
| 12 | 11 | Deposits, @Transactional, and money on the wire | 28 | [light](light/12-lesson-11-deposits-transactions-money.pdf) 1.3 MB | [dark](dark/12-lesson-11-deposits-transactions-money.pdf) 1.3 MB |
| 13 | 12 | Transfers | 26 | [light](light/13-lesson-12-transfers.pdf) 1.3 MB | [dark](dark/13-lesson-12-transfers.pdf) 1.3 MB |
| 14 | 13 | Locking: making transfers safe under concurrency | 21 | [light](light/14-lesson-13-locking.pdf) 1.0 MB | [dark](dark/14-lesson-13-locking.pdf) 1.0 MB |
| 15 | 14 | Transaction history with paging and queries | 21 | [light](light/15-lesson-14-transaction-history-paging.pdf) 1.1 MB | [dark](dark/15-lesson-14-transaction-history-paging.pdf) 1.1 MB |
| 16 | 15 | Standalone components and templates | 22 | [light](light/16-lesson-15-components-and-templates.pdf) 1.2 MB | [dark](dark/16-lesson-15-components-and-templates.pdf) 1.2 MB |
| 17 | 16 | Signals, services, DI — and events | 24 | [light](light/17-lesson-16-signals-services-di.pdf) 1.2 MB | [dark](dark/17-lesson-16-signals-services-di.pdf) 1.2 MB |
| 18 | 17 | HttpClient, the dev proxy, and your first project.json edit | 26 | [light](light/18-lesson-17-httpclient-and-proxy.pdf) 1.4 MB | [dark](dark/18-lesson-17-httpclient-and-proxy.pdf) 1.4 MB |
| 19 | 18 | Routing | 22 | [light](light/19-lesson-18-routing.pdf) 1.1 MB | [dark](dark/19-lesson-18-routing.pdf) 1.1 MB |
| 20 | 19 | Reactive forms: the deposit form | 27 | [light](light/20-lesson-19-reactive-forms-deposit.pdf) 1.3 MB | [dark](dark/20-lesson-19-reactive-forms-deposit.pdf) 1.3 MB |
| 21 | 20 | Signal Forms: the transfer form | 23 | [light](light/21-lesson-20-signal-forms-transfer.pdf) 1.2 MB | [dark](dark/21-lesson-20-signal-forms-transfer.pdf) 1.2 MB |
| 22 | 21 | httpResource and the transaction history view | 23 | [light](light/22-lesson-21-httpresource-history.pdf) 1.1 MB | [dark](dark/22-lesson-21-httpresource-history.pdf) 1.1 MB |
| 23 | 22 | Testing Angular: TestBed, fixtures, harnesses | 20 | [light](light/23-lesson-22-angular-testing.pdf) 1.1 MB | [dark](dark/23-lesson-22-angular-testing.pdf) 1.1 MB |
| 24 | 23 | Writing the OpenAPI contract | 21 | [light](light/24-lesson-23-openapi-contract.pdf) 1.1 MB | [dark](dark/24-lesson-23-openapi-contract.pdf) 1.1 MB |
| 25 | 24 | Plugins and executions: generating Spring interfaces | 20 | [light](light/25-lesson-24-generate-spring-interfaces.pdf) 1.1 MB | [dark](dark/25-lesson-24-generate-spring-interfaces.pdf) 1.1 MB |
| 26 | 25 | Implementing the contract | 21 | [light](light/26-lesson-25-implement-the-contract.pdf) 1.1 MB | [dark](dark/26-lesson-25-implement-the-contract.pdf) 1.1 MB |
| 27 | 26 | Generating the Angular client as a cached Nx target | 22 | [light](light/27-lesson-26-generate-angular-client.pdf) 1.2 MB | [dark](dark/27-lesson-26-generate-angular-client.pdf) 1.2 MB |
| 28 | 27 | Swagger UI with springdoc and drift detection | 21 | [light](light/28-lesson-27-swagger-ui-springdoc.pdf) 1.1 MB | [dark](dark/28-lesson-27-swagger-ui-springdoc.pdf) 1.1 MB |
| 29 | 28 | Spring Security fundamentals and users | 22 | [light](light/29-lesson-28-spring-security-users.pdf) 1.2 MB | [dark](dark/29-lesson-28-spring-security-users.pdf) 1.2 MB |
| 30 | 29 | Issuing and validating JWTs | 21 | [light](light/30-lesson-29-jwt-login-resource-server.pdf) 1.1 MB | [dark](dark/30-lesson-29-jwt-login-resource-server.pdf) 1.1 MB |
| 31 | 30 | Angular authentication: login, interceptor, guard | 26 | [light](light/31-lesson-30-angular-auth.pdf) 1.2 MB | [dark](dark/31-lesson-30-angular-auth.pdf) 1.2 MB |
| 32 | 31 | Authorization: ownership and method security | 21 | [light](light/32-lesson-31-authorization-ownership.pdf) 1.1 MB | [dark](dark/32-lesson-31-authorization-ownership.pdf) 1.1 MB |
| 33 | 32 | The project graph, caching and affected | 21 | [light](light/33-lesson-32-nx-graph-cache-affected.pdf) 1.1 MB | [dark](dark/33-lesson-32-nx-graph-cache-affected.pdf) 1.1 MB |
| 34 | 33 | Libraries and generators I: ui and data-access | 19 | [light](light/34-lesson-33-nx-libraries-ui-data-access.pdf) 944 KB | [dark](dark/34-lesson-33-nx-libraries-ui-data-access.pdf) 944 KB |
| 35 | 34 | Libraries and generators II: feature libraries and the thin shell | 19 | [light](light/35-lesson-34-nx-feature-libraries.pdf) 973 KB | [dark](dark/35-lesson-34-nx-feature-libraries.pdf) 973 KB |
| 36 | 35 | Module boundaries | 20 | [light](light/36-lesson-35-nx-module-boundaries.pdf) 1.0 MB | [dark](dark/36-lesson-35-nx-module-boundaries.pdf) 1.0 MB |
| 37 | 36 | Plugins and inferred tasks (incl. the experimental @nx/maven) | 24 | [light](light/37-lesson-36-nx-plugins-inferred-tasks.pdf) 1.1 MB | [dark](dark/37-lesson-36-nx-plugins-inferred-tasks.pdf) 1.1 MB |
| 38 | 37 | A contract-first Express 5 microservice (generated TypeScript models) | 27 | [light](light/38-lesson-37-express-notifications.pdf) 1.3 MB | [dark](dark/38-lesson-37-express-notifications.pdf) 1.3 MB |
| 39 | 38 | Calling the microservice from Spring with a generated Java client, after the commit | 25 | [light](light/39-lesson-38-http-interface-clients-events.pdf) 1.2 MB | [dark](dark/39-lesson-38-http-interface-clients-events.pdf) 1.2 MB |
| 40 | 39 | Statements and a notifications panel through a second generated Angular client | 25 | [light](light/40-lesson-39-statements-notifications-panel.pdf) 1.2 MB | [dark](dark/40-lesson-39-statements-notifications-panel.pdf) 1.2 MB |
| 42 | 40 | End-to-end tests with Playwright | 23 | [light](light/42-lesson-40-playwright-e2e.pdf) 1.1 MB | [dark](dark/42-lesson-40-playwright-e2e.pdf) 1.1 MB |
| 43 | 41 | Profiles and resource filtering: one jar that serves the SPA | 26 | [light](light/43-lesson-41-profiles-filtering-spa-jar.pdf) 1.2 MB | [dark](dark/43-lesson-41-profiles-filtering-spa-jar.pdf) 1.2 MB |
| 44 | 42 | Repositories, settings.xml, and SNAPSHOT vs release | 19 | [light](light/44-lesson-42-repositories-settings-release.pdf) 1020 KB | [dark](dark/44-lesson-42-repositories-settings-release.pdf) 1020 KB |
| 9 | 43 | Maven troubleshooting lab: reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh | 26 | [light](light/09-lesson-43-maven-troubleshooting-lab.pdf) 1.3 MB | [dark](dark/09-lesson-43-maven-troubleshooting-lab.pdf) 1.3 MB |
| 41 | 44 | One transfer end to end: generated models in three tiers and a correlation id | 24 | [light](light/41-lesson-44-one-transfer-end-to-end.pdf) 1.2 MB | [dark](dark/41-lesson-44-one-transfer-end-to-end.pdf) 1.2 MB |
| 1 | 00 | The map: what you are going to build and what sits on what | 23 | [light](light/01-lesson-00-the-map.pdf) 840 KB | [dark](dark/01-lesson-00-the-map.pdf) 839 KB |
| 2 | 01 | A running web server: your first Spring Boot application | 25 | [light](light/02-lesson-01-first-running-server.pdf) 1015 KB | [dark](dark/02-lesson-01-first-running-server.pdf) 1019 KB |
| 3 | 02 | What Maven did: the POM, where jars come from, the lifecycle and a jar you can run | 24 | [light](light/03-lesson-02-what-maven-did.pdf) 1009 KB | [dark](dark/03-lesson-02-what-maven-did.pdf) 1009 KB |
| 3 | 03 | Inversion of Control: beans, the ApplicationContext and DI | 25 | [light](light/03-lesson-03-beans-and-di.pdf) 1.2 MB | [dark](dark/03-lesson-03-beans-and-di.pdf) 1.2 MB |
| 4 | 04 | REST controllers: exposing accounts over HTTP | 21 | [light](light/04-lesson-04-rest-controllers.pdf) 1.0 MB | [dark](dark/04-lesson-04-rest-controllers.pdf) 1.0 MB |
| 5 | 05 | Configuration, profiles and conditional beans | 25 | [light](light/05-lesson-05-configuration-and-profiles.pdf) 1.2 MB | [dark](dark/05-lesson-05-configuration-and-profiles.pdf) 1.2 MB |
| 6 | 06 | Validation and error handling with ProblemDetail | 22 | [light](light/06-lesson-06-validation-and-problemdetail.pdf) 1.1 MB | [dark](dark/06-lesson-06-validation-and-problemdetail.pdf) 1.1 MB |
| 7 | 07 | The reactor: multi-module builds and module selection | 26 | [light](light/07-lesson-07-maven-reactor.pdf) 1.2 MB | [dark](dark/07-lesson-07-maven-reactor.pdf) 1.2 MB |
| 8 | 08 | The dependency mechanism: scopes, transitives, conflicts and BOMs | 22 | [light](light/08-lesson-08-dependency-mechanism.pdf) 1.1 MB | [dark](dark/08-lesson-08-dependency-mechanism.pdf) 1.1 MB |
| 10 | 09 | Spring Data JPA and H2 | 23 | [light](light/10-lesson-09-jpa-and-h2.pdf) 1.1 MB | [dark](dark/10-lesson-09-jpa-and-h2.pdf) 1.1 MB |
