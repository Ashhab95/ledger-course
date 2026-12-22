---
id: "37"
slug: "37-express-notifications"
title: "A contract-first Express 5 microservice (generated TypeScript models)"
phase: 7
minutes: 120
format: 3
concepts:
  - { name: "microservices.io — Microservice architecture", url: "https://microservices.io/patterns/microservices.html" }
  - { name: "Node.js — About Node.js", url: "https://nodejs.org/en/about" }
  - { name: "Node.js — Don't block the event loop", url: "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop" }
  - { name: "Node.js 24 — Modules: TypeScript (type stripping)", url: "https://nodejs.org/docs/latest-v24.x/api/typescript.html" }
  - { name: "Express 5 — Using middleware", url: "https://expressjs.com/en/guide/using-middleware.html" }
  - { name: "Express 5 — Routing (express.Router)", url: "https://expressjs.com/en/guide/routing.html" }
  - { name: "Express 5 — Error handling", url: "https://expressjs.com/en/guide/error-handling.html" }
  - { name: "OpenAPI Generator — typescript-fetch", url: "https://openapi-generator.tech/docs/generators/typescript-fetch" }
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
prereqs: ["36", "35", "26", "23", "06"]
figures: 9
deferred:
  - { what: "Spring calling the notifications service after a transfer commits, through a Java client generated from this contract", where: "lesson 38" }
  - { what: "the statements route, and the Angular app reading notifications through the dev-server proxy", where: "lesson 39" }
  - { what: "one id that follows a single click through all three programs and their logs", where: "lesson 44" }
  - { what: "a front desk that calls several services and composes one answer", where: "lesson 51" }
  - { what: "a guard at this office's door: checking Alice's token in the notifications service", where: "lesson 47" }
---

