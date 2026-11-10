# DECISIONS — choices made autonomously (newest at the bottom)

Each entry: the question I would have asked, the choice, and why. Read with PROGRESS.md and CLAUDE.md on resume.

## D-001 Node runtime: install Node 24 LTS via nvm (keep Homebrew Node 23 untouched)
- **Context:** machine had Node 23.11 (Homebrew; odd-numbered, non-LTS). Angular CLI 22.2.6 declares `engines.node: ^22.22.3 || ^24.15.0 || >=26.0.0`, so Node 23 is unsupported. The user's own START_HERE.md says "want Node LTS".
- **Choice:** `nvm install 24` (v24.22.2, "Krypton" LTS) and `nvm alias default 24`. Homebrew's node is left installed. All course scripts carry a guard that re-execs under nvm's Node 24 if an unsupported Node is detected, so `npm start` works even if Homebrew's node wins the PATH race in a fresh shell.
- **Why not Node 26:** nvm lists v26.13.0 as "Latest LTS: Lithium" but Nx/Angular tooling ecosystems typically lag a new LTS by months; 24 is the safe, fully supported line.

## D-002 Java: compile for release 21, run on Homebrew OpenJDK 25.0.2 (no sudo, no new install)
- **Context:** `/usr/bin/java` resolves to Oracle OpenJDK 23.0.1 (non-LTS). Homebrew has OpenJDK 25.0.2 (LTS) at /opt/homebrew/opt/openjdk@25 but it is not linked into /Library/Java/JavaVirtualMachines (that needs sudo). Spring Boot 4.1.2 requires Java 17+ and is compatible up to 27.
- **Choice:** `<java.version>21</java.version>` in the parent POM (records, pattern matching, virtual threads all available; compiles on both JDK 23 and 25). Scripts export `JAVA_HOME` to Homebrew JDK 25 when present (fallback: whatever `java` is on PATH, must be ≥21). VS Code's Java extension is pointed at the same JDK via `java.jdt.ls.java.home` / `java.configuration.runtimes` in practice/.vscode/settings.json.
- **Why not SDKMAN:** a second JDK download adds nothing; Homebrew already provides an LTS JDK.

## D-003 Framework versions (verified live 2026-11-08)
- Angular 22.2.5 (latest; `@angular/cli` 22.2.6). Nx 24.0.5. Spring Boot **4.1.2** (current stable; 4.2.0-RC2 is preview, so not used). Spring Framework 7.0.x, Spring Security 7.1.x (managed by Boot). springdoc-openapi 3.2.0 (Boot 4 line). openapi-generator 7.27.0 (Maven plugin + CLI 2.42.0). Flyway 12.4.0 and H2 2.4.240 as managed by Boot 4.1.2 (not the newer standalone releases, so the BOM stays authoritative — this is itself a Maven lesson). Express 5.3.0. Playwright 1.65.0. Maven 3.9.15 via wrapper. Java 21 release target.

## D-004 Embedded IDE: code-server (standalone macOS arm64 tarball), not openvscode-server
- **Context:** openvscode-server's latest release (v1.109.5, Feb 2026) ships Linux builds only (linux-x64/arm64/armhf). code-server 4.145.2 (released 2026-11-07, VS Code 1.145.2) ships `code-server-4.145.2-macos-arm64.tar.gz`.
- **Choice:** code-server, downloaded into `~/.local/share/ledger-course/ide/` (user-level, no sudo), run with `--auth none` bound to 127.0.0.1 with its own `--user-data-dir`/`--extensions-dir` so it never touches the user's desktop VS Code profile. Extensions from Open VSX: redhat.java, vscjava.vscode-java-debug/-test/-maven/-dependency, angular.ng-template, dbaeumer.vscode-eslint.
- **Why not `npm i code-server`:** the npm install compiles native modules and is the slower, flakier path; the release tarball is prebuilt.

## D-005 Nx ↔ Maven integration: official `@nx/maven` plugin, with run-commands as the taught fallback
- **Context:** Nx 24 ships an official `@nx/maven` plugin (nx.dev/docs/technologies/java/maven). Verified it exists in the plugin registry (updated 2026-11-06).
- **Choice:** evaluate `@nx/maven` during P2 scaffolding; if it infers targets reliably on this machine, use it and teach it. Keep an explicit `run-commands` target for codegen/custom flows either way, since run-commands is a core Nx concept the course must teach. If `@nx/maven` misbehaves, fall back to run-commands for everything and log it in BLOCKERS.md.

