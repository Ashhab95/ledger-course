---
id: "45"
slug: "45-profiles-filtering-spa-jar"
title: "Profiles and resource filtering: one jar that serves the SPA"
phase: 8
minutes: 120
format: 3
concepts:
  - { name: "Spring Boot — Servlet web applications: static content", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Spring Framework — View resolution: forward:", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/viewresolver.html" }
  - { name: "Spring Boot — Externalized configuration", url: "https://docs.spring.io/spring-boot/reference/features/external-config.html" }
  - { name: "Spring Boot — Properties and configuration (how-to)", url: "https://docs.spring.io/spring-boot/how-to/properties-and-configuration.html" }
  - { name: "Maven — Introduction to build profiles", url: "https://maven.apache.org/guides/introduction/introduction-to-profiles.html" }
  - { name: "Maven — Building for different environments", url: "https://maven.apache.org/guides/mini/guide-building-for-different-environments.html" }
  - { name: "Maven Resources Plugin — Filtering", url: "https://maven.apache.org/plugins/maven-resources-plugin/examples/filter.html" }
  - { name: "Maven Resources Plugin — Copy resources", url: "https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html" }
  - { name: "Spring Boot Maven Plugin — Using the plugin (starter parent)", url: "https://docs.spring.io/spring-boot/maven-plugin/using.html" }
  - { name: "Nx — Project configuration: dependsOn", url: "https://nx.dev/docs/reference/project-configuration" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/resources/application-prod.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/SpaForwardController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java"
  - "apps/ledger-api/project.json"
prereqs: ["44", "42", "37", "31", "30", "09", "06", "01"]
figures: 8
deferred:
  - { what: "giving the shipped jar a version number that means something, and handing it to a repository", where: "lesson 46" }
  - { what: "who may read whose notifications through the jar's `/notify` door (it is open to anyone here)", where: "lesson 50" }
---

Ledger runs, and lesson 44 proved it runs as a whole. But it runs only on a developer's machine, as three processes started three different ways: Angular's dev server on 4200 with lesson 20's forwarding desk, Spring through Maven on 8080 with a database on a whiteboard that is wiped at every stop, and Express on 3001. The secret that signs Alice's login card is printed in a file in git. None of that can be handed to a real bank. After this lesson, one command builds one jar that serves the Angular pages, the API and the notifications panel from a single address, keeps its ledger book in a file that survives a restart, takes its secret from the machine it runs on, and starts in production mode without being told.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "app",
  "builtThrough": "45",
  "figure": "45.1",
  "caption": "This lesson is about ledger-app, the module that becomes the runnable jar: it will now also carry what apps/ledger-web builds.",
  "look": "Look at the arrow from apps/ledger-web into the server, `built pages copied in`: it is this lesson's subject, and until now nothing joined the two. The copy really lands in the crimson `ledger-app`; the map ends the arrow at the server's folder only so that it does not cross the contract. Figure 45.8 draws the path in detail."
}
```

Figure 45.1 is the workspace map from lesson 00. The crimson box, `ledger-app`, is where lesson 02's Maven plugin packed the whole branch into one shipping container. The Angular app sits in a different folder with a different build tool, and until now the two met only through the dev server's proxy. This lesson puts the counter inside the container.

## Who answers which address, today

Start with the question lessons 20 and 21 left open. During development, three programs answer the browser, and the dev server hides that from it. Alice's browser talks to one address, `localhost:4200`, and behind that door three different things happen.

| Alice's browser asks for | Who answers in development | How |
|---|---|---|
| `/` and the page's JavaScript files | the Angular dev server | it builds the app in memory and serves it |
| `/accounts/1` after a reload | the Angular dev server | it answers any unknown address with the same `index.html` (lesson 21) |
| `/api/accounts` | Spring, on 8080 | the dev server forwards it (lesson 20's proxy) |
| `/notify/notifications?accountId=1` | Express, on 3001 | the dev server forwards it, dropping `/notify` (lesson 42) |

Now take the dev server away, because it does not ship. It is a development tool: it rebuilds the app in memory on every file save and is built for one developer, not for a bank's customers. Every row of that table loses its answerer. Who serves the pages? Who answers a reload of `/accounts/1`? Who passes `/notify` on to Express? Lesson 20 promised the answer: in production, Spring Boot serves the built pages itself, from the same port as the API, so the page and the API share one origin and no proxy is needed. This lesson keeps that promise, row by row.

## The shipping container also carries the counter

Lesson 02 ended with a shipping container: Spring Boot's Maven plugin packed the whole branch, staff and equipment, into one jar with a foreman who unpacks it on arrival. Lesson 09 opened it: your classes and settings files in `BOOT-INF/classes`, every library as a sealed jar in `BOOT-INF/lib`. The lobby counter was not in it. The counter is built by a different contractor, Angular's build, into a different place.

Run that build once and look at what it produces:

```terminal
$ npx nx build ledger-web
$ ls dist/apps/ledger-web/browser
chunk-DNFTvfly.js  chunk-…js  chunk-…js  favicon.ico  index.html  main-ZZIYLDGS.js  styles-OKSQ5VK5.css
```

Seven files (the three `chunk-…` files are lesson 37's lazily loaded feature libraries). This is the whole counter in its shipping form: an `index.html` that is an empty counter frame, plus the JavaScript that builds the counter inside the browser, exactly what lesson 18 said the dev server hands out. Nothing here needs a server that understands Angular. Any program that can hand out files can serve them.

Spring Boot can. Lesson 30 used the rule to publish the contract: "By default, Spring Boot serves static content from a directory called `/static` … in the classpath." The classpath, lesson 09's list of places the JVM looks in, is also where the running server loads files from: `target/classes` during a build, `BOOT-INF/classes` inside the jar. A file at `static/index.html` on the classpath is served at `/index.html`, and for the bare address `/` Boot "first looks for an `index.html` file in the configured static content locations" and serves it as the welcome page.

So the plan is a copy: before the jar is packed, put the seven files into `target/classes/static`, and they travel inside the container to `BOOT-INF/classes/static`. In the picture, the counter is folded flat and packed in the container with the staff; when the foreman unpacks, the counter is standing in the lobby again, on the same building's front door.

```diagram
{
  "figure": "45.2",
  "type": "compare",
  "width": 520,
  "caption": "In development the dev server is the front door for three programs; in production the jar is the front door, and it answers the pages itself.",
  "look": "Look at what disappears on the right: the dev-server box and its proxy. The browser's address does not care; it still sends every request to one door.",
  "legend": [
    { "role": "frontend", "label": "browser and pages" },
    { "role": "build", "label": "development tooling" },
    { "role": "backend", "label": "server processes" }
  ],
  "left": { "title": "(a) development: three doors behind one", "spec": { "type": "boxes",
    "nodes": [
      { "id": "br", "label": "Browser", "role": "frontend", "x": 60, "y": 0, "w": 120, "h": 40 },
      { "id": "dev", "label": "dev server :4200", "sub": "pages + proxy", "role": "build", "x": 45, "y": 90, "w": 150, "h": 44 },
      { "id": "api", "label": "Spring :8080", "role": "backend", "x": 0, "y": 190, "w": 110, "h": 40 },
      { "id": "ex", "label": "Express :3001", "role": "backend", "x": 130, "y": 190, "w": 110, "h": 40 }
    ],
    "edges": [ { "from": "br", "to": "dev", "label": "everything" }, { "from": "dev", "to": "api", "label": "/api", "mono": true }, { "from": "dev", "to": "ex", "label": "/notify", "mono": true } ]
  } },
  "right": { "title": "(b) production: the jar is the door", "spec": { "type": "boxes",
    "nodes": [
      { "id": "br", "label": "Browser", "role": "frontend", "x": 60, "y": 0, "w": 120, "h": 40 },
      { "id": "jar", "label": "ledger-app jar :8080", "sub": "pages + API + /notify", "role": "backend", "x": 35, "y": 90, "w": 170, "h": 44, "accent": true },
      { "id": "ex", "label": "Express :3001", "role": "backend", "x": 130, "y": 190, "w": 110, "h": 40 }
    ],
    "edges": [ { "from": "br", "to": "jar", "label": "everything" }, { "from": "jar", "to": "ex", "label": "/notifications", "mono": true } ]
  } },
  "verdict": "Same browser, same relative addresses; a different program at the door."
}
```

That is why lesson 20 made the Angular app call `/api/accounts` and not `http://localhost:8080/api/accounts`. A relative address goes to whichever door served the page. In development that door is 4200 and the proxy passes `/api` on; in production it is the jar on 8080, which answers `/api` itself. The same compiled Angular code works in both.