After lesson 36, Ledger is one bank behind one window. Alice can log in, open the Angular app, and send Bob 40.00; both balances move in one transaction, and the history shows two lines with the same reference. Nobody is told. There is no "you sent 40.00 to account 2" message for Alice and no "you received 40.00" for Bob. This lesson builds the place where those messages will live: a second, separate server, the **notifications service**, written in TypeScript with Express and run by Node, with its own window (port 3001), its own memory and its own contract. By the end it runs, stores Alice's notification when you post it by hand, and lists it back. Nothing in the bank calls it yet; lesson 38 makes Spring do that after every transfer, and lesson 39 lets Alice see the list in the browser.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "notifications",
  "builtThrough": "37",
  "figure": "37.1",
  "caption": "The notifications service sits beside the path of a click, not on it: a transfer goes down to the database and back without passing through it.",
  "look": "Look at the muted arrow labelled 'afterwards' from the Service box to the crimson box. It is lesson 38's job; today nothing travels along it, and you will post to the new box by hand."
}
```

Figure 37.1 is lesson 00's click path. Lesson 00 put one box off to the side, "a small second server for notifications", and parked it with the words "the notifications server". Here it is. Everything else in the figure is one program, the Spring server you have built since lesson 01. The crimson box is a second program.

## Why a second program at all

Start with the need. After Alice's transfer commits, two messages should be written: "You sent 40.00 to account 2" for Alice and "You received 40.00 from account 1" for Bob. Each account's messages must be listable, newest first, and at the end of the month they become a statement.

The obvious way is the way you already know. Add a `notifications` table with a Flyway migration (lesson 10), an entity and a repository (lesson 09), and have `TransferService` save two rows next to the journal lines, inside the same transaction. That works, and for a bank this size it would be a perfectly good design. It is worth being honest about that before building something else.

Now picture a busier bank. The team that writes notifications ships changes every day: new message texts, e-mail, a phone push. The team that moves money ships slowly and carefully. A bug in the message code, say a template that throws on an unusual name, now sits inside `TransferService`'s transaction and rolls the transfer back. Alice's money does not move because a message failed to format. Restarting the server to deploy a new message text also restarts the part that moves money. The two jobs have nothing in common except that one happens after the other, and yet they live and die together.

So some teams split such a job off. Picture a **small separate office across the street**. It has its own building, so it opens and closes on its own schedule. It has its own window, with its own number, where it takes slips. It has its own filing cabinet, and nobody from the bank may open it. And it has its own printed form: anyone who wants something from the office fills in that form and pushes it through the window. If the office is closed for the afternoon, the bank still moves money; it simply cannot tell the office about it until it reopens.

That office is a **microservice**: a program that does one job of a larger application, runs as its own process, keeps its own data, and is reached only through its published interface. Microservices.io's definition of the architecture is an application that is "structured … as a set of two or more independently deployable, loosely coupled, components, a.k.a. services". "Independently deployable" is the separate building: you can stop, change and restart the office without touching the bank. "Loosely coupled" is the printed form: the bank knows the form and nothing else, so the office may rearrange its cabinet freely.

```diagram
{
  "figure": "37.2",
  "type": "compare",
  "width": 520,
  "caption": "Kept inside the bank, notifications share its process, its transaction and its database; split off, they share only a contract and a network connection.",
  "look": "Look at what crosses the boundary on the right: one labelled arrow, an HTTP request. Nothing else is shared: no table, no transaction, no memory.",
  "legend": [
    { "role": "backend", "label": "a server process" },
    { "role": "infra", "label": "stored data" }
  ],
  "left": { "title": "(a) one program", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "TransferService", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 40 },
    { "id": "n", "label": "notifications code", "sub": "same process", "role": "backend", "x": 0, "y": 90, "w": 200, "h": 44 },
    { "id": "db", "label": "one database", "sub": "accounts · notifications", "role": "infra", "x": 0, "y": 190, "w": 200, "h": 44 } ],
    "edges": [ { "from": "t", "to": "n", "label": "method call" }, { "from": "n", "to": "db", "label": "same transaction" } ] } },
  "right": { "title": "(b) two programs", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "Spring server", "sub": "port 8080", "role": "backend", "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "n", "label": "notifications", "sub": "Node + Express, port 3001", "role": "backend", "x": 0, "y": 110, "w": 200, "h": 44, "accent": true },
    { "id": "c", "label": "its own memory", "role": "infra", "x": 0, "y": 200, "w": 200, "h": 36 } ],
    "edges": [ { "from": "t", "to": "n", "label": "HTTP, per the contract" }, { "from": "n", "to": "c", "label": "only it reads" } ] } },
  "verdict": "Splitting buys independence and costs a network call."
}
```

**But why not always split?** Because the network is not a method call, and every difference shows up as a cost.

| What changes | Inside one program | Across the street |
|---|---|---|
| Speed of one call | a method call: well under a microsecond | an HTTP round trip: about 150 µs even on your own machine |
| Can the other side be missing? | no: it is the same process | yes: closed, slow, or answering with an error |
| One transaction for both? | yes: both rows inked together (lesson 11) | no: an HTTP request cannot be rubbed out |
| What you run and deploy | one program | two programs, two ports, two logs |
| How the two sides agree | the compiler checks the call | a contract, on both sides |

Look at the second and third rows: they are what lesson 38 is about. Microservices.io lists the same costs among its drawbacks: some distributed operations "might be complex, and difficult to understand and troubleshoot", and some "might involve tight runtime coupling between services, which reduces their availability".

To put the first row in human terms, take the numbers measured on this service (on an M-series laptop, three runs each). Checking and storing one notification inside the service takes 0.7 µs; posting it over HTTP on localhost took about 150 µs per request.

| Operation | Really | If the work took 1 second |
|---|---|---|
| check and store one notification | 0.7 µs | 1 s |
| the same, posted over HTTP on localhost (measured) | ~150 µs | ~3.5 minutes |
| a round trip inside a data centre (round assumption) | ~0.5 ms | ~12 minutes |

The handler's own work is under 1% of the request. The rest is two programs talking. That is the price of the street.

:::keyidea A service is a process, a contract and data nobody else touches
A microservice runs as its own program, keeps its own data, and is reached only through its contract over the network. Split a job off when it must change, fail or restart independently of the rest; keep it inside when it needs to share a transaction or when one team owns both. Ledger splits notifications off so that a broken or closed message office can never stop money from moving.
:::

Ledger also splits it off because this course wants you to see a second service, written in a second language, and the problems that come with one. A real bank of Ledger's size might well keep notifications as a table. Lesson 46 adds a third service and lesson 51 a front desk that talks to several at once; by then the reasons and costs above will have shown up in practice.

## What Node is

The office across the street is written in TypeScript, and it runs on Node. You have used Node since lesson 15 without being told what it is: `npm`, `npx nx`, the Angular dev server and Vitest are all Node programs.

JavaScript was born inside browsers. A browser contains a JavaScript engine, the part that reads JavaScript and executes it, and nothing outside the browser could run a JavaScript file.

**Node** (Node.js) is that engine taken out of the browser and made into an ordinary program you start from a terminal, with libraries for the things a server needs and a browser forbids: opening ports, reading files, starting processes. The Node.js site describes it as "an asynchronous event-driven JavaScript runtime … designed to build scalable network applications". A **runtime** is the program that runs your code.

You have met this role twice. For Java, it is the JVM: lesson 00's building that runs whatever staff is inside. For Python, it is the Python interpreter.

Starting the office is therefore the same kind of act as starting the bank from its jar in lesson 02, or running a script with Python: you hand a file to a runtime, here with `node main.ts`.

```diagram
{
  "figure": "37.3",
  "type": "compare",
  "width": 520,
  "caption": "The two servers are stacks of the same shape: your code on a web framework on libraries on a runtime.",
  "look": "Look at the bottom layer of each stack. The JVM runs class files; Node runs JavaScript (and, since Node 24, TypeScript with the types removed). Nothing in either stack knows about the other.",
  "legend": [
    { "role": "backend", "label": "your code and the framework" },
    { "role": "infra", "label": "what it runs on" }
  ],
  "left": { "title": "the bank, port 8080", "spec": { "type": "stack", "layers": [
    { "id": "c", "label": "Ledger's Java code", "role": "backend" },
    { "id": "f", "label": "Spring Boot + Spring MVC", "role": "backend" },
    { "id": "l", "label": "jars: Tomcat, Jackson …", "role": "infra" },
    { "id": "r", "label": "the JVM", "role": "infra" } ] } },
  "right": { "title": "the office, port 3001", "spec": { "type": "stack", "layers": [
    { "id": "c", "label": "notifications .ts files", "role": "backend", "accent": true },
    { "id": "f", "label": "Express", "role": "backend" },
    { "id": "l", "label": "npm packages", "role": "infra" },
    { "id": "r", "label": "Node", "role": "infra" } ] } },
  "verdict": "Same shape, different building: Node is the JVM's counterpart."
}
```

### Node runs TypeScript by deleting the types

The service's files end in `.ts`, and Node 24 runs them directly, with no compile step. It does so by **type stripping**: in the Node documentation's words, "Node.js will replace TypeScript syntax with whitespace, and no type checking is performed." Type stripping became stable in Node v24.12.0; the course runs v24.22.2.

Two consequences matter for everything below.

First, **the types are gone by the time the code runs.** A line that declares `amount` as a string runs as a line that merely names `amount`. Whatever a client sends arrives as plain JavaScript values, and no type annotation stops a number from arriving where a string was declared. Keep this in mind; the section on validation depends on it.

Second, **somebody else must check the types.** Node does not. The service's build runs `tsc`, the TypeScript compiler from lesson 15, in check-only mode, so a type error still stops the build. Running and checking are two separate jobs here, done by two programs.

The rest of what type stripping implies is a handful of compiler settings in the service's tsconfig file and two habits in the source: relative imports carry their real ending (`'./app.ts'`), and imports of types say `import type`.

Treat the settings as the standard opening of a TypeScript service on Node 24, copied from the recipe; they are lookup ("ask or look it up when you need it"). The one habit with a story is `import type`, and it gets a Common trap below.

### One thread that never waits

Lesson 04 showed Tomcat's log lines on `exec-1`, and lesson 13 said what that is: one of Tomcat's workers, a thread, who carries one slip through every desk and back. Tomcat hands each request a worker for its whole life, and while a transfer waits for H2, that worker's thread sleeps. Two hundred requests waiting at once means two hundred sleeping threads.

Node runs all of your JavaScript on **one thread**. When your code would have to wait, for the network or a file, Node hands the wait to the operating system and moves on to whatever else is ready; when the answer arrives, the operating system puts a "your answer is here" note in a queue, and Node calls the code that was waiting for it. The loop that takes the next note and runs its code is called the **event loop**. The Node documentation: "Node.js runs JavaScript code in the Event Loop (initialization and callbacks), and offers a Worker Pool to handle expensive tasks like file I/O."

Picture two ways of staffing the windows. Tomcat's workers (lesson 13) each carry one customer's slip from start to finish; when the slip needs a phone call to the vault, the worker holds the line, and the customer behind waits for another worker. Node has a single worker, who leaves a callback number with the vault and turns to the next customer; when the vault rings back, that worker finishes the first customer's business.

```diagram
{
  "figure": "37.4",
  "type": "timeline",
  "width": 520,
  "caption": "Three requests that each wait for I/O hold three sleeping Tomcat threads, but leave Node's one thread idle in between, free for anyone else.",
  "look": "Look at the gap in the bottom row between t = 3 and t = 9: no thread is held while the three waits are in progress, because the operating system holds them.",
  "legend": [
    { "role": "backend", "label": "running request code" },
    { "role": "infra", "label": "thread asleep, waiting" }
  ],
  "ticks": [0, 3, 6, 9, 12],
  "rows": [
    { "label": "Tomcat thread 1", "segments": [ { "from": 0, "to": 1, "label": "A", "role": "backend" }, { "from": 1, "to": 9, "label": "waits", "role": "infra" }, { "from": 9, "to": 10, "label": "A", "role": "backend" } ] },
    { "label": "Tomcat thread 2", "segments": [ { "from": 1, "to": 2, "label": "B", "role": "backend" }, { "from": 2, "to": 10, "label": "waits", "role": "infra" }, { "from": 10, "to": 11, "label": "B", "role": "backend" } ] },
    { "label": "Tomcat thread 3", "segments": [ { "from": 2, "to": 3, "label": "C", "role": "backend" }, { "from": 3, "to": 11, "label": "waits", "role": "infra" }, { "from": 11, "to": 12, "label": "C", "role": "backend" } ] },
    { "label": "Node's one thread", "segments": [ { "from": 0, "to": 1, "label": "A", "role": "backend" }, { "from": 1, "to": 2, "label": "B", "role": "backend" }, { "from": 2, "to": 3, "label": "C", "role": "backend" }, { "from": 9, "to": 10, "label": "A", "role": "backend" }, { "from": 10, "to": 11, "label": "B", "role": "backend" }, { "from": 11, "to": 12, "label": "C", "role": "backend" } ] }
  ],
  "markers": [ { "t": 6, "label": "thread free", "accent": true } ]
}
```

The picture also says where it breaks. A single clerk who spends five minutes on one customer's arithmetic keeps everyone else waiting: a long computation inside a handler **blocks every client**. Node's page on the subject is titled "Don't block the event loop". The notifications service does tiny amounts of work per request (0.7 µs), so one thread is plenty: 1,000 posts fired at once were all answered in 131–242 ms, about the same time as 1,000 posted one after another. One thread does not make the work faster; it stops waiting from tying up a thread. (Strictly, a Node process has a few helper threads of its own; what is single is the thread that runs your code.)

## What Express is

Node can already listen on a port: its built-in `http` module hands your function every request as raw parts (a method, a path string, a stream of body bytes) and lets you write raw bytes back. Every server would then re-write the same chores: match paths, parse JSON bodies, set status codes, turn errors into replies.

**Express** does those chores. It calls itself a "fast, unopinionated, minimalist web framework for Node.js", and the guide is more precise: "Express is a routing and middleware web framework with minimal functionality of its own: an Express application is essentially a series of middleware function calls executed during the request-response cycle." The course uses Express 5.3.0.

Put the two words in the bank's terms. A **route** is an entry on a list that says "a GET for /health goes to this function".

A **middleware** is any function on that list, route or not. It is given the request, the reply, and `next`, a way to pass the request on to the next function on the list.

The guide again: "If a middleware function does not end the request-response cycle, it must call `next()` to pass control to the next middleware function. Otherwise, the request will be left hanging."

So an Express application is a list of functions, and every request walks down the list until one of them answers. That is the whole model.

### The same job as Spring MVC, without the manager

You have seen this job done once. In lesson 04, a request reached Tomcat, then the sorter, which looked in its rack for a controller method whose annotation matched, and called it. The rack was filled at start-up by Spring: the manager (the container) hired every controller, and the sorter read the mapping annotations on their methods.

Express has no manager and no labels. You build the rack yourself, with ordinary function calls, in the order you call them. If you know Python web frameworks, Express sits closest to Flask: `app.get('/health', handler)` is Flask's `@app.route('/health')` written as a call instead of a decorator.

| | Spring MVC (lesson 04) | Express | FastAPI / Flask |
|---|---|---|---|
| Who fills the route table | the sorter, from annotations on beans | your own calls, `app.get(…)`, `app.use(…)` | decorators, `@app.get(…)` |
| Who creates your objects | the container (lesson 03) | you, with `new` | you |
| Order of checks | decided by Spring | **the order you registered them** | mostly by the framework |
| Turning a body into data | Jackson, automatically | a middleware you add: `express.json()` | Pydantic, automatically |
| Errors into replies | `@RestControllerAdvice` (lesson 06) | a middleware with four parameters | exception handlers |

Look at the third row: in Express the order of your lines is the behaviour. The next listing makes that concrete.

### The office's front door, in one file

Here is the service's `app.ts`, complete. It builds the application: the list of functions every request walks through.

```ts apps/notifications/src/app.ts
import express, { type Express } from 'express';
import type { Health } from '@ledger/notifications-contract';
import { errorHandler, notFound } from './middleware/errors.ts';
import { notificationsRouter } from './routes/notifications.ts';
import { NotificationStore } from './store.ts';