## D-006 Layout: one root git repo for the course, with reference/ and practice/ as independent, git-ignored repos
- **Choice:** the project root (`sb-angular/`) is a git repo holding the course app, content, scripts and docs. `reference/` and `practice/` are separate git repos living inside the folder but listed in the root `.gitignore`, so no repo is nested *in git terms* and each has its own clean history and tags. `prompts/` is tracked read-only.
- **Why:** the learner gets one folder and one `npm start`; the answer key keeps linear `lesson-NN-start/solution` tags without polluting the learner's history; the course app and docs are still recoverable through commits (rule 4).

## D-007 Nx ↔ Maven: run-commands targets are the primary, taught mechanism; `@nx/maven` is an experimental add-on lesson
- **Context:** nx.dev marks `@nx/maven` 24.0.5 "Experimental Plugin — features and APIs may change" and it requires a root `pom.xml` at the workspace root.
- **Choice:** `apps/ledger-api/project.json` defines explicit `run-commands` targets (`build`, `test`, `serve`, `package`) wrapping `./mvnw`, with declared `inputs`/`outputs` so caching and `affected` are taught explicitly. The Nx deep-dive phase adds an optional lesson that installs `@nx/maven` with a thin root aggregator POM and compares inferred targets with the hand-written ones. If the plugin fails on this machine during P2, that lesson becomes "read-only" (explained, not required) and the fact is logged in BLOCKERS.md.

## D-008 Lesson checks are files in the repo, selected by tag/name
- JUnit: `@Tag("lesson-NN")` + Surefire `-Dgroups=lesson-NN`. Angular: Vitest spec files `*.lesson-NN.spec.ts` selected by path filter. Structural checks (file exists / POM contains dependency / spec validates) are small Node scripts in `course/content/lessons/NN/checks/`.
- "Start lesson NN" in practice/ copies the lesson's check files from `reference@lesson-NN-start` (new files only) and commits them as `lesson-NN-start`; "reset" is `git reset --hard lesson-NN-start`; "apply solution" copies `reference@lesson-NN-solution` files for that lesson's touched paths.
- **Why:** tests that live next to the code compile against the learner's real classes (no external test harness for Java), the learner sees failing tests first (NeetCode style), and the same files make `verify-all.sh` trivially reproducible on the reference tags.

## D-009 Course UI is itself an Angular 22 app, prebuilt and served by the helper server
- **Why:** one process (`course/server`, Express 5) serves the built UI, the JSON API, SSE check streams and proxies nothing else; the learner sees the framework they are learning used for real; no second dev server to start. Markdown is rendered server-side (marked + shiki) so code highlighting matches the editor.

## D-010 Lesson prose follows the learner's own study-note style (mid-run instruction 2026-11-08 ~20:05)
- **Context:** the user replaced the formatting list with TEACHING STYLE + LESSON STYLE sections modelled on their COMP 310 notes and asked that they be copied into CLAUDE.md. Done verbatim; observed conventions (opening "one thing to remember", KEY IDEA/INTUITION/JARGON box density, "Look at …" after figures, scaled-time tables) were added as concrete targets.
- **Consequence:** `lesson.md` body is no longer "Why → Concept → Code → Task"; it is per-concept flow (question → INTUITION → step-by-step → diagram → annotated code → gotchas), with fixed callouts (KEY IDEA, INTUITION, JARGON, DEFINITION, GOTCHA, RECIPE, WORKED EXAMPLE, FROM THE DOCS) expressed as Markdown directives `:::keyidea … :::`. Each phase's first lesson opens with a refresher + Ledger map figure. P5 reviewers get a style checklist and must flag violations.

