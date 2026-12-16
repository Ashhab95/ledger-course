---
id: "39"
slug: "39-statements-notifications-panel"
title: "Statements and a notifications panel through a second generated Angular client"
phase: 7
minutes: 90
concepts:
  - { name: "Angular CLI — ng serve: proxying to a backend server", url: "https://angular.dev/tools/cli/serve" }
  - { name: "Vite — server.proxy (what the Angular dev server uses underneath)", url: "https://vite.dev/config/server-options" }
  - { name: "openapi-generator — typescript-angular", url: "https://openapi-generator.tech/docs/generators/typescript-angular" }
  - { name: "Angular — InjectionToken", url: "https://angular.dev/api/core/InjectionToken" }
  - { name: "Angular — rxResource", url: "https://angular.dev/api/core/rxjs-interop/rxResource" }
  - { name: "Angular — Async reactivity with resources", url: "https://angular.dev/guide/signals/resource" }
  - { name: "Angular — httpResource", url: "https://angular.dev/guide/http/http-resource" }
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
prereqs: ["38", "37", "34", "26", "21", "17"]
figures: 7
---

:::questions
1. **One origin, two servers.** Every request the page makes goes to `localhost:4200`. `/api/accounts/1` is answered by Spring on port 8080 and `/notify/notifications?accountId=1` by Express on port 3001. Delete the one line `"^/notify": ""` from the proxy file and the second request comes back `404 No route for GET /notify/notifications`, from Express. Who was removing `/notify`, and why does the browser need that prefix at all?
2. **Two tokens called `basePath`.** Both generated client libraries export a function named `provideApi`, and both set a token created as `new InjectionToken<string>('basePath')`. `app.config.ts` calls `provideApi('')` and then the other one with `'/notify'`. Why does the second call not overwrite the first?
3. **A file, not a page.** `GET /notify/statements/1?month=2026-12` answers 292 bytes of plain text, and clicking the link saves `statement-1-2026-12.txt` instead of showing it. Which header does that? And why does the route add `"40.00"`, `"0.20"` and `"0.10"` as whole cents, when `Number` arithmetic gives `40.300000000000004` for the same three amounts?

*Write a guess down. The first answer is a switchboard you configured in lesson 17; the second, the difference between a name and an object; the third, one response header and a type that has no fractions.*
:::

Since lesson 38, Alice's committed 40.00 transfer to Bob makes Spring post two notifications to Express on port 3001, where nobody can see them without `curl`. The Angular app knows one backend, through one generated client (lesson 26) and one proxy rule (lesson 17). This lesson adds a second: a `/notify` proxy rule, a second generated client, a `NotificationsPanel` on the account page, and a statement download from a new Express route. After it, Alice reads "You sent 40.00 to account 2" in the app.

## The page can talk to one origin, so the dev server becomes a switchboard

Lesson 17 established the rule: a page from `localhost:4200` may read responses only from `localhost:4200` unless the other server sends CORS headers. Spring sends none, so the dev server forwards `/api/**` to port 8080. Express sends none either, so it gets a second rule:

```json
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

Each key is a path prefix: a request whose path starts with it goes to that `target`. Spring's routes really start with `/api`; Express's are `/notifications` and `/statements` (lesson 37's contract). `/notify` exists only in the browser, so the rule must remove it on the way out. **`pathRewrite`** maps a regular expression to a replacement; `"^/notify": ""` deletes the prefix. The dev server runs on Vite, whose option is a `rewrite` function; `@angular/build` converts `pathRewrite` into one when it loads the file (`src/utils/load-proxy-config.js`). The CLI docs add the rule you will forget once: "To apply changes made to your proxy configuration file, you must restart the `ng serve` process."

```diagram
{
  "figure": "39.1",
  "type": "boxes",
  "width": 520,
  "caption": "The browser sends every request to port 4200; the dev server picks a backend by the first path segment and, for /notify only, deletes that segment before forwarding.",
  "look": "Look at the two outgoing arrows: the left one carries the path unchanged, the right one, in crimson, carries a shorter path than the browser asked for.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "backend processes" }
  ],
  "nodes": [
    { "id": "browser", "label": "Browser", "sub": "page from localhost:4200", "role": "frontend", "x": 180, "y": 0, "w": 160, "h": 44 },
    { "id": "dev", "label": "ng serve", "sub": "proxy.conf.json", "role": "build", "mono": true, "x": 190, "y": 130, "w": 140, "h": 48 },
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

:::keyidea The prefix is a name for the browser, not for the backend
The browser sees one origin; the proxy turns path prefixes into processes. A prefix that only the browser uses must be removed by the rule that adds it. A hotel switchboard works the same way: guests dial "kitchen", and the operator connects the call without reading "kitchen" to the cook.
:::

:::worked Three proxy files, one request
Express holds Alice's three December notifications. What does `GET /notify/notifications?accountId=1` return with (a) no `/notify` rule, (b) the rule without `pathRewrite`, (c) the full rule?

**Solution.** Follow the path through each configuration.

| Config | Who answers | Path Express sees | Response |
|---|---|---|---|
| (a) only `/api` | the dev server itself | none | `200`, `Content-Type: text/html`, `<!doctype html>…` |
| (b) `/notify` → 3001 | Express | `/notify/notifications` | `404`, `application/problem+json`, `"No route for GET /notify/notifications"` |
| (c) with `pathRewrite` | Express | `/notifications` | `200`, `application/json`, three notifications, newest first |

That is what each returned when we ran them (on spare ports). Row (a) is the dangerous one: an unmatched path falls through to `index.html`, which the dev server serves for any deep link such as `/accounts/1`.
:::

```diagram
{
  "figure": "39.2",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same request against three proxy files: only the last one reaches a route that exists, and the first one fails with a 200.",
  "look": "Look at panel (a): its answer box is red although the status is 200. The failure is in the content type, not in the status code.",
  "legend": [
    { "role": "frontend", "label": "request from the page" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "Express" },
    { "role": "failure", "label": "wrong answer" }
  ],
  "panels": [
    { "title": "(a) no /notify rule", "spec": { "type": "boxes",
      "nodes": [
        { "id": "req", "label": "/notify/notifications", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "dev", "label": "ng serve", "role": "build", "mono": true, "x": 225, "y": 0, "w": 100, "h": 44 },
        { "id": "ans", "label": "index.html", "sub": "200 text/html", "role": "failure", "mono": true, "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "req", "to": "dev" }, { "from": "dev", "to": "ans", "style": "accent" } ]
    } },
    { "title": "(b) /notify → :3001, no pathRewrite", "spec": { "type": "boxes",
      "nodes": [
        { "id": "req", "label": "/notify/notifications", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "dev", "label": "ng serve", "role": "build", "mono": true, "x": 225, "y": 0, "w": 100, "h": 44 },
        { "id": "ans", "label": "Express", "sub": "404 no route", "role": "failure", "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "req", "to": "dev" }, { "from": "dev", "to": "ans", "style": "accent" } ]
    } },
    { "title": "(c) with \"^/notify\": \"\"", "spec": { "type": "boxes",
      "nodes": [
        { "id": "req", "label": "/notify/notifications", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "dev", "label": "ng serve", "role": "build", "mono": true, "x": 225, "y": 0, "w": 100, "h": 44 },
        { "id": "ans", "label": "Express", "sub": "200 JSON array", "role": "backend", "x": 370, "y": 0, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "req", "to": "dev" }, { "from": "dev", "to": "ans", "style": "accent" } ]
    } }
  ]
}
```

:::trap A 200 is not a successful call
Without the `/notify` rule the dev server answers `200` with the app's HTML, and the failure appears one layer later, when `HttpClient` cannot parse `<!doctype html>` as JSON. When a request "succeeds" with the wrong content, check the proxy file, then restart `ng serve`.
:::

:::yourturn Why not give Express a /notify prefix?
Instead of `pathRewrite`, someone proposes changing Express to `app.use('/notify/notifications', …)`. Name two things that would break or have to change.

---

(a) The contract. `notifications-api.yaml` declares `/notifications` and `/statements/{accountId}`; the Express routes would no longer match it, and every client generated from it would request the old paths. (b) Lesson 38's Java client. Spring calls `http://localhost:3001/notifications` directly, with no proxy in between, so it would start receiving 404s, which `TransferNotifier` logs and swallows: notifications would silently stop. The prefix belongs to the web tier's deployment, so it is stripped where it was added.
:::

## A second contract deserves a second generated client

The panel needs `GET /notifications?accountId=` and the contract's `Notification` type. Lesson 26 built this for the Ledger API: `api-client`, whose `generate` target runs the `typescript-angular` generator. The notifications contract gets a copy, `libs/notifications-client`, with a different input:

```json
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

(Excerpt of `libs/notifications-client/project.json`.) The rest repeats lesson 26 with one name changed: `implicitDependencies` on `notifications-contract`; tags `type:client` and `scope:web`, which lesson 35's rules let a feature import; a `build` target with `"dependsOn": ["generate"]`, because `feature-accounts` is buildable; an alias in `tsconfig.base.json`; a `.gitignore` line; and `"notifications-client"` beside `"api-client"` in `ledger-web`'s generate dependencies (Figure 39.3).

```diagram
{
  "figure": "39.3",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "The new library is four hand-written files and one folder the generate target rebuilds from the notifications contract.",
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

The contract's three tags became `NotificationsService`, `StatementsService` and `HealthService`; the models sit under `model/`, and `Notification.amount` is a `string`, as money is everywhere in Ledger.

:::yourturn Cached or not?
(a) Run `npx nx run notifications-client:generate --output-style=static` twice in a row. What does the second run print? (b) Now edit only the `description` text under `info:` in `notifications-api.yaml` and run it again. Cache hit or miss? (c) Which other generate target in the workspace reacts to the same edit, and why? Revert with `git checkout -- libs/notifications-contract/openapi/notifications-api.yaml`.

---

(a) "Nx read the output from the cache instead of running the command for 1 out of 1 tasks." The inputs (contract, `openapitools.json`, the ignore file) have the same hash, so Nx restores `src/generated` without starting Java. (b) A miss: the input is every byte of the YAML, not its meaning, so a description edit changes the hash and the generator runs again. When we tried it, the regenerated files were identical to the old ones: the multi-line `info.description` never reaches them. Nx hashes inputs, not outputs. (c) `notifications-contract:generate-ts` from lesson 37, which generates the Express server's models from the same file. Lesson 38's Java client follows it too, through `ledger-api`'s implicit dependency on `notifications-contract`.
:::

## Two tokens called basePath are two tokens

Both generated libraries contain a `variables.ts` and a `provide-api.ts`. Here are the notifications client's, as generated:

```typescript
// libs/notifications-client/src/generated/variables.ts (excerpt)
export const BASE_PATH = new InjectionToken<string>('basePath');

// libs/notifications-client/src/generated/provide-api.ts (excerpt)
export function provideApi(configOrBasePath: string | ConfigurationParameters): EnvironmentProviders {
    return makeEnvironmentProviders([
        typeof configOrBasePath === "string"
            ? { provide: BASE_PATH, useValue: configOrBasePath }    // ← THIS library's BASE_PATH
            : { provide: Configuration, useValue: new Configuration({ ...configOrBasePath }) },
    ]);
}
```

`libs/api-client` has the same two files. An **`InjectionToken`** is the key under which Angular's injector stores a value that has no class of its own, such as a string. The important word in its docs is "instance":

:::docs https://angular.dev/api/core/InjectionToken
The description is "used only for debugging purposes, it should but does not need to be unique". "Ensure that you use the same instance of the InjectionToken in both the provider and the injection call."
:::

So `'basePath'` is a label on the key, not the key. Each library's `new InjectionToken(…)` produces a distinct object, and each generated service asks for its own; in Python terms, two `object()` sentinels with the same repr are still different under `is`. The app imports both functions, renaming one:

```typescript
import { provideApi } from '@ledger/api-client';
import { provideApi as provideNotificationsApi } from '@ledger/notifications-client';
// … in appConfig.providers, after provideHttpClient(withInterceptors([authInterceptor])):
    provideApi(''),                          // ← Ledger API: relative /api/…, proxied to :8080
    provideNotificationsApi('/notify'),      // ← notifications: /notify/…, proxied to :3001
```

```diagram
{
  "figure": "39.4",
  "type": "boxes",
  "width": 520,
  "caption": "app.config.ts fills two different tokens that share a description, so each generated service reads its own base path and neither call overwrites the other.",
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
Two `new InjectionToken('basePath')` calls are two keys. It cuts both ways: providing one library's `BASE_PATH` never configures the other's services, and importing `BASE_PATH` from the wrong library gives the wrong value with no error.
:::

:::yourturn Forget the second provider
Commit first. Comment out `provideNotificationsApi('/notify')` in `app.config.ts`, serve the app with both backends running and open Alice's account. (a) Which URL does the Network tab show for the notifications request? (b) What does the panel show? (c) Does any course spec fail? Why or why not? Restore with `git checkout -- apps/ledger-web/src/app/app.config.ts`.

---

(a) `http://localhost:3001/notifications?accountId=1`. With no value for its `BASE_PATH`, the generated `BaseService` falls back to `protected basePath = 'http://localhost:3001'`, the contract's `servers` URL. (b) The error paragraph: the request leaves the page's origin, Express sends no `Access-Control-Allow-Origin`, and the browser withholds the response. This is lesson 26's Your turn, repeated on the second client. (c) None: when we ran `npx nx run-many -t test` with the line commented out, all seven projects passed. No spec loads `app.config.ts`; each builds its own `TestBed` providers. `app.routes.lesson-18.spec.ts` does expect `/notify/notifications` once the account page has loaded, but since the lesson-39 start tag it calls `provideNotificationsApi('/notify')` itself. Only the running app shows the mistake, which is why this exercise asks you to open the page.
:::

## The panel asks the generated service, never a URL

Lesson 21's `httpResource` takes a URL or request object; using it here would mean writing `/notify/notifications` by hand, the string the generated service owns (the check rejects it). The panel has a method returning an `Observable`, `listNotifications({ accountId })`, and the resource for that is **`rxResource`** from `@angular/core/rxjs-interop`: "Like `resource` but uses an RxJS based `loader` which maps the request to an `Observable` of the resource's value", stable since Angular 22.0. When its tracked `params` change, `stream` runs again and the previous request is cancelled; the outcome comes back as lesson 21's signals and `reload()`.

```typescript
@Component({
  selector: 'ledger-notifications-panel',
  imports: [DatePipe],
  templateUrl: './notifications-panel.html',
  styleUrl: './notifications-panel.css',
})
export class NotificationsPanel {
  readonly accountId = input.required<number>();                        // ← signal input from the account page

  private readonly notificationsApi = inject(NotificationsService);     // ← the SECOND generated client
  private readonly basePath = inject(BASE_PATH, { optional: true }) ?? ''; // ← its own token: '/notify'

  protected readonly notifications = rxResource({
    params: () => this.accountId(),                                     // ← tracked: a new id reloads
    stream: ({ params: accountId }) => this.notificationsApi.listNotifications({ accountId }),
  });

  protected readonly statementUrl = computed(() => {
    const month = new Date().toISOString().slice(0, 7);                 // ← "2026-12", in UTC
    return `${this.basePath}/statements/${this.accountId()}?month=${month}`;
  });

  protected refresh(): void {
    this.notifications.reload();                                        // ← same request again
  }
}
```

(Excerpt of `notifications-panel.ts` without imports and doc comments.) `BASE_PATH` comes from `@ledger/notifications-client`, so the link and the list share one prefix. The panel uses the generated service directly, without lesson 26's `data-access` adapter: one read-only list does not justify a store, and `type:feature → type:client` is allowed. The account page adds `<ledger-notifications-panel [accountId]="account.id" />`, and the template follows lesson 21's order of states:

```html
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
```

(Excerpt of `notifications-panel.html`; the header with the Refresh button and the statement link are left out.)

```diagram
{
  "figure": "39.5",
  "type": "timeline",
  "width": 520,
  "caption": "Refresh keeps the old list on screen while it asks again, a new account clears it at once, and a 502 leaves the panel in its error state without touching the rest of the page.",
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

:::keyidea The generated service owns the URL; the resource owns the timing
`listNotifications({ accountId })` knows the path and base path; `rxResource` knows when to call it and exposes the answer as signals. The panel connects the two and contains no URL, no `subscribe` and no loading flag.
:::

:::worked From Alice's transfer to Alice's panel
Alice's account page is open; she sends 40.00 to Bob from another tab. When does her panel show it?

**Solution.** Follow the notification, with lesson 38's measured times.

| Step | What happens | Panel |
|---|---|---|
| 1 | `POST /api/transfers` commits; Spring's `TransferNotifier` posts two `NewNotification`s | unchanged |
| 2 | Express stores both; `receivedAt` is 49 ms and 63 ms after `occurredAt` | unchanged: nobody tells the browser |
| 3 | Alice presses Refresh: `reload()`, status `reloading` | old list stays |
| 4 | `GET /notify/notifications?accountId=1` → proxy → `GET /notifications?accountId=1` | |
| 5 | Express answers `findByAccount(1)`, newest first | "You sent 40.00 to account 2" on top |

The panel learned about the transfer at step 3, when Alice asked, not at step 2, when it happened.
:::

That gap is a design decision. Refresh is **pull on demand**. **Polling** calls `reload()` on a timer: every 5 seconds is 720 requests an hour per open tab, nearly all answering "nothing new" for a customer with a few notifications a day (round assumptions; the ratio is the point). **Push** reverses the direction: the browser holds a connection open (server-sent events or a WebSocket) and Express writes when something arrives. Ledger does not build it (Figure 39.6).

```diagram
{
  "figure": "39.6",
  "type": "compare",
  "width": 520,
  "caption": "Ledger pulls when the user presses Refresh; push would reverse the arrow and is the honest alternative, not built here.",
  "look": "Look at who starts each arrow: on the left the panel asks, on the right Express would speak first.",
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
Run three processes: `npx nx serve notifications`, `npx nx serve ledger-api`, `npx nx serve ledger-web`. Log in as `alice`, open account 1 in one tab, and send 40.00 to account 2 from a second tab.

**Predict first.** What does the first tab's panel show before you press Refresh, and how many requests to `/notify/…` does pressing it cause?

**Where to look.** The first tab's Network tab, filtered on `notify`: nothing until the click, then one `notifications?accountId=1` whose Request URL starts with `http://localhost:4200/notify/`, answering a JSON array with the new `TRANSFER_SENT` first. Port 3001 never appears in the browser.
:::

:::yourturn Stop the second backend
With the page open, stop the `notifications` process and press Refresh. (a) What status does the request get, and from whom? (b) What does the panel show, and what still works on the page? (c) Which test in `notifications-panel.lesson-39.spec.ts` stands for this situation?

---

(a) `502 Bad Gateway`, `Content-Type: text/plain`, from the dev server: its proxy could not connect to port 3001 (measured). (b) The error paragraph replaces the list; the balance, the deposit form and the history link are untouched, because only this resource failed. Lesson 38 made the same promise on the server side: a missing notifications service never fails a transfer. (c) "shows an error state when the notifications service is down — without breaking the page", which flushes `'Bad Gateway'` with status 502.
:::

## A statement is a file because one header says so

The contract has declared `GET /statements/{accountId}?month=` since lesson 37 with a `text/plain` response and a `Content-Disposition` header; this lesson implements it. The route reuses the store and lesson 37's `ValidationError`:

```typescript
router.get('/:accountId', (req, res) => {
  const { accountId: rawId } = req.params;                             // ← a string: "1"
  const month = req.query['month'];
  const errors = [];
  if (!/^\d+$/.test(rawId) || Number(rawId) < 1) {
    errors.push({ field: 'accountId', message: 'accountId must be a positive integer' });
  }
  if (typeof month !== 'string' || !MONTH.test(month)) {               // ← /^\d{4}-(0[1-9]|1[0-2])$/
    errors.push({ field: 'month', message: 'month query parameter must look like 2026-12' });
  }
  if (errors.length > 0 || typeof month !== 'string') {
    throw new ValidationError(errors);                                 // ← 400 problem+json (lesson 37)
  }
  const accountId = Number(rawId);
  const entries = store.findByAccount(accountId).filter((entry) => entry.occurredAt.startsWith(month)).reverse();

  res.attachment(`statement-${accountId}-${month}.txt`);               // ← Content-Disposition: attachment
  res.type('text/plain').send(renderStatement(accountId, month, entries));
});
```

(Excerpt of `routes/statements.ts`; `app.ts` mounts it with `app.use('/statements', statementsRouter(store))` before the 404 middleware.) `findByAccount` returns newest first; `.reverse()` makes the statement oldest first. Express 5's docs: `res.attachment` "Sets the HTTP response `Content-Disposition` header field to 'attachment'. If a `filename` is given, then it sets the `Content-Type` based on the extension name via `res.type()`, and sets the `Content-Disposition` 'filename=' parameter." The real response, after we POSTed three notifications for account 1 to Express with `curl` (hence references that share one prefix, which real transfers never do):

```text
$ curl -si "/notify/statements/1?month=2026-12"     # through the dev server (spare ports on our machine)
HTTP/1.1 200 OK
content-type: text/plain; charset=utf-8
content-disposition: attachment; filename=statement-1-2026-12.txt
content-length: 292

$ curl -s "/statements/1?month=2026-12"             # straight to Express: the body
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

The panel links to it with a plain `<a class="statement" [href]="statementUrl()" download>`, not the generated `StatementsService.getStatement()`, which returns `Observable<string>`: the file in JavaScript memory, to be wrapped in a `Blob` before saving. The anchor lets the browser stream it to disk. MDN: "`download` only works for same-origin URLs", and `/notify/statements/1` is same-origin thanks to the proxy.

```diagram
{
  "figure": "39.7",
  "type": "sequence",
  "width": 500,
  "caption": "Clicking the statement link is an ordinary navigation that the proxy forwards; one response header turns the reply into a saved file.",
  "look": "Look at message 4: the only difference between showing the text and saving it travels in a header, not in the body.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "Express" },
    { "role": "infra", "label": "disk" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "br", "label": "Browser", "sub": "a download", "role": "frontend" },
    { "id": "dev", "label": "ng serve", "role": "build", "mono": true },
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

:::keyidea The header decides between page and file
The body is the same text whether the browser shows it or saves it. `Content-Disposition: attachment; filename=…` asks for a download and names the file; the `download` attribute asks the same from the page's side.
:::

The totals are computed in whole cents. A JavaScript `number` is binary floating point: `0.10 + 0.20` prints `0.30000000000000004`, and December's three amounts add to `40.300000000000004`. The route never converts money to `number`:

```typescript
/** "40.00" → 4000n. Money is summed in whole cents (BigInt), never as a floating-point number. */
function toCents(amount: string): bigint {
  const [units = '0', cents = '00'] = amount.split('.');
  return BigInt(units) * 100n + BigInt(cents);                         // ← 40n * 100n + 0n
}

function fromCents(cents: bigint): string {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;   // ← BigInt division truncates
}
```

A **`BigInt`** (the `n` suffix) is JavaScript's arbitrary-precision integer, the counterpart of Python's `int`; Java uses `BigDecimal(19,4)` for the same purpose (lesson 11).

:::worked Totalling account 1's December
Trace `renderStatement` for the three entries above, oldest first. What are `sent` and `received` after each, and what does `fromCents` print?

**Solution.** `toCents` splits on the dot and never sees a fraction.

| entry | `amount` | `toCents` | `sent` | `received` |
|---|---|---|---|---|
| LDG-A373-1, SENT | `"40.00"` | `4000n` | `4000n` | `0n` |
| LDG-A373-2, SENT | `"0.20"` | `20n` | `4020n` | `0n` |
| LDG-A373-3, RECEIVED | `"0.10"` | `10n` | `4020n` | `10n` |

`fromCents(4020n)` is `40n` and `20n` → `"40.20"`; `fromCents(10n)` is `0n` and `"10"` → `"0.10"`. The statement printed `Sent: 40.20` and `Received: 0.10`, and the course spec checks exactly `Sent:\s+40\.20`.
:::

:::yourturn Edges of a month and of a number
(a) `toCents("40.5")` would return `4005n`, i.e. 40.05. Why can that input never reach it? (b) Alice in Montreal (UTC−5 in December) opens her page at 20:00 on 31 December 2026. Which `month` does the link ask for, and what will the statement contain? (c) Bob's notification has `occurredAt` `2026-12-31T23:30:00Z`. In which month's statement does it appear?

---

(a) Lesson 37's `POST /notifications` validator only accepts amounts matching `/^\d+\.\d{2}$/`, so every stored amount has exactly two decimals; `toCents` depends on that check. (b) 20:00 EST is 01:00 UTC on 1 January, and `toISOString()` is UTC, so the link asks for `2027-01`: a statement that says "No entries for this month." The contract defines the month as UTC ("Calendar month, YYYY-MM (UTC)"); a fix would compute the month in the user's time zone and let the server convert, which changes the contract. (c) December: the filter is `occurredAt.startsWith('2026-12')` on the UTC string, even though it was 18:30 on 31 December in Montreal, which agrees.
:::

One honest gap remains: Express verifies no identity (and a plain link carries no JWT anyway), so Bob can open `/notify/notifications?accountId=1`. A real deployment would verify the token and the owner in Express, as lesson 31 did in Spring. Lesson 44 follows one transfer through all three tiers with a correlation id.

## Your task

:::recipe
The start tag added the two lesson-39 specs and edited the lesson-18 routing spec, so `ledger-web`'s tests do not compile until the client exists.
1. **Express route:** create `apps/notifications/src/routes/statements.ts` (validation → `ValidationError`, filter by UTC month, oldest first, totals in BigInt cents, `res.attachment(\`statement-${accountId}-${month}.txt\`)`, `text/plain`); mount it in `app.ts` with `app.use('/statements', statementsRouter(store))` before `notFound`.
2. **Client library:** copy `libs/api-client/`'s config files to `libs/notifications-client/`, rename, point `-i` and the first input at the notifications contract, set `implicitDependencies: ["notifications-contract"]`; `src/index.ts` is `export * from './generated';`.
3. **Wire it:** `.gitignore` += `libs/notifications-client/src/generated/`; `tsconfig.base.json` paths += `"@ledger/notifications-client": ["./libs/notifications-client/src/index.ts"]`; `apps/ledger-web/project.json`: add `"notifications-client"` to the `generate` dependsOn of `build`, `serve` and `test`; `libs/web/feature-accounts/package.json` peerDependencies += `"@ledger/notifications-client": "0.0.1"`.
4. **Generate:** `npx nx run notifications-client:generate`, twice (the second is a cache hit).
5. **Provide and proxy:** `app.config.ts` imports `provideApi as provideNotificationsApi` and adds `provideNotificationsApi('/notify')` after `provideApi('')`; `proxy.conf.json` gets the `/notify` rule with `pathRewrite`. Restart `ng serve`.
6. **Panel:** `notifications-panel.ts|.html|.css` in `libs/web/feature-accounts/src/lib/` as listed (`rxResource` over `listNotifications`, Refresh → `reload()`, classes `notification`, `received`, `error`, `refresh`, `statement`); import it in `AccountDetailPage` and add `<ledger-notifications-panel [accountId]="account.id" />` under the history link.
7. Press **Check my work** (or `npm run check -- 39 --repo practice`).
:::

Checked on the answer key: `statements.lesson-39` → 6 passed; `notifications-panel.lesson-39` → 7 passed; the second `generate` printed "Nx read the output from the cache instead of running the command for 1 out of 1 tasks."

:::answers
1. The dev server's proxy, through `"pathRewrite": { "^/notify": "" }`. The page may read only its own origin, so both backends hide behind `localhost:4200` and the prefix tells them apart; Express's routes have no prefix, so without the rewrite it answers 404.
2. They are different tokens. Each library runs its own `new InjectionToken('basePath')`, Angular compares tokens by instance, and each generated service injects only its own.
3. `Content-Disposition: attachment; filename=statement-1-2026-12.txt`, set by `res.attachment(…)`, with the same-origin `download` attribute. The amounts are `BigInt` cents because `number` is binary floating point; `4000n + 20n` is exactly `4020n`.

*Name your backends in the browser, your tokens by object, and your money in cents.*
:::

## Takeaways

1. One origin can front several backends: each proxy rule maps a path prefix to a process, and a browser-only prefix is removed with `pathRewrite`. Restart `ng serve` after editing the file.
2. A second contract gets a second generated client with its own Nx `generate` target, alias and `provideApi`; injection tokens are compared by instance, so two `BASE_PATH`s with the same description never collide.
3. Read through the generated service with `rxResource` and `reload()`, and serve files with `Content-Disposition: attachment`; compute money totals in integer cents, never in `number`.

## Suggested reading

- [Angular CLI — ng serve](https://angular.dev/tools/cli/serve): the proxy section, `proxyConfig`, and the restart rule quoted above.
- [Vite — server.proxy](https://vite.dev/config/server-options): prefix matching and the `rewrite` function that `pathRewrite` becomes.
- [openapi-generator — typescript-angular](https://openapi-generator.tech/docs/generators/typescript-angular): lesson 26's options.
- [Angular — InjectionToken](https://angular.dev/api/core/InjectionToken): why the description is a label and the instance is the key.
- [Angular — rxResource](https://angular.dev/api/core/rxjs-interop/rxResource) and [Resources](https://angular.dev/guide/signals/resource): `params`, cancellation, `reload()` and the status values in Figure 39.5.
- [Angular — httpResource](https://angular.dev/guide/http/http-resource): lesson 21's tool, right when you own the URL.
- [Express 5 — res.attachment()](https://expressjs.com/en/5x/api/response/): the header it sets and how it derives `Content-Type`.
- [MDN — the a element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a): the `download` attribute and its same-origin condition.