/**
 * Builds the Express application WITHOUT starting it: main.ts calls listen(), tests hand the app to supertest.
 * Middleware runs in registration order, so the order below IS the request pipeline:
 * parse JSON → routes → 404 for whatever matched nothing → error handler for whatever threw.
 */
export function createApp(store: NotificationStore = new NotificationStore()): Express {
  const app = express();
  app.disable('x-powered-by');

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

Read it as the list, top to bottom:

1. `express.json()` reads a JSON body and puts the parsed object in `req.body`, then calls `next()`. It is Express's counterpart of the Jackson step from lesson 04, except that nothing happens unless you put it on the list.
2. `app.get('/health', …)` answers `GET /health` with the service's state; every other request passes by.
3. `app.use('/notifications', …)` hands every request whose path starts with /notifications to a **router**: a smaller list of its own, which Express's routing guide calls a "mini-app". Inside it, paths are relative, so the router's "post to /" answers a POST to /notifications. Python's FastAPI routers with a prefix do the same.
4. `notFound` answers everything that got this far with a 404, because nothing above claimed it.
5. `errorHandler` turns any error thrown above into a reply. It has a section of its own below.

The first line inside the function, `app.disable('x-powered-by')`, stops Express from adding a header to every reply that only tells strangers what the server runs; the lesson's test asserts it is absent.

The store passed in is the office's filing cabinet, a few lines further down. Notice who creates it: the parameter's default value, `new NotificationStore()`. There is no manager here to hand anyone a colleague; you pass things along with ordinary function arguments.

```diagram
{
  "figure": "37.5",
  "type": "stack",
  "width": 520,
  "caption": "A request walks the middleware list top to bottom until something answers; a thrown error skips straight to the one handler with four parameters.",
  "look": "Look at the dashed arrow from the router: an error does not pass through notFound. Express jumps to the error handler, which is why it must be registered last.",
  "legend": [
    { "role": "backend", "label": "middleware, in registration order" },
    { "line": "dashed", "label": "error path" }
  ],
  "layers": [
    { "id": "json", "label": "express.json()", "sub": "body → req.body", "role": "backend", "mono": true },
    { "id": "health", "label": "GET /health", "sub": "answers, or passes on", "role": "backend", "mono": true },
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
  "side": [ { "layer": "json", "text": "registered first" }, { "layer": "err", "text": "registered last" } ]
}
```

:::keyidea Registration order is the pipeline
Express has no annotations to sort handlers by: the order of the `app.use` and `app.get` calls is the order every request meets them. Parser first, then the routes, then `notFound` after every route, then the error handler last.
:::

:::yourturn notFound in the wrong place
Suppose the line that registers `notFound` were moved above the line that mounts the router. (a) Predict the status when Alice's complete notification is posted. (b) Would the health route still work? (c) Would the lesson's tests notice? (If you try it after the task, commit first, and revert with git afterwards.)
---
(a) 404. When we ran it the body was `{"type":"https://ledger.dev/problems/not-found","title":"Not found","status":404,"detail":"No route for POST /notifications","instance":"/notifications"}`. `notFound` answers every request that reaches it and never calls `next()`, so the router behind it is unreachable.

(b) Yes. `/health` is registered before `notFound` and answers on its own.

(c) Yes: five of the eight tests in `app.lesson-37.spec.ts` failed, the health test among them, because it posts a notification and expects the count to rise. The test for broken JSON still passed: `express.json()` throws before `notFound` is reached, so the error handler answers.
:::

### The filing cabinet

The office's data is one list in memory, wrapped in a small class:

```ts apps/notifications/src/store.ts
import type { NewNotification, Notification } from '@ledger/notifications-contract';

/**
 * This service's OWN data: an in-memory list. Nothing here knows about Ledger's database, and Ledger knows
 * nothing about this array — the two processes only share the contract. Restart the process and it is empty.
 */
export class NotificationStore {
  private readonly notifications: Notification[] = [];
  private nextId = 1;

  /** NewNotification in (what the caller sent), Notification out (plus what WE add: id and receivedAt). */
  add(input: NewNotification): Notification {
    const notification: Notification = { id: this.nextId++, ...input, receivedAt: new Date().toISOString() };
    this.notifications.push(notification);
    return notification;
  }

  /** One account's notifications, newest first. */
  findByAccount(accountId: number): Notification[] {
    return this.notifications.filter((notification) => notification.accountId === accountId).reverse();
  }

  get size(): number {
    return this.notifications.length;
  }
}
```

This is lesson 09's whiteboard again: kept in memory and wiped when the office closes. A real service would keep a database of its own, and "of its own" is the point; it would never read the bank's H2. For teaching, memory is enough, and it makes the separation easy to see: there is simply no way for Spring to reach this array.

### What it answers

Once the task is done, the service starts with one line of output, and answers like this (real runs; four headers that never matter here are cut):

```terminal
$ npx nx serve notifications
notifications listening on http://localhost:3001

$ curl -i localhost:3001/health
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"status":"UP","notifications":0}

$ curl -i -X POST localhost:3001/notifications -H 'Content-Type: application/json' \
    -d '{"accountId":1,"type":"TRANSFER_SENT","amount":"40.00","reference":"LDG-A373-1","message":"You sent 40.00 to account 2","occurredAt":"2026-12-13T02:51:08.505401Z"}'
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"id":1,"accountId":1,"type":"TRANSFER_SENT","amount":"40.00","reference":"LDG-A373-1","message":"You sent 40.00 to account 2","occurredAt":"2026-12-13T02:51:08.505401Z","receivedAt":"2026-12-22T07:39:45.109Z"}

$ curl -s 'localhost:3001/notifications?accountId=1'
[{"id":1,"accountId":1,"type":"TRANSFER_SENT","amount":"40.00", … ,"receivedAt":"2026-12-22T07:39:45.109Z"}]
```

The notification posted by hand is exactly the one lesson 38 will make Spring send after Alice's real transfer. Stop the service with Ctrl+C, start it again, and the same list query answers `[]`: the cabinet was in memory.

:::tryit Close the office, then knock
**Predict first.** With the service stopped, what does `curl -i localhost:3001/health` print: a 404, a 500, or something else? And with it running, what does `curl -i localhost:3001/accounts` print?

**Where to look.** The first line of each answer. Stopped: curl prints "Failed to connect to localhost port 3001 … Couldn't connect to server", lesson 01's "window shut, nobody there"; there is no status at all, because nobody answered.

Running: a 404 problem document whose detail reads "No route for GET /accounts". The office has no accounts window; accounts live across the street, at the bank. Keep the difference in mind for lesson 38: "closed" and "refused" are different failures, and the bank must survive both.
:::

## The office's own printed form

Lesson 23 made the bank's slip form, `ledger-api.yaml`, the single source of truth: the counter and the clerk both read and write exactly its fields, and since lessons 24 to 26 both sides' code is printed from it. The office across the street gets the same treatment, as a second instance of the same idea. Its contract, `libs/notifications-contract/openapi/notifications-api.yaml`, is written first, before any route, and it is the only thing the bank (lesson 38) and the Angular app (lesson 39) will ever know about the office.

It declares four operations:

| Operation | Request | Answer |
|---|---|---|
| `getHealth` | `GET /health` | `200`, `{status, notifications}` |
| `createNotification` | `POST /notifications` with a `NewNotification` | `201` with the stored `Notification`, or `400` |
| `listNotifications` | `GET /notifications?accountId=1` | `200`, a list, newest first, or `400` |
| `getStatement` | `GET /statements/{accountId}?month=2026-12` | a text file; declared now, built in lesson 39 |

The central schema is what Spring will send for each side of a transfer (excerpt of the YAML, which you will paste in full in the task):

```yaml libs/notifications-contract/openapi/notifications-api.yaml (excerpt)
    NewNotification:
      description: What the Ledger backend sends after a transfer commits — one per account involved.
      type: object
      required: [accountId, type, amount, reference, message, occurredAt]
      properties:
        accountId:
          type: integer
          format: int64
          example: 1
        type:
          $ref: '#/components/schemas/NotificationType'   # TRANSFER_SENT or TRANSFER_RECEIVED
        amount:
          $ref: '#/components/schemas/Money'              # a string with two decimals: "40.00"
        reference:
          type: string
          minLength: 1
          example: LDG-3F2A-1
        message:
          type: string
          minLength: 1
          maxLength: 200
        occurredAt:
          type: string
          format: date-time                               # the bank's clock, not the office's
```

Everything in it comes from lessons you have done. `Money` is lesson 50's rule, a string with two decimals, so 40.00 never becomes 39.999999 on the way. The reference is lesson 12's cheque number.

Errors are declared as lesson 06's standard rejection slip, the `ProblemDetail`.

One choice deserves a sentence. `ProblemDetail` is **copied** into this file from the bank's contract, not linked to it. A shared file would tie the two offices together: change it for one, and the other must follow on the same day. Two services, two forms, each owned by its own team.

:::yourturn What the office adds
The contract's `Notification` schema has every property of `NewNotification` plus two more. (a) Which two, and why does the caller not send them? (b) Both `occurredAt` and the extra timestamp are date-times. Why keep both?
---
(a) `id` and `receivedAt`. Only the office can assign them: it owns the cabinet, so it numbers the entries, and only it knows when a slip arrived. The store adds both when it files a slip.

(b) They come from two clocks in two buildings. `occurredAt` is when the transfer committed at the bank; `receivedAt` is when the office stored the slip. In lesson 38 the gap between them is how long the bank took to send it (about 49 ms in our run). If the office was closed, the gap can be large, or the notification never arrives at all.
:::

### Printing the types from the form

Lesson 26 printed an Angular client from the bank's contract with the OpenAPI generator, run by an Nx target. The office needs less: not a client, only the **types** of the form's fields, so that its routes can say "this function returns a NewNotification" and the compiler checks it.

The same print shop does it with another of its generators, told to print models only. The Nx target is called `generate-ts`; its command line is lookup (a generator name, an output folder and four options found by trying them, all in the recipe). Its output is one file of plain interfaces (excerpt, comments removed):

```ts libs/notifications-contract/generated/ts/models/index.ts (excerpt, generated)
export interface NewNotification {
    accountId: number;
    type: NotificationType;
    amount: string;
    reference: string;
    message: string;
    occurredAt: string;
}
export const NotificationType = {
    TransferSent: 'TRANSFER_SENT',
    TransferReceived: 'TRANSFER_RECEIVED',
} as const;
export type NotificationType = typeof NotificationType[keyof typeof NotificationType];
```

Three pieces of plumbing connect this file to the service, each a habit you have met.

- The generated folder is git-ignored, because printed code is reprinted rather than committed (lesson 26).
- The workspace's base tsconfig gains an alias, `@ledger/notifications-contract`, pointing at the file, the way lessons 26 and 33 gave the printed client and the web libraries their names.
- The service's build depends on `generate-ts`, so the types exist before the compiler checks anything (lesson 32).

```diagram
{
  "figure": "37.6",
  "type": "boxes",
  "width": 520,
  "caption": "One form feeds three printed artefacts; this lesson prints only the first, the TypeScript types the office's routes import.",
  "look": "Look at the two dashed boxes: the Java client and the Angular client come from the same file in lessons 38 and 39, so a field renamed in the YAML reaches all three programs.",
  "legend": [
    { "role": "build", "label": "contract" },
    { "role": "backend", "label": "server-side code" },
    { "role": "frontend", "label": "browser code" },
    { "line": "dashed", "label": "generated from" },
    { "box": "dashed", "label": "a later lesson" }
  ],
  "nodes": [
    { "id": "yaml", "label": "notifications-api.yaml", "sub": "libs/notifications-contract", "role": "build", "mono": true, "x": 0, "y": 100, "w": 190, "h": 46 },
    { "id": "ts", "label": "generated/ts/models", "sub": "imported by the Express routes", "role": "backend", "mono": true, "x": 290, "y": 0, "w": 230, "h": 46, "accent": true },
    { "id": "java", "label": "NotificationsApi.java", "sub": "the bank calls the office (38)", "role": "backend", "mono": true, "dashed": true, "x": 290, "y": 100, "w": 230, "h": 46 },
    { "id": "ng", "label": "notifications-client", "sub": "Angular reads the list (39)", "role": "frontend", "mono": true, "dashed": true, "x": 290, "y": 200, "w": 230, "h": 46 }
  ],
  "edges": [
    { "from": "yaml", "to": "ts", "label": "generate-ts", "mono": true, "style": "dashed" },
    { "from": "yaml", "to": "java", "label": "Maven", "style": "dashed" },
    { "from": "yaml", "to": "ng", "label": "generate", "mono": true, "style": "dashed" }
  ]
}
```

:::trap A tsconfig alias is not a Node import path
The store imports from the alias, a name that only the tsconfig file knows. The compiler, Vitest and the bundler read that file; Node does not ("Node.js ignores tsconfig.json files and therefore features that depend on settings within tsconfig.json, such as paths … are intentionally unsupported").

The service still starts, because every such import says `import type`: type stripping deletes the whole line before Node tries to find anything. Delete the word "type" and Node stops with ERR_MODULE_NOT_FOUND, "Cannot find package '@ledger/notifications-contract'", while the compiler refuses the line first ("'NewNotification' is a type and must be imported using a type-only import"). So only types may come through the alias; values the routes need are written in the routes.
:::

### The types vanish, so the office checks every slip

Now the consequence promised under type stripping. The route for `POST /notifications` receives `req.body`, which is whatever the client sent, parsed from JSON. The interface `NewNotification` says `amount` is a string, but that sentence was deleted before the code ran. If Spring sends `40` instead of `"40.00"`, nothing stops it unless the route checks.

Lesson 06 had Bean Validation do this at the bank's window: `@NotNull` and friends, checked by Spring before the officer saw the slip. Express has nothing of the kind built in, so the office checks by hand, field by field, and collects every problem before refusing. Here is the whole router file:

```ts apps/notifications/src/routes/notifications.ts
import { Router } from 'express';
import type { FieldError, NewNotification, NotificationType } from '@ledger/notifications-contract';
import { ValidationError } from '../middleware/errors.ts';
import type { NotificationStore } from '../store.ts';

// The generated types vanish at runtime, so the VALUES we check against are written here — but `satisfies` makes the
// compiler compare this list with the contract's enum: rename a value in the YAML, regenerate, and this line stops compiling.
const TYPES = ['TRANSFER_SENT', 'TRANSFER_RECEIVED'] as const satisfies readonly NotificationType[];
const MONEY = /^\d+\.\d{2}$/;

/**
 * JSON.parse gives us `unknown`. The generated NewNotification interface is a compile-time promise only, so this
 * function is where the promise is actually checked, field by field, before anything is stored.
 */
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
  if (typeof amount !== 'string' || !MONEY.test(amount)) {
    errors.push({ field: 'amount', message: 'amount must be a money string like "40.00"' });
  }
  if (typeof reference !== 'string' || reference.length === 0) {
    errors.push({ field: 'reference', message: 'reference must not be empty' });
  }
  if (typeof message !== 'string' || message.length === 0 || message.length > 200) {
    errors.push({ field: 'message', message: 'message must be 1 to 200 characters' });
  }
  if (typeof occurredAt !== 'string' || Number.isNaN(Date.parse(occurredAt))) {
    errors.push({ field: 'occurredAt', message: 'occurredAt must be an ISO-8601 date-time' });
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  // Build the object from the checked fields only: unknown extra properties in the body are dropped, not stored.
  return { accountId, type, amount, reference, message, occurredAt } as NewNotification;
}

export function notificationsRouter(store: NotificationStore): Router {
  const router = Router();

  // POST /notifications — a throw inside a handler lands in the error middleware (errors.ts).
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

  return router;
}
```

You do not need to memorise the checks; an assistant writes them in seconds. What you must be able to judge is the shape: every field of the form is checked against what the contract says, all problems are collected before one refusal, and only checked fields are stored. Two lines carry more than they show. `satisfies readonly NotificationType[]` ties the hand-written list of values to the printed type, so a value renamed in the YAML breaks the build here instead of slipping through. And the handlers themselves are two lines each: parse, then store; read, then list. The rules are in `parseNewNotification`, the office's equivalent of the officer.

If you know Pydantic, it does both halves in one class: the type and the check. Here the contract feeds only the first half.

:::keyidea A generated type is a promise; validation keeps it
`NewNotification` tells the compiler what `parseNewNotification` returns; only the checks inside make it true for a body that came over the network. In a TypeScript service on Node, nothing else enforces the contract at run time.
:::

:::worked One field sent, five refused
Trace `POST /notifications` with the body `{"accountId":1}`. What is stored, and what comes back?

**Solution.** Follow the request down the list of Figure 37.5.

| Step | State |
|---|---|
| `express.json()` | `req.body` is `{ accountId: 1 }` |
| router `post('/')` calls `parseNewNotification` | `accountId` is a number, a safe integer, at least 1: no error |
| `type`, `amount`, `reference`, `message`, `occurredAt` | each is `undefined`: five `FieldError`s |
| `throw new ValidationError(errors)` | the handler stops; `store.add` is never called |
| `errorHandler` | `400`, type `…/validation-failed`, detail `5 field(s) are invalid` |

What the built service answered:

```terminal
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json; charset=utf-8

{"type":"https://ledger.dev/problems/validation-failed","title":"Validation failed","status":400,"detail":"5 field(s) are invalid","instance":"/notifications","errors":[{"field":"type","message":"type must be one of TRANSFER_SENT, TRANSFER_RECEIVED"},{"field":"amount","message":"amount must be a money string like \"40.00\""},{"field":"reference","message":"reference must not be empty"},{"field":"message","message":"message must be 1 to 200 characters"},{"field":"occurredAt","message":"occurredAt must be an ISO-8601 date-time"}]}
```

Nothing was stored: `GET /health` still reports `"notifications":0`.
:::

:::yourturn Spot the mistake an assistant might make
You ask an assistant to "add a route that stores a notification" and it answers:

```ts
router.post('/', (req, res) => {
  const n: NewNotification = req.body;
  res.status(201).json(store.add(n));
});
```

It compiles. (a) What does it store if Spring sends `"amount": 40`? (b) What does it do with a body that has an extra field `"admin": true`? (c) Which line of the lesson's router does each problem?
---
(a) It stores the number 40. The type annotation is deleted by type stripping and checks nothing at run time; the money rule (a string with two decimals) is broken, and the statement in lesson 39 would print it wrongly. When we sent the number to the real route, it answered 400 with "amount must be a money string like \"40.00\"".

(b) It stores it, extra field and all, and every list query hands it back out.

(c) `parseNewNotification` does both: its `MONEY` check refuses the number, and its last line builds the stored object from the six checked fields only, so `admin` is dropped. The assistant's version reads like typed code and is not; checking the shape against the contract is your job when reviewing it.
:::

## Every refusal leaves on the bank's standard slip

Lesson 06 gave the bank one standard rejection slip, the `ProblemDetail`, written by one desk at the front (`@RestControllerAdvice`), so every refusal has the same layout. The office uses the same layout, so the Angular app in lesson 39 can read both servers' errors with the same code. The URIs even match: the bank's `validation-failed` problem and the office's are the same string.

In Express, that one desk is an **error handler**, and Express recognises it by a detail you would never guess: its number of parameters. The guide: "Error-handling middleware always takes four arguments. You must provide four arguments to identify it as an error-handling middleware function. Even if you don't need to use the `next` object, you must specify it to maintain the signature." When a handler throws, Express skips every ordinary middleware and calls the four-parameter one. Here is the whole file, with the two other pieces it holds: the error the router throws, and `notFound`.

```ts apps/notifications/src/middleware/errors.ts
import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import type { FieldError, ProblemDetail } from '@ledger/notifications-contract';

/** Thrown by a route when the request body or a parameter breaks the contract. The error middleware turns it into a 400. */
export class ValidationError extends Error {
  readonly errors: FieldError[];

  constructor(errors: FieldError[]) {
    super('Validation failed');
    this.errors = errors;
  }
}

/** Every error leaves this service as an RFC 9457 problem document — the same shape Ledger's Spring backend uses. */
function sendProblem(res: Response, problem: ProblemDetail): void {
  // res.json() only sets Content-Type when none is set yet, so the problem media type survives.
  res.status(problem.status).type('application/problem+json').json(problem);
}

/** Registered AFTER every router: a request that reaches it matched no route. */
export const notFound: RequestHandler = (req, res) => {
  sendProblem(res, {
    type: 'https://ledger.dev/problems/not-found',
    title: 'Not found',
    status: 404,
    detail: `No route for ${req.method} ${req.path}`,
    instance: req.path,
  });
};

/**
 * Error-handling middleware: Express recognises it by its FOUR parameters and only calls it when a handler
 * threw (or, in Express 5, when an async handler's promise rejected). It must be registered last.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err); // too late to send a problem: let Express close the connection
    return;
  }
  if (err instanceof ValidationError) {
    sendProblem(res, {
      type: 'https://ledger.dev/problems/validation-failed',
      title: 'Validation failed',
      status: 400,
      detail: `${err.errors.length} field(s) are invalid`,
      instance: req.path,
      errors: err.errors,
    });
    return;
  }
  // express.json() rejects a malformed body with an error that carries status 400 (http-errors).
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) {
    console.error(err);
  }
  sendProblem(res, {
    type: status === 500 ? 'https://ledger.dev/problems/internal-error' : 'https://ledger.dev/problems/bad-request',
    title: status === 500 ? 'Internal server error' : 'Bad request',
    status,
    detail: status === 500 ? 'Something went wrong on our side.' : String(err.message),
    instance: req.path,
  });
};
```

Read the error handler as three cases. A `ValidationError` from the router becomes a 400 with the list of field errors. An error that already carries a 4xx status, such as the one `express.json()` throws for broken JSON, becomes a 400 "bad request" with the parser's message. Anything else is the office's own fault: it is logged, and the caller gets a 500 that says nothing about the inside. (The `res.headersSent` lines at the top handle the rare case where a reply had already started; they are lookup.)

What happens without it is worth seeing once, because a test that only checks the status code would never notice.

```diagram
{
  "figure": "37.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same broken body reaches a different last handler in each panel, and only ours turns it into the contract's problem document.",
  "look": "Look at the status in both panels: 400 each time. Only the body changed, from the contract's problem document to an HTML page with a stack trace and file paths.",
  "legend": [
    { "role": "backend", "label": "our code" },
    { "role": "infra", "label": "Express built-in" },
    { "role": "failure", "label": "leaks internals" }
  ],
  "panels": [
    { "title": "(a) with app.use(errorHandler)", "spec": { "type": "boxes",
      "nodes": [
        { "id": "p", "label": "express.json()", "sub": "SyntaxError, status 400", "role": "infra", "mono": true, "x": 0, "y": 10, "w": 150, "h": 44 },
        { "id": "h", "label": "errorHandler", "sub": "ours", "role": "backend", "mono": true, "x": 185, "y": 10, "w": 150, "h": 44 },
        { "id": "r", "label": "400 problem+json", "sub": "type …/bad-request", "role": "backend", "mono": true, "accent": true, "x": 370, "y": 10, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "p", "to": "h" }, { "from": "h", "to": "r" } ] } },
    { "title": "(b) errorHandler removed", "spec": { "type": "boxes",
      "nodes": [
        { "id": "p", "label": "express.json()", "sub": "SyntaxError, status 400", "role": "infra", "mono": true, "x": 0, "y": 10, "w": 150, "h": 44 },
        { "id": "h", "label": "default handler", "sub": "Express built-in", "role": "infra", "x": 185, "y": 10, "w": 150, "h": 44 },
        { "id": "r", "label": "400 text/html", "sub": "stack trace, file paths", "role": "failure", "mono": true, "accent": true, "x": 370, "y": 10, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "p", "to": "h" }, { "from": "h", "to": "r" } ] } }
  ]
}
```

:::tryit Take the error handler away
Do this after the task, with your work committed. Comment out the line that registers `errorHandler` in `app.ts` and start the service on a spare port:

```bash
PORT=13738 node apps/notifications/src/main.ts
```

Then send a broken body, and after it the valid but incomplete body from the Worked example:

```bash
curl -si -X POST localhost:13738/notifications -H 'Content-Type: application/json' -d '{"accountId": 1,'
curl -si -X POST localhost:13738/notifications -H 'Content-Type: application/json' -d '{"accountId":1}'
```

**Predict first.** The status and the `Content-Type` of each answer.

**Where to look.** The status line and the content type. When we ran it, the broken body got 400 with an HTML page: "SyntaxError: Expected double-quoted property name in JSON at position 16", followed by a stack trace through the JSON parser's files. The incomplete body got 500, also as HTML, because a `ValidationError` carries no status and Express's default is 500.

Restore the file with `git checkout -- apps/notifications/src/app.ts`.
:::

## Building the app and opening the window are separate jobs

`createApp()` returns an application without claiming any port. One file, `main.ts`, opens the window:

```ts apps/notifications/src/main.ts
import { createApp } from './app.ts';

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

Three things in it, each in one sentence. The port comes from the environment variable `PORT`, with 3001 when it is unset, the way lesson 05's settings binder could be overridden per run. If the port is taken, the callback receives the error and the process stops with a readable message: lesson 01's "port already in use", in Node's words (`EADDRINUSE`). And when asked to stop, the server finishes the requests it is answering before it exits, which is what any tool that starts and stops services expects.

Why keep `listen` out of `app.ts`? Because `createApp()` has three callers and only one of them wants a port.

```diagram
{
  "figure": "37.8",
  "type": "boxes",
  "width": 520,
  "caption": "One createApp() serves three callers; only main.ts opens a port, and it takes the port number from the environment.",
  "look": "Look at the test file's arrow: it ends at createApp() and never at a port, which is why the eight tests run in about 200 ms and never collide over port 3001.",
  "legend": [
    { "role": "backend", "label": "service code" },
    { "role": "build", "label": "course checks" },
    { "role": "infra", "label": "a port" }
  ],
  "nodes": [
    { "id": "main", "label": "main.ts", "sub": "serve, and the built bundle", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
    { "id": "spec", "label": "app.lesson-37.spec.ts", "sub": "supertest", "role": "build", "mono": true, "x": 340, "y": 0, "w": 180, "h": 44 },
    { "id": "app", "label": "createApp()", "sub": "app.ts, no listen", "role": "backend", "mono": true, "accent": true, "x": 170, "y": 130, "w": 180, "h": 44 },
    { "id": "port", "label": "localhost:$PORT", "sub": "3001 by default", "role": "infra", "mono": true, "x": 0, "y": 250, "w": 180, "h": 44 },
    { "id": "smoke", "label": "checks/smoke.mjs", "sub": "real HTTP, then stop", "role": "build", "mono": true, "x": 340, "y": 250, "w": 180, "h": 44 }
  ],
  "edges": [
    { "from": "main", "to": "app", "label": "builds" },
    { "from": "spec", "to": "app", "label": "request(app)", "mono": true },
    { "from": "main", "to": "port", "label": "listen(port)", "mono": true },
    { "from": "smoke", "to": "port", "label": "HTTP" }
  ]
}
```

The lesson's test file, `app.lesson-37.spec.ts`, comes with the start of the lesson. It uses **supertest**, a library that hands a request straight to an Express application object in the same process, with no port and no network: the office's equivalent of lesson 04's rehearsal at a closed window. The smoke check does the opposite: it starts the built service on a free port, talks real HTTP, and then asks it to stop, and it fails if the service ignores `PORT` or does not stop within three seconds.

:::yourturn Why not listen in app.ts?
Suppose `createApp()` ended with `app.listen(3001)`. (a) What happens when the eight tests run, each calling `createApp()`? (b) What would the smoke check see if `main.ts` ignored `PORT`?
---
(a) The first test would claim port 3001 and the second would fail with `EADDRINUSE`, because one window has one occupant (lesson 01). The open servers would also keep the test run from ending. If your own `npx nx serve notifications` were running, even the first test would fail. The check `service-shape` refuses an `app.ts` that calls `listen`.

(b) The check starts the bundle on a free port and sends its requests there. A service that always listens on 3001 never answers on that port, so the check fails, or, worse, it talks to whatever else happens to hold 3001.
:::

## Registering the office with Nx

The office is a new project in the workspace, and Nx must know about it, exactly as it knows about the Angular app and the Spring server. Two new projects arrive: the contract library, holding the form and its two targets, and the service itself.

```diagram
{
  "type": "map",
  "view": "services",
  "highlight": "notifications-contract",
  "builtThrough": "37",
  "figure": "37.9",
  "caption": "The map's fourth view shows the programs Ledger runs and the contract between each pair: the office is one more program, with a contract library of its own, and nothing connects it to the bank yet.",
  "look": "Look at the crimson contract library and its one dashed arrow: the office's types are generated from it, the way both sides of the bank are generated from `libs/api-contract`. No solid arrow reaches `apps/notifications` from `apps/ledger-api` or `apps/ledger-web`; lesson 38 draws the first. The dashed boxes on the right are lesson 46's."
}
```

The service's `project.json` declares three targets with `nx:run-commands`: the same choice lesson 36 made for Maven, where Ledger kept its hand-written targets over the inferred ones:

| Target | What it runs | What it achieves |
|---|---|---|
| `build` | `tsc` (check only), then `esbuild` | checks every type, then bundles the service into one file, `dist/apps/notifications/main.mjs` |
| `serve` | `node --watch apps/notifications/src/main.ts` | runs the source directly and restarts on every save |
| `test` | `vitest run` with the given config | runs the lesson's tests |

Nx does have a generator for Express applications. Tried for real in this workspace, it either demanded a bundler the workspace does not have or failed during `npm install` and left a half-made project, so the answer key writes the forty lines of `project.json` by hand. The `lint` target is inferred, as in lesson 36. The flags on the `esbuild` line are lookup.

:::trap A tagged project is not an allowed one
Lesson 35 parked a tag and a rule for this service; here they are. Lesson 35's module-boundary rule needs a constraint for every tag. The service is tagged `type:service` and `scope:notifications`, two tags the rule has never seen.

Until the root lint configuration has a constraint for each, linting the service fails on every file that imports the printed types, with "A project without tags matching at least one constraint cannot depend on any libraries". The recipe adds the two lines: a service may depend only on contracts, and the notifications scope only on itself and the shared scope.
:::

One honest limit before the task. The office has **no guard at its door**: anyone who can reach port 3001 can read any account's notifications. On your own machine that is acceptable for now; in production the office would check the same JWT the bank issues, and lesson 47 builds exactly that.

:::tryit With your assistant: is this service separate?
**Predict first.** After the task, ask your assistant: "In this workspace, could the notifications service read Ledger's accounts table?" Before reading the answer, decide yourself from Figure 37.2 and `store.ts`.

**Where to look.** The answer should say no, and for the right reason: the service is a separate Node process with its own in-memory store; it has no database connection and imports nothing from `apps/ledger-api`; the only thing the two share is a contract file, and only as types. An answer that suggests "just import the Spring entity" or "connect to H2 from Express" would undo the split; that is the kind of suggestion this lesson teaches you to refuse.
:::

## Your task

The start of the lesson brings two course-owned files into the service's folder: the test file `app.lesson-37.spec.ts` and its test configuration. Everything else you create. Most of it is plumbing to paste; the files that carry this lesson's ideas (`app.ts`, `store.ts`, the router, the error handler and `main.ts`) are the listings in the sections above.

:::recipe Build the notifications service
Work in your copy of Ledger, `practice/`, in the IDE's terminal, which opens there. All paths are relative to `practice/`.

1. In the Build tab press Start lesson; it brings the two test files. Then run `npx nx test notifications`. It fails with `Cannot find project 'notifications'`: the tests exist, the project does not.

2. Create `libs/notifications-contract/openapi/notifications-api.yaml` with this content. It is the office's printed form: four operations and their schemas.

```yaml libs/notifications-contract/openapi/notifications-api.yaml
openapi: 3.0.3
info:
  title: Ledger Notifications API
  version: 0.1.0
  description: |
    The notifications microservice: a small Express process with its own data and its own contract.
    The Ledger backend (Spring) POSTs one notification per account after a transfer commits; the Angular
    app lists them and downloads monthly statements. Three pieces of code are generated from this file:
    TypeScript models for the Express server, a Java client for Spring, and an Angular client for the browser.
    Money values are strings with two decimals ("40.00"), exactly as in the Ledger API.
servers:
  - url: http://localhost:3001
    description: Local development
tags:
  - name: Notifications
    description: What happened to an account
  - name: Statements
    description: A month of notifications as a text file
  - name: Health
    description: Is the process up

paths:
  /health:
    get:
      tags: [Health]
      summary: Liveness probe
      operationId: getHealth
      responses:
        '200':
          description: The service is up
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Health'

  /notifications:
    post:
      tags: [Notifications]
      summary: Record a notification for one account
      operationId: createNotification
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NewNotification'
      responses:
        '201':
          description: The stored notification
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Notification'
        '400':
          $ref: '#/components/responses/BadRequest'
    get:
      tags: [Notifications]
      summary: List one account's notifications, newest first
      operationId: listNotifications
      parameters:
        - name: accountId
          in: query
          required: true
          schema:
            type: integer
            format: int64
          example: 1
      responses:
        '200':
          description: The account's notifications (possibly empty)
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Notification'
        '400':
          $ref: '#/components/responses/BadRequest'

  /statements/{accountId}:
    get:
      tags: [Statements]
      summary: Download one month of an account's notifications as plain text
      operationId: getStatement
      parameters:
        - name: accountId
          in: path
          required: true
          schema:
            type: integer
            format: int64
          example: 1
        - name: month
          in: query
          required: true
          description: Calendar month, YYYY-MM (UTC)
          schema:
            type: string
            pattern: '^\d{4}-(0[1-9]|1[0-2])$'
          example: 2026-12
      responses:
        '200':
          description: The statement, served as a file download
          headers:
            Content-Disposition:
              description: attachment; filename=statement-<accountId>-<month>.txt
              schema:
                type: string
          content:
            text/plain:
              schema:
                type: string
        '400':
          $ref: '#/components/responses/BadRequest'

components:
  responses:
    BadRequest:
      description: The request was malformed or failed validation
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetail'
  schemas:
    Money:
      description: A decimal amount as a string with two decimals ("40.00"). Never a floating-point number.
      type: string
      format: number
      example: "40.00"
    NotificationType:
      type: string
      enum: [TRANSFER_SENT, TRANSFER_RECEIVED]
    NewNotification:
      description: What the Ledger backend sends after a transfer commits — one per account involved.
      type: object
      required: [accountId, type, amount, reference, message, occurredAt]
      properties:
        accountId:
          type: integer
          format: int64
          example: 1
        type:
          $ref: '#/components/schemas/NotificationType'
        amount:
          $ref: '#/components/schemas/Money'
        reference:
          type: string
          minLength: 1
          description: The transfer reference both ledger rows share
          example: LDG-3F2A-1
        message:
          type: string
          minLength: 1
          maxLength: 200
          example: You sent 40.00 to account 2
        occurredAt:
          type: string
          format: date-time
          description: When the transfer happened (the ledger's clock, not ours)
          example: "2026-12-12T14:00:00Z"
    Notification:
      description: A stored notification — what was sent plus what this service adds (id, receivedAt).
      type: object
      required: [id, accountId, type, amount, reference, message, occurredAt, receivedAt]
      properties:
        id:
          type: integer
          format: int64
          example: 1
        accountId:
          type: integer
          format: int64
          example: 1
        type:
          $ref: '#/components/schemas/NotificationType'
        amount:
          $ref: '#/components/schemas/Money'
        reference:
          type: string
          example: LDG-3F2A-1
        message:
          type: string
          example: You sent 40.00 to account 2
        occurredAt:
          type: string
          format: date-time
        receivedAt:
          type: string
          format: date-time
          description: When this service stored it
    Health:
      type: object
      required: [status, notifications]
      properties:
        status:
          type: string
          enum: [UP]
        notifications:
          type: integer
          format: int32
          description: How many notifications are in memory
    FieldError:
      type: object
      required: [field, message]
      properties:
        field:
          type: string
          example: amount
        message:
          type: string
          example: amount must be a money string like "40.00"
    ProblemDetail:
      description: RFC 9457 problem document — the same shape the Ledger API uses for its errors.
      type: object
      required: [type, title, status]
      properties:
        type:
          type: string
          format: uri
          example: https://ledger.dev/problems/validation-failed
        title:
          type: string
          example: Validation failed
        status:
          type: integer
          example: 400
        detail:
          type: string
        instance:
          type: string
          format: uri
          example: /notifications
        errors:
          type: array
          items:
            $ref: '#/components/schemas/FieldError'
      additionalProperties: true
```

3. Create `libs/notifications-contract/project.json`. It registers the form with Nx, with a `validate` target and a cached `generate-ts` target that prints the TypeScript types:

```json libs/notifications-contract/project.json
{
  "name": "notifications-contract",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "library",
  "sourceRoot": "libs/notifications-contract/openapi",
  "tags": ["type:contract", "scope:shared"],
  "targets": {
    "validate": {
      "executor": "nx:run-commands",
      "options": {
        "command": "npx openapi-generator-cli validate -i libs/notifications-contract/openapi/notifications-api.yaml"
      }
    },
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
  }
}
```

4. At the end of the root `.gitignore`, add:

```text .gitignore (added at the end)

# Generated from the notifications contract (nx run notifications-contract:generate-ts)
libs/notifications-contract/generated/
```

   In the root `tsconfig.base.json`, find the list of path aliases. Add a comma after its last entry (the one for feature-auth) and then this entry, so the routes can import the types by name:

```json tsconfig.base.json (new entry inside "paths")
      "@ledger/notifications-contract": [
        "./libs/notifications-contract/generated/ts/models/index.ts"
      ]
```

   Then check the form and print the types:

   ```bash
   npx nx run notifications-contract:validate
   npx nx run notifications-contract:generate-ts
   ```

   The first says the spec is valid. The second writes the one file of types under the library's generated folder. Run it again: Nx reports that it read the output from the cache.

5. These five files make `apps/notifications` a TypeScript ES-module project that Nx can build, serve, test and lint. Paste them as given; their settings are lookup.

```json apps/notifications/package.json
{
  "name": "@ledger/notifications",
  "version": "0.0.1",
  "private": true,
  "type": "module"
}
```

```json apps/notifications/tsconfig.json
{
  "extends": "../../tsconfig.base.json",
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
    "erasableSyntaxOnly": true,
    "emitDecoratorMetadata": false,
    "experimentalDecorators": false,
    "importHelpers": false
  },
  "files": [],
  "include": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.spec.json" }
  ]
}
```

```json apps/notifications/tsconfig.app.json
{
  "extends": "./tsconfig.json",
  "include": ["src/**/*.ts"],
  "exclude": ["src/**/*.spec.ts"]
}
```

```json apps/notifications/tsconfig.spec.json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "types": ["node", "vitest/globals"]
  },
  "include": ["src/**/*.ts"]
}
```

```js apps/notifications/eslint.config.mjs
import baseConfig from '../../eslint.config.mjs';