## D-011 Diagrams: a declarative JSON → SVG kit instead of hand-written SVG or Mermaid
- **Context:** DIAGRAM STYLE asks for hand-built inline SVG in the style of the user's TikZ figures, one consistent set, theme-aware, at least one per lesson, with legends, numbered captions and a "Look at …" paragraph. Six opus writers producing raw SVG by hand would never look like one set.
- **Choice:** `course/diagrams/` is a small TypeScript kit (types: boxes, stack, timeline, panels, tree, compare; primitives: node, labelled edge, group, note, legend, caption). Writers put a JSON spec in a ```` ```diagram ```` fence; the helper server renders it to SVG at lesson-render time; the Angular dashboard imports the same module for the live Ledger architecture map (highlighting built parts). Palette = the notes' light and dark palettes as CSS variables; role→fill mapping is fixed course-wide (blue frontend, green backend, violet build tooling, grey infra, red failure, crimson = the one taught thing).
- **Why JSON specs:** deterministic layout and styling, validator can check `figure/caption/look/legend/≤1 accent`, Playwright can render-check every figure, and a writer can describe a 10-box diagram in 20 lines.

## D-012 All JavaScript dependencies are preinstalled at lesson-01-start; Maven dependencies are added by the learner
- **Why:** npm installs change `package.json`/`package-lock.json`, which would make later start deltas conflict with the learner's files; Maven dependencies are declared in POMs the learner owns and are the subject of the Maven lessons. Each JS tool is explained when first used. The reference `package.json` also records npm's `allowScripts` approvals (npm 11.19 blocks install scripts by default).

## D-013 Curriculum v2 after the opus critic review (2026-11-08 20:45)
- Applied: check-file stability policy (course-owned check files; later start deltas may rewrite them; reactor-wide + `surefire-ran.mjs` guard; workspace-wide Angular runs; JSON-only controller tests); Boot 4 test starters per slice (`webmvc-test`, `data-jpa-test`, `restclient-test`, `@AutoConfigureRestTestClient`); money as a JSON string from L11 and `type: string, format: number` in the contract; `inputSpec` via `${project.basedir}`; Nx `inputs`/`dependsOn`/`cache`/`implicitDependencies` syntax; `httpBasic()` so anonymous requests are 401; boundaries probe `ui → api-client`; `@nx/maven` graded only on root POM + plugin entry; L07 conflict exercise redesigned around `commons-text`/`commons-lang3` "managed from" + exclusions + Guava BOM import; `-pl ledger-app -am spring-boot:run` with `spring-boot.run.skip`; `nx show projects --affected --files=…` check; dedicated e2e ports; `package-prod` Nx target; L36/L37/L22/L30 (old numbering) split → **42 lessons**; learner generates the Maven Wrapper; enforcer plugin for lifecycle binding; prototype-scoped bean + `OutputCaptureExtension`; `@ConditionalOnProperty` + `ApplicationContextRunner`; `output()`/event binding added; `AccountsApi` kept as an adapter; `openapitools.json`; `/api/bank` in the permit list; util tag dropped; module placement per file.
- Not applied (with reason): a separate `.mvn` at the workspace root (we always run Maven from `apps/ledger-api`; noted as a GOTCHA in L42); `install`-based run command (reactor `-am` is the idiomatic way and teaches more).
- Lessons 01–05 already built were rebuilt (history rewritten, same tags) to include the wrapper, enforcer, prototype bean, conditional bean, and format-agnostic money assertion.

## D-P3-01 Course UI deps live in course/ui; server deps at the root; UI dist is built on first `npm start` (not committed)
- **Context:** the helper server (Express 5, tsx) and the Angular UI need different dependency trees (Angular pins TypeScript 6.0.x and its own esbuild/vite). Hoisting both into one root `node_modules` via npm workspaces risked resolution clashes in the Angular build.
- **Choice:** root `package.json` holds the server/tooling deps (express, marked, shiki, gray-matter, tsx, playwright, vitest); `course/ui/package.json` holds Angular 22 + fonts. `scripts/start.mjs` installs whichever `node_modules` is missing and builds `course/ui/dist` when absent. `dist/` stays git-ignored so the repo never carries build artefacts; first start pays ~1 min once.

## D-P3-02 Diagram kit: label pills render above nodes; `dashed` and `state` node flags; env overrides for repo paths
- Arrow-label pills are drawn in a second pass after the nodes so a label can never be hidden behind a box (TikZ draws labels last too). `BoxNode.dashed` ("not yet created"/optional) and `BoxNode.state` (`built|active|muted`, dashboard only) are small extensions over the CLAUDE.md spec; the validator accepts them and counts `dashed` as a line style that needs a legend.
- `LEDGER_REFERENCE_DIR` / `LEDGER_PRACTICE_DIR` / `LEDGER_PORT` / `LEDGER_NO_IDE` env vars let the server run against throwaway repos on another port, which is how start/reset/apply-solution were tested before the real answer key had all its tags.

## D-P3-03 "Open file in IDE": code-server CLI first (`code-server --user-data-dir … -r <file>`), iframe payload URL as fallback
- **Tested live (Playwright):** both work. The CLI route talks to the running instance over its IPC socket and opens the tab in the already-loaded iframe without a reload (terminal state preserved); the URL route (`/?folder=…&payload=[["openFile","vscode-remote://localhost:4310/abs/path"]]`) also works but reloads the workbench. The server tries the CLI and returns the payload URL so the UI can fall back by reloading the iframe if the CLI ever fails (it then switches `openMethod` to `url` for the rest of the session).

## D-P3-04 First-run practice creation happens inside the helper server, not in start.mjs
- `ensurePractice()` (git archive of `reference@lesson-01-start` → `git init -b main` → commit → tag → `npm install`) runs asynchronously on server boot and exposes `/api/setup/status` with the step and log tail; `start.mjs` and the UI both poll it. One implementation, one source of progress; the UI can show "preparing" and the terminal can show a spinner from the same state.

## D-P3-05 Shiki dual-theme highlighting (`one-dark-pro` / `one-light`), `defaultColor: false`
- Code is highlighted once on the server with both themes emitted as `--shiki-dark` / `--shiki-light` CSS variables; the UI picks one via `html[data-theme]`. No re-render on theme toggle, no client-side highlighter bundle.

## D-P3-06 Start-lesson delta policy and first-run pre-warm (orchestrator contract update, 2026-11-08)
- `startLesson(NN)` classifies each path of `git diff --name-status lesson-(NN-1)-solution lesson-NN-start`: **check files** (`src/test/**`, `*.spec.ts`, `checks/**`, e2e specs) are course-owned and always overwritten with the course's version; other added files are copied; other modified files go through `git apply --3way`, falling back to overwrite + `.orig`. The response lists `checkFiles` separately so the UI can say what was refreshed.
- Pre-warm after first-run `npm install`: only `npx --no-install playwright install chromium` (cached under `~/Library/Caches/ms-playwright`, needed by lesson 40), run in the background and streamed through `/api/setup/status.prewarm`. Nothing Maven-related is pre-warmed: at lesson 01 there is no POM yet and the wrapper is created by the learner, so there is nothing to warm without touching the answer key.
- `curriculum.json` is re-read whenever its mtime/size changes (42 lessons now); nothing in the server or UI hardcodes ids or slugs. The Ledger map's per-node lesson lists were renumbered to CURRICULUM v2.

## D-P2A-01 L15: the hard-coded accounts array lives in `App` and flows into `AccountList` through `input.required<Account[]>()`
- **Context:** CURRICULUM.md says "`AccountList` rendering a hard-coded array". If the array lived inside `AccountList`, L16 (store) would have to rewrite the component *and* the L15 check spec.
- **Choice:** `AccountList` is presentational from day one (`accounts = input.required<Account[]>()`, `@for … track account.id`, `@empty`); `App` owns the demo array in L15, `AccountsPage` + `AccountsStore` own it from L16, the API from L17. `account-list.lesson-15.spec.ts` sets the input and never changes again. Both L15 components therefore teach `input.required`.

## D-P2A-02 Angular check timeouts: 300 s for the focused `nx test --include` run, 600 s for the workspace-wide `nx run-many -t test`
- The workspace-wide run (binding policy) also executes `ledger-api:test` (Maven, ~5 s warm, up to a minute cold). 600 s leaves headroom on a cold `~/.m2`; the focused run only builds ledger-web (~3 s). `@angular/build:unit-test` accepts `--include='**/*.lesson-NN.spec.ts'` (verified: the option is an array of globs relative to the project source root; Nx passes it through).

