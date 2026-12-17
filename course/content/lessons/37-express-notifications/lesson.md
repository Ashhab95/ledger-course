---
id: "37"
slug: "37-express-notifications"
title: "A contract-first Express 5 microservice (generated TypeScript models)"
phase: 7
minutes: 95
concepts:
  - { name: "microservices.io — Microservice architecture", url: "https://microservices.io/patterns/microservices.html" }
  - { name: "Node.js — Don't block the event loop", url: "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop" }
  - { name: "Node.js 24 — Modules: TypeScript (type stripping)", url: "https://nodejs.org/docs/latest-v24.x/api/typescript.html" }
  - { name: "OpenAPI Generator — typescript-fetch", url: "https://openapi-generator.tech/docs/generators/typescript-fetch" }
  - { name: "Express 5 — Using middleware", url: "https://expressjs.com/en/guide/using-middleware.html" }
  - { name: "Express 5 — Routing (express.Router)", url: "https://expressjs.com/en/guide/routing.html" }
  - { name: "Express 5 — Error handling", url: "https://expressjs.com/en/guide/error-handling.html" }
  - { name: "Express 5 — Migrating to Express 5", url: "https://expressjs.com/en/guide/migrating-5.html" }
  - { name: "Express 5 — API: express.json(), express.Router()", url: "https://expressjs.com/en/5x/api/express/" }
  - { name: "Nx — Express", url: "https://nx.dev/docs/technologies/node/express/introduction" }
files:
  - "libs/notifications-contract/openapi/notifications-api.yaml"
  - "libs/notifications-contract/project.json"
  - "apps/notifications/project.json"
  - "apps/notifications/package.json"
  - "apps/notifications/tsconfig.json"
  - "apps/notifications/tsconfig.app.json"
  - "apps/notifications/tsconfig.spec.json"
  - "apps/notifications/eslint.config.mjs"
  - "apps/notifications/src/main.ts"
  - "apps/notifications/src/app.ts"
  - "apps/notifications/src/store.ts"
  - "apps/notifications/src/routes/notifications.ts"
  - "apps/notifications/src/middleware/errors.ts"
  - "tsconfig.base.json"
  - "eslint.config.mjs"
  - ".gitignore"
prereqs: ["36", "35", "33", "26", "23", "06"]
figures: 7
---

:::questions
1. **0.7 µs of work, 150 µs per request.** Validating and storing Alice's 40.00 notification takes 0.7 µs; the same POST over localhost HTTP takes about 150 µs, and 1,000 POSTs fired at once finished in 131–242 ms on the service's one JavaScript thread. Tomcat keeps up to 200 worker threads for this. How does one thread keep up?
2. **An import Node cannot resolve.** `node apps/notifications/src/main.ts` runs TypeScript with no compiler, and `store.ts` imports from `@ledger/notifications-contract`, a name only `tsconfig.base.json` knows. The service starts. Delete one word from that import and Node stops with `ERR_MODULE_NOT_FOUND`. Which word?
3. **Same 400, different body.** The broken JSON `{"accountId": 1,` gets `400` with `application/problem+json`. Comment out `app.use(errorHandler)` and it is still `400`, but a `text/html` page with a stack trace, and `{"accountId":1}` turns from `400` into `500`. What decided each?

*Write a guess down. The first answer is the difference between working and waiting; the second, a keyword the compiler erases; the third, a function with four parameters.*
:::

## Where Ledger stands: one bank that tells nobody

Six phases built one bank: the Maven reactor and Spring Boot (01–08), accounts, transfers and history in H2 (09–14), the Angular app (15–22), one contract generating both tiers (23–27), JWT security (28–31) and tagged Nx libraries (32–36). When Alice sends Bob 40.00, both balances move in one transaction, and nobody is told. This lesson builds the program that will remember: an **Express 5** service in TypeScript on port 3001, with its own contract and data. Nothing calls it yet; lesson 38 makes Spring post to it, lesson 39 makes Angular read it (Figure 37.1).