export default [...baseConfig];
```

6. Create `apps/notifications/project.json` with the three targets from "Registering the office with Nx":

```json apps/notifications/project.json
{
  "name": "notifications",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "application",
  "sourceRoot": "apps/notifications/src",
  "tags": ["type:service", "scope:notifications"],
  "targets": {
    "build": {
      "executor": "nx:run-commands",
      "cache": true,
      "dependsOn": ["^generate-ts"],
      "inputs": ["production", "^production"],
      "outputs": ["{workspaceRoot}/dist/apps/notifications"],
      "options": {
        "parallel": false,
        "commands": [
          "npx tsc -p apps/notifications/tsconfig.app.json",
          "npx esbuild apps/notifications/src/main.ts --bundle --platform=node --format=esm --packages=external --outfile=dist/apps/notifications/main.mjs"
        ]
      }
    },
    "serve": {
      "executor": "nx:run-commands",
      "continuous": true,
      "options": {
        "command": "node --watch apps/notifications/src/main.ts"
      }
    },
    "test": {
      "executor": "nx:run-commands",
      "cache": true,
      "inputs": ["default", "^production"],
      "options": {
        "command": "npx vitest run --config apps/notifications/vitest.config.mts"
      }
    }
  }
}
```

7. Create five files under `apps/notifications/src/`, each with the full listing from the section named:
   - `store.ts`, from "The filing cabinet": the office's in-memory data;
   - `middleware/errors.ts`, from "Every refusal leaves on the bank's standard slip": `ValidationError`, `notFound` and the four-parameter `errorHandler`;
   - `routes/notifications.ts`, from "The types vanish, so the office checks every slip": the router with `parseNewNotification`;
   - `app.ts`, from "The office's front door, in one file": the list of middleware, in that order;
   - `main.ts`, from "Building the app and opening the window are separate jobs": the only file that listens.

   Then run `npx nx test notifications`. Expect `Tests  8 passed (8)`.

8. In the root `eslint.config.mjs`, change the ignores line so the printed code is not linted:

```js eslint.config.mjs (the ignores line after the change)
    ignores: ['**/dist', '**/out-tsc', '**/src/generated/**', '**/generated/**'],