## D-P2A-03 L15 start deletes the Nx starter `app.spec.ts`; the L15 solution deletes `nx-welcome.ts`
- `app.spec.ts` asserted the "Welcome ledger-web" heading of the generated `NxWelcome` component, which the lesson removes. The check-file policy allows a start delta to remove/replace check files; App is covered again from L18 by the routes harness spec. The L15 structural check does **not** require `nx-welcome.ts` to be gone (the curriculum never asks for it), it only forbids `*ngIf/*ngFor` and `.component.ts`-style names.

## D-014 UI: Apple "liquid glass" feel (user instruction 2026-11-08 ~21:40)
- **Choice:** system font stack resolving to SF Pro / SF Mono on macOS (SF fonts are not redistributable, so they are not bundled; Inter/JetBrains Mono remain bundled fallbacks), glass surfaces with backdrop blur + saturation, hairline borders and specular highlights, Apple-style easing curves and micro-interactions, reduced-motion support. Recorded in CLAUDE.md so the P3 builder and the design reviewer apply it consistently.

## D-P2A-04 L17: `proxyConfig` lives in `serve.options` (not in a configuration) and was verified live
- `@angular/build:dev-server`'s schema declares `proxyConfig: string`. Putting it in `options` makes it apply to both the `development` and `production` serve configurations. Verified by serving on port 4299 with the backend down: `GET /api/accounts` → `502 text/plain` from Vite's proxy (`ECONNREFUSED`), `GET /nope` → `200 text/html` (SPA fallback). The lesson-17 structural check accepts either `options.proxyConfig` or `configurations.*.proxyConfig`.