:::keyidea In production the jar is the front door
The shipped Ledger is one jar that answers every address the browser uses: the page files from its `static` folder, the API from its controllers, and `/notify` by passing it on to Express. The dev server and its proxy were development stand-ins for exactly those three jobs.
:::

The copy has one rule you can get wrong. Lesson 02's `package` phase zips whatever `target/classes` holds at that moment, so the copy must happen in an earlier phase. Maven has a phase made for it, **`prepare-package`**, which runs right before `package`. The copy is a second job of the same resources plugin that copies `src/main/resources` on every build; lesson 30 booked its `copy-resources` job to bring the contract in, and this lesson books it again, from `dist/apps/ledger-web/browser` into `target/classes/static`, in `prepare-package`. The XML is in your task; it is the kind of block you copy or ask for. The two things worth checking in it are the phase, and that the source folder starts from `${project.basedir}` (the module's own folder), for the reason lesson 27 gave: a bare relative path is read from wherever Maven was started.

:::yourturn One phase too late
Suppose the copy is booked into `package` instead of `prepare-package`, and you run a clean build with the copy switched on. (a) Predict: is `static/index.html` in the jar? (b) Is it in `target/classes/static`? (c) What happens on the next build if you do not clean first?
---
(a) No. Within one phase, the jobs the packaging itself brings (zipping the jar) run before the jobs a POM adds, so the log shows `Building jar` before the copy; when we ran it, `unzip -l … | grep -c static/index.html` printed `0`. (b) Yes: the copy did run, after the jar was zipped, so the seven files sit in `target/classes/static`. (c) The next build without `clean` zips those leftovers, and the jar looks right while carrying the previous build's pages. That is the worst kind of bug, one that depends on what happened to be on disk; the phase is the fix, not the clean.
:::

## A reload is a request for a page that is not a file

The welcome page answers `/`. Now Alice bookmarks her account page, `http://localhost:8080/accounts/1`, and opens the bookmark the next morning. Lesson 21 explained that `/accounts/1` is a route that Angular's router invents inside the browser; no file in the jar has that name. When Alice clicks a link inside the running app, the router changes the address without asking the server. A reload or a bookmark is different: it is a real request to the server for that address, and the server must answer it with the counter frame, `index.html`, so that Angular can start and draw the account page.

The dev server did this by answering every unknown address with `index.html`. The jar needs its own rule, and Spring has a way to say "answer this request as if it had asked for another address": a **forward**. It happens inside the server. Spring takes the request for `/accounts/1`, hands it, internally, to the part that serves `/index.html`, and sends back what that part produced. The browser never sees a second address, so the address bar keeps `/accounts/1`, and the router reads it.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/SpaForwardController.java (excerpt, class comment left out)
@Controller
public class SpaForwardController {

  /** The Angular route prefixes. SecurityConfig permits exactly these (the page is public; the data behind /api is not). */
  public static final String[] ROUTES = {"/login", "/accounts", "/accounts/**", "/transfer"};

  @GetMapping({"/login", "/accounts", "/accounts/**", "/transfer"})
  public String forwardToIndex() {
    return "forward:/index.html";
  }
}
```

It is a controller in lesson 05's sense, with one difference that matters. Lesson 05's controllers were `@RestController`s: what the method returned was written into the reply as JSON. This one is a plain **`@Controller`**: what it returns is read as an instruction, and the prefix `forward:` means "dispatch this request again, inside the server, to `/index.html`".

Swap the annotation for `@RestController` and the browser receives the nineteen characters of that instruction as the page; the course's test of this class fails on exactly that. The route list mirrors lesson 21's routes file, and the `**` pattern covers both `/accounts/1` and `/accounts/1/transactions`.

The guard at the door must also let the pages through. Lesson 31's rules end with "everything else needs a token", so a stranger asking for the counter frame would be refused before any controller ran. A login page nobody can download is useless; the pages are public, and the data behind `/api` is not. Three rules go in before that last line:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java (excerpt: the new rules)
            .requestMatchers(HttpMethod.GET, "/", "/index.html", "/favicon.ico", "/*.js", "/*.css", "/media/**").permitAll()
            .requestMatchers(HttpMethod.GET, SpaForwardController.ROUTES).permitAll()
            // The gateway to the notifications service: as open as that service is when the dev proxy fronts it.
            .requestMatchers(HttpMethod.GET, "/notify/**").permitAll()
            .anyRequest().authenticated())
```

Read them as three sentences: anyone may fetch the page files; anyone may fetch an Angular route (which becomes the page); anyone may read through the `/notify` door (next section). The `/*.js` rule matters more than it looks: without it the counter frame arrives and the first change to a lazily loaded page fails, because its `chunk-….js` file is refused.

