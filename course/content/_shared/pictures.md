# The standing picture: Ledger as a bank branch

One picture family for the whole course (set in the pilot, lessons 00–02, 2026-12-20, after the cold-reader review).
Every lesson that needs an everyday image takes it from this table, with the SAME mapping. Do not reuse a picture
element for a different real thing, and do not introduce a new unrelated picture where this one can carry the idea.
A second picture is allowed only where the branch cannot carry an idea honestly; write it in the "Outside the
branch" table below so later lessons reuse it too.

Check every analogy against real behaviour before using it, and say in the text where the picture stops fitting.

## The branch while it is open (the running application)

| Picture element | Real thing | Introduced in | Notes / where the picture stops fitting |
|---|---|---|---|
| The bank branch | Ledger, the whole application | 00 | |
| Alice, Bob at the branch | the users | 00 | |
| The lobby counter, with its printed slips | the **frontend**: the Angular app in the browser | 00 | Alice controls the counter: she can fill in any slip she likes, so the counter cannot enforce rules. |
| A filled-in slip pushed through a window | an HTTP **request** | 00, 01 | |
| The reply slip passed back | an HTTP **response** | 01 | |
| The printed code in the reply's corner ("done", "nothing here", "we broke") | the **status code** (2xx, 4xx, 5xx) | 01 | |
| The building's street address | the machine's network address (`localhost` = "this building") | 01 | |
| A numbered window in the glass | a **port** | 01 | One window, one occupant: a second program cannot take the same port. |
| Everyone behind the glass | the **backend** (the server) | 00 | |
| Opening a window for business: someone holds window 8080 and takes in every slip | the **web server** (Tomcat) | 01 | With no clerk behind it (no controllers yet, lesson 01), every slip gets the standard reply "nothing here" (404). |
| Window shut, nobody there | no program holds the port: "Couldn't connect" | 01 | Different from a "nothing here" reply. |
| The guard at the door, who checks Alice's ID card | the **security** filter chain; the ID card is the token | 00 (named), 28 | |
| The window clerk, who reads a slip and turns it into an instruction for the bank | a **controller** | 00 (named), 04 | |
| The officer, who applies the bank's rules | a **service** | 00 (named), 03, 11–13 | The only place a rule like "enough money?" lives. |
| The archivist, who fetches and updates the ledger book | a **repository** | 00 (named), 09 | |
| The ledger book in the back room | the **database** | 00 | |
| The branch manager, who hires the staff and hands each one the colleagues and tools they need | the Spring **container** (Spring Framework) | 00, 03 | The officer says "I need an archivist"; the manager hands one over. Nobody hires their own colleague (no `new`). |
| The franchise kit: head office fits out a standard branch (windows, slip trays, procedures) for what you ordered, and you bring only the bank's own rules | **Spring Boot** | 00, 01 | Boot looks at which libraries are present and sets each one up; any default can be overridden (lesson 05). |
| One line on head office's order form that brings a whole fitted package ("a public counter": windows, slip handling, the reply printer) | a **starter** dependency | 01 | The order line itself contains nothing; it only names what to deliver (the starter jar holds no code). |
| A calculator on the clerk's desk, picked up when needed | a **library** (your code calls it) | 00 | |
| The branch's opening hours and queue system, which call a clerk to the window when a customer arrives | a **framework** (it calls your code) | 00 | |
| The building the branch operates in | the **JVM** | 00 | Nothing runs without it; it runs whatever staff is inside. |
| Staff and equipment from outside agencies (the window-service company, the slip printer) | **libraries** (jars): Tomcat, Jackson, … | 00 | |

## Before the branch opens (the build)

| Picture element | Real thing | Introduced in | Notes |
|---|---|---|---|
| The contractor who fits out the branch before opening | **Maven** (the build tool) | 00, 02 | Beside the stack: gone once the branch is open. |
| The plan handed to the contractor (says what, never how) | the **POM** (`pom.xml`) | 02 | |
| A plan that builds on head office's standard plan, adding to it | a POM's **parent** | 02 (named), 49 | |
| A part of the fit-out with its own plan (one section of the building) | a Maven **module** | 01 (word), 07 | |
| A supplier's catalogue number: supplier / product / edition | **coordinates**: groupId / artifactId / version | 02 | |
| The supplier's central warehouse | **Maven Central** | 02 | |
| Your own stockroom shelf, filled once and shared by every job you do | the **local repository** `~/.m2/repository` | 02 | Shared by every project on the machine. |
| A sealed, labelled box of parts | a **jar** | 00, 02 | |
| The packing label on the box | the jar's **manifest** | 02 | `Main-Class` = "open this door first". |
| The contractor's fixed sequence of phases (frame, inspect, hand over): asking for "hand over" means framing and inspection happen first | the **lifecycle** and its **phases** (compile, test, package) | 02 | Use Maven's word, phase. |
| The tradespeople the contractor sends to each phase (carpenter, inspector, packer) | **plugins** and their jobs (goals) | 02, 49 | A POM can hire an extra tradesperson for a phase. |
| An extra tradesperson for handover who packs the whole branch, staff and equipment included, into one shipping container with a foreman who unpacks it on arrival | Spring Boot's Maven plugin: `repackage` makes the executable jar; the foreman is the launcher | 02 | Never call the launcher a "starter". |
| The building inspection | running the tests | 02 | |
| The workshop floor with its offcuts | the `target` folder (disposable) | 02 | |