```diagram
{
  "figure": "37.1",
  "caption": "Phase 7 adds a second backend process beside Spring Boot, with a contract of its own; in this lesson nothing is wired to it yet.",
  "look": "Look at the crimson box: it has no incoming arrow. The only arrow touching it comes from its own contract, not from Spring or Angular; those arrows are lessons 38 and 39.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "build", "label": "Contracts and tooling" },
    { "role": "infra", "label": "Database" },
    { "state": "current", "label": "this lesson" },
    { "state": "built", "label": "phases 1–6" }
  ],
  "groups": [
    { "label": "apps/ledger-web", "nodes": ["web", "proxy", "client"], "role": "frontend" },
    { "label": "apps/ledger-api", "nodes": ["security", "app", "core", "h2"], "role": "backend" }
  ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "libraries, signals", "role": "frontend", "state": "built", "x": 20, "y": 40, "w": 150, "h": 46 },
    { "id": "proxy", "label": "Dev proxy", "sub": "/api → :8080", "role": "frontend", "state": "built", "x": 20, "y": 120, "w": 150, "h": 40 },
    { "id": "client", "label": "Generated client", "sub": "libs/api-client", "role": "frontend", "state": "built", "x": 20, "y": 200, "w": 150, "h": 40 },
    { "id": "notify", "label": "notifications", "sub": "Express 5, :3001", "role": "backend", "state": "current", "mono": true, "x": 190, "y": 40, "w": 165, "h": 46 },
    { "id": "ncontract", "label": "notifications-api.yaml", "sub": "libs/notifications-contract", "role": "build", "state": "active", "mono": true, "x": 190, "y": 150, "w": 165, "h": 46 },
    { "id": "spec", "label": "ledger-api.yaml", "sub": "libs/api-contract", "role": "build", "state": "built", "mono": true, "x": 190, "y": 250, "w": 165, "h": 40 },
    { "id": "security", "label": "Security filter chain", "sub": "JWT", "role": "backend", "state": "built", "x": 370, "y": 40, "w": 135, "h": 46 },
    { "id": "app", "label": "ledger-app", "sub": "controllers", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 120, "w": 135, "h": 40 },
    { "id": "core", "label": "ledger-core", "sub": "transfers", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 190, "w": 135, "h": 40 },
    { "id": "h2", "label": "H2", "role": "infra", "state": "built", "x": 370, "y": 256, "w": 135, "h": 30 }
  ],
  "edges": [
    { "from": "web", "to": "proxy", "label": "/api/**", "mono": true },
    { "from": "app", "to": "core", "label": "calls" },
    { "from": "core", "to": "h2", "label": "SQL" },
    { "from": "ncontract", "to": "notify", "label": "types" },
    { "from": "spec", "to": "client", "style": "dashed", "via": [ { "x": 180, "y": 270 }, { "x": 180, "y": 220 } ] }
  ]
}
```

## A second process, with its own contract and its own memory

Microservices.io describes an application built from "loosely coupled, deployable/executable components organized around business capabilities". For `apps/notifications` that means three facts. It is a **separate process**, started and crashed independently of Spring. It has **its own data**, an in-memory array that Spring cannot query and a restart empties. And it has **its own contract**, `notifications-api.yaml`, the only thing other tiers know about it. Shared data would make them one program with a cable through the middle. It also buys **failure isolation**: with the service down, a transfer must still succeed (lesson 38 tests it).

:::keyidea A service is a process, a contract and data nobody else touches
A branch office keeps its own filing cabinet and answers only the forms in its own booklet. Head office may send a form; it may not open the cabinet.
:::

The booklet comes first, as in lesson 23. Its central schema is what Spring will send for each side of a transfer (excerpt):

```yaml
NewNotification:
  description: What the Ledger backend sends after a transfer commits — one per account involved.
  type: object
  required: [accountId, type, amount, reference, message, occurredAt]
  properties:
    accountId:  { type: integer, format: int64, example: 1 }
    type:       { $ref: '#/components/schemas/NotificationType' }   # enum [TRANSFER_SENT, TRANSFER_RECEIVED]
    amount:     { $ref: '#/components/schemas/Money' }              # type: string, format: number — "40.00"
    reference:  { type: string, minLength: 1, example: LDG-3F2A-1 }
    message:    { type: string, minLength: 1, maxLength: 200 }
    occurredAt: { type: string, format: date-time }                 # the ledger's clock, not ours
```