```diagram
{
  "figure": "45.3",
  "type": "sequence",
  "width": 520,
  "caption": "A reload of /accounts/1 passes the guard, reaches the forwarding controller and is handed to index.html inside the server; the browser never sees a second address.",
  "look": "Look at message 3: it travels between two parts of the same server and never crosses the network, which is why the address bar keeps /accounts/1.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "Spring" },
    { "role": "infra", "label": "static file" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "br", "label": "Browser", "role": "frontend" },
    { "id": "sec", "label": "Guard", "sub": "security rules", "role": "backend" },
    { "id": "ctl", "label": "SpaForward", "sub": "@Controller", "role": "backend" },
    { "id": "st", "label": "static/", "sub": "index.html", "role": "infra", "mono": true }
  ],
  "messages": [
    { "from": "br", "to": "sec", "label": "GET /accounts/1", "mono": true, "step": 1 },
    { "from": "sec", "to": "ctl", "label": "permitted", "step": 2 },
    { "from": "ctl", "to": "st", "label": "forward", "style": "accent", "step": 3 },
    { "from": "st", "to": "br", "label": "200 text/html", "style": "dashed", "step": 4 },
    { "from": "br", "to": "br", "label": "router draws page", "step": 5 }
  ]
}
```

Why list the routes instead of forwarding every unknown address, as the dev server did? Because "every unknown address" includes `/api/something-mistyped`, and permitting it would undo lesson 31's rule that everything not named is closed. The price is honest: an address such as `/nope` gets the guard's `401`, not Angular's Not found page, and a new Angular route must be added in two places.

:::yourturn A new page, in two places
A later version adds an Angular route `/settings` to `app.routes.ts` and nothing else. (a) With the dev server, does a reload of `/settings` work? (b) With the jar? (c) Clicking a link to Settings inside the running jar's app: does that work? Why does the difference let the bug survive a quick test?
---
(a) Yes: the dev server answers any unknown address with `index.html`. (b) No: `/settings` matches no permit rule, so the anonymous reload gets `401` with an empty body before any controller runs. The fix is `"/settings"` in both lists of `SpaForwardController`; they are written twice because an annotation's value must be fixed when the code is compiled, and the array field does not count. (c) Yes: the router changes the address without asking the server. Someone who tests by clicking around never makes the request that fails; only a reload or a bookmark does, which is also a good reason to give lesson 44's suite a test that opens a deep link directly.
:::

## One door for the office across the street, too

The last row of the opening table is `/notify`. Lesson 42's panel asks for `/notify/notifications?accountId=1`, and only the dev server's proxy knew to pass that to Express with `/notify` removed. In the jar, a small controller does the same job in Java: `NotifyGatewayController` answers `GET /notify/**`, strips `/notify`, keeps the rest of the address, asks the notifications service at `ledger.notifications.base-url`, and copies back the status, the content type, the download header of a statement, and the body. When nothing answers on the other side it replies `502` ("bad gateway"), which the panel shows as its error state. It reuses the HTTP client lesson 41 built for Spring's own messages to Express, with lesson 43's correlation id attached; for that, `NotificationsClientConfig` now offers that client as a bean of its own. Both files are given in your task. The idea to own is only this: the jar takes over the proxy's job, so that the browser still talks to one door.

The door is open to anyone, as Express itself is when the dev server fronts it. Who may read whose notifications is a question of identity across services, and lesson 50 answers it.

## A real business day: the prod profile

The jar now carries the counter, but it would still run Ledger as a developer's copy. Three things in the settings are wrong for a real bank:

- **The ledger book is a whiteboard.** Lesson 11's in-memory database is wiped at every stop. Lesson 11 parked "a database that survives a restart: the same code pointed at a file", and lesson 12 parked "pointing the server at a database file for good, with a Spring profile".
- **The signing secret is public.** Lesson 32's `jwt-secret` sits in `application.yaml`, in git, with "change me" in its name, and lesson 32 parked how the packaged application gets its real one.
- **Nothing says which kind of day it is.** Lesson 06 showed that a plain `java -jar` start runs on the default profile; lesson 06 parked "a `prod` profile and settings files outside the jar for the packaged application".

Lesson 06's picture covers all three. A **profile** is the same branch on a different kind of day: same staff, a different page of the settings binder. Ledger already has a training day, `dev`, whose page renames the bank "Ledger Bank (dev)". Now it gets a real business day, `prod`, whose page lives in `application-prod.yaml` and, by lesson 06's rule, is laid over the base file and holds only the differences:

```yaml apps/ledger-api/ledger-app/src/main/resources/application-prod.yaml
# Loaded ON TOP of application.yaml when the "prod" profile is active (a jar built with -Pprod makes it the default).
spring:
  datasource:
    # A FILE database: the data survives a restart. ${ledger.data-dir:./data} = "use ledger.data-dir, or ./data".
    # Same PostgreSQL-mode flags as the in-memory URL, so the same Flyway migrations run unchanged.
    url: jdbc:h2:file:${ledger.data-dir:./data}/ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000

ledger:
  security:
    # No default on purpose: without the environment variable the application refuses to start,
    # instead of quietly signing tokens with the secret that is committed for development.
    jwt-secret: ${LEDGER_SECURITY_JWT_SECRET}

logging:
  level:
    dev.ledger: INFO
```

Take the three settings one at a time.

**The book moves into a file.** The database address changes in one word: `jdbc:h2:mem:` (memory) becomes `jdbc:h2:file:`, and H2 keeps the book in a file called `ledger.mv.db`. Everything after the semicolon is the same PostgreSQL-mode list as lesson 11's address, so lesson 12's migrations run unchanged. This is what lesson 11 promised: the code you wrote never named memory, so moving the book is a settings change. On the first start, Flyway finds an empty file and applies all seven migrations, Alice and Bob included; on the next start it finds them applied and logs `Schema "public" is up to date. No migration necessary.`

**The folder is the operator's choice.** `${ledger.data-dir:./data}` is a Spring **placeholder**: Spring replaces it at start-up with the value of the setting `ledger.data-dir`, and if nobody set it, with what follows the colon, `./data`, a folder relative to wherever the jar was started. Whoever runs the bank can pass `--ledger.data-dir=/var/ledger` and nobody edits a file.

**The secret comes from the machine.** Lesson 06's rule already lets an environment variable named `LEDGER_SECURITY_JWT_SECRET` override `ledger.security.jwt-secret`, above every file. So what is this line for? It **removes the development secret**: without it, the prod profile would inherit the one in `application.yaml`, and a jar started without the variable would quietly sign real customers' cards with a secret anyone can read in git. With it, the value must come from outside.

:::trap An unresolved placeholder is not an error
Start the prod jar without the variable and look at how it fails: it creates `data/ledger.mv.db`, applies all seven migrations, and only then stops with `ledger.security.jwt-secret must be at least 32 bytes (256 bits) for HS256`. It does not say the variable is missing, because Spring does not treat a placeholder it cannot fill as a mistake: it keeps the text as written. We checked on a harmless setting: started with `--ledger.currency='${NOPE_NOT_SET}'`, the jar answered `"currency":"${NOPE_NOT_SET}"`. The literal text `${LEDGER_SECURITY_JWT_SECRET}` is 29 characters, and lesson 32's guard rejects anything under 32 bytes. Ledger fails safely by the luck of that length. A setting without such a guard, a URL for instance, would start and fail later, on first use. When an assistant writes production settings for you, ask what happens when each placeholder is empty.
:::

