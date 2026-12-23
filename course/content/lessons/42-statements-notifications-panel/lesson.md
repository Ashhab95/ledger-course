---
id: "42"
slug: "42-statements-notifications-panel"
title: "Statements and a notifications panel through a second generated Angular client"
phase: 7
minutes: 110
format: 3
concepts:
  - { name: "Angular CLI — ng serve: proxying to a backend server", url: "https://angular.dev/tools/cli/serve" }
  - { name: "Vite — server.proxy (what the Angular dev server uses underneath)", url: "https://vite.dev/config/server-options" }
  - { name: "openapi-generator — typescript-angular", url: "https://openapi-generator.tech/docs/generators/typescript-angular" }
  - { name: "Angular — InjectionToken", url: "https://angular.dev/api/core/InjectionToken" }
  - { name: "Angular — rxResource", url: "https://angular.dev/api/core/rxjs-interop/rxResource" }
  - { name: "Angular — Async reactivity with resources", url: "https://angular.dev/guide/signals/resource" }
  - { name: "Express 5 — res.attachment()", url: "https://expressjs.com/en/5x/api/response/" }
  - { name: "MDN — the <a> element and its download attribute", url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a" }
files:
  - "apps/notifications/src/routes/statements.ts"
  - "apps/notifications/src/app.ts"
  - "libs/notifications-client/project.json"
  - "libs/notifications-client/src/index.ts"
  - "libs/web/feature-accounts/src/lib/notifications-panel.ts"
  - "libs/web/feature-accounts/src/lib/notifications-panel.html"
  - "libs/web/feature-accounts/src/lib/account-detail-page.html"
  - "apps/ledger-web/proxy.conf.json"
  - "apps/ledger-web/src/app/app.config.ts"
  - "apps/ledger-web/project.json"
  - "tsconfig.base.json"
  - ".gitignore"
prereqs: ["41", "40", "37", "29", "24", "20"]
figures: 9
deferred:
  - { what: "the browser talking to ONE backend that forwards or composes the others (no second door in the counter's address book)", where: "lesson 49" }
  - { what: "the office across the street checking Alice's card, and the statement download carrying it", where: "lesson 50" }
  - { what: "one id that follows a single click through the counter, the branch and the office, in all three logs", where: "lesson 43" }
  - { what: "the production build, where no dev server exists and Spring serves the counter itself", where: "lesson 45" }
---

After lesson 41, Alice's 40.00 transfer to Bob does one more thing once the ink is dry: the branch's messenger carries two printed forms across the street to the notifications office on window 3001, and the office files them, "You sent 40.00 to account 2" for Alice and "You received 40.00 from account 1" for Bob. Nobody can read those notices except with curl. The Angular counter has only ever talked to one building, the branch on window 8080. This lesson gives the counter a notice tray: a panel on Alice's account page that fetches her notices from the office, a Refresh button, and a link that downloads this month's statement as a text file. To get there the counter learns to talk to two buildings through one door, gets a second set of printed slip pads for the office's form, and adds money up in whole cents.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "notifications",
  "builtThrough": "42",
  "figure": "42.1",
  "caption": "This lesson connects the counter to the notifications service, which until now only the server's messenger could reach.",
  "look": "Look at the two arrows into the crimson box. One comes from the Service box: lesson 41's messenger, sent once the officer's work is inked. The other, `forwards /notify`, comes from the dev server, the forwarding desk: it is the path this lesson adds from Alice's browser to the office, and Figure 42.2 follows a request along it."
}
```

On the standing map the notifications service sits off to the side of the click path, because a transfer's slip never passes through it: the slip goes down to the ledger book and back, and the office hears about it only from the messenger. (Alice's reply does wait for the messenger's two trips, as lesson 41 found; they are side trips, not stages of her slip.) This lesson reads from the office, so a second, later path appears: from Alice's browser, through the dev server's forwarding desk, straight to the office, without passing the branch's guard, clerk or officer at all.

## Where the notices are, and why Alice cannot see them

Start with what already happens, so the missing piece has a shape. When Alice sends 40.00, five things happen in order, and the first four were built in earlier lessons.

| Step | What happens | Built in |
|---|---|---|
| 1 | The counter sends `POST /api/transfers` through the forwarding desk on 4200 to window 8080 | lessons 20, 23 |
| 2 | The officer moves the money in pencil, then inks it (the transaction commits) | lessons 13–16 |
| 3 | Only after the ink is dry, the messenger posts two notices to the office on 3001 | lesson 41 |
| 4 | The office checks each form and files it in its memory, newest first | lesson 40 |
| 5 | Alice's counter fetches her notices from the office and shows them | **this lesson** |

Step 5 is a new trip, and it is a trip the counter starts, later, on Alice's say-so. Nobody in the office walks across the street to tell the counter that something arrived. Figure 42.2 puts both trips on one page.

```diagram
{
  "figure": "42.2",
  "type": "sequence",
  "width": 520,
  "caption": "A transfer reaches the office through the server's messenger; the counter reads the office later, through its own door, on a separate request.",
  "look": "Look at message 5, in crimson: the first message in the course that the browser addresses to the office. It travels through the dev server like every other request, and it never touches Spring.",
  "legend": [
    { "role": "frontend", "label": "the counter (Angular)" },
    { "role": "build", "label": "the forwarding desk" },
    { "role": "backend", "label": "Spring and Express" },
    { "line": "dashed", "label": "a reply" }
  ],
  "actors": [
    { "id": "ui", "label": "Counter", "sub": "browser", "role": "frontend" },
    { "id": "dev", "label": "Desk", "sub": ":4200", "role": "build" },
    { "id": "sp", "label": "Spring", "sub": ":8080", "role": "backend" },
    { "id": "ex", "label": "Express", "sub": ":3001", "role": "backend" }
  ],
  "messages": [
    { "from": "ui", "to": "dev", "label": "POST transfer", "step": 1 },
    { "from": "dev", "to": "sp", "label": "forwarded", "step": 2 },
    { "from": "sp", "to": "ex", "label": "2 notices", "step": 3 },
    { "from": "sp", "to": "ui", "label": "201 Created", "style": "dashed", "step": 4 },
    { "from": "ui", "to": "dev", "label": "GET notices", "style": "accent", "step": 5 },
    { "from": "dev", "to": "ex", "label": "forwarded", "step": 6 },
    { "from": "ex", "to": "ui", "label": "JSON list", "style": "dashed", "step": 7 }
  ],
  "notes": [{ "over": ["sp", "ex"], "after": 3, "text": "after the ink is dry" }]
}
```

The figure draws message 4 straight back to the counter to keep it readable; the reply really goes back through the desk, as every reply has since lesson 20. The rest of the lesson builds messages 5 to 7 from the outside in: the desk's new rule, the slip pads the counter uses to ask, the panel that shows the answer, and finally a second thing the office can do, print a statement.

## One door, two buildings: a second rule at the forwarding desk

Lesson 20 explained why the counter cannot simply phone the office. The page Alice reads came from port 4200, and the browser applies the **same-origin policy**: a page may read answers only from the scheme, host and port it came from. Window 3001 is a different port, Express sends none of the CORS headers that would grant permission, so a request from the page straight to 3001 goes out and its answer stays sealed. Lesson 20 solved the same problem for window 8080 with a forwarding desk at the counter's own door: the dev server, given a rule "paths that start with /api go to port 8080", fetches the answer itself and hands it back as its own.

The office gets a second rule on the same desk. Lesson 20 parked it ("a second proxy rule, `/notify`, for the notifications service"); here it is, with the first rule unchanged above it:

```json apps/ledger-web/proxy.conf.json
{
  "/api": {
    "target": "http://localhost:8080",
    "secure": false
  },
  "/notify": {
    "target": "http://localhost:3001",
    "secure": false,
    "pathRewrite": {
      "^/notify": ""
    }
  }
}
```

Read the new block as "paths that start with `/notify` go to port 3001, with `/notify` taken off the front". The `secure` line is the same standard-shape line as in lesson 20. The new idea is the last three lines.

**But why does /notify need taking off?** Because the two buildings name their windows differently. Spring's routes really start with /api (the window clerk's sorting rack has /api/transfers on it), so the first rule can pass the path on unchanged. The office's routes, written in lesson 40 from its own contract, are /notifications, /statements and /health, with no prefix.

The counter still needs some way to tell the desk which building a slip is for, and /notify is that: a routing label the desk reads, then tears off before it hands the slip over. **`pathRewrite`** is the instruction to tear it off. Its key is a regular expression meaning "/notify at the very start" (the caret is the "at the start"), and its value is the replacement, here the empty string.

```diagram
{
  "figure": "42.3",
  "type": "boxes",
  "width": 520,
  "caption": "The browser sends every request to port 4200; the desk picks a building by the first part of the path and, for /notify only, removes that part before forwarding.",
  "look": "Look at the two arrows leaving the desk: the left one carries the path unchanged, the crimson one carries a shorter path than the browser asked for.",
  "legend": [
    { "role": "frontend", "label": "the browser" },
    { "role": "build", "label": "the forwarding desk" },
    { "role": "backend", "label": "the two servers" }
  ],
  "nodes": [
    { "id": "browser", "label": "Browser", "sub": "page from localhost:4200", "role": "frontend", "x": 180, "y": 0, "w": 160, "h": 44 },
    { "id": "dev", "label": "dev server", "sub": "proxy.conf.json", "role": "build", "x": 190, "y": 130, "w": 140, "h": 48 },
    { "id": "api", "label": "Spring Boot", "sub": "port 8080", "role": "backend", "x": 0, "y": 290, "w": 140, "h": 44 },
    { "id": "notif", "label": "Express", "sub": "port 3001", "role": "backend", "x": 380, "y": 290, "w": 140, "h": 44 }
  ],
  "edges": [
    { "from": "browser", "to": "dev", "label": "/api/… and /notify/…", "mono": true, "step": 1 },
    { "from": "dev", "to": "api", "label": "/api/accounts/1", "mono": true, "step": 2 },
    { "from": "dev", "to": "notif", "label": "/notifications", "mono": true, "style": "accent", "step": 3 }
  ]
}
```

The Angular docs describe `pathRewrite` in the format of the proxy library they once used. Today's dev server runs on a tool called Vite, whose own option for this is a small function named `rewrite`; Angular converts the `pathRewrite` object into that function when it reads the file. You will meet either spelling in examples and an assistant may write either; both work here. And lesson 20's warning still holds: the desk reads the file only when it starts, so after editing it you stop and restart `npx nx serve ledger-web`.

:::worked Three versions of the file, one request
The office holds Alice's three December notices. The panel asks for `GET /notify/notifications?accountId=1`. What comes back with (a) only the `/api` rule, (b) a `/notify` rule without `pathRewrite`, (c) the full rule?

**Solution.** Follow the slip through the desk each time.

| File | Who answers | Path the office sees | What comes back |
|---|---|---|---|
| (a) only `/api` | the dev server itself | none | `200`, `text/html`: the app's own `index.html` |
| (b) `/notify` → 3001, no rewrite | Express | `/notify/notifications` | `404`, a problem document: "No route for GET /notify/notifications" |
| (c) the full rule | Express | `/notifications` | `200`, JSON: three notices, newest first |

That is what each one returned when we ran them on spare ports. Row (a) is the odd one. A path that matches no rule falls through to the dev server, and the dev server answers any unknown path with the app's page, because that is how a deep link such as `/accounts/1` works (lesson 21). Row (b) is a reply from the right building that found no such window.
:::

```diagram
{
  "figure": "42.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same request against three versions of the proxy file: only the last reaches a route that exists, and the first fails while reporting 200.",
  "look": "Look at panel (a): its answer box is red although the status is 200. The failure is in what came back, not in the status code.",
  "legend": [
    { "role": "frontend", "label": "request from the page" },
    { "role": "build", "label": "the forwarding desk" },
    { "role": "backend", "label": "Express" },
    { "role": "failure", "label": "wrong answer" }
  ],
  "panels": [
    { "title": "(a) no /notify rule", "spec": { "type": "boxes",
      "nodes": [
        { "id": "req", "label": "/notify/notifications", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "dev", "label": "dev server", "role": "build", "x": 225, "y": 0, "w": 100, "h": 44 },
        { "id": "ans", "label": "index.html", "sub": "200 text/html", "role": "failure", "mono": true, "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "req", "to": "dev" }, { "from": "dev", "to": "ans", "style": "accent" } ]
    } },
    { "title": "(b) /notify → :3001, no pathRewrite", "spec": { "type": "boxes",
      "nodes": [
        { "id": "req", "label": "/notify/notifications", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "dev", "label": "dev server", "role": "build", "x": 225, "y": 0, "w": 100, "h": 44 },
        { "id": "ans", "label": "Express", "sub": "404 no route", "role": "failure", "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "req", "to": "dev" }, { "from": "dev", "to": "ans", "style": "accent" } ]
    } },
    { "title": "(c) with \"^/notify\": \"\"", "spec": { "type": "boxes",
      "nodes": [
        { "id": "req", "label": "/notify/notifications", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "dev", "label": "dev server", "role": "build", "x": 225, "y": 0, "w": 100, "h": 44 },
        { "id": "ans", "label": "Express", "sub": "200 JSON array", "role": "backend", "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "req", "to": "dev" }, { "from": "dev", "to": "ans", "style": "accent" } ]
    } }
  ]
}
```

:::trap A 200 is not a successful call
Without the `/notify` rule, the desk answers `200` with the app's HTML, and the failure shows up one layer later, when the counter tries to read `<!doctype html>` as JSON and reports a parsing error. When a request "succeeds" with the wrong kind of content, look at the proxy file first, then restart the dev server.
:::

:::keyidea The routing label is the counter's, not the office's
The browser sees one door; the desk turns path prefixes into buildings. A prefix that only the counter uses must be removed by the rule that routes on it, so the office receives exactly the paths its own contract promises.
:::

:::yourturn Why not give Express a /notify prefix?
Instead of `pathRewrite`, someone proposes changing the office so its routes are `/notify/notifications` and `/notify/statements/…`. Name two things that would break or have to change.
---
(a) The office's contract. Lesson 40's contract declares /notifications and /statements/{accountId}; the routes would no longer match it, and every client printed from it would ask for the old paths. (b) The branch's messenger. Lesson 41's Java client calls port 3001 directly, with no desk in between, so it would start receiving 404s. The messenger logs those and carries on, so notices would silently stop arriving. The prefix belongs to the counter's side of the street, so it is removed where it was added.
:::

## The office's own slip pads: a second printed client

The desk can now carry a slip to the office. Something still has to write the slip. For the branch, lesson 29 solved this with the print shop: from the master template, ledger-api.yaml, a print run produces the counter's slip pads, the TypeScript project `libs/api-client`, with one ready-made service per group of operations (AccountsService, TransfersService and so on) and one interface per shape. The counter never types an address or a field name by hand.

The office has its own printed form: lesson 40 wrote notifications-api.yaml in libs/notifications-contract, and lessons 40 and 41 already ran two print jobs from it, the office's own models and the messenger's Java client. This lesson runs the third: a pad of the office's forms for the counter, a second Angular client in `libs/notifications-client`. It is made the honest way, by copying libs/api-client and pointing the copy at the other template. Here is the print job in the copy's project.json, the one target that differs in substance:

```json libs/notifications-client/project.json (the generate target)
"generate": {
  "executor": "nx:run-commands",
  "cache": true,
  "inputs": [
    "{workspaceRoot}/libs/notifications-contract/openapi/**/*",
    "{workspaceRoot}/openapitools.json",
    "{projectRoot}/.openapi-generator-ignore"
  ],
  "outputs": ["{projectRoot}/src/generated"],
  "options": {
    "parallel": false,
    "commands": [
      "npx openapi-generator-cli generate -g typescript-angular -i libs/notifications-contract/openapi/notifications-api.yaml -o libs/notifications-client/src/generated --ignore-file-override=libs/notifications-client/.openapi-generator-ignore --additional-properties=ngVersion=22.2.5,providedIn=root,withInterfaces=true,fileNaming=kebab-case,useSingleRequestParameter=true,supportsES6=true",
      "rm -f libs/notifications-client/src/generated/package.json libs/notifications-client/src/generated/README.md libs/notifications-client/src/generated/git_push.sh libs/notifications-client/src/generated/.gitignore libs/notifications-client/src/generated/.npmignore"
    ]
  }
}
```

Every line is lesson 29's, read the same way: run the typescript-angular generator on the template named after -i, write into src/generated, then delete the few files it writes that a workspace library does not want. Only the template and the output folder changed. The long list after --additional-properties is the same set of generator options as the first client; it is lookup, and the point is that both pads are printed the same way. Because the target is cached and its inputs are the office's template, Nx (lesson 35) remembers the last run and skips it until the template changes.

The rest of the copy is the same paperwork lesson 29 did for the first client, one line each:

- **An implicit dependency** on `notifications-contract`, so Nx draws the arrow from this pad to its template (lesson 35: Nx cannot see that a YAML file is read by a shell command).
- **Tags** `type:client` and `scope:web`, which lesson 38's house rules let a feature library import.
- **A `build` target that depends on `generate`**, because `feature-accounts` is a buildable library and lesson 36 showed that a buildable library may only import buildable ones.
- **An alias** `@ledger/notifications-client` in `tsconfig.base.json`, a line in `.gitignore` for the printed folder, and `"notifications-client"` beside `"api-client"` in the generate step that `ledger-web`'s build, serve and test wait for.

```diagram
{
  "figure": "42.5",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "The new library is a few copied configuration files and one folder that the print run rebuilds from the office's contract.",
  "look": "Look at the dashed folder: everything the panel imports lives there, and none of it is in git.",
  "legend": [
    { "role": "build", "label": "Nx project" },
    { "role": "infra", "label": "file or folder" },
    { "box": "dashed", "label": "generated, git-ignored" }
  ],
  "root": { "label": "notifications-client", "role": "build", "children": [
    { "label": "project.json", "sub": "generate, build", "role": "infra", "mono": true },
    { "label": "src/index.ts", "role": "infra", "mono": true },
    { "label": "src/generated/", "role": "infra", "mono": true, "dashed": true, "accent": true, "children": [
      { "label": "api/", "sub": "3 services", "role": "infra", "mono": true, "dashed": true },
      { "label": "model/", "sub": "6 models", "role": "infra", "mono": true, "dashed": true },
      { "label": "provide-api.ts", "role": "infra", "mono": true, "dashed": true },
      { "label": "variables.ts", "sub": "BASE_PATH", "role": "infra", "mono": true, "dashed": true }
    ] },
    { "label": "tsconfig*.json", "role": "infra", "mono": true }
  ] }
}
```

The office's contract has three groups of operations, so the pad has three services; the panel uses one, `NotificationsService`. The model `Notification` has the fields the office files (an id, the account, the type, the amount, the transfer's reference, the message and the time), and its amount is a string, as money is everywhere in Ledger since lesson 14.

:::yourturn Cached or not?
(a) Run `npx nx run notifications-client:generate --output-style=static` twice in a row. What does the second run print? (b) Now edit only the description text near the top of notifications-api.yaml and run it again. Cache hit or miss? (c) Which other print job in the workspace reacts to the same edit? Revert with `git checkout -- libs/notifications-contract/openapi/notifications-api.yaml`.
---
(a) "Nx read the output from the cache instead of running the command for 1 out of 1 tasks." The inputs (the template, `openapitools.json`, the ignore file) have the same fingerprint, so Nx puts `src/generated` back without starting the generator. (b) A miss. The fingerprint covers every byte of the YAML, not its meaning, so a description edit changes it and the generator runs again. When we tried it, the regenerated files were identical to the old ones: that description never reaches them. Nx fingerprints inputs, not outputs. (c) `notifications-contract:generate-ts` from lesson 40, which prints the office's own models from the same file. The messenger's Java client of lesson 41 follows too, through the server's implicit dependency on the contract.
:::

## Two address stamps with the same name

The pad must also know where to send its slips. Lesson 29 explained the **base path**: every printed service puts it in front of its paths, and by default it is the server address written in the contract. For the branch that default is port 8080, which the browser would refuse, so `app.config.ts` calls `provideApi('')` and every request stays relative, for the desk to forward.

The office's pad has the same problem with a different answer. Its default is port 3001 (the office contract's server line), which would be refused just the same. Its base path must be /notify, the routing label from the previous section, so that its requests start with /notify and reach the desk's new rule. So the app calls the second library's provide function with that prefix:

```ts apps/ledger-web/src/app/app.config.ts (excerpt)
import { provideApi } from '@ledger/api-client';
import { provideApi as provideNotificationsApi } from '@ledger/notifications-client';
// … in the providers list, after provideHttpClient(…):
    provideApi(''),                          // the branch's pad: relative /api/…, forwarded to :8080
    provideNotificationsApi('/notify'),      // the office's pad: /notify/…, forwarded to :3001
```

Both libraries export a function called `provideApi`, which is why the second import is renamed with `as`. That is a clash of names in one file, solved in one word. The real question is a different one. **If both functions store a base path, why does the second call not overwrite the first?**

To answer it, go back to lesson 19. The counter has its own manager, Angular's dependency injection: a panel asks for the accounts store and the manager hands over the one store. The store's class is the key the manager files it under. A base path is a plain string, and a string has no class of its own to serve as its key. For such values Angular lets you make a key object, an **`InjectionToken`**: an object whose only job is to be the label the manager files a value under. Each printed library makes one in a file called variables.ts:

```ts libs/notifications-client/src/generated/variables.ts (excerpt)
export const BASE_PATH = new InjectionToken<string>('basePath');
```

and its `provideApi('/notify')` tells the manager "file `'/notify'` under this key". `libs/api-client` has a `variables.ts` with exactly the same line.

Picture two keys cut by two different locksmiths, both with a paper tag that says "basePath". The tags are identical; the keys open different drawers. The string 'basePath' is the tag. The Angular docs say so: the description is "used only for debugging purposes, it should but does not need to be unique", and "ensure that you use the same instance of the InjectionToken in both the provider and the injection call." Each call to new InjectionToken produces a distinct object, each library's services ask for their own library's object, and so the two base paths never meet. In Python terms, two object() sentinels are different under is, even if you give them the same name.

```diagram
{
  "figure": "42.6",
  "type": "boxes",
  "width": 520,
  "caption": "app.config.ts fills two different tokens that share a description, so each printed service reads its own base path and neither call overwrites the other.",
  "look": "Look at the two token boxes: same label, different values. No arrow crosses from one library's token to the other library's service.",
  "legend": [
    { "role": "frontend", "label": "Angular code" },
    { "role": "neutral", "label": "injection token" }
  ],
  "nodes": [
    { "id": "cfg", "label": "app.config.ts", "role": "frontend", "mono": true, "x": 0, "y": 78, "w": 120, "h": 44 },
    { "id": "tokA", "label": "BASE_PATH", "sub": "api-client: ''", "role": "neutral", "mono": true, "x": 175, "y": 10, "w": 150, "h": 44 },
    { "id": "tokB", "label": "BASE_PATH", "sub": "notifications: '/notify'", "role": "neutral", "mono": true, "x": 175, "y": 146, "w": 150, "h": 44, "accent": true },
    { "id": "svcA", "label": "AccountsService", "role": "frontend", "mono": true, "x": 375, "y": 10, "w": 145, "h": 44 },
    { "id": "svcB", "label": "NotificationsService", "role": "frontend", "mono": true, "x": 365, "y": 146, "w": 155, "h": 44 }
  ],
  "edges": [
    { "from": "cfg", "to": "tokA" },
    { "from": "cfg", "to": "tokB" },
    { "from": "svcA", "to": "tokA", "style": "muted" },
    { "from": "svcB", "to": "tokB", "style": "muted" }
  ],
  "notes": [ { "x": 175, "y": 210, "w": 345, "text": "new InjectionToken('basePath') ran twice: two objects" } ]
}
```

:::trap The description is not the token
Two tokens made with the same description are two keys. That cuts both ways: providing one library's `BASE_PATH` never configures the other's services, and importing `BASE_PATH` from the wrong library gives the wrong value with no error at all. When an assistant injects it for you, check which package the import comes from.
:::

:::yourturn Forget the second provider
Commit first. Comment out `provideNotificationsApi('/notify')` in `app.config.ts`, run the app with both servers, and open Alice's account. (a) Which address does the Network tab show for the notifications request? (b) What does the panel show? (c) Do the course's tests notice? Restore with `git checkout -- apps/ledger-web/src/app/app.config.ts`.
---
(a) `http://localhost:3001/notifications?accountId=1`. With no value under its own key, the printed service falls back to the office contract's `servers` address, which is the default written in its `BaseService`. (b) The panel's error message. The request leaves the page's origin, Express sends no permission header, and the browser withholds the answer; the desk is never asked. This is lesson 29's Your turn again, on the second pad. (c) No. When we ran every web test with the line commented out, all of them passed: no spec loads `app.config.ts`, each one sets up its own providers, and the lesson's own spec provides `'/notify'` itself. Only the running app shows the mistake, which is why this exercise asks you to open the page. (We reasoned (a) and (b) from the printed code; (c) is a run.)
:::

## The notice tray: a board that asks the office

Now the panel itself. In the branch picture it is the notice tray on the counter: a place on Alice's account page where her notices from the office lie, with a button to fetch the latest. It is a component in `libs/web/feature-accounts`, next to the account page, called `NotificationsPanel`.

Lesson 24 built a similar thing for the history page: a board that asks again by itself whenever the question on it changes, `httpResource`. You hand it a function that produces a URL from signals; it fetches, keeps the answer in signals (the value, whether there is one, the error, whether it is loading), fetches again when the URL changes, and fetches again on `reload()`.

Lesson 24 parked a sibling: "rxResource: the same idea when the request comes from a method that returns an Observable". This panel needs the sibling, and the reason is the previous section. The printed NotificationsService already owns the URL. Its method `listNotifications({ accountId })` knows the path, the query parameter and the /notify base path, and it returns an Observable, lesson 20's "the reply will arrive later" object. Using httpResource here would mean typing the address into the panel by hand, the exact string the pad exists to own (and the lesson's check rejects it).

**`rxResource`** takes the same idea and swaps the URL for a method call. The Angular docs: "Like resource but uses an RxJS based loader which maps the request to an Observable of the resource's value" (RxJS is the library Observables come from).

You give it two functions. The first, `params`, reads the signals the request depends on. The second, `stream`, turns those params into an Observable. When anything the first one read changes, the second runs again and the previous request is cancelled. What comes out is exactly lesson 24's board.

```ts libs/web/feature-accounts/src/lib/notifications-panel.ts
import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { BASE_PATH, NotificationsService } from '@ledger/notifications-client';

@Component({
  selector: 'ledger-notifications-panel',
  imports: [DatePipe],
  templateUrl: './notifications-panel.html',
  styleUrl: './notifications-panel.css',
})
export class NotificationsPanel {
  /** The account whose notices we show. A signal input: when it changes, the resource below reloads. */
  readonly accountId = input.required<number>();

  /** The SECOND printed client: it talks to the notifications office. */
  private readonly notificationsApi = inject(NotificationsService);
  /** Its own base path ('/notify' in the app). The statement link needs the same prefix. */
  private readonly basePath = inject(BASE_PATH, { optional: true }) ?? '';

  /** The notice tray: asks the office again whenever accountId changes, or when reload() is called. */
  protected readonly notifications = rxResource({
    params: () => this.accountId(),
    stream: ({ params: accountId }) => this.notificationsApi.listNotifications({ accountId }),
  });

  /** This month's statement, served by Express as a file download. */
  protected readonly statementUrl = computed(() => {
    const month = new Date().toISOString().slice(0, 7); // "2026-12" (UTC), the format the contract asks for
    return `${this.basePath}/statements/${this.accountId()}?month=${month}`;
  });

  /** Notices arrive when OTHER people act; nothing here learns of it, so the user asks again. */
  protected refresh(): void {
    this.notifications.reload();
  }
}
```

Read it top to bottom with lesson 19 and 24 in mind. The account id is an input the account page hands in (lesson 19's panels receive their data the same way). The two inject lines ask the manager for the office's service and for the office's base path, under the office library's own key. The notifications field is the board. The statement URL is a computed, a board worked out from other boards; it belongs to the section on statements. The refresh method is the one place the panel tells the board to fetch.

There is one thing in it that does not appear anywhere else in the panel: a URL. The list has none, because the printed service owns it. The statement link has one, and the reason is in the section on statements.

The template follows lesson 24's order of states: the error first, then the value under the `hasValue()` guard (reading `value()` in the error state throws, which lesson 24 showed for real), and "loading" last.

```html libs/web/feature-accounts/src/lib/notifications-panel.html
<section class="notifications" aria-labelledby="notifications-title">
  <header>
    <h2 id="notifications-title">Notifications</h2>
    <button type="button" class="refresh" (click)="refresh()" [disabled]="notifications.isLoading()">Refresh</button>
  </header>

  @if (notifications.error()) {
    <p class="error" role="alert">Could not load notifications. Is the notifications service running on port 3001?</p>
  } @else if (notifications.hasValue()) {
    @for (notification of notifications.value(); track notification.id) {
      <article class="notification" [class.received]="notification.type === 'TRANSFER_RECEIVED'">
        <p class="message">{{ notification.message }}</p>
        <p class="meta">{{ notification.reference }} · {{ notification.occurredAt | date: 'medium' }}</p>
      </article>
    } @empty {
      <p class="hint">No notifications yet.</p>
    }
  } @else {
    <p class="status">Loading notifications…</p>
  }

  <p><a class="statement" [href]="statementUrl()" download>Download this month's statement</a></p>
</section>
```

The account page shows the tray with one line, under its history link: `<ledger-notifications-panel [accountId]="account.id" />`.

**Why does the panel use the printed service directly, with no adapter?** The branch's pad has adapters in front of it, such as AccountsApi (lesson 20 made it, lesson 29 put it over the printed service, lesson 36 moved it into the data-access library), because many pages share those calls and a store sits on them. One read-only list on one page does not justify a store, and lesson 38's rules allow a feature library to import a client library. A reasonable reviewer could ask for an adapter anyway; it would change nothing that runs.

```diagram
{
  "figure": "42.7",
  "type": "timeline",
  "width": 520,
  "caption": "Refresh keeps the old notices on screen while it asks again, a new account clears them at once, and a 502 leaves the tray in its error state without touching the rest of the page.",
  "look": "Look at the value() row at Refresh: no gap, the old list stays. At the account change it ends immediately, and after the 502 there is nothing to show.",
  "legend": [
    { "role": "frontend", "label": "normal state" },
    { "role": "failure", "label": "error state" }
  ],
  "rows": [
    { "label": "status()", "segments": [
      { "from": 0, "to": 1, "label": "loading", "role": "frontend" },
      { "from": 1, "to": 2, "label": "resolved", "role": "frontend" },
      { "from": 2, "to": 3, "label": "reloading", "role": "frontend" },
      { "from": 3, "to": 4, "label": "resolved", "role": "frontend" },
      { "from": 4, "to": 5, "label": "loading", "role": "frontend" },
      { "from": 5, "to": 6, "label": "error", "role": "failure", "accent": true }
    ] },
    { "label": "value()", "segments": [
      { "from": 1, "to": 4, "label": "Alice: 3 items", "role": "frontend" }
    ] }
  ],
  "ticks": [
    { "t": 0, "label": "open" }, { "t": 1, "label": "200" }, { "t": 2, "label": "Refresh" }, { "t": 3, "label": "200" },
    { "t": 4, "label": "acct 2" }, { "t": 5, "label": "502" }
  ]
}
```

:::keyidea The printed service owns the address; the resource owns the timing
`listNotifications({ accountId })` knows the path and the base path; `rxResource` knows when to call it and holds the answer as signals. The panel connects the two and contains no list URL, no `subscribe` and no loading flag of its own. Use `httpResource` when you own the URL, `rxResource` when a method that returns an Observable does.
:::

:::worked From Alice's transfer to Alice's tray
Alice's account page is open in one tab; from a second tab she sends 40.00 to Bob. When does the first tab's tray show it?

**Solution.** Follow the notice, with lesson 41's measured times.

| Step | What happens | The tray in the first tab |
|---|---|---|
| 1 | `POST /api/transfers` commits; the messenger posts two notices | unchanged |
| 2 | The office files both, 49 ms and 63 ms after the transfer | unchanged: nobody tells the browser |
| 3 | Alice presses Refresh: `reload()`, status `reloading` | old list stays on screen |
| 4 | `GET /notify/notifications?accountId=1` → the desk → `GET /notifications?accountId=1` | |
| 5 | The office answers with Alice's notices, newest first | "You sent 40.00 to account 2" on top |

The tray learned about the transfer at step 3, when Alice asked, not at step 2, when it happened.
:::

That gap is a design decision, and you should be able to name the alternatives when an assistant proposes one. Refresh is pull on demand: the counter asks when Alice asks. **Polling** calls `reload()` on a timer; every 5 seconds is 720 requests an hour per open tab, almost all of them answering "nothing new" for a customer who gets a few notices a day (round assumptions; the ratio is the point). Push reverses the direction: the browser keeps a connection open (server-sent events or a WebSocket, both lookup) and the office writes down it when a notice arrives. In the branch picture, push is a clerk from the office walking across the street with each notice. Ledger does not build it.

```diagram
{
  "figure": "42.8",
  "type": "compare",
  "width": 520,
  "caption": "Ledger pulls when Alice presses Refresh; push would reverse the arrow and is the honest alternative, not built here.",
  "look": "Look at who starts each arrow: on the left the tray asks, on the right the office would speak first.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Express" },
    { "line": "dashed", "label": "not built in Ledger" }
  ],
  "left": { "title": "(a) pull: Refresh", "spec": { "type": "boxes",
    "nodes": [
      { "id": "ui", "label": "NotificationsPanel", "role": "frontend", "mono": true, "x": 20, "y": 0, "w": 170, "h": 40 },
      { "id": "ex", "label": "Express", "role": "backend", "x": 20, "y": 120, "w": 170, "h": 40 }
    ],
    "edges": [ { "from": "ui", "to": "ex", "label": "GET on click" } ]
  } },
  "right": { "title": "(b) push: SSE or WebSocket", "spec": { "type": "boxes",
    "nodes": [
      { "id": "ui", "label": "NotificationsPanel", "role": "frontend", "mono": true, "x": 20, "y": 0, "w": 170, "h": 40 },
      { "id": "ex", "label": "Express", "role": "backend", "x": 20, "y": 120, "w": 170, "h": 40, "dashed": true }
    ],
    "edges": [ { "from": "ex", "to": "ui", "label": "on new item", "style": "dashed" } ]
  } }
}
```

:::tryit See the 40.00 arrive
Run three processes in three terminals: `npx nx serve notifications`, `npx nx serve ledger-api`, `npx nx serve ledger-web`. Log in as alice, open account 1 in one tab, and send 40.00 to account 2 from a second tab.

**Predict first.** What does the first tab's tray show before you press Refresh, and how many requests to `/notify/…` does one press cause?

**Where to look.** The first tab's developer tools, Network tab, filtered on "notify": nothing until the click, then one notifications request whose Request URL starts with `http://localhost:4200/notify/`, answering a JSON array with the new "You sent" notice first. Port 3001 never appears in the browser.
:::

:::yourturn Close the office
With the page open, stop the `notifications` process and press Refresh. (a) What status does the request get, and who writes it? (b) What does the tray show, and what still works on the page? (c) Which layer would you suspect first if a user reported "Could not load notifications"?
---
(a) `502 Bad Gateway`, as plain text, from the dev server: the desk could not reach port 3001 (measured). The office cannot answer; it is not running. (b) The error paragraph replaces the list; the balance, the deposit form and the history link are untouched, because only this board failed. Lesson 41 made the same promise on the server's side: a missing office never fails a transfer. (c) Not Spring: it is not on this path at all. First the Network tab (status and who answered), then whether the office's process is running on 3001, then the proxy file.
:::

## A statement is a file because one header says so

The office can do one more thing, which its contract has promised since lesson 40: `GET /statements/{accountId}?month=2026-12` answers one month of one account's notices as plain text, oldest first, with totals. This lesson writes that route in Express, in a new file under the office's routes folder, mounted next to the notifications route:

```ts apps/notifications/src/app.ts (excerpt)
  app.use('/notifications', notificationsRouter(store));
  app.use('/statements', statementsRouter(store));      // new, BEFORE the 404 middleware

  app.use(notFound);
  app.use(errorHandler);
```

Lesson 40 showed that the order of the app.use lines is the order a request travels: a router mounted after the 404 middleware would never be reached. The route itself is ordinary Express from lesson 40: read the path parameter and the query, check them by hand (the generated types vanish at run time), throw lesson 40's validation error for bad input so the error middleware writes a 400 problem document, then filter the store. The full file is in Your task. The two lines that make it a download are these:

```ts apps/notifications/src/routes/statements.ts (excerpt)
    res.attachment(`statement-${accountId}-${month}.txt`);          // Content-Disposition: attachment; filename=…
    res.type('text/plain').send(renderStatement(accountId, month, entries));
```

A **response header** is one of the labelled lines that travel above the body of a reply; lesson 33's ID card travels in one on the way in. The first line sets the header `Content-Disposition`. Its value "attachment" asks the browser to save the body as a file instead of showing it, and the filename part names the file. The second line sends the text.

Express's docs say the same in their own words: it "Sets the HTTP response Content-Disposition header field to 'attachment'. If a filename is given, then it sets the Content-Type based on the extension name via res.type(), and sets the Content-Disposition 'filename=' parameter." Here is the real reply, after we posted three notices for account 1 to the office with curl (that is why their references share one prefix, which real transfers never do):

```terminal
$ curl -si "localhost:4200/notify/statements/1?month=2026-12"     # through the desk
HTTP/1.1 200 OK
content-type: text/plain; charset=utf-8
content-disposition: attachment; filename=statement-1-2026-12.txt
content-length: 292

Ledger statement
Account: 1
Month:   2026-12

2026-12-13        -40.00  LDG-A373-1  You sent 40.00 to account 2
2026-12-13         -0.20  LDG-A373-2  You sent 0.20 to account 2
2026-12-13         +0.10  LDG-A373-3  You received 0.10 from account 2

Entries:  3
Sent:     40.20
Received: 0.10
```

The office contract shows the filename in quotes; Express writes it without them when the name is a plain word. Both forms are valid, and the lesson's test accepts either.

On the counter's side, the panel links to the statement with a plain anchor, the last line of its template. That is why the panel has one URL of its own. The printed statements service does have a method for it, but it returns the text as an Observable string in the page's memory, which the page would then have to wrap and offer for saving itself. An anchor lets the browser do the download. The anchor's `download` attribute asks the same thing from the page's side as the header does from the server's, and MDN adds the condition: "download only works for same-origin URLs". A /notify address is same-origin because of the desk.

```diagram
{
  "figure": "42.9",
  "type": "sequence",
  "width": 500,
  "caption": "Clicking the statement link is an ordinary visit that the desk forwards; one response header turns the reply into a saved file.",
  "look": "Look at message 4: the only difference between showing the text and saving it travels in a header, not in the body.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "build", "label": "the forwarding desk" },
    { "role": "backend", "label": "Express" },
    { "role": "infra", "label": "disk" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "br", "label": "Browser", "sub": "a download", "role": "frontend" },
    { "id": "dev", "label": "Desk", "sub": ":4200", "role": "build" },
    { "id": "ex", "label": "Express", "role": "backend" },
    { "id": "disk", "label": "Downloads", "role": "infra" }
  ],
  "messages": [
    { "from": "br", "to": "dev", "label": "/notify/statements/1", "mono": true, "step": 1 },
    { "from": "dev", "to": "ex", "label": "/statements/1", "mono": true, "step": 2 },
    { "from": "ex", "to": "ex", "label": "res.attachment()", "mono": true, "step": 3 },
    { "from": "ex", "to": "br", "label": "Content-Disposition", "style": "accent", "step": 4 },
    { "from": "br", "to": "disk", "label": "statement-1-2026-12.txt", "mono": true, "step": 5 }
  ]
}
```

The figure draws message 4 straight to the browser; it passes back through the desk like every reply.

## Adding money in whole cents

The statement's totals are the one piece of arithmetic in the office, and they meet a problem lesson 14 solved on the branch's side. A JavaScript number is a binary floating-point number, like Java's double: 0.10 + 0.20 prints 0.30000000000000004, and December's three amounts, added as numbers, give 40.300000000000004. Lesson 14 made the branch write money as exact digits, BigDecimal in Java and a string such as "40.00" on the wire, never as a rounded estimate. The office receives those strings, and it must keep them exact when it adds them up.

JavaScript has no BigDecimal, but it has **`BigInt`**: an integer of any size, written with an n after the digits (4000n is forty dollars in cents), the counterpart of Python's int. Money in whole cents is an integer, so the route turns each amount string into cents, adds integers, and turns the total back into a string:

```ts apps/notifications/src/routes/statements.ts (excerpt)
/** "40.00" → 4000n. Money is summed in whole cents (BigInt), never as a floating-point number. */
function toCents(amount: string): bigint {
  const [units = '0', cents = '00'] = amount.split('.');
  return BigInt(units) * 100n + BigInt(cents);
}

function fromCents(cents: bigint): string {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;   // BigInt division drops the remainder
}
```

`toCents` splits on the dot and never sees a fraction. `fromCents` divides by 100 for the units, takes the remainder for the cents, and pads the cents to two digits.

:::worked Totalling account 1's December
Trace the totals for the three notices above, oldest first. What are `sent` and `received` after each, and what do the totals print?

**Solution.** Each row adds one amount, converted by `toCents`.

| notice | `amount` | `toCents` | `sent` | `received` |
|---|---|---|---|---|
| LDG-A373-1, sent | `"40.00"` | `4000n` | `4000n` | `0n` |
| LDG-A373-2, sent | `"0.20"` | `20n` | `4020n` | `0n` |
| LDG-A373-3, received | `"0.10"` | `10n` | `4020n` | `10n` |

Converting 4020n back gives 40 units and 20 cents, printed "40.20"; converting 10n gives 0 units and 10 cents, printed "0.10". The statement printed `Sent: 40.20` and `Received: 0.10`, and the course's test checks exactly that.

One honest note: for these particular amounts, adding them as numbers and rounding with `toFixed(2)` would also print `40.20`, so the test alone does not force the cents. The reason to write it this way is the rule from lesson 14, which does not depend on getting lucky with the rounding.
:::

:::yourturn Edges of a month and of a number
(a) toCents("40.5") would return 4005n, that is 40.05. Why can that input never reach it? (b) Alice in Montreal (UTC−5 in December) opens her page at 20:00 on 31 December 2026. Which month does the statement link ask for, and what does the statement contain? (c) A notice's time is 2026-12-31T23:30:00Z. In which month's statement does it appear?
---
(a) Lesson 40's check on incoming notices accepts only amounts with exactly two decimals, and the branch always sends two (lesson 14). `toCents` relies on that check; it would be wrong without it. (b) 20:00 in Montreal is 01:00 UTC on 1 January, and the panel's toISOString() gives UTC, so the link asks for `2027-01` and the statement says "No entries for this month." The office contract defines the month as UTC ("Calendar month, YYYY-MM (UTC)"); computing it in Alice's time zone would be a contract change. (c) December: the filter compares the first seven characters of the UTC string, `2026-12`. In Montreal it was 18:30 on 31 December, which agrees.
:::

## What this arrangement does not do yet

Two gaps are worth naming, because you will be asked about both.

**The office has no guard.** The branch has checked Alice's card since lesson 32, and since lesson 34 the officer compares the name on the card with the owner of the account. Lesson 34 parked "the same ownership question in the notifications service, which checks no card at all yet"; here is where it bites. The office checks nothing. Bob, logged in or not, can open `/notify/notifications?accountId=1` and read Alice's notices, and the statement link, being a plain anchor, carries no card even when Alice clicks it (lesson 33's clip only clips slips that leave through `HttpClient`). Lesson 50 gives the office its own guard, who checks the same stamp, and moves the statement download onto `HttpClient` so the card goes with it.

**The second door exists only in development.** The desk is part of the dev server, and lesson 20 warned that the dev server is not part of the app. In lesson 45 Spring serves the counter's pages itself and there is no desk at all, so `/notify` would lead nowhere. Lesson 49 settles it the way real systems do: the browser talks to one backend, which forwards to or combines the services behind it, so the counter never learns that a second building exists.

One more thing is missing that you will feel the first time something goes wrong across both buildings: the branch's log and the office's log have nothing in common, so you cannot tell which office line belongs to which click. That is lesson 43.

## Your task

:::recipe Give the counter a notice tray
Work in `practice/`, in the IDE tab's terminal, from the workspace root (the folder that holds `nx.json`). Paths below start there.

1. Start the lesson (Build tab → Start lesson). It adds two specs, `apps/notifications/src/statements.lesson-42.spec.ts` and `libs/web/feature-accounts/src/lib/notifications-panel.lesson-42.spec.ts`, and updates the lesson-21 routing spec so that it also answers the panel's request. Until the client library exists, the web tests do not compile; that is expected.

2. Create the statement route, `apps/notifications/src/routes/statements.ts`:

   ```ts apps/notifications/src/routes/statements.ts
   import { Router } from 'express';
   import type { Notification } from '@ledger/notifications-contract';
   import { ValidationError } from '../middleware/errors.ts';
   import type { NotificationStore } from '../store.ts';

   const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

   /** "40.00" → 4000n. Money is summed in whole cents (BigInt), never as a floating-point number. */
   function toCents(amount: string): bigint {
     const [units = '0', cents = '00'] = amount.split('.');
     return BigInt(units) * 100n + BigInt(cents);
   }

   function fromCents(cents: bigint): string {
     return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
   }

   /** One month of one account's notifications as plain text, oldest first, with totals. */
   export function renderStatement(accountId: number, month: string, entries: Notification[]): string {
     const lines = [`Ledger statement`, `Account: ${accountId}`, `Month:   ${month}`, ''];
     if (entries.length === 0) {
       lines.push('No entries for this month.');
       return lines.join('\n') + '\n';
     }
     let sent = 0n;
     let received = 0n;
     for (const entry of entries) {
       const out = entry.type === 'TRANSFER_SENT';
       if (out) sent += toCents(entry.amount);
       else received += toCents(entry.amount);
       const signed = `${out ? '-' : '+'}${entry.amount}`.padStart(12);
       lines.push(`${entry.occurredAt.slice(0, 10)}  ${signed}  ${entry.reference}  ${entry.message}`);
     }
     lines.push('', `Entries:  ${entries.length}`, `Sent:     ${fromCents(sent)}`, `Received: ${fromCents(received)}`);
     return lines.join('\n') + '\n';
   }

   export function statementsRouter(store: NotificationStore): Router {
     const router = Router();

     // GET /statements/1?month=2026-12 — :accountId arrives in req.params as a string.
     router.get('/:accountId', (req, res) => {
       const { accountId: rawId } = req.params;
       const month = req.query['month'];
       const errors = [];
       if (!/^\d+$/.test(rawId) || Number(rawId) < 1) {
         errors.push({ field: 'accountId', message: 'accountId must be a positive integer' });
       }
       if (typeof month !== 'string' || !MONTH.test(month)) {
         errors.push({ field: 'month', message: 'month query parameter must look like 2026-12' });
       }
       if (errors.length > 0 || typeof month !== 'string') {
         throw new ValidationError(errors);
       }
       const accountId = Number(rawId);
       // occurredAt is an ISO-8601 UTC string, so "the month" is its first seven characters.
       const entries = store.findByAccount(accountId).filter((entry) => entry.occurredAt.startsWith(month)).reverse();

       // Content-Disposition: attachment tells the browser "save this as a file" instead of showing it.
       res.attachment(`statement-${accountId}-${month}.txt`);
       res.type('text/plain').send(renderStatement(accountId, month, entries));
     });

     return router;
   }
   ```

   The store returns newest first; `.reverse()` makes the statement oldest first.

3. Mount it in `apps/notifications/src/app.ts`: add `import { statementsRouter } from './routes/statements.ts';` with the other imports, and the line `app.use('/statements', statementsRouter(store));` directly after the `/notifications` line, before `app.use(notFound)`. Run `npx nx test notifications --output-style=static`: every spec, the new statements spec included, should pass.

4. Create the second client library by copying the first and renaming it. This command copies the seven configuration files of `libs/api-client` and swaps the names and the template:

   ```bash
   mkdir -p libs/notifications-client/src
   for f in .openapi-generator-ignore ng-package.json package.json project.json tsconfig.json tsconfig.lib.json tsconfig.lib.prod.json; do
     sed -e 's#api-contract/openapi/ledger-api.yaml#notifications-contract/openapi/notifications-api.yaml#g' \
         -e 's#api-contract#notifications-contract#g' \
         -e 's#api-client#notifications-client#g' \
         "libs/api-client/$f" > "libs/notifications-client/$f"
   done
   ```

   Open `libs/notifications-client/project.json` and compare its `generate` target with the listing in "The office's own slip pads": the template after `-i` and the first input must name `notifications-contract`, and `implicitDependencies` must be `["notifications-contract"]`.

5. Create the library's front door, `libs/notifications-client/src/index.ts`:

   ```ts libs/notifications-client/src/index.ts
   // The Angular client for the notifications office. src/generated is printed by
   // `nx run notifications-client:generate` and git-ignored: change the contract and print again.
   export * from './generated';
   ```

6. Add the paperwork, one line each:
   - in `.gitignore`, under the `libs/api-client/src/generated/` line: `libs/notifications-client/src/generated/`
   - in `tsconfig.base.json`, inside `"paths"`, under the `@ledger/api-client` line: `"@ledger/notifications-client": ["./libs/notifications-client/src/index.ts"],`
   - in `apps/ledger-web/project.json`, in each of the three `dependsOn` blocks that list `"api-client"` (the `build`, `serve` and `test` targets): change `"api-client"` to `"api-client", "notifications-client"`
   - in `libs/web/feature-accounts/package.json`, inside `peerDependencies`: `"@ledger/notifications-client": "0.0.1",` (lesson 39's dependency-checks lint rule demands that a library declare what it imports)

7. Print the pad twice: `npx nx run notifications-client:generate --output-style=static`, then the same again. The second run must say it read the output from the cache. Look at `libs/notifications-client/src/generated/api/notifications.service.ts` and find `listNotifications`.

8. In `apps/ledger-web/src/app/app.config.ts`, add `import { provideApi as provideNotificationsApi } from '@ledger/notifications-client';` with the other imports, and `provideNotificationsApi('/notify'),` in the providers list directly after `provideApi(''),`.

9. Add the `/notify` rule to `apps/ledger-web/proxy.conf.json`, so that the file is exactly the listing in "One door, two buildings". If the dev server is running, restart it.

10. Create the panel in `libs/web/feature-accounts/src/lib/`: `notifications-panel.ts` and `notifications-panel.html` exactly as listed in "The notice tray", and `notifications-panel.css` with this content (the class names are the ones the spec looks for; the colours are yours to change):

    ```css libs/web/feature-accounts/src/lib/notifications-panel.css
    .notifications header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
    }

    .notification {
      border-left: 3px solid #c8102e;
      margin: 0.5rem 0;
      padding: 0.25rem 0.75rem;
    }

    .notification.received {
      border-left-color: #1a7f4b;
    }

    .notification p {
      margin: 0;
    }

    .meta {
      color: #5a6472;
      font-size: 0.85rem;
    }
    ```

11. Put the tray on the account page. In `libs/web/feature-accounts/src/lib/account-detail-page.ts`, add `import { NotificationsPanel } from './notifications-panel';` and add `NotificationsPanel` to the component's `imports` list. In `account-detail-page.html`, directly under the "Transaction history →" line (inside the `@if (account(); as account)` block), add:

    ```html
    <ledger-notifications-panel [accountId]="account.id" />
    ```

12. Run `npx nx run-many -t test --exclude=ledger-api --output-style=static` (every web and notifications project should pass) and `npx nx run-many -t lint --output-style=static`.

13. Press **Check my work** (or, from the course folder, `npm run check -- 42`). The checks run the office's tests, delete and reprint the pad and look for the cache hit, read the proxy file, the library, `app.config.ts`, the panel and the account page, check the project graph for the new arrows, then run the web tests, lint and a build.
:::

## Takeaways

1. One door can front several buildings: each rule at the dev server's forwarding desk maps a path prefix to a server, and a prefix that only the browser uses, such as `/notify`, is removed with `pathRewrite` so the office receives the paths its contract promises.
2. A second contract gets a second printed client, made like the first; each printed library keys its base path with its own `InjectionToken`, and tokens are matched by object, never by their description, so `''` and `'/notify'` cannot collide.
3. The notice tray reads through the printed service with `rxResource` and refreshes only when asked; the statement is a file because of one header, `Content-Disposition: attachment`, and its totals are added in whole cents because money is never a floating-point number.

## Suggested reading

- [Angular CLI — ng serve](https://angular.dev/tools/cli/serve): the proxy section and the rule that changes to the file need a restart.
- [Vite — server.proxy](https://vite.dev/config/server-options): prefix matching and the `rewrite` function that `pathRewrite` becomes; useful when an assistant writes the Vite form.
- [openapi-generator — typescript-angular](https://openapi-generator.tech/docs/generators/typescript-angular): the options list behind the long `--additional-properties` line, lookup only.
- [Angular — InjectionToken](https://angular.dev/api/core/InjectionToken): why the description is a label and the object is the key.
- [Angular — rxResource](https://angular.dev/api/core/rxjs-interop/rxResource) and [Resources](https://angular.dev/guide/signals/resource): `params`, cancellation, `reload()` and the states in Figure 42.7.
- [Express 5 — res.attachment()](https://expressjs.com/en/5x/api/response/): the header it sets and how it derives the content type.
- [MDN — the a element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a): the `download` attribute and its same-origin condition.
