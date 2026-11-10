---
id: "sample"
slug: "_sample"
title: "Sample lesson: every callout and every diagram type"
phase: 0
minutes: 15
concepts:
  - { name: "Spring Boot — Starters", url: "https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.starters" }
  - { name: "Angular — Signals", url: "https://angular.dev/guide/signals" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-web/src/app/app.ts"
  - "exists.txt"
prereqs: []
figures: 6
---

**The one thing to remember:** a request that leaves the browser travels through *every* layer below it before a single row is read, and each layer only knows the one directly beneath it. This sample lesson exists only so the course app can be developed before the real lessons are written; it exercises every callout type and all six diagram types.

:::keyidea
**Each layer talks only to the layer directly below it.** The controller never touches the database; the repository never knows about HTTP.
:::

Questions this lesson answers: *What does a layer buy you?* · *Where does the time actually go?* · *What does the course app render?*

## What is a layer?

:::intuition
**A layer is a counter you hand a form across — you never walk behind it.** At a bank, you give the teller a deposit slip; the teller talks to the back office; the back office talks to the vault. You never see the vault. In Ledger, the Angular component hands a `POST /transfers` to the controller and waits for an answer — it never sees the `accounts` table.
:::

:::jargon Bean
A **bean** is any object that Spring creates and manages for you, so other beans can ask for it instead of building it with `new`. Think of it as a tool that is already on the workbench when you arrive.
:::

:::definition
A **dependency** is a piece of code your code calls into. Maven *coordinates* identify one unambiguously: `groupId:artifactId:version`, e.g. `org.springframework.boot:spring-boot-starter-webmvc:4.1.2`.
:::

Here is the request lifecycle as a stack, top to bottom.

```diagram
{
  "figure": "0.1",
  "caption": "One POST /transfers passes through five layers and comes back the same way.",
  "look": "Look at the repository layer: it is the only one that ever touches H2, and it has no idea an HTTP request exists.",
  "type": "stack",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot" },
    { "role": "infra", "label": "Database" }
  ],
  "layers": [
    { "label": "TransferForm component", "role": "frontend", "sub": "apps/ledger-web", "id": "ui" },
    { "label": "DispatcherServlet", "role": "backend", "sub": "embedded Tomcat, :8080", "id": "servlet" },
    { "label": "TransfersController", "role": "backend", "id": "controller" },
    { "label": "TransferService", "role": "backend", "sub": "@Transactional", "id": "service" },
    { "label": "AccountRepository", "role": "backend", "id": "repo", "accent": true },
    { "label": "H2 (PostgreSQL mode)", "role": "infra", "id": "db" }
  ],
  "arrows": [
    { "from": "ui", "to": "servlet", "label": "POST /transfers + JWT", "mono": true },
    { "from": "servlet", "to": "ui", "label": "201 Created", "style": "muted" },
    { "from": "servlet", "to": "controller", "label": "routes by @PostMapping" },
    { "from": "controller", "to": "service", "label": "transfer(cmd)" },
    { "from": "service", "to": "repo", "label": "findById, save" },
    { "from": "repo", "to": "db", "label": "SELECT … FOR UPDATE", "mono": true }
  ],
  "side": [
    { "layer": "controller", "text": "Validates the DTO, maps it to a command — nothing else." },
    { "layer": "repo", "text": "The only layer that speaks SQL." }
  ]
}
```

:::gotcha
`@Transactional` only works when the call crosses a **proxy boundary**. A method calling another `@Transactional` method on `this` bypasses the proxy, so no transaction starts. You will hit this the first time you refactor a service.
:::

## Where does the time go?

Scaled to human terms (if one method call took one second):

| Operation | Really | Scaled |
|---|---|---|
| Method call | ~1 ns | 1 s |
| H2 in-memory query | ~50 µs | ~14 hours |
| HTTP round trip (localhost) | ~1 ms | ~12 days |

The punchline row is the last one: one HTTP round trip is *weeks* of method calls, which is why the frontend batches and caches.

```diagram
{
  "figure": "0.2",
  "caption": "Most of a request's wall-clock time is spent waiting on the network and the database, not in your code.",
  "look": "Look at how thin the controller and service segments are compared with the two I/O waits.",
  "type": "timeline",
  "legend": [
    { "role": "frontend", "label": "Browser" },
    { "role": "backend", "label": "Spring" },
    { "role": "infra", "label": "I/O wait" }
  ],
  "rows": [
    { "label": "Browser", "segments": [ { "from": 0, "to": 1, "label": "send", "role": "frontend" }, { "from": 9, "to": 10, "label": "render", "role": "frontend" } ] },
    { "label": "Network", "segments": [ { "from": 1, "to": 3, "label": "request", "role": "infra" }, { "from": 7, "to": 9, "label": "response", "role": "infra" } ] },
    { "label": "Controller", "segments": [ { "from": 3, "to": 3.5, "role": "backend" } ] },
    { "label": "Service", "segments": [ { "from": 3.5, "to": 4, "role": "backend", "accent": true } ] },
    { "label": "Database", "segments": [ { "from": 4, "to": 7, "label": "SELECT … FOR UPDATE", "role": "infra", "mono": true } ] }
  ],
  "ticks": [0, 2, 4, 6, 8, 10],
  "markers": [ { "t": 7, "label": "COMMIT" } ],
  "axis": "time (ms) →"
}
```

## How the container wires beans

:::worked
Input: `TransfersController(TransferService s)` and `TransferService(AccountRepository r)`.
1. **t=1 scan** — the container finds three `@Component`-annotated classes; nothing is created yet.
2. **t=2 instantiate** — it builds `AccountRepository` first (no dependencies), then `TransferService(repo)`, then the controller.
3. **t=3 ready** — three singletons sit in the context; every request reuses them.
:::

```diagram
{
  "figure": "0.3",
  "caption": "The container scans first, then instantiates in dependency order, then serves.",
  "look": "Look at t=2: the controller box is still dashed while the service is already built — construction order is dictated by the arrows, not by the order you wrote the classes.",
  "type": "panels",
  "legend": [ { "role": "backend", "label": "bean" }, { "box": "dashed", "label": "not yet created" } ],
  "panels": [
    { "title": "t = 1 · scan", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "Controller", "x": 4, "y": 8, "w": 140, "h": 32, "dashed": true },
      { "id": "s", "label": "Service", "x": 4, "y": 72, "w": 140, "h": 32, "dashed": true },
      { "id": "r", "label": "Repository", "x": 4, "y": 136, "w": 140, "h": 32, "dashed": true } ],
      "edges": [ { "from": "c", "to": "s", "style": "dashed", "label": "needs" }, { "from": "s", "to": "r", "style": "dashed", "label": "needs" } ] } },
    { "title": "t = 2 · instantiate", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "Controller", "x": 4, "y": 8, "w": 140, "h": 32, "dashed": true },
      { "id": "s", "label": "Service", "role": "backend", "x": 4, "y": 72, "w": 140, "h": 32 },
      { "id": "r", "label": "Repository", "role": "backend", "x": 4, "y": 136, "w": 140, "h": 32 } ],
      "edges": [ { "from": "c", "to": "s", "style": "dashed" }, { "from": "s", "to": "r", "label": "injected" } ] } },
    { "title": "t = 3 · ready", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "Controller", "role": "backend", "x": 4, "y": 8, "w": 140, "h": 32, "accent": true },
      { "id": "s", "label": "Service", "role": "backend", "x": 4, "y": 72, "w": 140, "h": 32 },
      { "id": "r", "label": "Repository", "role": "backend", "x": 4, "y": 136, "w": 140, "h": 32 } ],
      "edges": [ { "from": "c", "to": "s", "label": "injected" }, { "from": "s", "to": "r", "label": "injected" } ] } }
  ]
}
```

## POM inheritance

:::recipe
1. Open `apps/ledger-api/pom.xml`.
2. Add the `<parent>` block pointing at `spring-boot-starter-parent` 4.1.2.
3. Run `./mvnw -q validate` — *Checked: prints nothing and exits 0.*
4. Create `exists.txt` at the practice root so the sample check passes: `touch exists.txt`.
:::

```diagram
{
  "figure": "0.4",
  "caption": "ledger-app inherits plugin and dependency versions from two parents above it.",
  "look": "Look at how the version numbers live only at the top: spring-boot-dependencies is the single place 300+ library versions are pinned.",
  "type": "tree",
  "legend": [ { "role": "build", "label": "Maven POM" }, { "role": "backend", "label": "your module" } ],
  "root": { "label": "spring-boot-dependencies", "sub": "BOM: 300+ pinned versions", "role": "build", "mono": true, "children": [
    { "label": "spring-boot-starter-parent", "sub": "plugin defaults, UTF-8, Java release", "role": "build", "mono": true, "children": [
      { "label": "ledger-api (parent)", "role": "build", "mono": true, "children": [
        { "label": "ledger-contract", "role": "backend", "mono": true },
        { "label": "ledger-core", "role": "backend", "mono": true },
        { "label": "ledger-app", "role": "backend", "mono": true, "accent": true }
      ] }
    ] }
  ] }
}
```

```java
// apps/ledger-api/pom.xml → the child only states what differs from its parent
@RestController
@RequestMapping("/api/accounts")
public class AccountsController {
    private final AccountService accounts;          // handed in — never `new AccountService()`

    public AccountsController(AccountService accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    public List<AccountResponse> list() {
        return accounts.findAll().stream().map(AccountResponse::from).toList();
    }
}
```

```xml
<parent>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-parent</artifactId>
  <version>4.1.2</version>
</parent>
```

```typescript
// apps/ledger-web/src/app/app.ts
@Component({
  selector: 'app-root',
  template: `<h1>{{ title() }}</h1>`,
})
export class App {
  readonly title = signal('Ledger');
}
```

```bash
./mvnw -pl ledger-app -am test -Dgroups=lesson-01
```

:::docs https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.starters
"Starters are a set of convenient dependency descriptors that you can include in your application. You get a one-stop shop for all the Spring and related technologies that you need without having to hunt through sample code and copy-paste loads of dependency descriptors."
:::

## Before and after

```diagram
{
  "figure": "0.5",
  "caption": "The same transfer form: reactive forms need a FormGroup you keep in sync; signal forms derive everything from one model signal.",
  "look": "Look at what is missing on the right: there is no separate FormGroup object to synchronise with the model.",
  "type": "compare",
  "legend": [ { "role": "frontend", "label": "Angular" } ],
  "left": { "title": "Reactive form", "spec": { "type": "boxes", "nodes": [
    { "id": "m", "label": "model", "role": "frontend", "x": 8, "y": 8, "w": 96, "h": 32, "mono": true },
    { "id": "g", "label": "FormGroup", "role": "frontend", "x": 8, "y": 96, "w": 96, "h": 32, "mono": true },
    { "id": "t", "label": "template", "role": "frontend", "x": 144, "y": 96, "w": 96, "h": 32 } ],
    "edges": [
      { "from": "m", "to": "g", "label": "patchValue", "mono": true, "dir": "both" },
      { "from": "g", "to": "t", "label": "formControlName", "mono": true, "dir": "both", "via": [ { "x": 56, "y": 152 }, { "x": 192, "y": 152 } ], "labelPos": 0.5 } ] } },
  "right": { "title": "Signal form", "spec": { "type": "boxes", "nodes": [
    { "id": "m", "label": "signal(model)", "role": "frontend", "x": 8, "y": 8, "w": 120, "h": 32, "mono": true, "accent": true },
    { "id": "t", "label": "template", "role": "frontend", "x": 144, "y": 96, "w": 96, "h": 32 } ],
    "edges": [ { "from": "m", "to": "t", "label": "[formField]", "mono": true, "dir": "both", "via": [ { "x": 68, "y": 112 } ], "labelPos": 0.5 } ] } },
  "verdict": "One source of truth instead of two objects kept in step."
}
```

## The whole picture

```diagram
{
  "figure": "0.6",
  "caption": "Development setup: the Angular dev server proxies API calls, so the browser only ever talks to one origin.",
  "look": "Look at the missing arrow from the browser to :8080 — because the proxy sits in between, there is no cross-origin request and therefore no CORS.",
  "type": "boxes",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot" },
    { "role": "infra", "label": "Database" },
    { "line": "dashed", "label": "config, not a call" }
  ],
  "groups": [ { "label": "localhost:4200", "nodes": ["browser", "dev"], "role": "frontend" } ],
  "nodes": [
    { "id": "browser", "label": "Browser", "x": 16, "y": 40, "w": 96, "h": 44, "role": "frontend" },
    { "id": "dev", "label": "ng serve", "sub": "dev server", "x": 232, "y": 40, "w": 104, "h": 44, "role": "frontend", "mono": true },
    { "id": "api", "label": "Spring Boot", "sub": ":8080", "x": 412, "y": 40, "w": 100, "h": 44, "role": "backend" },
    { "id": "db", "label": "H2", "x": 412, "y": 150, "w": 100, "h": 40, "role": "infra" },
    { "id": "cfg", "label": "proxy.conf.json", "x": 232, "y": 150, "w": 104, "h": 36, "role": "frontend", "mono": true, "accent": true }
  ],
  "edges": [
    { "from": "browser", "to": "dev", "label": "GET /api/accounts", "mono": true },
    { "from": "dev", "to": "api", "label": "proxies" },
    { "from": "api", "to": "db", "label": "JDBC", "style": "muted" },
    { "from": "cfg", "to": "dev", "style": "dashed", "dir": "fwd", "label": "/api → :8080", "mono": true }
  ],
  "notes": [ { "x": 16, "y": 150, "text": "No CORS: same origin as far as the browser can tell.", "w": 180 } ]
}
```

## Your task

:::recipe
1. Create a file called `exists.txt` at the root of your practice repo.
2. Run **Check my work** (⌘/Ctrl+Enter). The first two checks must pass; the third deliberately fails until you create `also-exists.txt` too.
:::

A link to the docs: [Spring Boot reference](https://docs.spring.io/spring-boot/reference/) and an internal anchor: [back to layers](#what-is-a-layer).

Answers to the opening questions: a layer buys you a boundary you can test alone; the time goes to I/O; the course app renders exactly what you see here.