:::tryit Alice's deposit survives a restart
After your task, build with `npx nx run ledger-api:package-prod`. In an empty scratch folder (outside `practice/`), run `export LEDGER_SECURITY_JWT_SECRET=$(openssl rand -base64 48)` (a random 64-character secret) and then `java -jar "<path to practice>/apps/ledger-api/ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar" --server.port=8141` (quoted: the course folder's path contains a space). Open `http://localhost:8141/`, log in as `alice` with `password`, and deposit 25.00 into account 1. Stop the jar with Ctrl+C and start it again in the same terminal.

**Predict first.** Alice's balance after the restart; whether the page you left open still works without logging in again; how many `Migrating schema` lines the second start prints.

**Where to look.** The account page after a reload, and the start-up log. On our run: `125.00`; the old token still worked, because the same secret still verifies its stamp; and the second log had no `Migrating schema` line, only `No migration necessary`. Delete the scratch folder's `data/` to begin again.
:::

## Two things called profile: one for the build, one for the day

One problem is left. A jar started with plain `java -jar` runs on the default day (lesson 06). Somebody would have to remember `--spring.profiles.active=prod` at every start, and the day they forget, the real bank runs on a whiteboard with the public secret. Better: the jar built for production should know it is for production.

That needs a decision at **build** time, and it needs one more: the copy of the counter from the first section should happen only in a production build, not in every `./mvnw test` you run during development. Maven has its own mechanism for "build differently on request", and, confusingly, it is also called a profile.

A **Maven profile** is a named section of a POM that joins the build only when you ask for it, usually with `-P` and its name: `./mvnw -Pprod package`. In the contractor picture, it is a clause in the plan marked "for the production build only": the contractor reads it only when the order says `-Pprod`. Lesson 03's effective POM still holds: Maven merges the plan from all its pieces before it starts, and an activated profile is one more piece in that merge.

So two different machines are called "profile", and this lesson uses both:

| | Maven profile | Spring profile |
|---|---|---|
| What it changes | the build: which jobs run, which values the POM has | the configuration: which settings files are read |
| When | while the jar is being built | every time the jar starts |
| Chosen by | `-Pprod` on the Maven command | `spring.profiles.active`, or the fallback described below |
| Lives in | `<profiles>` in `pom.xml` | `application-prod.yaml` |

```diagram
{
  "figure": "45.4",
  "type": "timeline",
  "width": 520,
  "caption": "The Maven profile acts while the jar is built and is gone when the build ends; the Spring profile acts when the jar starts, and the only thing that travels between them is one word written into a file.",
  "look": "Look at the marker between the rows: the jar on disk is the only link. Nothing in the Spring row knows that Maven had a profile.",
  "legend": [
    { "role": "build", "label": "build time (Maven)" },
    { "role": "backend", "label": "run time (Spring)" }
  ],
  "rows": [
    { "label": "Maven -Pprod", "segments": [
      { "from": 0, "to": 3, "label": "write the word", "role": "build" },
      { "from": 3, "to": 5, "label": "copy pages", "role": "build" }
    ] },
    { "label": "Spring prod", "segments": [
      { "from": 5, "to": 7, "label": "pick the day", "role": "backend" },
      { "from": 7, "to": 9, "label": "read prod page", "role": "backend" }
    ] }
  ],
  "ticks": [ { "t": 0, "label": "mvnw" }, { "t": 5, "label": "jar" }, { "t": 9, "label": "ready" } ],
  "markers": [ { "t": 5, "label": "one word: prod", "accent": true } ]
}
```

:::trap A Maven profile is not a Spring profile
`./mvnw -Pprod spring-boot:run` still starts Spring on the dev day: lesson 06's plugin setting adds `--spring.profiles.active=dev`, and that outranks anything in a file. The other way round, `java -jar … --spring.profiles.active=prod` cannot add what the build left out: a jar built without `-Pprod` contains no Angular pages at all. One chooses what goes into the container; the other chooses which binder page is read when it is opened.
:::

Ledger's Maven profile, at the bottom of `ledger-app/pom.xml`, does two things when it is active. It books the counter copy of the first section. And it changes the value of one POM **property**, a named value the POM can use elsewhere, like the `<java.version>` that lesson 03 watched Ledger's POM override. The property is called `activated.profile`; the POM declares it near the top with the value `default`, and the profile overrides it with `prod`:

```xml apps/ledger-api/ledger-app/pom.xml (excerpt: the property and the profile, copy job folded)
  <properties>
    <activated.profile>default</activated.profile>   <!-- the value every build gets -->
  </properties>
  …
  <profiles>
    <profile>
      <id>prod</id>                                   <!-- chosen with -Pprod -->
      <properties>
        <activated.profile>prod</activated.profile>  <!-- overrides the value above -->
      </properties>
      <build> … the copy-spa job, in prepare-package … </build>
    </profile>
  </profiles>
```

You can ask Maven which profiles a build would use:

```terminal
$ ./mvnw -B -Pprod -pl ledger-app help:active-profiles
Active Profiles for Project 'dev.ledger:ledger-app:jar:0.1.0-SNAPSHOT':
The following profiles are active:
 - prod (source: dev.ledger:ledger-app:0.1.0-SNAPSHOT)
```

Without `-Pprod`, the list under "The following profiles are active:" is empty. A profile can also be switched on by default (`<activeByDefault>`); Ledger does not do that, so that a plain build can never become a production build by accident, and the check rejects it.

## Carrying one word from the build into the jar: resource filtering

The property now says `prod` during a production build. Spring, at start-up, needs to read that word. How does a value from the build end up inside a file the running jar reads?

Lesson 02's log has shown a `resources:resources` line in every build: the resources plugin copying `src/main/resources` into `target/classes`. That copy can also do search-and-replace on the way. **Resource filtering** is that: while copying a file, Maven replaces placeholders in it with values known at build time, such as POM properties. In the picture, the contractor, while packing the settings binder into the container, writes one word on its cover: "business day".

Lesson 30 noted that filtering exists and that Ledger had not used it on purpose; here it is used deliberately, for one line of `application.yaml`:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (excerpt: the new lines under spring:)
  profiles:
    # Filled in by MAVEN, not by Spring: resource filtering replaces @activated.profile@ while copying this file
    # into target/classes. A normal build writes "default"; `./mvnw -Pprod package` writes "prod" — so the jar
    # built for production starts in the prod profile without any command-line flag.
    default: '@activated.profile@'
```

Who switched filtering on? Not Ledger. `spring-boot-starter-parent`, the head-office plan Ledger's parent builds on (lesson 03), configures the resources plugin to filter exactly the settings files whose names start with `application`, and to replace only placeholders written between `@` signs.

The second half is the interesting one. Spring's settings files are full of their own placeholders, like the database folder above, which must survive the build untouched and be filled in when the jar starts. So head office gave the two tools two different marks. The Boot plugin's documentation says it in one sentence: "Since the `application.properties` and `application.yml` files accept Spring style placeholders (`${…}`), the Maven filtering is changed to use `@..@` placeholders."

:::keyidea Two placeholder marks, two moments
`@name@` is Maven's: replaced once, while the file is copied into `target/classes`, from POM properties. `${name}` is Spring's: left alone by the build and filled in every time the application starts, from its settings sources. One file can hold both because head office gave each tool its own mark.
:::

The word lands in `spring.profiles.default`, not in `spring.profiles.active`, and that choice is what makes it safe. In Spring's words, "the default profile is a profile that is enabled if no profile is active". It is a fallback. `spring-boot:run` still says `dev` and wins; a test that names its own profile still wins; an operator who sets `SPRING_PROFILES_ACTIVE` still wins. Only a jar started with nothing falls back to the word the build wrote, which is `prod` exactly when the build was a production build.

```diagram
{
  "figure": "45.5",
  "type": "stack",
  "width": 520,
  "caption": "One Maven property becomes one word in a copied file, and that word decides which Spring profile file is read when the jar starts.",
  "look": "Look at the third layer: it is the only thing both halves touch. Edit it by hand in target/classes and the next build quietly writes it again.",
  "legend": [
    { "role": "build", "label": "Maven, build time" },
    { "role": "infra", "label": "file" },
    { "role": "backend", "label": "Spring, run time" }
  ],
  "layers": [
    { "id": "pom", "label": "ledger-app/pom.xml", "sub": "-Pprod: activated.profile = prod", "role": "build", "mono": true },
    { "id": "res", "label": "resources:resources", "sub": "replaces @…@ only", "role": "build", "mono": true },
    { "id": "out", "label": "target/classes/application.yaml", "sub": "default: 'prod'", "role": "infra", "mono": true, "accent": true },
    { "id": "env", "label": "Spring at start-up", "sub": "no active profile: falls back to prod", "role": "backend" },
    { "id": "prod", "label": "application-prod.yaml", "sub": "laid over application.yaml", "role": "infra", "mono": true }
  ],
  "arrows": [
    { "from": "pom", "to": "res", "label": "property value", "step": 1 },
    { "from": "res", "to": "out", "label": "filtered copy", "step": 2 },
    { "from": "out", "to": "env", "label": "inside the jar", "step": 3 },
    { "from": "env", "to": "prod", "label": "profile prod", "step": 4 }
  ]
}
```

:::worked Three builds, one line
Build three ways and follow the word: what Maven thinks the property is (`help:evaluate -Dexpression=activated.profile` prints it), what the copied file says, and what the application logs when started.

**Solution.** Maven resolves the property, filtering writes the file, Spring logs the result.

| Command | Property | `target/classes/application.yaml` | Start-up log |
|---|---|---|---|
| `./mvnw -pl ledger-app process-resources` | `default` | `default: 'default'` | `… falling back to 1 default profile: "default"` |
| `./mvnw -pl ledger-app process-resources -Dactivated.profile=staging` | `staging` | `default: 'staging'` | (not started) |
| `./mvnw -Pprod -DskipTests package` | `prod` | `default: 'prod'` | `No active profile set, falling back to 1 default profile: "prod"` |

Row two shows that a property is a value like any other: `-D` on the command line replaces it for one build. Row three's log line is what the packaged jar printed when we started it with nothing after its name.
:::

:::yourturn A typo in -P
You type `./mvnw -B -Pprd -DskipTests package` (the `o` is missing). (a) Does the build fail? (b) What does `target/classes/application.yaml` say afterwards? (c) Which day would the resulting jar start on, with which database, and would it show Alice a page?
---
(a) No. Maven prints `[WARNING] The requested profile "prd" could not be activated because it does not exist.` and ends with `BUILD SUCCESS` (checked). An unknown profile name is a warning, not an error. (b) `default: 'default'`: no profile was active, so the property kept its top-level value. (c) The default day: no `application-prod.yaml`, so the whiteboard database and the public development secret. And no page: the copy job belongs to the profile, so the jar contains no Angular app, and `/` would be refused by the guard. That is why the next section types `-Pprod` for you, and why the check asks `help:active-profiles`.
:::

The source file writes the placeholder in quotes, `'@activated.profile@'`, for a reason worth one sentence: a YAML value cannot start with `@`, and the file in `src/main/resources` must be valid YAML for every tool that reads it before Maven does, your IDE included.

## Nx builds the counter first, because Maven cannot know

The copy job reads `dist/apps/ledger-web/browser`. Maven has no idea where that folder comes from, and if it is missing, the copy logs `skip non existing resourceDirectory …/dist/apps/ledger-web/browser`, the build ends with `BUILD SUCCESS`, and the jar has no pages (we tried). Someone has to run the Angular build first, every time.

Lesson 20's site office can. Nx already knows how to build `ledger-web`, and a target can name other tasks that must run before it. A new target in `apps/ledger-api/project.json`, `package-prod`, runs the production Maven build and says "first, `ledger-web`'s `build`":

```json apps/ledger-api/project.json (excerpt: the new target)
    "package-prod": {
      "executor": "nx:run-commands",
      "dependsOn": [
        {
          "projects": [
            "ledger-web"
          ],
          "target": "build"
        }
      ],
      "outputs": [
        "{projectRoot}/ledger-app/target/*.jar"
      ],
      "options": {
        "cwd": "apps/ledger-api",
        "command": "./mvnw -B -ntp -Pprod -DskipTests package"
      }
    },
```

Lesson 35's `^build` would mean "the build of the projects I depend on", and `ledger-api` does not depend on `ledger-web` in the project graph: no Java file imports a TypeScript one. So the dependency names the project directly, in the long form `{ "projects": [...], "target": "build" }`. That is the new arrow of Figure 45.1. `ledger-web`'s build brings its own earlier tasks with it (generating the two Angular clients, lessons 29 and 42), so one command runs four tasks in order:

```terminal
$ npx nx run ledger-api:package-prod --output-style=static
 NX   Successfully ran target package-prod for project ledger-api and 3 tasks it depends on
```

```diagram
{
  "figure": "45.6",
  "type": "boxes",
  "width": 520,
  "caption": "package-prod depends on another project's build by name, and that build brings both client generators, so one command runs four tasks in the right order.",
  "look": "Look at the crimson arrow: it is the only dependency here that the project graph does not contain. It exists because project.json says so, not because ledger-api imports ledger-web.",
  "legend": [
    { "role": "build", "label": "generator task" },
    { "role": "frontend", "label": "Angular build" },
    { "role": "backend", "label": "Maven package" }
  ],
  "nodes": [
    { "id": "g1", "label": "api-client", "sub": "generate", "role": "build", "mono": true, "x": 0, "y": 0, "w": 160, "h": 44 },
    { "id": "g2", "label": "notifications-client", "sub": "generate", "role": "build", "mono": true, "x": 0, "y": 100, "w": 160, "h": 44 },
    { "id": "web", "label": "ledger-web", "sub": "build", "role": "frontend", "mono": true, "x": 210, "y": 50, "w": 110, "h": 44 },
    { "id": "api", "label": "ledger-api", "sub": "package-prod", "role": "backend", "mono": true, "x": 400, "y": 50, "w": 120, "h": 44 }
  ],
  "edges": [
    { "from": "g1", "to": "web", "style": "muted" },
    { "from": "g2", "to": "web", "style": "muted" },
    { "from": "web", "to": "api", "label": "dist/", "mono": true, "style": "accent" }
  ]
}
```

The target is deliberately not cached. Lesson 35's cache replays a result when the inputs are unchanged, and this command's real input is another task's output in a folder git ignores. A wrongly replayed jar would carry yesterday's pages, which is lesson 44's "a cached pass is not a run" in a more expensive form.

## What is inside the shipped thing

Lesson 09 opened the runnable jar and parked one folder for this lesson: the Angular app packed into `BOOT-INF/classes/static`. After `package-prod`, here it is (listing trimmed and put in two columns):

```terminal
$ unzip -l apps/ledger-api/ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar | grep -E 'static/|application'
  BOOT-INF/classes/static/index.html             BOOT-INF/classes/static/main-ZZIYLDGS.js
  BOOT-INF/classes/static/chunk-DNFTvfly.js      BOOT-INF/classes/static/styles-OKSQ5VK5.css   …
  BOOT-INF/classes/application.yaml              BOOT-INF/classes/application-prod.yaml
  BOOT-INF/classes/application-dev.yaml          BOOT-INF/classes/static/openapi/ledger-api.yaml
$ unzip -p apps/ledger-api/ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar BOOT-INF/classes/application.yaml | grep 'default:'
    default: 'prod'
```

The whole container, as you should be able to describe it to a colleague or check in an assistant's packaging change:

| Inside the jar | What it is | Where it came from |
|---|---|---|
| the manifest and Spring Boot's launcher | the label and the foreman (lesson 02) | the Boot plugin's `repackage` job |
| `BOOT-INF/classes/dev/ledger/…` | Ledger's server code | `ledger-app`, compiled |
| `BOOT-INF/classes/application*.yaml` | the settings binder, with `prod` written on the cover | `src/main/resources`, filtered |
| `BOOT-INF/classes/static/…` | the lobby counter, folded flat | `nx build ledger-web`, copied in `prepare-package` |
| `BOOT-INF/lib/*.jar` | `ledger-core`, `ledger-contract`, Spring, Tomcat, H2 … | the dependencies (lesson 09) |
| not inside | the database file, the secret, Express | the machine it runs on |

The last row is as important as the others. The data, the secret and the second service belong to the place the jar runs, not to the jar, which is why the same jar can run on your laptop and on a server.

:::worked Ten addresses against the packaged jar
The prod jar runs on port 8141 with nothing behind its notifications address. For each request made without a token, predict the status and content type.

**Solution.** First the guard's rules, top to bottom, then whoever handles it.

| Request | Rule that lets it through, or stops it | Handler | Answer |
|---|---|---|---|
| `GET /` | page files permitted | welcome page | `200 text/html` |
| `GET /login`, `/accounts/1`, `/transfer` | routes permitted | `SpaForwardController` → `index.html` | `200 text/html` |
| `GET /main-ZZIYLDGS.js` | `/*.js` permitted | static file | `200 text/javascript` |
| `GET /favicon.ico` | page files permitted | static file | `200 image/x-icon` |
| `GET /api/bank` | `/api/bank` permitted (lesson 31) | `BankController` | `200`, `"bankName":"Ledger Bank"` |
| `GET /api/accounts` | everything else needs a token | none: the guard refuses | `401` |
| `GET /nope` | everything else needs a token | none | `401` |
| `GET /notify/health` | `/notify/**` permitted | gateway, nothing on the other side | `502 application/problem+json` |

Every row is what the jar answered when we ran it. `"Ledger Bank"` without "(dev)" confirms the day: no dev page was read. Read the table by layer: the guard decides first, and only what it lets through reaches a controller or a file.
:::

```diagram
{
  "figure": "45.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The jar as it ships and as it runs: inside, code, settings and the folded counter; around it, the three things the machine supplies.",
  "look": "Look at panel (b): the database file, the secret and Express are outside the crimson box. Change the machine and they change; the jar stays the same file.",
  "legend": [
    { "role": "backend", "label": "inside the jar" },
    { "role": "frontend", "label": "the Angular pages" },
    { "role": "infra", "label": "supplied by the machine" }
  ],
  "panels": [
    { "title": "(a) the jar on disk", "spec": { "type": "boxes",
      "nodes": [
        { "id": "code", "label": "server code", "sub": "BOOT-INF/classes", "role": "backend", "x": 0, "y": 0, "w": 160, "h": 44 },
        { "id": "cfg", "label": "settings", "sub": "default: 'prod'", "role": "backend", "x": 180, "y": 0, "w": 160, "h": 44 },
        { "id": "spa", "label": "static/", "sub": "the folded counter", "role": "frontend", "mono": true, "x": 360, "y": 0, "w": 160, "h": 44, "accent": true }
      ] } },
    { "title": "(b) the jar running", "spec": { "type": "boxes",
      "nodes": [
        { "id": "jar", "label": "ledger-app jar", "sub": "prod day", "role": "backend", "x": 180, "y": 0, "w": 160, "h": 44, "accent": true },
        { "id": "db", "label": "data/ledger.mv.db", "role": "infra", "mono": true, "x": 0, "y": 100, "w": 160, "h": 40 },
        { "id": "sec", "label": "secret", "sub": "environment variable", "role": "infra", "x": 180, "y": 100, "w": 160, "h": 44 },
        { "id": "ex", "label": "Express :3001", "role": "infra", "x": 360, "y": 100, "w": 160, "h": 40 }
      ],
      "edges": [ { "from": "jar", "to": "db", "label": "JDBC" }, { "from": "sec", "to": "jar", "label": "read at start" }, { "from": "jar", "to": "ex", "label": "/notify" } ] } }
  ]
}
```

:::tryit With your assistant: package a second service the same way
Ask an assistant: "My Spring Boot module should ship an Angular build from `../../../dist/apps/web/browser` inside the jar, only when I build with `-Pprod`. Write the Maven profile."

**Predict first.** Which phase will it book the copy into, and how will it write the source folder?

**Where to look.** Check three things. The phase is before `package` (`prepare-package` or earlier), or the jar is zipped without the pages. The source folder starts with `${project.basedir}`, or it depends on where Maven is started. And the profile is not `activeByDefault`, or every test run becomes a production build. If it also proposes a controller that forwards `/**` to `index.html`, ask what that does to unknown `/api` addresses behind lesson 31's guard.
:::

```diagram
{
  "figure": "45.8",
  "type": "boxes",
  "width": 520,
  "caption": "The new arrow of Figure 45.1, in detail: the Angular build now flows into ledger-app, and the jar it produces is the only door the browser uses.",
  "look": "Look at the crimson arrow from apps/ledger-web: it carries files, not code. No Java imports TypeScript; the build copies the finished pages across.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "server" },
    { "role": "infra", "label": "build output (files)" }
  ],
  "nodes": [
    { "id": "web", "label": "apps/ledger-web", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 140, "h": 40 },
    { "id": "dist", "label": "dist/…/browser", "sub": "7 files", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 140, "h": 44 },
    { "id": "app", "label": "ledger-app", "sub": "-Pprod package", "role": "backend", "mono": true, "x": 230, "y": 110, "w": 110, "h": 44 },
    { "id": "jar", "label": "the jar", "sub": "pages, API", "role": "backend", "x": 420, "y": 110, "w": 100, "h": 44 }
  ],
  "edges": [
    { "from": "web", "to": "dist", "label": "nx build" },
    { "from": "dist", "to": "app", "label": "copied in", "style": "accent" },
    { "from": "app", "to": "jar", "label": "packs" }
  ]
}
```

The jar is now a finished product with one thing missing: its version still says `0.1.0-SNAPSHOT`, "work in progress", and nobody can get it without building it. Lesson 46 gives it a release number and hands it to a repository.

## Your task

:::recipe Pack the counter into the container and give the jar a business day
Work in `practice/`. Maven commands run in `apps/ledger-api`; Nx commands in the workspace folder.

1. **Start the lesson.** Press Start lesson in the Build tab. It adds three tests tagged `lesson-45`: `ProdProfileTest` (the prod day uses a file database in `ledger.data-dir` and not the development secret), `SpaForwardTest` (Angular routes become `index.html` for strangers, the API stays closed) and `NotifyGatewayTest` (the `/notify` door). `SpaForwardTest` does not compile until `SpaForwardController` exists, so the whole test module fails for now.

2. **The property and the Maven profile.** In `apps/ledger-api/ledger-app/pom.xml`, add a `<properties>` block after `<description>` and before `<dependencies>`:

   ```xml apps/ledger-api/ledger-app/pom.xml (after <description>)
     <properties>
       <!-- A Maven property, substituted into application.yaml by resource filtering (@activated.profile@).
            The prod profile at the bottom of this file overrides it. -->
       <activated.profile>default</activated.profile>
     </properties>
   ```

   and, after `</build>` and before `</project>`, the profile:

   ```xml apps/ledger-api/ledger-app/pom.xml (after </build>)
     <!-- A Maven PROFILE: a named block of POM that is merged in only when activated (`./mvnw -Pprod …`).
          Not to be confused with a Spring profile, which selects configuration at RUN time. This one changes the BUILD:
          it flips the property above and copies the Angular production bundle into the jar. -->
     <profiles>
       <profile>
         <id>prod</id>
         <properties>
           <activated.profile>prod</activated.profile>
         </properties>
         <build>
           <plugins>
             <plugin>
               <groupId>org.apache.maven.plugins</groupId>
               <artifactId>maven-resources-plugin</artifactId>
               <executions>
                 <!-- Boot serves classpath:/static/** at /. Copying dist/apps/ledger-web/browser there before the jar
                      is assembled makes ONE artifact that answers /api/** and serves the single-page app. -->
                 <execution>
                   <id>copy-spa</id>
                   <phase>prepare-package</phase>
                   <goals>
                     <goal>copy-resources</goal>
                   </goals>
                   <configuration>
                     <outputDirectory>${project.build.outputDirectory}/static</outputDirectory>
                     <resources>
                       <resource>
                         <directory>${project.basedir}/../../../dist/apps/ledger-web/browser</directory>
                       </resource>
                     </resources>
                   </configuration>
                 </execution>
               </executions>
             </plugin>
           </plugins>
         </build>
       </profile>
     </profiles>
   ```

   Check it: `./mvnw -B -Pprod -pl ledger-app help:active-profiles` lists `prod`; without `-Pprod` it lists none.

3. **The word in the settings.** In `ledger-app/src/main/resources/application.yaml`, under `spring:`, right after the `application:` block (`name: ledger`), add the `profiles:` lines from "Carrying one word", with the quotes.

4. **The business-day page.** Create `ledger-app/src/main/resources/application-prod.yaml` with the listing from "A real business day".

5. **Deep links.** Create `ledger-app/src/main/java/dev/ledger/web/SpaForwardController.java`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/SpaForwardController.java
   package dev.ledger.web;

   import org.springframework.stereotype.Controller;
   import org.springframework.web.bind.annotation.GetMapping;

   /**
    * Makes deep links work when the jar serves the Angular app.
    *
    * <p>{@code /accounts/1} is a route INSIDE the single-page app: no file with that name exists in the jar. When a
    * user reloads the page or opens a bookmark, the browser asks the server for exactly that path — so the server
    * answers every SPA route with {@code index.html} and lets the Angular router take it from there.
    *
    * <p>A plain {@code @Controller} (not {@code @RestController}): the returned String is a VIEW name, and the
    * {@code forward:} prefix means "dispatch this request again, inside the server, to that path". The URL in the
    * browser does not change. The list mirrors app.routes.ts; {@code /} itself is Boot's welcome page (static/index.html).
    */
   @Controller
   public class SpaForwardController {

     /** The Angular route prefixes. SecurityConfig permits exactly these (the page is public; the data behind /api is not). */
     public static final String[] ROUTES = {"/login", "/accounts", "/accounts/**", "/transfer"};

     @GetMapping({"/login", "/accounts", "/accounts/**", "/transfer"})
     public String forwardToIndex() {
       return "forward:/index.html";
     }
   }
   ```

6. **Let the pages past the guard.** In `ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java`, add two imports, `import dev.ledger.web.SpaForwardController;` and `import org.springframework.http.HttpMethod;`, and insert the three rules from "A reload is a request" (the three `requestMatchers(HttpMethod.GET, …)` lines) directly before `.anyRequest().authenticated())`.

7. **The `/notify` door.** In `ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java`, replace the `notificationsApiClient` bean method (keep its comment above it) with these two methods, so that the HTTP client is a bean the gateway can share:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java (replaces the notificationsApiClient method)
     @Bean
     RestClient notificationsRestClient(RestClient.Builder builder) {
       return builder.requestInterceptor(forwardRequestId()).build();
     }

     @Bean
     ApiClient notificationsApiClient(RestClient notificationsRestClient, LedgerProperties properties) {
       return new ApiClient(notificationsRestClient).setBasePath(properties.notifications().baseUrl());
     }
   ```

   Then create the gateway, `ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java
   package dev.ledger.notifications;

   import dev.ledger.config.LedgerProperties;
   import io.swagger.v3.oas.annotations.Hidden;
   import jakarta.servlet.http.HttpServletRequest;
   import java.net.URI;
   import org.springframework.http.HttpHeaders;
   import org.springframework.http.HttpStatus;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.GetMapping;
   import org.springframework.web.bind.annotation.RestController;
   import org.springframework.web.client.ResourceAccessException;
   import org.springframework.web.client.RestClient;
   import org.springframework.web.server.ResponseStatusException;

   /**
    * The production stand-in for the dev-server proxy rule {@code /notify → :3001}.
    *
    * <p>In development the Angular dev server gives the browser ONE origin for two backends. The packaged jar has no
    * dev server, so the jar does the same job itself: {@code GET /notify/<anything>} is passed on to the notifications
    * service ({@code ledger.notifications.base-url}) and the answer — status, content type, download header, body —
    * is handed back unchanged. The browser never learns that a second process exists.
    *
    * <p>GET only: the browser only READS notifications and statements; writing them is Ledger's job (TransferNotifier).
    * {@code @Hidden}: this is plumbing, not part of the Ledger API contract, so springdoc leaves it out.
    */
   @RestController
   @Hidden
   public class NotifyGatewayController {

     private static final String PREFIX = "/notify";

     private final RestClient notificationsRestClient;
     private final String baseUrl;

     public NotifyGatewayController(RestClient notificationsRestClient, LedgerProperties properties) {
       this.notificationsRestClient = notificationsRestClient;
       this.baseUrl = properties.notifications().baseUrl();
     }

     @GetMapping(PREFIX + "/**")
     public ResponseEntity<byte[]> forward(HttpServletRequest request) {
       // /notify/statements/1?month=2026-12  →  <base-url>/statements/1?month=2026-12   (the same rewrite as the proxy)
       String path = request.getRequestURI().substring(PREFIX.length());
       String query = request.getQueryString();
       URI target = URI.create(baseUrl + path + (query == null ? "" : "?" + query));
       try {
         // exchange(): we get the raw response whatever its status — a 400 problem document from the service
         // is passed through as a 400, not turned into an exception here.
         return notificationsRestClient.get().uri(target).exchange((upstreamRequest, upstream) -> {
           HttpHeaders headers = new HttpHeaders();
           headers.setContentType(upstream.getHeaders().getContentType());
           String disposition = upstream.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION);
           if (disposition != null) {
             headers.set(HttpHeaders.CONTENT_DISPOSITION, disposition); // "attachment; filename=statement-1-2026-12.txt"
           }
           return ResponseEntity.status(upstream.getStatusCode()).headers(headers).body(upstream.getBody().readAllBytes());
         });
       } catch (ResourceAccessException e) {
         // Nothing answered (connection refused, timeout): that is the upstream's failure, not the caller's → 502.
         throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The notifications service is not reachable", e);
       }
     }
   }
   ```

