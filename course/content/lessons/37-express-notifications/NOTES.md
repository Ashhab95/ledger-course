# Lesson 37 — answer-key notes (P2)

**What the app can do after this lesson:** a SECOND process exists. `apps/notifications` is an Express 5 service written in TypeScript (ESM) with its own contract (`libs/notifications-contract/openapi/notifications-api.yaml`), its own in-memory data and its own port (3001). Nothing calls it yet — lesson 38 makes Spring call it, lesson 39 makes Angular read it.

## Start delta (`lesson-36-solution..lesson-37-start`, 2 new files, both course-owned)
- `apps/notifications/src/app.lesson-37.spec.ts` — supertest against `createApp()` (no port): health, 201 + `id`/`receivedAt`, filter by `accountId` newest first, 400 problem documents (bad fields, malformed JSON, bad query), 404 problem document, no `X-Powered-By`. **The spec fixes the app's public API: `export function createApp(): Express` in `src/app.ts`.**
- `apps/notifications/vitest.config.mts` — node environment, globals, `src/**/*.spec.ts` ("Vitest configured in the start delta if the generator cannot" — it cannot, see below).
- At the start state there is no `project.json`, so `npx nx test notifications` fails with `Cannot find project 'notifications'`.

## Solution delta
1. `libs/notifications-contract/openapi/notifications-api.yaml` — OpenAPI 3.0.3, server `http://localhost:3001`. Operations: `getHealth` (`GET /health`), `createNotification` (`POST /notifications`, 201 `Notification`, 400 problem), `listNotifications` (`GET /notifications?accountId=` required int64), `getStatement` (`GET /statements/{accountId}?month=YYYY-MM`, `text/plain` + `Content-Disposition`; **declared now, implemented in lesson 39** — until then it is a 404). Schemas: `Money` (`type: string, format: number`, same convention as the Ledger contract), `NotificationType` enum (`TRANSFER_SENT`, `TRANSFER_RECEIVED`), `NewNotification` (accountId, type, amount, reference, message, occurredAt — all required), `Notification` (= those + `id`, `receivedAt`; written flat, no `allOf`), `Health`, `FieldError`, `ProblemDetail` (copied from the Ledger contract, not `$ref`-ed across files: two services, two contracts, no shared file to version).
2. `libs/notifications-contract/project.json` — `validate` (`openapi-generator-cli validate -i …`) and `generate-ts` (cached; inputs `{projectRoot}/openapi/**/*` + `openapitools.json`; outputs `{projectRoot}/generated/ts`):
   ```
   npx openapi-generator-cli generate -g typescript-fetch -i libs/notifications-contract/openapi/notifications-api.yaml -o libs/notifications-contract/generated/ts --global-property models,modelDocs=false,supportingFiles=index.ts --additional-properties=withoutRuntimeChecks=true
   rm -f libs/notifications-contract/generated/ts/index.ts
   ```
   Result: ONE file, `generated/ts/models/index.ts`, with plain interfaces (`NewNotification`, `Notification`, `Health`, `FieldError`, `ProblemDetail`) and `NotificationType` as a const object + union type. Tags `type:contract`, `scope:shared`.
3. `.gitignore` += `libs/notifications-contract/generated/`; `tsconfig.base.json` path `@ledger/notifications-contract` → `./libs/notifications-contract/generated/ts/models/index.ts`.
4. `apps/notifications/` — `package.json` (`"type": "module"`), `tsconfig.json` (+ `.app`/`.spec`), `eslint.config.mjs`, `project.json`, `src/main.ts`, `src/app.ts`, `src/store.ts`, `src/routes/notifications.ts`, `src/middleware/errors.ts`.
5. `eslint.config.mjs` (root): ignore `**/generated/**`; two new depConstraints: `type:service → [type:contract]`, `scope:notifications → [scope:notifications, scope:shared]`. The app is tagged `type:service`, `scope:notifications`.

## The generator options, and why each one (all tried for real)
- `--global-property models` alone → one file per model, but every model starts with `import { mapValues, parseDate, parseDateTime, serializeDate, serializeDateTime } from '../runtime';` — and `runtime.ts` is a *supporting file* that `models` does not generate. The models do not compile. `occurredAt` is typed `Date` and each model drags `XxxFromJSON/ToJSON` converters.
- `--additional-properties=withoutRuntimeChecks=true` ("remove any runtime checks on the request and response payloads", `config-help -g typescript-fetch`) → pure interfaces, dates stay `string` (what is on the wire), no runtime import. In this mode the generator writes ALL models into `models/index.ts`, and that file is itself a supporting file → `supportingFiles=index.ts` is needed, which also emits a root `index.ts` containing `export * from './runtime'` (broken, no runtime) → the second command deletes it.
- `modelDocs=false` suppresses `docs/*.md`.
- The generated enum: `export const NotificationType = { TransferSent: 'TRANSFER_SENT', TransferReceived: 'TRANSFER_RECEIVED' } as const; export type NotificationType = typeof NotificationType[keyof typeof NotificationType];`.