```

   Then add two constraints to the list of constraints in the same file. Put the first directly after the line for the api type, and the second directly after the line for the api scope:

```js eslint.config.mjs (two new constraints)
            { sourceTag: 'type:service', onlyDependOnLibsWithTags: ['type:contract'] },
            { sourceTag: 'scope:notifications', onlyDependOnLibsWithTags: ['scope:notifications', 'scope:shared'] },
```

   Then run `npx nx lint notifications`; it passes.

9. Run `npx nx build notifications`. It type-checks and bundles the service into one file of about 5 kB under `dist/`.

   Then run `npx nx serve notifications`, which starts it on port 3001. In a second terminal, ask for its health with the first curl command of "What it answers"; expect the status UP and zero notifications. Post Alice's notification with the second command, list it back with the third, and stop the service with Ctrl+C.

10. Commit your work, then press Check my work at the top of the lesson (or, from the course folder, run `npm run check -- 37`). The six checks validate the contract, reprint the types and expect a cache hit, read the shape of both projects, run the tests, build and start the bundle on a free port, and lint.
:::

## Takeaways

1. A microservice is a separate process with its own data, reached only through its contract over the network; Ledger's notifications office shares nothing with the bank but `notifications-api.yaml`, which buys independence at the price of slower calls, a neighbour that can be closed, and no shared transaction.
2. Node is the runtime that runs JavaScript (and, by deleting the types, TypeScript) on one thread with an event loop, the counterpart of the JVM; Express is a thin framework on it in which the order of your `app.use` calls is the request pipeline, ending in `notFound` and a four-parameter error handler.
3. Types printed from the contract are promises to the compiler and vanish at run time, so the office checks every incoming field by hand and answers every refusal with the same problem document the bank uses.

## Suggested reading

- [microservices.io — Microservice architecture](https://microservices.io/patterns/microservices.html): the definition quoted above, with the benefits and drawbacks listed side by side; read the drawbacks.
- [Node.js — About Node.js](https://nodejs.org/en/about): one page on what Node is and why it uses one thread and no locks.
- [Node.js — Don't block the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop): why one slow callback blocks every client; the first half is enough.
- [Node.js 24 — TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html): type stripping, what it cannot run, and why `paths` aliases are ignored; the tsconfig settings are lookup.
- [Express — Using middleware](https://expressjs.com/en/guide/using-middleware.html) and [Routing](https://expressjs.com/en/guide/routing.html): `next()`, the order of middleware, routers as mini-apps.
- [Express — Error handling](https://expressjs.com/en/guide/error-handling.html): the four-parameter signature and what the built-in handler does.
- [OpenAPI Generator — typescript-fetch](https://openapi-generator.tech/docs/generators/typescript-fetch): the generator behind `generate-ts`; its option list is lookup.