8. **Run the lesson's tests.** In `apps/ledger-api`: `./mvnw -q -B test -Dgroups=lesson-45`. This runs the three new test classes; expect no failures.

9. **The build order.** In `apps/ledger-api/project.json`, add the `package-prod` target from "Nx builds the counter first" next to the other targets (for example right before `"clean"`; mind the commas). Then, in the workspace folder, run `npx nx run ledger-api:package-prod`, which builds the Angular app and then the production jar. Expect `Successfully ran target package-prod for project ledger-api and 3 tasks it depends on`.

10. **Look inside.** Run the two `unzip` commands from "What is inside the shipped thing" in the workspace folder. Expect `static/index.html` in the listing and `default: 'prod'`. Optionally do the Try it "Alice's deposit survives a restart".

11. **Check your work.** Press **Check my work** (from a terminal: `npm run check -- 45` in the course folder). The checks read the POM, the settings and the classes, ask Maven for the active profiles, run this lesson's tests with the security and notification ones, and finally build with `package-prod` and start the jar on a free port with a temporary data folder: it must start on the prod day, serve `/`, a deep link and `/api`, pass `/notify` on, and stop cleanly.
:::

## Takeaways

1. In production there is no dev server and no proxy: the jar is the front door, serving the built Angular files from its `static` folder, forwarding Angular routes to `index.html` inside the server so reloads work, answering the API, and passing `/notify` on to Express; the page files and routes are public, the data behind `/api` is not.
2. A Spring profile chooses which settings page is read when the jar starts; the prod page moves the ledger book into a file chosen by the operator and takes the signing secret from the environment, and a placeholder nobody filled stays as literal text, so secrets need a guard.
3. A Maven profile changes the build when asked for with `-Pprod`: it copies the Angular build in before `package` and changes one property, which resource filtering writes into `application.yaml` (`@…@` is Maven's mark, `${…}` is Spring's) so the jar falls back to the prod day by itself; Nx's `package-prod` runs the Angular build first because Maven cannot know it should.