## D-P2A-05 L18: `AccountDetailPage` reacts to `:id` with `toObservable(id) → switchMap(api.get) → store.upsert`; `NotFoundPage` keeps an inline template
- **Why not `ngOnInit` + one fetch:** the router reuses the component instance when only the param changes, so a single fetch goes stale. **Why not `effect()`:** Angular's guidance is not to use effects for data flow; the RxJS-interop version builds directly on the Observables taught in L17 and sets up L21's "httpResource does this dance for you". The 404 is caught *inside* `switchMap` so one missing account does not kill the stream. The page reads the account from the store (not from the response) so L19's deposit updates it without a refetch.
- `not-found-page.ts` is the only file CURRICULUM.md lists for it; its 3-line template stays inline (D for the "templates in .html files" convention; everything else uses `templateUrl`).

## D-015 UI: OLED pure-black as the only theme (user instruction 2026-11-09)
- **Context:** the user has an OLED monitor and said they will never use light mode; they want "solely black" plus smooth Apple-like animations alongside the liquid-glass look.
- **Choice:** true-black base, dark is the default and the only theme exposed in the UI; the light palette remains implemented behind a hidden query flag so the diagram kit's dual palette (and the P4 render-check) still work. The PROMPT.md light-mode screenshot requirement is superseded by this instruction; the main screenshot set is dark-only at 1440/1024.

## D-P2A-06 L19: the deposit form takes `account = input.required<Account>()`, posts `amount.toFixed(2)` and upserts `{ ...account, balance: tx.balanceAfter }`
- `POST /api/accounts/{id}/deposits` answers a `TransactionResponse`, not an account, so the form rebuilds the account from `balanceAfter` instead of refetching. Taking the whole account as input (rather than only the id) keeps the store write self-contained and testable. `Transaction` lives in `transactions/transaction.ts` (L21 reuses it); `ProblemDetail` + `problemMessage()` live in `shared/problem-detail.ts` (L20 reuses them). The `.field-error` / `.error` / `.success` class names are part of the check contract.

## D-P3-07 Liquid-glass restyle (user instruction via orchestrator, 2026-11-08 ~21:40)
- Typography switched to the Apple system stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Helvetica Neue", Inter, sans-serif`; code `ui-monospace, "SF Mono", Menlo, "JetBrains Mono", monospace`). SF fonts are never bundled; the `@fontsource-variable` Inter/JetBrains Mono packages stay only as the last fallback for non-Apple machines. The diagram kit's `--dk-font-*` variables follow the same stacks (its text metrics were calibrated against Inter in Chromium and SF Pro is marginally narrower, so estimates stay conservative).
- Glass tokens (`--glass-bg`, `--glass-border`, `--glass-highlight`, `--glass-blur`, `--shadow-glass`) and `.glass`/`.glass-strong`/`.card` utilities drive the top bar, sidebar, build drawer, dashboard cards, dialogs and toasts; a restrained aurora backdrop (three blurred blobs, 36–52 s drifts) sits behind the dashboard and freezes to a calm static gradient in the lesson view. Lesson body and code stay on solid surfaces for WCAG AA.
- Motion tokens: `--ease-sheet: cubic-bezier(0.32,0.72,0,1)`, `--ease-hover: cubic-bezier(0.2,0.8,0.2,1)`, 180/220/320 ms; press scale 0.98, hover lift 1–2 px, staggered 40 ms reveals for check rows and hints, `prefers-reduced-motion` collapses every animation/transition.