## Outside the branch (second pictures, only where the branch cannot carry the idea)

| Picture | Real thing | Introduced in | Why not the branch |
|---|---|---|---|
| A house under renovation: after redoing the kitchen you re-inspect the kitchen and the rooms that share its plumbing, not the whole house | Nx "affected" | 00 (one sentence), 32 | The branch picture has no notion of several buildings depending on each other; renovation is still "a building", so it sits close to the family. |

The contract (lesson 23) stays inside the branch: it is **the bank's printed slip form**, printed from one master
template, so the counter (frontend) and the window clerk (backend) read and write exactly the same fields.

## Planned mappings for lessons 03–48 (set by the orchestrator, 2026-12-22, when the pilot was approved)

Writers of later lessons work in parallel, so these mappings are fixed in advance. Use them as given; you may refine
the wording, never the mapping. If one does not fit real behaviour, say where it stops fitting in the lesson and
record it in your NOTES.md. Do not edit this file; report proposed additions to the orchestrator.

| Lesson | Picture element | Real thing |
|---|---|---|
| 03 | A member of staff the manager hired and keeps on the roster | a **bean** |
| 03 | The roster of everyone the manager has hired | the **ApplicationContext** |
| 03 | A job description pinned up so the manager knows to hire for it | a stereotype annotation (`@Component`, `@Service`, …) |
| 03 | "I need an archivist" written on the officer's job description; the manager hands one over on the first day | **constructor injection** |
| 03 | A temp hired fresh for each job instead of a permanent member of staff | prototype scope (permanent staff = singleton) |
| 04 | The window clerk's sorting rack: which slip type goes to which clerk | request mapping (`@GetMapping` …) |
| 04 | The clerk copies the officer's answer onto a reply slip in the bank's standard layout | JSON serialisation of the return value |
| 05 | The branch's settings binder, read once at opening time | configuration properties (`application.yml`) |
| 05 | The same branch on a training day versus a real business day: same staff, a different page of the binder | a **profile** |
| 05 | Head office fits a standard part only if you did not bring your own | conditional beans / overriding a Boot default |
| 06 | The clerk refuses an incomplete slip at the window, before the officer ever sees it | Bean Validation on the request |
| 06 | The bank's one standard rejection slip, same layout for every kind of refusal | `ProblemDetail` |
| 07 | A building with several sections, each with its own plan, built in the order they lean on each other | the **reactor** (multi-module build) |
| 08 | A supplier's box whose packing list orders further boxes | transitive dependencies |
| 08 | Head office's approved-editions list: you name the product, the list supplies the edition | a **BOM** / dependency management |
| 08 | Parts needed only by the inspector, never shipped with the branch | `test` scope (scopes in general: who needs the part, and when) |
| 43 | A failed inspection: read the inspector's report from the first line that names a cause | reading a failed Maven build |
| 09 | An index card the archivist holds for one line of the ledger book | an **entity** |
| 09 | The archivist's filing method, which turns cards into book lines and back | JPA / Hibernate |
| 09 | You describe the archivist's job as a list of requests; the manager supplies an archivist who can do them | a Spring Data repository interface |
| 10 | Numbered alteration orders for the book's layout: each carried out once, in order, logged, never rewritten | **Flyway** migrations |
| 11–12 | The officer works in pencil, then inks every line at once, or rubs all of it out | a **transaction** (commit / rollback) |
| 50 | Money written in the book as exact digits, never as a rounded estimate | `BigDecimal`, `NUMERIC(19,4)`, money as a JSON string |
| 13 | Two officers reading the same page at the same moment and each writing back their own total | a lost update |
| 13 | A version stamp on the page: write back only if the stamp is still the one you read | optimistic locking |
| 13 | A "page in use" marker: the second officer waits | pessimistic locking |
| 14 | The archivist brings one page of the history at a time, with "page 2 of 7" on it | paging |
| 15 | The counter is built from reusable panels, each with its own face and its own wiring | a **component** (template + class) |
| 16 | A display board: change the number once and every panel looking at it shows the new one | a **signal** |
| 16 | The counter's shared back-office runner, one for all panels | an Angular service (with Angular's own DI: the counter has its own manager) |
| 17 | The runner who carries a slip from the counter to window 8080 and comes back later with the reply | `HttpClient` (asynchronous) |
| 17 | A forwarding desk at the counter's own door (4200) that passes `/api` slips on to window 8080 | the dev-server proxy |
| 18 | Lobby signage: this address shows this desk | the router |
| 19–20 | Courtesy checks at the counter as the slip is filled in; the binding check is still the clerk's and the officer's | form validation in the browser |
| 21 | A board that asks again by itself whenever the question on it changes | `httpResource` |
| 22 | A dress rehearsal of one panel with a stand-in window | a component test with a fake backend |
| 23 | The bank's printed slip form, from one master template | the **OpenAPI contract** |
| 24–26 | The print shop: from the master template it prints the clerk's checklist and the counter's slip pads | code generation (Spring interfaces, Angular client) |
| 25 | The clerk signs up to the checklist: miss a field and the job is not accepted | a controller implementing the generated interface (compile-time check) |
| 27 | A display copy of the form book at the window, which you can fill in and push through | Swagger UI / springdoc |
| 28 | The guard at the door with the customer list | the security filter chain, users, password hashing |
| 29 | A stamped ID card with an expiry time, issued at login; the guard checks the stamp without phoning anyone | a **JWT** |
| 30 | A clip that attaches the card to every slip leaving the counter | the Angular HTTP interceptor |
| 30 | Lobby signage that will not show a desk to someone without a card (a courtesy; the guard is the real check) | route guards |
| 31 | The officer compares the name on the card with the name on the account page | authorization / ownership checks |
| 32 | The renovated house: re-inspect only the rooms the work touched; an inspection certificate stays valid while a room is unchanged | Nx affected; the task cache |
| 33–34 | Rooms with doors: a room offers a few doors (its public API) and hides the rest | Nx libraries |
| 35 | House rules about which rooms may open a door into which | module boundaries (tags + lint rule) |
| 36 | A surveyor who reads each room's plans and works out which jobs exist there | Nx plugins and inferred tasks |
| 37 | A small separate office across the street, with its own building and its own window (3001) | the Express notifications service (its own process and runtime: Node, not the JVM) |
| 38 | The branch's messenger with a printed form for that office, sent only after the ink is dry | the HTTP interface client; after-commit events |
| 39 | The notice tray on the counter, filled from the office across the street | the notifications panel / statements |
| 44 | One slip followed from Alice's hand to the ledger book and back | the end-to-end walkthrough (every picture element appears once, in order) |
| 40 | A mystery shopper who walks in and does a whole transfer like a customer | a Playwright end-to-end test |
| 41 | The shipping container now also carries the lobby counter | the SPA packaged inside the executable jar |
| 42 | Handing the sealed box to the company's own warehouse, with an edition number | deploy to a repository; release versions vs SNAPSHOT |
| 45 | Head office's standard plan, kept in the company warehouse under edition numbers; a branch names the edition it builds on and may override a line | the shared parent POM, published and versioned |
| 46 | A second back office with its own building and its own window, 8081 | the rates service (a second Spring Boot microservice) |
| 46 | Each back office publishes its own slip form; the bank's front holds a pad of each | one OpenAPI contract per service, one generated client each |
| 51 | A front desk that sends runners to several back offices at once and hands the customer one combined reply | the presentation service composing microservices (API composition) |
| 51 | The desk's own form, which never copies an office's form | presentation models in the presentation contract; the one mapper |
| 51 | The desk's pool of runners; the runner's empty pocket until the docket number is copied into it | `applicationTaskExecutor`; the MDC across threads |
| 47 | The front desk passes Alice's card along with each runner; every office has its own guard who checks the same stamp | JWT relay; each service a resource server |
| 48 | One new service request carried through every room, in the order a team would do it | the capstone feature |