## Suggested reading

- [Spring Boot — Static content](https://docs.spring.io/spring-boot/reference/web/servlet.html): the `static` folder and the welcome page; two short paragraphs.
- [Spring Framework — forward:](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/viewresolver.html): what the `forward:` prefix does; read the redirect and forward section only.
- [Spring Boot — Externalized configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html): profile-specific files and placeholders with defaults, `${name:default}`.
- [Spring Boot — Properties and configuration](https://docs.spring.io/spring-boot/how-to/properties-and-configuration.html): "automatically expand properties at build time" and the default profile.
- [Maven — Introduction to build profiles](https://maven.apache.org/guides/introduction/introduction-to-profiles.html): `-P` and `activeByDefault`; the long activation section is lookup.
- [Maven — Building for different environments](https://maven.apache.org/guides/mini/guide-building-for-different-environments.html): Maven's own case for profiles per environment, and its warnings.
- [Maven Resources Plugin — Filtering](https://maven.apache.org/plugins/maven-resources-plugin/examples/filter.html) and [Copy resources](https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html): the two jobs used here.
- [Spring Boot Maven Plugin — Using the plugin](https://docs.spring.io/spring-boot/maven-plugin/using.html): what the starter parent switches on, including `@..@` filtering.
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): `dependsOn` with `projects` and `target`.
