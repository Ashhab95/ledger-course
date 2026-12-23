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
figures: 14
---

:::questions
1. **One table, three tricks.** `ls > out.txt`, `wc < in.txt` and `ls | wc -l` all change where output goes. Neither program knows about files or pipes. What does the shell change?
2. **Copy, or share?** Through a pipe five million messages take a little over 2 seconds; through shared memory, 0.6. Where does the pipe's time go?
3. **A call across machines.** A program calls `add(2, 3)` and the addition is done on another computer. What has to happen between the call and the return?

*The first answer is a table inside every process. The second is the price of asking the kernel. The third is two small pieces of code that pretend the network is not there.*
:::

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
      { "id": "c", "label": "Controller", "x": 4, "y": 8, "w": 130, "h": 32, "dashed": true },
      { "id": "s", "label": "Service", "x": 4, "y": 72, "w": 130, "h": 32, "dashed": true },
      { "id": "r", "label": "Repository", "x": 4, "y": 136, "w": 130, "h": 32, "dashed": true } ],
      "edges": [ { "from": "c", "to": "s", "style": "dashed", "label": "needs" }, { "from": "s", "to": "r", "style": "dashed", "label": "needs" } ] } },
    { "title": "t = 2 · instantiate", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "Controller", "x": 4, "y": 8, "w": 130, "h": 32, "dashed": true },
      { "id": "s", "label": "Service", "role": "backend", "x": 4, "y": 72, "w": 130, "h": 32 },
      { "id": "r", "label": "Repository", "role": "backend", "x": 4, "y": 136, "w": 130, "h": 32 } ],
      "edges": [ { "from": "c", "to": "s", "style": "dashed" }, { "from": "s", "to": "r", "label": "injected" } ] } },
    { "title": "t = 3 · ready", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "Controller", "role": "backend", "x": 4, "y": 8, "w": 130, "h": 32, "accent": true },
      { "id": "s", "label": "Service", "role": "backend", "x": 4, "y": 72, "w": 130, "h": 32 },
      { "id": "r", "label": "Repository", "role": "backend", "x": 4, "y": 136, "w": 130, "h": 32 } ],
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
    { "id": "m", "label": "model", "role": "frontend", "x": 8, "y": 8, "w": 88, "h": 32, "mono": true },
    { "id": "g", "label": "FormGroup", "role": "frontend", "x": 8, "y": 96, "w": 88, "h": 32, "mono": true },
    { "id": "t", "label": "template", "role": "frontend", "x": 130, "y": 96, "w": 88, "h": 32 } ],
    "edges": [
      { "from": "m", "to": "g", "label": "patchValue", "mono": true, "dir": "both" },
      { "from": "g", "to": "t", "label": "formControlName", "mono": true, "dir": "both", "via": [ { "x": 52, "y": 152 }, { "x": 174, "y": 152 } ], "labelPos": 0.5 } ] } },
  "right": { "title": "Signal form", "spec": { "type": "boxes", "nodes": [
    { "id": "m", "label": "signal(model)", "role": "frontend", "x": 8, "y": 8, "w": 112, "h": 32, "mono": true, "accent": true },
    { "id": "t", "label": "template", "role": "frontend", "x": 130, "y": 96, "w": 88, "h": 32 } ],
    "edges": [ { "from": "m", "to": "t", "label": "[formField]", "mono": true, "dir": "both", "via": [ { "x": 64, "y": 112 } ], "labelPos": 0.5 } ] } },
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
    { "id": "browser", "label": "Browser", "x": 8, "y": 40, "w": 84, "h": 44, "role": "frontend" },
    { "id": "dev", "label": "ng serve", "sub": "dev server", "x": 220, "y": 40, "w": 96, "h": 44, "role": "frontend", "mono": true },
    { "id": "api", "label": "Spring Boot", "sub": ":8080", "x": 376, "y": 40, "w": 92, "h": 44, "role": "backend" },
    { "id": "db", "label": "H2", "x": 376, "y": 150, "w": 92, "h": 40, "role": "infra" },
    { "id": "cfg", "label": "proxy.conf.json", "x": 200, "y": 150, "w": 136, "h": 36, "role": "frontend", "mono": true, "accent": true }
  ],
  "edges": [
    { "from": "browser", "to": "dev", "label": "GET /api/accounts", "mono": true },
    { "from": "dev", "to": "api", "label": "proxies" },
    { "from": "api", "to": "db", "label": "JDBC", "style": "muted" },
    { "from": "cfg", "to": "dev", "style": "dashed", "dir": "fwd", "label": "/api → :8080", "mono": true }
  ],
  "notes": [ { "x": 8, "y": 150, "text": "No CORS: same origin as far as the browser can tell.", "w": 170 } ]
}
```

## The boxes from the professor's notes

This section exercises every new block so the design can be reviewed: a titled Key concept, a numbered Worked example, two Your turns with collapsed solutions, a Common trap, a Try it prompt and a terminal block.

:::keyidea The lowest free descriptor
`open()` always returns the *lowest-numbered* free entry of the file descriptor table. With 0, 1 and 2 in use, the first file a program opens gets descriptor 3. A table is a bowl of numbered tokens: you always take the smallest one left.
:::

```bash
$ ./redirect
before: this line goes to the terminal
open returned 1
$ cat abc.txt
after: this line goes to abc.txt
```

:::worked Which numbers?
A process starts with descriptors 0, 1 and 2 open and runs `close(0); a = open(...); b = open(...);`. What is printed?

**Solution.** Follow the table, always taking the lowest free entry.

| call | free entries before | result |
|---|---|---|
| `close(0)` | 3, 4, … | entry 0 becomes free |
| `open` | 0, 3, 4, … | `a = 0` |
| `open` | 3, 4, … | `b = 3` |

The program prints `a=0 b=3`, which is what it printed when we ran it.
:::

:::yourturn Both directions
Write the calls the shell's child makes for `sort < in.txt > out.txt`, using `dup2`. Then say what `2>&1` at the end of a command must do, in one call.
---
```c
int in  = open("in.txt", O_RDONLY);
int out = open("out.txt", O_WRONLY | O_CREAT | O_TRUNC, 0644);
dup2(in, 0);   close(in);          /* standard input is in.txt   */
dup2(out, 1);  close(out);         /* standard output is out.txt */
```

`sort` reads descriptor 0 and writes descriptor 1 as always. `2>&1` means "send standard error wherever standard output goes": `dup2(1, 2)`.
:::

:::trap one printf is not one write
`printf` does not call `write` at once; it collects characters in a buffer inside your process. `fork()` copies the whole address space, buffer included, so a line can appear twice. Our first version of the pipe program did exactly that. The fix is the `fflush(stdout)` before the `fork`.
:::

:::yourturn A front matter that is not a separator
The YAML below starts with three dashes. (a) Which line splits this exercise from its solution? (b) How many rows does the table have?

```yaml
---
server:
  port: 8080