The contract also declares `GET /health`, `GET /notifications?accountId=` (required `int64`; the account's list, newest first, or `400`) and `GET /statements/{accountId}?month=YYYY-MM`, whose `200` is `text/plain` with a `Content-Disposition: attachment; filename=statement-<accountId>-<month>.txt` header (implemented in lesson 39). `Money` is lesson 11's two-decimal string. `ProblemDetail` is **copied** from Ledger's contract, not `$ref`-ed: a shared file would tie two services' versions together.

:::yourturn What the service adds
The contract's `Notification` schema has every property of `NewNotification` plus two more. (a) Which two, and why does the caller not send them? (b) Both `occurredAt` and the extra timestamp are date-times. Why keep both?

---

(a) `id` and `receivedAt`. Only the service can assign them: it owns the store, so it numbers the entries, and only it knows when the request arrived. `NotificationStore.add` adds both. (b) They come from two clocks. `occurredAt` is when the transfer committed in Ledger (Spring's clock); `receivedAt` is when this process stored it. In lesson 38 the gap between them is the delay of the after-commit call, and if the service was down they can differ by a lot, or the notification never arrives at all.
:::

## Types for the server, and the options that make them compile

Lesson 26 generated a client; here the server wants the YAML's types. The `typescript-fetch` generator writes a client plus models; `--global-property models` keeps only the models. The `generate-ts` target in `libs/notifications-contract/project.json`:

```json
"generate-ts": {
  "executor": "nx:run-commands",
  "cache": true,
  "inputs": ["{projectRoot}/openapi/**/*", "{workspaceRoot}/openapitools.json"],
  "outputs": ["{projectRoot}/generated/ts"],
  "options": {
    "parallel": false,
    "commands": [
      "npx openapi-generator-cli generate -g typescript-fetch -i libs/notifications-contract/openapi/notifications-api.yaml -o libs/notifications-contract/generated/ts --global-property models,modelDocs=false,supportingFiles=index.ts --additional-properties=withoutRuntimeChecks=true",
      "rm -f libs/notifications-contract/generated/ts/index.ts"
    ]
  }
}
```

`inputs` and `outputs` are lesson 32's cache keys (the second run printed `[local cache]`); `parallel: false` runs the commands in order. Each option earns its place:

:::worked Three generator runs
Which options give models that compile with no client around them?

**Solution.** The builder ran each variant.

| Options | What came out | Compiles? |
|---|---|---|
| `models` | one file per model, each importing `../runtime`; `occurredAt: Date` | no: `runtime.ts` is not generated |
| `+ withoutRuntimeChecks=true` | plain interfaces, dates as `string`, all in `models/index.ts`, which is a supporting file, so absent | nothing to compile |
| `+ supportingFiles=index.ts`, then `rm` the root `index.ts` | `models/index.ts` (159 lines); the root `index.ts` re-exported the missing runtime | yes |

The generator documents the key option as "remove any runtime checks on the request and response payloads". Row 2: the option that makes the models usable also hides them.
:::

The generated file holds interfaces and one constant (excerpt, comments removed):

```ts
export interface NewNotification {
    accountId: number;
    type: NotificationType;
    amount: string;                         // Money: still a string on the server
    reference: string;
    message: string;
    occurredAt: string;                     // the wire format, not a Date
}
export const NotificationType = {
    TransferSent: 'TRANSFER_SENT',
    TransferReceived: 'TRANSFER_RECEIVED',
} as const;
export type NotificationType = typeof NotificationType[keyof typeof NotificationType];
```

`generated/` is git-ignored, `tsconfig.base.json` maps `@ledger/notifications-contract` to `models/index.ts`, and the service's `build` declares `"dependsOn": ["^generate-ts"]` (Figure 37.2).

```diagram
{
  "figure": "37.2",
  "caption": "One YAML file will feed three generated artefacts; this lesson builds only the first, the TypeScript models the Express routes import.",
  "look": "Look at the two dashed arrows: the Java client and the second Angular client are generated from the same file in lessons 38 and 39, so a field renamed in the YAML reaches all three tiers.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "contract" },
    { "role": "backend", "label": "server-side code" },
    { "role": "frontend", "label": "browser code" },
    { "line": "dashed", "label": "later lesson" }
  ],
  "nodes": [
    { "id": "yaml", "label": "notifications-api.yaml", "sub": "libs/notifications-contract", "role": "build", "mono": true, "x": 0, "y": 100, "w": 190, "h": 46 },
    { "id": "ts", "label": "generated/ts/models", "sub": "imported by apps/notifications", "role": "backend", "mono": true, "x": 290, "y": 0, "w": 230, "h": 46 },
    { "id": "java", "label": "NotificationsApi.java", "sub": "Spring calls the service (38)", "role": "backend", "mono": true, "dashed": true, "x": 290, "y": 100, "w": 230, "h": 46 },
    { "id": "ng", "label": "notifications-client", "sub": "Angular reads it (39)", "role": "frontend", "mono": true, "dashed": true, "x": 290, "y": 200, "w": 230, "h": 46 }
  ],
  "edges": [
    { "from": "yaml", "to": "ts", "label": "generate-ts", "mono": true, "style": "accent" },
    { "from": "yaml", "to": "java", "label": "Maven", "style": "dashed" },
    { "from": "yaml", "to": "ng", "label": "generate", "mono": true, "style": "dashed" }
  ]
}
```

## Node runs the TypeScript, and the types are gone by then

The `serve` target is `node --watch apps/notifications/src/main.ts`. Node 24 runs TypeScript by **type stripping**: it deletes the annotations and runs the rest, with no compiler (stable since v24.12.0). The docs: "Node.js ignores tsconfig.json files and therefore features that depend on settings within tsconfig.json, such as paths …, are intentionally unsupported." `store.ts` begins with:

```ts
import type { NewNotification, Notification } from '@ledger/notifications-contract';
```

`import type` imports names that exist only for the compiler, so stripping deletes the whole line and Node never resolves the alias. Without `type`, the line survives:

```text
$ PORT=13739 node apps/notifications/src/main.ts
Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@ledger/notifications-contract' imported from …/apps/notifications/src/store.ts
$ npx tsc -p apps/notifications/tsconfig.app.json
apps/notifications/src/store.ts(1,10): error TS1484: 'NewNotification' is a type and must be imported using a type-only import when 'verbatimModuleSyntax' is enabled.
```

The second error is the safety net: `verbatimModuleSyntax` demands `import type`, so `nx build` fails first (Figure 37.3). `erasableSyntaxOnly` forbids syntax that needs code generation (`enum`, parameter properties), and `allowImportingTsExtensions` permits what Node requires, relative imports with their real extension: `'./app.ts'`. The service's `tsconfig.json` (excerpt; `tsconfig.app.json` and `tsconfig.spec.json` extend it):

```json
"compilerOptions": {
  "target": "es2023",
  "lib": ["es2023"],
  "module": "esnext",
  "moduleResolution": "bundler",
  "types": ["node"],
  "strict": true,
  "noEmit": true,
  "allowImportingTsExtensions": true,
  "verbatimModuleSyntax": true,
  "erasableSyntaxOnly": true
}
```

With `noEmit`, nobody runs `tsc`'s output: Node strips the files and esbuild bundles them, so `esnext` with `bundler` makes `tsc` resolve imports as esbuild does, aliases included. Node's recommended `"module": "nodenext"` fails here: it picks ES module or CommonJS per file from the nearest `package.json`, the generated models fall under the root one (no `"type": "module"`), so they count as CommonJS and `nx build notifications` stops with `TS1287: A top-level 'export' modifier cannot be used on value declarations in a CommonJS module when 'verbatimModuleSyntax' is enabled` at `export const NotificationType`.

```diagram
{
  "figure": "37.3",
  "caption": "Type stripping deletes a type-only import before Node resolves anything, so an alias that only tsconfig knows is harmless there and fatal in an ordinary import.",
  "look": "Look at the middle layer on each side: the source lines differ by one word, and only the left one disappears.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "backend", "label": "Node runs it" }, { "role": "failure", "label": "fails at start" } ],
  "left": { "title": "(a) import type { … }", "spec": { "type": "stack",
    "layers": [
      { "id": "a", "label": "store.ts line 1", "sub": "import type …", "role": "backend", "mono": true },
      { "id": "b", "label": "after stripping", "sub": "blank: nothing to resolve", "role": "backend", "accent": true },
      { "id": "c", "label": "service listening", "sub": "port 3001", "role": "backend" }
    ],
    "arrows": [ { "from": "a", "to": "b", "label": "strip types" }, { "from": "b", "to": "c", "label": "run" } ]
  } },
  "right": { "title": "(b) import { … }", "spec": { "type": "stack",
    "layers": [
      { "id": "a", "label": "store.ts line 1", "sub": "import …", "role": "backend", "mono": true },
      { "id": "b", "label": "after stripping", "sub": "import kept", "role": "backend" },
      { "id": "c", "label": "ERR_MODULE_NOT_FOUND", "sub": "no such package", "role": "failure", "mono": true, "accent": true }
    ],
    "arrows": [ { "from": "a", "to": "b", "label": "strip types" }, { "from": "b", "to": "c", "label": "resolve" } ]
  } },
  "verdict": "Only types may come from @ledger/notifications-contract; the values the routes need are written in the routes."
}
```

:::trap A tsconfig path is not a Node import path
`tsc`, Vitest and esbuild read `tsconfig.base.json`; Node does not, and `paths` aliases "won't be transformed and therefore produce an error". This alias works only because everything imported through it is a type.
:::

:::yourturn An enum where the routes want a list
The routes need the two notification types as values. (a) Commit first, then write `enum Kind { Sent }` at the top of `routes/notifications.ts` and start the service with `node`. What happens? (b) Why is the generated `NotificationType` a `const` object rather than an `enum`? Revert with `git checkout -- apps/notifications/src/routes/notifications.ts`.

---

(a) Node refuses before running anything: `SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: TypeScript enum is not supported in strip-only mode` (we ran it on a one-line file). An `enum` compiles to a JavaScript object, so it cannot be erased to whitespace. `tsc` would also reject it, because of `erasableSyntaxOnly`. (b) A `const` object with `as const` is already JavaScript; the type beside it is erasable. The routes still do not import the constant (they import types only, see the trap), which is why the next section writes the list by hand and ties it to the type with `satisfies`.
:::

## One thread for many clients works only while nobody blocks it

Tomcat, under Spring since lesson 02, gives each request a worker thread for its whole life (`server.tomcat.threads.max` defaults to 200); while the transfer code waits for H2, its thread sleeps. Node's docs: "Node.js runs JavaScript code in the Event Loop (initialization and callbacks), and offers a Worker Pool to handle expensive tasks like file I/O." The **event loop** is one thread that runs a callback to completion, hands every wait to the operating system, and takes the next ready callback. It never sleeps for a request.

:::worked Where the time goes
Measured on localhost: `parseNewNotification` plus `store.add` called directly 200,000 times; 1,000 sequential POSTs; 1,000 POSTs at once. How does a request's time divide?

**Solution.** Three runs: 0.68–0.70 µs per direct call, 151–170 ms per 1,000 sequential POSTs (about 150 µs each). Scale the work to one second:

| Operation | Really | If the work took 1 s |
|---|---|---|
| validate + store one notification | 0.7 µs | 1 s |
| one POST round trip on localhost (measured) | ~150 µs | ~3.5 min |
| a round trip inside a data centre (round assumption) | ~0.5 ms | ~12 min |
| a database query that touches disk (round assumption) | ~5 ms | ~2 h |

Look at row 2: the handler is under 1% of the request; the rest is HTTP handling on both sides. The concurrent 1,000 took 131–242 ms, about the same as sequential: concurrency does not make work faster, it stops waiting from holding a thread.
:::

Figure 37.4 draws three requests whose handlers wait for I/O, as Spring's will for this service in lesson 38.

```diagram
{
  "figure": "37.4",
  "caption": "Three requests that each wait for I/O occupy three sleeping Tomcat threads, but leave Node's one event loop idle in between, free for anyone else.",
  "look": "Look at the gap in the bottom row between t = 3 and t = 9: no thread is held while the three waits are in progress, because the operating system holds the sockets.",
  "type": "timeline",
  "width": 520,
  "legend": [ { "role": "backend", "label": "running request code" }, { "role": "infra", "label": "thread asleep, waiting on I/O" } ],
  "ticks": [0, 3, 6, 9, 12],
  "rows": [
    { "label": "Tomcat thread 1", "segments": [ { "from": 0, "to": 1, "label": "A", "role": "backend" }, { "from": 1, "to": 9, "label": "waits", "role": "infra" }, { "from": 9, "to": 10, "label": "A", "role": "backend" } ] },
    { "label": "Tomcat thread 2", "segments": [ { "from": 1, "to": 2, "label": "B", "role": "backend" }, { "from": 2, "to": 10, "label": "waits", "role": "infra" }, { "from": 10, "to": 11, "label": "B", "role": "backend" } ] },
    { "label": "Tomcat thread 3", "segments": [ { "from": 2, "to": 3, "label": "C", "role": "backend" }, { "from": 3, "to": 11, "label": "waits", "role": "infra" }, { "from": 11, "to": 12, "label": "C", "role": "backend" } ] },
    { "label": "Node event loop", "segments": [ { "from": 0, "to": 1, "label": "A", "role": "backend" }, { "from": 1, "to": 2, "label": "B", "role": "backend" }, { "from": 2, "to": 3, "label": "C", "role": "backend" }, { "from": 9, "to": 10, "label": "A", "role": "backend" }, { "from": 10, "to": 11, "label": "B", "role": "backend" }, { "from": 11, "to": 12, "label": "C", "role": "backend" } ] }
  ],
  "markers": [ { "t": 6, "label": "loop free", "accent": true } ]
}
```

:::keyidea One thread that never waits
A Tomcat thread is a clerk who phones the vault and holds the line; the 201st customer queues. The event loop is one clerk who leaves a callback number and serves the next customer. It works only while no customer keeps the clerk busy: a long computation in a handler blocks every client.
:::

## The order of app.use is the request pipeline

`app.ts` builds the application:

```ts
export function createApp(store: NotificationStore = new NotificationStore()): Express {
  const app = express();
  app.disable('x-powered-by');                  // no "X-Powered-By: Express" header

  // Parses "Content-Type: application/json" bodies into req.body. Without it req.body is undefined.
  app.use(express.json());

  app.get('/health', (_req, res) => {
    const health: Health = { status: 'UP', notifications: store.size };
    res.json(health);
  });

  // A Router is a mini-application: its paths are relative to the mount point.
  app.use('/notifications', notificationsRouter(store));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
```

A **middleware** is a function given the request, the response and "the next middleware function in the application's request-response cycle, commonly named `next`". Express walks them in registration order; each either sends a response or calls `next()`, "Otherwise, the request will be left hanging." A route is a middleware that matches one method and path. **`express.Router()`** makes a "mini-app" mounted under `/notifications`, so its `router.post('/')` answers `POST /notifications`, like FastAPI's `APIRouter(prefix=…)`. **`express.json()`** parses a JSON body into `req.body` (Figure 37.5).

```diagram
{
  "figure": "37.5",
  "caption": "A request walks the middleware list top to bottom until something answers; a thrown error skips straight to the one handler with four parameters.",
  "look": "Look at the dashed arrow from the router: a ValidationError does not pass through notFound. Express jumps to the error handler, which is why it must be registered last.",
  "type": "stack",
  "width": 520,
  "legend": [ { "role": "backend", "label": "middleware, in registration order" }, { "line": "dashed", "label": "error path" } ],
  "layers": [
    { "id": "json", "label": "express.json()", "sub": "body → req.body", "role": "backend", "mono": true },
    { "id": "health", "label": "GET /health", "sub": "answers or next()", "role": "backend", "mono": true },
    { "id": "router", "label": "/notifications router", "sub": "POST /, GET /", "role": "backend", "mono": true },
    { "id": "nf", "label": "notFound", "sub": "nothing matched → 404", "role": "backend", "mono": true },
    { "id": "err", "label": "errorHandler", "sub": "(err, req, res, next) → problem+json", "role": "backend", "mono": true, "accent": true }
  ],
  "arrows": [
    { "from": "json", "to": "health", "label": "next()", "mono": true },
    { "from": "health", "to": "router", "label": "next()", "mono": true },
    { "from": "router", "to": "nf", "label": "next()", "mono": true },
    { "from": "router", "to": "err", "label": "throw", "style": "dashed" }
  ],
  "side": [ { "layer": "json", "text": "first registered" }, { "layer": "err", "text": "last registered" } ]
}
```

:::keyidea Registration order is the pipeline
Express has no annotations to sort handlers by: the order of `app.use` calls is the order every request meets them. Parser first, routes, `notFound` after every route, error handler last.
:::

:::yourturn notFound in the wrong place
Commit first. Move `app.use(notFound);` above the `/notifications` router and POST Alice's notification. (a) Predict the status. (b) Would `GET /health` still work? Revert with `git checkout -- apps/notifications/src/app.ts`.

---

(a) `404`. When we ran it: `{"type":"https://ledger.dev/problems/not-found","title":"Not found","status":404,"detail":"No route for POST /notifications","instance":"/notifications"}`. `notFound` matches every request and never calls `next()`, so the router behind it is unreachable. (b) Yes: `/health` is registered before `notFound` and ends the cycle itself. Yet five of the eight tests in `app.lesson-37.spec.ts` failed when we ran it, the health test among them, because it POSTs a notification and expects the count to rise. The malformed-JSON test still passed: `express.json()` throws before `notFound` is reached, so the error handler answers.
:::

## Validation by hand, because the types vanish

Figure 37.3 showed what the generated types are worth at run time: nothing. `req.body` is whatever the client sent, so `routes/notifications.ts` checks every field (excerpt):

```ts
const TYPES = ['TRANSFER_SENT', 'TRANSFER_RECEIVED'] as const satisfies readonly NotificationType[];
const MONEY = /^\d+\.\d{2}$/;

export function parseNewNotification(body: unknown): NewNotification {
  const input = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const errors: FieldError[] = [];

  const { accountId, type, amount, reference, message, occurredAt } = input;
  if (typeof accountId !== 'number' || !Number.isSafeInteger(accountId) || accountId < 1) {
    errors.push({ field: 'accountId', message: 'accountId must be a positive integer' });
  }
  if (typeof type !== 'string' || !(TYPES as readonly string[]).includes(type)) {
    errors.push({ field: 'type', message: `type must be one of ${TYPES.join(', ')}` });
  }
  // … amount (MONEY), reference (non-empty), message (1–200), occurredAt (Date.parse) …
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  return { accountId, type, amount, reference, message, occurredAt } as NewNotification;
}
```

`satisfies` checks the list against `readonly NotificationType[]` without widening it: rename a value in the YAML, regenerate, and this line stops compiling. This is lesson 06's Bean Validation by hand, collecting every error before throwing. The router uses it:

```ts
router.post('/', (req, res) => {
  const created = store.add(parseNewNotification(req.body));
  res.status(201).json(created);
});

// GET /notifications?accountId=1 — query values arrive as strings (or arrays, or nothing): parse, then trust.
router.get('/', (req, res) => {
  const raw = req.query['accountId'];
  const accountId = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(accountId) || accountId < 1) {
    throw new ValidationError([{ field: 'accountId', message: 'accountId query parameter must be a positive integer' }]);
  }
  res.json(store.findByAccount(accountId));
});
```

No `accountId`, `abc` and `0` each get a `400` with `errors[0].field` = `accountId` (the spec asserts it).

:::keyidea A generated type is a promise; validation keeps it
`NewNotification` tells the compiler what `parseNewNotification` returns; only the checks inside make it true for a body from the network. Pydantic does both in one class; here the contract feeds only the first.
:::

:::worked Five errors from one field
Trace `POST /notifications` with body `{"accountId":1}`.

**Solution.**

| Step | State |
|---|---|
| `express.json()` | `req.body = { accountId: 1 }` |
| `accountId` | number, safe integer, ≥ 1: no error |
| `type`, `amount`, `reference`, `message`, `occurredAt` | each `undefined`: five `FieldError`s |
| `throw new ValidationError(errors)` | the router's handler stops; nothing is stored |
| `errorHandler` | `400`, type `…/validation-failed`, `detail: "5 field(s) are invalid"` |

What the built bundle answered:

```text
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json; charset=utf-8
{"type":"https://ledger.dev/problems/validation-failed","title":"Validation failed","status":400,"detail":"5 field(s) are invalid","instance":"/notifications","errors":[{"field":"type",…},{"field":"amount","message":"amount must be a money string like \"40.00\""},…]}
```
:::

:::yourturn A body nobody parsed
Commit first. Comment out `app.use(express.json());` and POST Alice's complete, valid notification. (a) Predict the status and the number of errors. (b) Which Express 5 change makes this answer different from Express 4? Revert with `git checkout -- apps/notifications/src/app.ts`.

---

(a) `400` with `"6 field(s) are invalid"`, including `accountId`, which you did send. That is what it printed when we ran it. Without the parser, `req.body` is `undefined`, `parseNewNotification` substitutes `{}`, and every check fails. (b) The migration guide: "The req.body property returns undefined when the body has not been parsed. In Express 4, it returns {} by default." The result is the same here because the function guards against both.
:::

## Every failure leaves as a problem document

Express recognises an **error handler** by its parameter count: it "always takes four arguments … Otherwise, the next object will be interpreted as regular middleware". It runs when a handler throws and, new in Express 5, when an async handler's promise rejects (quoted, not exercised: no handler here is async). From `middleware/errors.ts`:

```ts
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err); // too late to send a problem: let Express close the connection
    return;
  }
  if (err instanceof ValidationError) {
    sendProblem(res, { type: 'https://ledger.dev/problems/validation-failed', title: 'Validation failed',
                       status: 400, detail: `${err.errors.length} field(s) are invalid`,
                       instance: req.path, errors: err.errors });
    return;
  }
  // express.json() rejects a malformed body with an error that carries status 400 (http-errors).
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;
  // … logs 500s, then sendProblem(res, { …bad-request or internal-error… })
};
```

`sendProblem` calls `res.status(problem.status).type('application/problem+json').json(problem)`; `res.json` keeps the type already set, as the captured header shows. The URIs follow the scheme of lesson 06's `ApiExceptionHandler` (`validation-failed` is identical), so Angular reads both services' errors alike. Without this handler, Express's built-in one answers (Figure 37.6).

```diagram
{
  "figure": "37.6",
  "caption": "The same malformed body reaches a different last handler in each panel, and only our handler turns it into the contract's problem document.",
  "look": "Look at the crimson box in each panel: the status is 400 both times, so a test that checked only the status would pass in panel (b).",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "backend", "label": "our code" }, { "role": "infra", "label": "Express built-in" }, { "role": "failure", "label": "leaks internals" } ],
  "panels": [
    { "title": "(a) with app.use(errorHandler)", "spec": { "type": "boxes",
      "nodes": [
        { "id": "p", "label": "express.json()", "sub": "SyntaxError, status 400", "role": "infra", "mono": true, "x": 0, "y": 10, "w": 150, "h": 44 },
        { "id": "h", "label": "errorHandler", "sub": "ours", "role": "backend", "mono": true, "x": 185, "y": 10, "w": 150, "h": 44 },
        { "id": "r", "label": "400 problem+json", "sub": "type …/bad-request", "role": "backend", "mono": true, "accent": true, "x": 370, "y": 10, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "p", "to": "h" }, { "from": "h", "to": "r" } ]
    } },
    { "title": "(b) errorHandler commented out", "spec": { "type": "boxes",
      "nodes": [
        { "id": "p", "label": "express.json()", "sub": "SyntaxError, status 400", "role": "infra", "mono": true, "x": 0, "y": 10, "w": 150, "h": 44 },
        { "id": "h", "label": "default handler", "sub": "Express built-in", "role": "infra", "x": 185, "y": 10, "w": 150, "h": 44 },
        { "id": "r", "label": "400 text/html", "sub": "stack trace, file paths", "role": "failure", "mono": true, "accent": true, "x": 370, "y": 10, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "p", "to": "h" }, { "from": "h", "to": "r" } ]
    } }
  ]
}
```

:::tryit Take the error handler away
Commit first, comment out `app.use(errorHandler);`, run `PORT=13738 node apps/notifications/src/main.ts`, and send `curl -si -X POST localhost:13738/notifications -H 'Content-Type: application/json' -d '{"accountId": 1,'`, then the body `{"accountId":1}`.

**Predict first.** Status and Content-Type of each answer.

**Where to look.** The status line and `Content-Type`. When we ran it: `400 text/html` with `<pre>SyntaxError: Expected double-quoted property name in JSON at position 16 …` and a stack through `body-parser`, then `500 text/html`: a `ValidationError` has no `status`, so the default is 500. Restore with `git checkout -- apps/notifications/src/app.ts`.
:::

## Building the app and starting it are separate jobs

`createApp()` returns an application without opening a port. `main.ts` is the only file that listens:

```ts
const port = Number(process.env['PORT'] ?? 3001);

// Express 5 passes listen errors (for example EADDRINUSE) to this callback instead of throwing.
const server = createApp().listen(port, (error?: Error) => {
  if (error) {
    console.error(`notifications could not listen on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`notifications listening on http://localhost:${port}`);
});