## Deviation from CURRICULUM.md: the project is NOT created by `@nx/express:application` (D-P2M-01, B-P2M-01)
Tried in a scratch clone (own `node_modules` copy), Nx 24.0.5:
- `@nx/express:application` is a thin wrapper that calls `@nx/node:application` with **`bundler: 'webpack'` hard-coded** (`node_modules/@nx/express/dist/src/generators/application/application.js`) → it would install `@nx/webpack` (not preinstalled, D-012). It also "does not support --dry-run" (real message: `NOTE: This generator does not support --dry-run.`).
- `npx nx g @nx/node:application apps/notifications --framework=express --bundler=tsc …` → `The "tsc" bundler requires a TypeScript solution workspace (project references). This workspace uses tsconfig path aliases, which tsc does not rewrite in emitted JavaScript. Use "--bundler=rolldown" or "--bundler=esbuild" instead.`
- `… --bundler=esbuild --unitTestRunner=vitest` → files are written, then `npm install` fails: `npm error ERESOLVE unable to resolve dependency tree … Could not resolve dependency: peer vitest@"5.0.5" from @vitest/coverage-v8@5.0.5 … dev @vitest/coverage-v8@"~5.0.1" from the root project` (the generator adds `@vitest/coverage-v8 ~5.0.1`, the workspace has vitest 5.1.2), leaving a half-generated workspace (`NX Command failed: npm install`).
- `… --bundler=esbuild --unitTestRunner=none` → works, but adds 4 devDependencies (`@nx/esbuild 24.0.5`, `@types/node ^22.0.0`, `esbuild ^0.27.0` — a second esbuild next to Angular's 0.28.2, with an unapproved install script — and `tsx ^4.20.5`), a `@nx/js/tsx` plugin entry and an `@nx/esbuild:esbuild` targetDefault in `nx.json`, `.vscode/launch.json`, and a `project.json` with `build` (CommonJS, `bundle: false`, `generatePackageJson`), `prune-lockfile`, `copy-workspace-modules`, `prune`, and a `serve` inferred from a `#!/usr/bin/env tsx` shebang in `main.ts`. CommonJS output contradicts the lesson's "ESM + TypeScript".
- **So the answer key writes a ~40-line `project.json` by hand with three explicit `nx:run-commands` targets** that use only preinstalled tools — the same conclusion lesson 36 reached for Maven ("when explicit run-commands wins"). The lesson can show the generator command and its real failure as a GOTCHA / "why not the generator" box; the learner does not run it.

## The three targets (apps/notifications/project.json)
- `build` (cached, `dependsOn: ["^generate-ts"]`, outputs `dist/apps/notifications`): `npx tsc -p apps/notifications/tsconfig.app.json` (type-check only, `noEmit`) then `npx esbuild apps/notifications/src/main.ts --bundle --platform=node --format=esm --packages=external --outfile=dist/apps/notifications/main.mjs`. Real output: `dist/apps/notifications/main.mjs  5.1kb  ⚡ Done in 3ms`. `--packages=external` keeps `express` out of the bundle (resolved from `node_modules` at run time). Run it: `PORT=3001 node dist/apps/notifications/main.mjs`.
- `serve` (`continuous: true`): `node --watch apps/notifications/src/main.ts`. **Node 24 runs TypeScript directly** (type stripping; docs: "v24.12.0 Type stripping is now stable", "Stability: 2 - Stable"). No tsx, no ts-node. Consequences the learner must know (all from https://nodejs.org/docs/latest-v24.x/api/typescript.html): relative imports carry the real extension (`./app.ts`), only erasable syntax (no `enum`, no parameter properties → `erasableSyntaxOnly`), type imports must be `import type` (`verbatimModuleSyntax`), and **tsconfig `paths` are not read by Node** — which is fine here because everything imported from `@ledger/notifications-contract` is a type and is erased before Node resolves anything.
- `test` (cached): `npx vitest run --config apps/notifications/vitest.config.mts`. Real output: `Test Files 1 passed (1)  Tests 8 passed (8)  Duration 214ms`.
- `lint` is inferred by `@nx/eslint/plugin` from `apps/notifications/eslint.config.mjs` (callback to lesson 36).
- tsconfig: extends the base, then `target/lib es2023` (no DOM), `module esnext`, `moduleResolution bundler`, `types: ["node"]`, `strict`, `noEmit`, `allowImportingTsExtensions`, `verbatimModuleSyntax`, `erasableSyntaxOnly` (the Node docs recommend `module: nodenext` + `rewriteRelativeImportExtensions`; we keep the workspace's `bundler` resolution because the generated models import each other without extensions and esbuild produces the shipped file — say this once).

## Code shape (what the lesson walks through)
- `app.ts`: `createApp(store = new NotificationStore())` → `express()`, `app.disable('x-powered-by')`, `app.use(express.json())`, `GET /health`, `app.use('/notifications', notificationsRouter(store))`, `app.use(notFound)`, `app.use(errorHandler)`. The order IS the pipeline.
- `routes/notifications.ts`: `parseNewNotification(body: unknown): NewNotification` validates by hand and throws `ValidationError(errors)`; `const TYPES = ['TRANSFER_SENT', 'TRANSFER_RECEIVED'] as const satisfies readonly NotificationType[]` ties the runtime list to the generated enum type (rename a value in the YAML → regenerate → this line stops compiling; verified by reasoning about `satisfies`, not by a failing build run). `POST /` → `201` + stored notification; `GET /` parses `req.query['accountId']` (string | string[] | undefined) → 400 problem when unusable.
- `store.ts`: `NotificationStore` (`add(NewNotification): Notification` adds `id` and `receivedAt`; `findByAccount(id)` newest first; `size`).
- `middleware/errors.ts`: `ValidationError`, `notFound` (3-arg, after the routers), `errorHandler` (4-arg, last; `res.headersSent` → `next(err)`; `ValidationError` → 400 `…/validation-failed` with `errors[]`; errors with a 4xx `status` such as body-parser's → that status, type `…/bad-request`; everything else → 500 `…/internal-error`, logged). Problems are sent with `res.status(…).type('application/problem+json').json(problem)` (`res.json` keeps an already-set Content-Type).
- `main.ts`: `createApp().listen(port, (error?: Error) => …)` (PORT env, default 3001), SIGINT/SIGTERM → `server.close(() => process.exit(0))`.

## Exact HTTP exchanges (captured from the built bundle, `PORT=13901 node dist/apps/notifications/main.mjs`)
```
GET /health
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
{"status":"UP","notifications":0}

POST /notifications   Content-Type: application/json   {"accountId":1}
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json; charset=utf-8
{"type":"https://ledger.dev/problems/validation-failed","title":"Validation failed","status":400,"detail":"5 field(s) are invalid","instance":"/notifications","errors":[{"field":"type","message":"type must be one of TRANSFER_SENT, TRANSFER_RECEIVED"},{"field":"amount","message":"amount must be a money string like \"40.00\""},{"field":"reference","message":"reference must not be empty"},{"field":"message","message":"message must be 1 to 200 characters"},{"field":"occurredAt","message":"occurredAt must be an ISO-8601 date-time"}]}
```
(Response headers also carry `ETag`, `Date`, `Connection: keep-alive`, `Keep-Alive: timeout=5`; no `X-Powered-By`.) More exchanges through all three tiers are in the notes of lessons 38, 39 and 44.

## Real error the learner WILL hit (use as the GOTCHA)
With the project tagged but before the two depConstraints are added, `npx nx lint notifications` fails on every file that imports the generated types:
```
apps/notifications/src/app.ts
  2:1  error  A project without tags matching at least one constraint cannot depend on any libraries  @nx/enforce-module-boundaries
✖ 4 problems (4 errors, 0 warnings)
```
Lesson 35's `boundaries-shape` check also demands a constraint for every tag in use, so the two rules are required, not optional.

## Checks (6)
`contract-validate` · `generate-ts` (deletes the output, regenerates, second run must be a cache hit) · `service-shape` (contract paths/operationIds/schemas; target shape; generated folder git-ignored and untracked; alias; app targets + `dependsOn generate-ts`; tags; a source file imports `NewNotification` and `Notification` from the alias; no hand-written copies; `createApp` exported, `app.ts` does not `listen`; graph edge `notifications → notifications-contract`) · `vitest-lesson-37` (`nx test notifications`, then the lesson spec alone through the course-owned config) · `build-and-smoke` (`nx build notifications`, then `checks/smoke.mjs` starts the bundle on a free port, GET/POST/GET/404 over real HTTP, SIGTERM must stop it within 3 s, SIGKILL as safety net) · `lint`.
The smoke check requires `process.env.PORT` to be honoured and SIGTERM to be handled — both must be in the lesson's recipe/hints.

## Docs fetched live (2026-12-12)
- https://expressjs.com/en/guide/migrating-5.html — "In Express 5, the app.listen method will invoke the user-provided callback function (if provided) when the server receives an error event. In Express 4, such errors would be thrown."; "Request middleware and handlers that return rejected promises are now handled by forwarding the rejected value as an Error to the error handling middleware."; "The wildcard * must have a name … use /*splat instead of /*".
- https://expressjs.com/en/guide/error-handling.html — "error-handling functions have four arguments instead of three: (err, req, res, next)"; delegate to the default handler "when the headers have already been sent to the client" (`if (res.headersSent) return next(err)`).
- https://nodejs.org/docs/latest-v24.x/api/typescript.html — history table (stable in v24.12.0, no warning since v24.3.0), recommended tsconfig (`noEmit`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `rewriteRelativeImportExtensions`). Checked locally: `node file.ts` on v24.22.2 prints no warning.
- `npx openapi-generator-cli config-help -g typescript-fetch` (7.27.0): `withoutRuntimeChecks`, `stringEnums`, `importFileExtension`, `fileNaming`.
- NOT fetched: expressjs.com 5x API reference pages (`express.json`, `res.type`, `Router`), nx.dev node/express page, microservices.io — the writer must fetch before quoting. `res.json` keeping a preset Content-Type is verified by the real response above, not by a doc quote.

## Unverified / notes for the writer
- No async route handler exists yet (nothing awaits), so "Express 5 forwards rejected promises" is doc-quoted, not exercised by a test. Lesson 39's statements route is also synchronous.
- The event-loop vs thread-pool scaled analogy is the writer's to build; nothing was measured here.
- The service has **no authentication** (any caller can read any account's notifications). This is deliberate scope control and stays true to the end of the course; the lesson should say so in a GOTCHA (in production it would verify the same JWT or sit behind the gateway only).

## Lesson writing (2026-12-13)
- lesson.md (2,564 prose words, 7 figures: 37.1 Ledger map, 37.2 contract → three generated artefacts, 37.3 compare import type vs import under type stripping, 37.4 timeline Tomcat threads vs event loop, 37.5 stack middleware pipeline, 37.6 panels with/without error handler, 37.7 createApp's three callers), quiz.json (5), hints.json (3). Boxes: 4 keyidea, 3 worked, 5 yourturn, 2 trap, 1 tryit.
- Real output captured by the writer in a throwaway worktree at lesson-37-solution (Node 24.22.2): `node apps/notifications/src/main.ts` starts with no warning; all exchanges (201, 400 query, 404, malformed JSON → 400 `…/bad-request` with detail "Expected double-quoted property name in JSON at position 16 (line 1 column 17)").
- Break-it experiments (all reverted): without `app.use(errorHandler)` the malformed body → `400 text/html` page with stack trace (body-parser frames, absolute paths) and `{"accountId":1}` → `500 text/html`; `notFound` above the router → `404 "No route for POST /notifications"`; without `express.json()` → `400 "6 field(s) are invalid"`; `import` instead of `import type` in store.ts → `ERR_MODULE_NOT_FOUND: Cannot find package '@ledger/notifications-contract'` and tsc `TS1484 … verbatimModuleSyntax`; a one-line file with `enum` → `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX: TypeScript enum is not supported in strip-only mode`; relative import without `.ts` → `ERR_MODULE_NOT_FOUND`.
- Measurements (3 runs, M-series laptop, service from source): parseNewNotification + store.add 0.68–0.70 µs/call (200k calls); 1,000 sequential fetch POSTs 151–170 ms; 1,000 concurrent 131–242 ms; `ps -M` → 7 threads. Scaled table rows 3–4 (0.5 ms data-centre round trip, 5 ms disk query) are labelled round assumptions; arithmetic checked (150/0.7 ≈ 214 s ≈ 3.5 min; 500/0.7 ≈ 714 s ≈ 12 min; 5000/0.7 ≈ 7143 s ≈ 2 h).
- Docs fetched live: expressjs.com using-middleware (middleware definition, "left hanging", four arguments), routing ("mini-app"), 5x/api/express (express.json req.body undefined), migrating-5 (req.body undefined in 5 vs {} in 4), nodejs.org dont-block-the-event-loop (Event Loop + Worker Pool quote), Node 24 typescript page ("ignores tsconfig.json … paths …", "paths won't be transformed"), Spring Boot application properties (`server.tomcat.threads.max` = 200, "Maximum amount of worker threads"), openapi-generator typescript-fetch (`withoutRuntimeChecks`), microservices.io definition.
- Unverified (stated as such in the lesson): Express 5 forwarding rejected promises (no async handler exists).
- Validator: 0 errors, 0 warnings, links 10/10 ok. Render-check: passed at 2560×1440 and 1512×982, IDE open/closed, both themes.