```

| key | value |
|---|---|
| port | 8080 |

- (a) is about the Markdown, not the YAML.
- (b) count the body rows only.
---
1. The line that is exactly `---` *outside* the code fence; the one inside the fence belongs to the YAML.
2. One body row.

| part | where it ends |
|---|---|
| question | at the separator |
| solution | at the closing `:::` |
:::

:::tryit Ask port 8080 directly
With the backend running, open a terminal and run `curl -i localhost:8080/api/accounts`. **Predict first.** Which status line and which `Content-Type` will it print? **Where to look.** The first line of the output and the header block under it; then compare with the Network tab for the same URL through port 4200.
:::

```diagram
{
  "figure": "0.7",
  "type": "boxes",
  "width": 500,
  "caption": "Three hops, numbered in the order they happen.",
  "look": "Look at badge 2: the dev server, not the browser, talks to port 8080.",
  "legend": [
    {
      "role": "frontend",
      "label": "Angular"
    },
    {
      "role": "build",
      "label": "dev server"
    },
    {
      "role": "backend",
      "label": "Spring"
    }
  ],
  "nodes": [
    {
      "id": "browser",
      "label": "Browser",
      "role": "frontend",
      "x": 0,
      "y": 20,
      "w": 90,
      "h": 44
    },
    {
      "id": "dev",
      "label": "ng serve",
      "sub": "port 4200",
      "role": "build",
      "x": 205,
      "y": 20,
      "w": 90,
      "h": 44,
      "mono": true
    },
    {
      "id": "api",
      "label": "Spring Boot",
      "sub": "port 8080",
      "role": "backend",
      "x": 410,
      "y": 20,
      "w": 90,
      "h": 44
    }
  ],
  "edges": [
    {
      "from": "browser",
      "to": "dev",
      "label": "GET /api",
      "mono": true,
      "step": 1
    },
    {
      "from": "dev",
      "to": "api",
      "label": "proxy",
      "step": 2
    }
  ]
}
```

```diagram
{
  "figure": "0.8",
  "type": "boxes",
  "width": 420,
  "caption": "A request and its response as two curved arrows, and a retry as a self-loop.",
  "look": "Look at the loop on the service: the retry never leaves the backend.",
  "legend": [
    {
      "role": "frontend",
      "label": "Angular"
    },
    {
      "role": "backend",
      "label": "Spring"
    },
    {
      "line": "dashed",
      "label": "response"
    }
  ],
  "nodes": [
    {
      "id": "ui",
      "label": "TransferForm",
      "role": "frontend",
      "x": 0,
      "y": 70,
      "w": 120,
      "h": 40
    },
    {
      "id": "svc",
      "label": "TransferService",
      "role": "backend",
      "x": 280,
      "y": 70,
      "w": 130,
      "h": 40
    }
  ],
  "edges": [
    {
      "from": "ui",
      "to": "svc",
      "label": "POST /transfers",
      "mono": true,
      "curve": 28,
      "step": 1
    },
    {
      "from": "svc",
      "to": "ui",
      "label": "201 Created",
      "style": "dashed",
      "curve": 28,
      "step": 3
    },
    {
      "from": "svc",
      "to": "svc",
      "label": "retry once",
      "loop": "top",
      "step": 2
    }
  ]
}
```

```diagram
{
  "figure": "0.9",
  "type": "panels",
  "width": 468,
  "caption": "The same two rows before and after the transfer commits.",
  "look": "Look at the arrow that crosses the divider: it is the 40.00 that left Alice's row.",
  "legend": [
    {
      "role": "infra",
      "label": "table row"
    }
  ],
  "panels": [
    {
      "title": "(a) before",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "alice",
            "label": "alice",
            "sub": "100.00",
            "role": "infra",
            "x": 10,
            "y": 30,
            "w": 90,
            "h": 40,
            "mono": true
          },
          {
            "id": "bob",
            "label": "bob",
            "sub": "20.00",
            "role": "infra",
            "x": 10,
            "y": 110,
            "w": 90,
            "h": 40,
            "mono": true
          }
        ]
      }
    },
    {
      "title": "(b) after commit",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "alice",
            "label": "alice",
            "sub": "60.00",
            "role": "infra",
            "x": 120,
            "y": 30,
            "w": 90,
            "h": 40,
            "mono": true
          },
          {
            "id": "bob",
            "label": "bob",
            "sub": "60.00",
            "role": "infra",
            "x": 120,
            "y": 110,
            "w": 90,
            "h": 40,
            "mono": true
          }
        ]
      }
    }
  ],
  "links": [
    {
      "from": {
        "panel": 0,
        "node": "alice"
      },
      "to": {
        "panel": 1,
        "node": "bob"
      },
      "label": "40.00",
      "style": "accent",
      "mono": true
    }
  ]
}
```

```diagram
{
  "figure": "0.10",
  "type": "sequence",
  "width": 468,
  "caption": "One click on Send Money crosses four layers and comes back.",
  "look": "Look at message 3: the only arrow that reaches the database.",
  "legend": [
    {
      "role": "frontend",
      "label": "Angular"
    },
    {
      "role": "backend",
      "label": "Spring"
    },
    {
      "role": "infra",
      "label": "database"
    },
    {
      "line": "dashed",
      "label": "return"
    }
  ],
  "actors": [
    {
      "id": "ui",
      "label": "Browser",
      "role": "frontend"
    },
    {
      "id": "ctl",
      "label": "Controller",
      "role": "backend"
    },
    {
      "id": "svc",
      "label": "Service",
      "role": "backend"
    },
    {
      "id": "db",
      "label": "H2",
      "role": "infra"
    }
  ],
  "messages": [
    {
      "from": "ui",
      "to": "ctl",
      "label": "POST /transfers",
      "mono": true,
      "step": 1
    },
    {
      "from": "ctl",
      "to": "svc",
      "label": "transfer()",
      "mono": true,
      "step": 2
    },
    {
      "from": "svc",
      "to": "db",
      "label": "UPDATE ×2",
      "mono": true,
      "step": 3,
      "style": "accent"
    },
    {
      "from": "svc",
      "to": "svc",
      "label": "commit",
      "step": 4
    },
    {
      "from": "svc",
      "to": "ctl",
      "label": "Transfer",
      "style": "dashed"
    },
    {
      "from": "ctl",
      "to": "ui",
      "label": "201 + JSON",
      "style": "dashed",
      "step": 5
    }
  ],
  "activations": [
    {
      "actor": "svc",
      "from": 1,
      "to": 4
    }
  ],
  "notes": [
    {
      "over": [
        "svc",
        "db"
      ],
      "after": 3,
      "text": "one transaction: both rows or neither"
    }
  ]
}
```

```diagram
{
  "figure": "0.11",
  "type": "boxes",
  "size": "compact",
  "caption": "The proxy maps one URL prefix to one port.",
  "look": "Look at the two port numbers under the labels.",
  "nodes": [
    {
      "id": "a",
      "label": "/api/**",
      "sub": "asked on 4200",
      "mono": true,
      "x": 0,
      "y": 0,
      "w": 120,
      "h": 44
    },
    {
      "id": "b",
      "label": "/api/**",
      "sub": "answered on 8080",
      "mono": true,
      "x": 180,
      "y": 0,
      "w": 120,
      "h": 44
    }
  ],
  "edges": [
    {
      "from": "a",
      "to": "b"
    }
  ]
}
```

## The standing map

The course keeps one map of Ledger and shows it again and again with a different piece lit up. A lesson does not redraw it: it names a view and the part it teaches.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "spring-boot",
  "figure": "0.12",
  "caption": "The stack view with one layer highlighted: this is where a lesson about Spring Boot sits.",
  "look": "Look at the crimson layer: your code sits on it, and it sits on Spring Framework."
}
```

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "controller",
  "builtThrough": "05",
  "figure": "0.13",
  "caption": "The path of a click as it stands after lesson 05: the dashed parts are not built yet.",
  "look": "Look at the dashed boxes: the request stops at the service, because nothing below it exists so far."
}
```

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "spec",
  "dim": ["notifications"],
  "figure": "0.14",
  "caption": "The workspace view with the contract highlighted and one application pushed into the background.",
  "look": "Look at the two dashed arrows leaving the contract: both generated boxes come from the same file."
}
```