// Ctrl+C (SIGINT) or a supervisor's SIGTERM: stop accepting connections, let in-flight requests finish, exit.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
```

The split serves three callers (Figure 37.7). `app.lesson-37.spec.ts` hands `createApp()` to **supertest**, which calls it in-process with no port. The `build-and-smoke` check starts the bundle on a free `PORT` and sends SIGTERM, which must stop it within 3 seconds.

```diagram
{
  "figure": "37.7",
  "caption": "One createApp() serves three callers; only main.ts opens a port, and it takes the port number from the environment.",
  "look": "Look at the spec on the right: its arrow ends at createApp() and never at a port, which is why eight tests run in 214 ms and never collide over port 3001.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "role": "backend", "label": "service code" }, { "role": "build", "label": "course checks" }, { "role": "infra", "label": "TCP port" } ],
  "nodes": [
    { "id": "main", "label": "main.ts", "sub": "serve, and the bundle", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
    { "id": "spec", "label": "app.lesson-37.spec.ts", "sub": "supertest", "role": "build", "mono": true, "x": 340, "y": 0, "w": 180, "h": 44 },
    { "id": "app", "label": "createApp()", "sub": "app.ts, no listen", "role": "backend", "mono": true, "accent": true, "x": 170, "y": 130, "w": 180, "h": 44 },
    { "id": "port", "label": "localhost:$PORT", "sub": "3001 by default", "role": "infra", "mono": true, "x": 0, "y": 250, "w": 180, "h": 44 },
    { "id": "smoke", "label": "checks/smoke.mjs", "sub": "GET, POST, SIGTERM", "role": "build", "mono": true, "x": 340, "y": 250, "w": 180, "h": 44 }
  ],
  "edges": [
    { "from": "main", "to": "app", "label": "builds" },
    { "from": "spec", "to": "app", "label": "request(app)", "mono": true },
    { "from": "main", "to": "port", "label": "listen(port)", "mono": true },
    { "from": "smoke", "to": "port", "label": "HTTP" }
  ]
}
```

:::yourturn Why not listen in app.ts?
Suppose `createApp()` ended with `app.listen(3001)`. (a) What happens when Vitest runs the eight tests, each calling `createApp()`? (b) What would the smoke check see if `main.ts` ignored `PORT`? (c) Why does `main.ts` handle SIGTERM at all, when Node exits on SIGTERM by default?

---

(a) The first test would bind 3001 and the second would fail with `EADDRINUSE`; with no callback passed to `listen`, Express 5 has nowhere to deliver it, so the server emits an unhandled `error` event that Vitest reports. The open servers would keep Vitest from exiting. If `npx nx serve notifications` were running, even the first would fail. (b) It starts the bundle on a free port and requests that port; a service on 3001 would never answer there and the check fails. (c) The default exit drops in-flight requests. `server.close()` stops accepting new connections and calls back when the open ones finish, which is what a supervisor (or the course's smoke check) expects from a clean shutdown.
:::

## Three targets written by hand

Nx's `@nx/express:application` hard-codes webpack, which the workspace lacks, and `@nx/node:application` either failed at `npm install` or added four dependencies and a CommonJS build. So `apps/notifications/project.json` declares three `nx:run-commands` targets, lesson 36's conclusion again:

| Target | Command | Note |
|---|---|---|
| `build` | `npx tsc -p apps/notifications/tsconfig.app.json`, then `npx esbuild … --bundle --platform=node --format=esm --packages=external --outfile=dist/apps/notifications/main.mjs` | `tsc` only type-checks; `--packages=external` leaves `express` in `node_modules` |
| `serve` | `node --watch apps/notifications/src/main.ts` | `continuous: true` |
| `test` | `npx vitest run --config apps/notifications/vitest.config.mts` | config from the start delta |

`lint` is inferred (Figure 36.1 in lesson 36); `"type": "module"` in `package.json` makes the files ES modules.

:::trap A tagged project is not an allowed one
Until `eslint.config.mjs` has a constraint for `type:service` and `scope:notifications`, `npx nx lint notifications --output-style=static` fails on every generated-type import: `A project without tags matching at least one constraint cannot depend on any libraries`. A new tag needs its own rule (lesson 35).
:::

One honest limit: the service has no authentication; anyone reaching port 3001 can read any account's notifications. Production would verify Spring's JWT (lesson 29) or sit behind a gateway.

## Your task

:::recipe
1. **Start:** `npx nx test notifications` fails with `Cannot find project 'notifications'`.
2. **Contract:** `libs/notifications-contract/openapi/notifications-api.yaml` (OpenAPI 3.0.3): `getHealth`, `createNotification`, `listNotifications`, `getStatement`; schemas `Money`, `NotificationType`, `NewNotification`, `Notification`, `Health`, `FieldError`, `ProblemDetail`.
3. **Contract project:** `project.json` (tags `type:contract`, `scope:shared`; `validate`, cached `generate-ts`); `.gitignore` += `libs/notifications-contract/generated/`; the alias in `tsconfig.base.json`.
4. **Service project:** `apps/notifications/` `package.json`, `tsconfig*.json` (`esnext`/`bundler`, as listed), `eslint.config.mjs`, `project.json` (tags `type:service`, `scope:notifications`; `build`, `serve`, `test`).
5. **Code:** `store.ts`, `middleware/errors.ts`, `routes/notifications.ts`, `app.ts` (`createApp()`, no listen), `main.ts` (`PORT`, SIGTERM); `import type` from the alias; `.ts` on relative imports.
6. **Lint rules:** root `eslint.config.mjs` ignores `**/generated/**` and gains the two constraints.
7. `npx nx serve notifications`; `curl -s localhost:3001/health` → `{"status":"UP","notifications":0}`.
8. Press **Check my work** (or `npm run check -- 37 --repo practice`).
:::

Checked at lesson-37-solution: `npx nx test notifications --output-style=static` → `Tests 8 passed (8)`, `Duration 214ms`; `npx nx build notifications --output-style=static` → `dist/apps/notifications/main.mjs  5.1kb`; the second `generate-ts` → `[local cache]`.

:::answers
1. The handler is under 1% of a request (0.7 µs of ~150 µs). The event loop runs one callback at a time and leaves every wait to the operating system, so one thread serves many clients.
2. `type`. Stripping erases `import type`, so Node never resolves an alias that only tsconfig defines. Without it, Node looks for a package that does not exist; `verbatimModuleSyntax` makes `tsc` reject the line first.
3. The four-parameter middleware at the end of the list. Ours turns both errors into problem documents; Express's built-in handler uses the error's own `status` (400 from `body-parser`, none on `ValidationError`, so 500) and renders HTML.

*The contract describes the service; the order of its middleware decides what it actually says.*
:::

## Takeaways

1. A microservice is a separate process with its own contract and its own data; the notifications service shares nothing with Spring but `notifications-api.yaml`.
2. Node runs TypeScript by stripping types: only erasable syntax, real `.ts` extensions, no tsconfig `paths`; generated models may be imported only as types, so a hand-written check must keep their promise at run time.
3. In Express the registration order is the pipeline: parser, routes, `notFound`, then the four-parameter error handler that makes every failure a problem document.

## Suggested reading

- [microservices.io — Microservice architecture](https://microservices.io/patterns/microservices.html): the definition quoted above.
- [Node.js — Don't block the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop): why one slow callback blocks every client.
- [Node.js 24 — TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html): type stripping, unsupported syntax, the recommended tsconfig (whose `nodenext` gives the TS1287 above), and why `paths` fails.
- [OpenAPI Generator — typescript-fetch](https://openapi-generator.tech/docs/generators/typescript-fetch): `withoutRuntimeChecks` and the other options in the worked example.
- [Express — Using middleware](https://expressjs.com/en/guide/using-middleware.html) and [Routing](https://expressjs.com/en/guide/routing.html): `next()`, routers as mini-apps.
- [Nx — Express](https://nx.dev/docs/technologies/node/express/introduction): the generator not used here.
- [Express — Error handling](https://expressjs.com/en/guide/error-handling.html): the four-parameter signature and `res.headersSent`.
- [Express — Migrating to Express 5](https://expressjs.com/en/guide/migrating-5.html): rejected promises, `req.body` undefined, listen errors.
- [Express 5 API — express()](https://expressjs.com/en/5x/api/express/): `express.json()` and `express.Router()`.