### Additions accepted from writers during the rollout
| Lesson | Picture element | Real thing |
|---|---|---|
| 09 | The ledger book kept on a whiteboard, wiped when the branch closes | the in-memory H2 database |
| 09 | The archivist's desk: cards from the current job lie there and are handed over without a trip to the book | the persistence context |
| 49 | A note stapled to the plan naming the exact contractor to use | the Maven wrapper |
| 49 | A booking: this tradesperson, this job, at this phase | a plugin execution |
| 49 | Head office's approved-tradespeople list versus the crew actually booked for this job | `pluginManagement` versus `plugins` |
| 03 | The manager's notebook, for staff who cannot be hired from a job description | `@Configuration` / `@Bean` |
| 03 | First-day orientation; the opening-day task; the leaving party | `@PostConstruct`; `ApplicationRunner`; `@PreDestroy` |
| 06 | The one desk at the front that writes every rejection slip | `@RestControllerAdvice` |
| 14 | The archivist's card index: find the right lines without reading the whole book | a database index |
| 11 | The assistant the manager posts at the officer's door, who opens and closes the pencil work; the officer talking to himself never passes the door | the `@Transactional` proxy; self-invocation |
| 12 | A phone line to the manager: "send me a new temp" | `ObjectProvider` |
| 04 | The sorter, who owns the sorting rack and was at the window all along | the `DispatcherServlet` |
| 04 | A rehearsal at a closed window with a stand-in officer | a web slice test (`@WebMvcTest`) |
| 05 | Notes laid on top of the binder's page: the top note wins | higher-precedence setting sources |
| 05 | A check the manager makes before hiring | a condition (`@ConditionalOn…`) |
| 17 | The counter's accounts desk: the one place that knows the account addresses | `AccountsApi` (a data-access service) |
| 17 | Replies are only handed over through the door the counter stands at | the same-origin rule |
| 17 | The site office that keeps each project's job sheets and sends the right contractor | Nx running a target (`project.json`, executors) |
| 18 | The counter's fixed frame, and the open space where the current desk is brought forward | the shell and `<router-outlet />` |
| 12 | The cheque number written on both lines of one transfer | the transfer reference |
| 15 | The counter's own door, 4200; the page arrives as an empty counter frame plus building instructions | the dev server port; `index.html` + JavaScript bundles |
| 16 | A board worked out from other boards | `computed` |
| 16 | The panel's buzzer | a component output (event) |
| 16 | The bank's rubber stamp for amounts | a pipe |
| 17 | A second runner, the one who leaves the building (the first runner of lesson 16 is the shared store) | `HttpClient` versus an ordinary service |
| 21 | A bookmark that belongs to one customer's statement and goes back to page one when another customer's statement is handed over | `linkedSignal` |
| 22 | The rehearsal's crew: the stage crew sets the scene, a stagehand reads the other lines from the wings | TestBed; `HttpTestingController` |
| 28 | A cloakroom ticket: the server keeps the coat, you keep the numbered stub | a session cookie |
| 30 | Alice's coat pocket: the copy of the card that survives a reload | `sessionStorage` |
| 31 | The note the guard pins to the slip, which travels through every room | the security context / `Authentication` |
| 25 | The desk that copies an index card onto a printed reply slip | `ApiMapper` (entity to generated model) |
| 26 | The print shop's drawer holding the last run, labelled with a fingerprint of the order | the Nx cache for the generate target |
| 20 | A transparent sheet laid over the slip | the Signal Forms field tree over your own model signal |
| 34 | A room holding whole desks with its own small directory; the lobby directory only names the floor | a feature library loaded with `loadChildren` |
| 35 | The sign on a room's door | a tag |
| 36 | The front door that lists the building's sections | a root POM that only aggregates |
| 39 | A routing label the forwarding desk tears off | the `/notify` prefix and `pathRewrite` |
| 39 | A key with a paper tag: same tag, different key | an `InjectionToken` (two `BASE_PATH` values) |
| 39 | A clerk from the office walking across the street (not built) | server push |
| 44 | A building's day-book | that program's log |
| 44 | The docket number stamped on the slip and copied by every office (not the cheque number) | the correlation id |
| 44 | The worker's pocket card, wiped before the next slip | the MDC |
| 44 | A doorkeeper at the very front of the row of filters | `CorrelationIdFilter` |
| 37 | Tomcat's workers each holding a phone line versus Node's single worker who leaves a callback number | thread-per-request versus the event loop |
| 38 | A slip pinned to the till, delivered to the post room only when the job is inked | application events with `@TransactionalEventListener(AFTER_COMMIT)` |
| 40 | The morning opening routine before the mystery shopper walks in | Playwright's `webServer` |
| 41 | A clause in the contractor's plan "for the production build only" | a Maven profile |
| 41 | The contractor writes one word on the binder's cover while packing it | resource filtering |
| 42 | The company's own warehouse; a standing instruction to order from it instead of the supplier | a repository manager; a mirror |
| 42 | The card pinned in this stockroom | `settings.xml` (belongs to the machine, not the project) |
| 47 | Head office keeps the one stamp and sends every guard a printed specimen of its imprint | public-key signing (concept only) |