## Your task

:::recipe
1. Create a file called `exists.txt` at the root of your practice repo.
2. Run **Check my work** (⌘/Ctrl+Enter). The first two checks must pass; the third deliberately fails until you create `also-exists.txt` too.
:::

A link to the docs: [Spring Boot reference](https://docs.spring.io/spring-boot/reference/) and an internal anchor: [back to layers](#what-is-a-layer).

Answers to the opening questions: a layer buys you a boundary you can test alone; the time goes to I/O; the course app renders exactly what you see here.

:::answers
1. The shell changes entries of the child's file descriptor table before the child becomes the program. The programs go on reading 0 and writing 1.
2. Into the kernel and back. Every message through the pipe is two system calls and two copies; shared memory needs no system call per message.
3. A client stub marshals the arguments into a message and sends it; the server's stub unmarshals it and calls the procedure locally; the result travels back the same way.

*Every mechanism in this chapter is a way through the wall between address spaces, and each one pays for the crossing differently.*
:::

## Takeaways

1. A file descriptor is an index into a per-process table in the kernel. `open` returns the lowest free index.
2. Redirection changes what descriptor 0 or 1 refers to, in a child, before `exec`. The program is not modified and does not know.
3. A pipe is a bounded buffer in the kernel with a read end and a write end.

## Suggested reading

- [Spring Boot — Build systems](https://docs.spring.io/spring-boot/reference/using/build-systems.html): the starters section, for why one dependency pulls in many.
- [Angular — HTTP client](https://angular.dev/guide/http): the overview, for where requests are sent from.