## D-P3-08 Pure-black OLED is the only exposed theme; motion is composited-only (user instruction via orchestrator, 2026-11-09)
- Tokens: page `#000000`, solid content surfaces `#0a0a0a`/`#111`, text `#f5f5f7`, secondary `#a1a1a6`, hairlines `rgba(255,255,255,0.10–0.16)`, glass `rgba(255,255,255,0.05–0.09)` + `blur(24px) saturate(160%)`. Code highlighting sits on `#0a0a0a`.
- The theme toggle is gone from the chrome. The light palette (UI tokens + the diagram kit's light palette) stays implemented and is reachable only through the hidden `?theme=light` query flag (remembered in `sessionStorage`, `?theme=dark` clears it) so the P4 content validator can render-check figures in both palettes. `course/tools/screenshots.mjs` captures the main set in dark only; `--light` adds light variants through that flag; `/dev/diagrams` is always captured in both palettes.
- Motion animates only `transform`/`opacity`/`filter`: the build drawer is now a sheet that slides up over the IDE (`translateY` + opacity, 320 ms sheet easing) instead of resizing the grid; the sidebar slides/fades (no grid-column transition); progress bars use `scaleX`; routes enter with a 180 ms fade/slide; button press is a 120 ms scale 0.98; hover lift is a 1–2 px translate with a brightness filter. `prefers-reduced-motion` is honoured globally.
- Screenshot set is therefore 10 OLED PNGs (dashboard, dashboard-map, lesson-passing, lesson-failing, diff, quiz × 1440/1024 — the map is captured separately because it sits below the fold at 900 px) plus `/dev/diagrams` in dark and light.

## D-P2A-07 L20 Signal Forms: what the docs did not say and the compiler did
- `[formField]` hosts may NOT carry `min`, `max`, `name`, `required`, `disabled` or `readonly` attributes (compiler error NG8022): the directive derives them from the schema (`min(path, 0.01)` → `min="0.01"`) and from the field path (`name`). The spec therefore finds inputs by **id** (`#transfer-from`, `#transfer-to`, `#transfer-amount`), which the `<label for>` needs anyway. `step="0.01"` is still allowed.
- `<select>` hands the directive string values, so account ids are `<input type="number">` bound to a `number | null` model (the runtime maps `''` → `null`, otherwise `valueAsNumber`); `null` is what `required()` treats as empty, so the form starts blank without hacks.
- Submission uses `<form [formRoot]="transferForm">` + the `submission.action` option of `form()`; the action converts the Observable with `firstValueFrom`, returns `{ kind: 'server', message }` on failure (lands in `transferForm().errors()`), and on success resets with `field().reset({ ...EMPTY })` and reloads the account list (two balances changed).
- Testing: `fixture.whenStable()` knows nothing about the action's promise chain. The spec's `settle()` awaits one macrotask (`setTimeout 0`) before `whenStable()`; without it the 422 test was flaky-fail. Verified 3/3 green runs. Lesson writers: this is a good L22 GOTCHA.
- The `/transfer` route is lazy like the detail page; the L18 structural check only forbids a static import of `AccountDetailPage`.

## D-016 Microservices + generated models end to end (user instruction 2026-11-09)
- **Context:** the user wants to see how openapi-generator produces models used on both tiers and how a backend calls a microservice through generated code, end to end.
- **Choice:** the Express notifications service becomes contract-first (its own OpenAPI file); its TypeScript models are generated (`typescript-fetch`, models only), Spring calls it through a generated Java client (`java` generator, `library=restclient`, second Maven plugin execution), Angular reads it through a second `typescript-angular` client; new lesson 44 follows one transfer through every generated model and adds a correlation id across the three tiers. L25/L26 gain explicit "read the generated model" sections.

## D-017 Maven troubleshooting lab as lesson 43, ordered after lesson 08, built on a side branch
- **Context:** the user asked for POM/parent-POM debugging, common Maven errors and "refresh". Inserting a lesson mid-sequence would renumber tags, test tags and spec names already built.
- **Choice:** lesson IDs stay stable and `curriculum.json` phase arrays define the order; lesson 43's start state deliberately breaks the reactor (bad parent version, non-existent dependency version, module removed) and the learner repairs it with the diagnostic toolbox. Its tags live on a branch from lesson-08-solution; its checks only assert a healthy build plus generated diagnostics, so they hold at every later state. The course app and verify-all use curriculum order for "previous lesson".
