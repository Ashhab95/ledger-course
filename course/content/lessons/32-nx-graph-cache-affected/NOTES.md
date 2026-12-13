# Lesson 32 — answer-key notes (P2)

## Start delta (`lesson-31-solution..lesson-32-start`)
- EMPTY commit (`git commit --allow-empty`, like L22): the three checks live in the course repo. Nothing for the learner to merge.

## Solution delta (2 files — `git -C reference diff lesson-32-start lesson-32-solution`)
- `nx.json`
  - `namedInputs.production` now also subtracts `!{projectRoot}/**/*.spec.ts` and `!{projectRoot}/tsconfig.spec.json` (a spec edit no longer invalidates `ledger-web:build`).
  - NEW `namedInputs.maven`: `{projectRoot}/**/pom.xml`, `{projectRoot}/**/src/**/*`, `{projectRoot}/.mvn/**/*`, `{projectRoot}/mvnw`, `{ "env": "JAVA_HOME" }`. No `target/` (it is git-ignored anyway; nx.dev/docs/reference/inputs: gitignored files are excluded).
  - NEW `targetDefaults.build.dependsOn = ["^build"]`.
- `apps/ledger-api/project.json`: `implicitDependencies: ["api-contract"]`; `validate`, `build`, `test` get `"cache": true`, `"inputs": ["maven", "^production"]`, and `outputs` (`[]` for validate, `{projectRoot}/*/target` for build, `{projectRoot}/*/target/surefire-reports` for test). `serve` and `clean` untouched (not cacheable).

## Real output (reference @ lesson-32-solution, Nx 24.0.5, NX_DAEMON=false)
- BEFORE (lesson-31-solution): `npx nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml` → `["api-contract","api-client","ledger-web"]` — **ledger-api is missing**: Nx cannot read the `<inputSpec>` path in `ledger-contract/pom.xml`. With `-t test` → `["ledger-web"]`.
- AFTER: same command → `["api-contract","api-client","ledger-web","ledger-api"]`; `-t test` → `["ledger-api","ledger-web"]`; `-t test --files=apps/ledger-web/src/main.ts` → `["ledger-web"]`; `-t test --files=apps/ledger-api/ledger-core/pom.xml` → `["ledger-api"]`.
- `npx nx show projects --affected -t build --explain=stdout --files=…ledger-api.yaml` (at L31) prints JSON: `"affected": { "ledger-web:build:production": [{ "kind": "input-file", "file": "libs/api-contract/openapi/ledger-api.yaml", "pattern": "libs/api-contract/**/*" }] }, "upstream": { "api-client:generate": [...] }`. (`--explain` needs `-t`.)
- Cache: after `nx reset`, `nx run ledger-api:validate` → `Run duration: 1.2s`, `Cache: 0/1 hit (0%)`; again → `Nx read the output from the cache instead of running the command for 1 out of 1 tasks.`, `Run duration: 3ms`, `Cache: 1/1 hit (100%)`.
- `nx run ledger-api:test`: miss `Run duration: 14.4s` (wall 15.1 s); hit `Run duration: 12ms` (wall 1.1 s — the rest is Nx start-up without the daemon). Scaled analogy arithmetic: 14.4 s / 12 ms = 1200 → if the hit took 1 second, the miss would take 1200 s = **20 minutes**.
- `JAVA_HOME=/x npx nx run ledger-api:validate` → miss (and the run fails): the `env` input is part of the hash.
- Check `cache-follows-contract`: append a YAML comment → miss; restore → hit (old hash is still in the cache).
- `nx show project ledger-api --json` (excerpt): `"build":{"dependsOn":["^build"],"executor":"nx:run-commands","cache":true,"inputs":["maven","^production"],"outputs":["{projectRoot}/*/target"],…}`, `"implicitDependencies":["api-contract"]`.

## IMPORTANT for the writer — Nx 24 `affected` is TASK-based
- nx.dev/docs/features/ci-features/affected (fetched 2026-12-12): Nx selects each target task whose **inputs** include a changed file; selection "depends on inputs, not on the `dependsOn` hierarchy"; Nx 23 and earlier were project-based (`affected.legacy: true` restores that). Default base = `main`, head = the working tree; `--base/--head`, `NX_BASE/NX_HEAD`, `--files`, `--uncommitted`, `--untracked`; `--explain` requires `-t`.
- Consequence taught here: the implicit dependency alone puts `ledger-api` in `nx show projects --affected` (no `-t`), but `ledger-api:test` is only an affected *task* because its inputs say `^production` (= the production files of its dependencies = the contract). Both halves are checked.
- The page also warns: "Declare inputs and outputs even for tasks you don't cache" and that a lock-file change affects every task by default.

## Docs fetched live (2026-12-12)
- https://nx.dev/docs/reference/inputs — input kinds (fileset with `{projectRoot}`/`{workspaceRoot}`, `!` exclusions, `^` for dependencies, `env`, `runtime`, `externalDependencies`, `dependentTasksOutputFiles`); project configuration and command-line args are always hashed; "If any input changes, the cache is invalidated"; with no `inputs`, Nx hashes all files of the project and its dependencies plus all external dependencies.
- https://nx.dev/docs/reference/nx-json — `namedInputs` merge with project-level ones; `targetDefaults` keys = target name, glob, or executor; **when an executor-keyed default applies, name-keyed defaults for the same target do not** (this is why `ledger-web:build`, executor `@angular/build:application`, takes its `^build` from the executor key and `ledger-api:build`, executor `nx:run-commands`, from the new `build` key); layering = inferred (plugins) → targetDefaults → project.json; `cacheDirectory` default documented as `~/.nx/<id>/cache` (UNVERIFIED locally — the reference workspace has a `.nx/` folder with `cache` and `workspace-data` git-ignored; I did not confirm which one Nx 24.0.5 writes to).
- https://nx.dev/docs/features/cache-task-results — hash = source files + dependency files, relevant config, external dependency versions, runtime values, CLI args; a cache entry = terminal output + files matched by `outputs` + the hash; a hit restores outputs and "prints the stored terminal output". The page does NOT quote the hit message; the strings above are observed output.
- https://nx.dev/docs/reference/project-configuration — `implicitDependencies` ("Some dependencies cannot be deduced statically, so you can set them manually"; `!name` removes one); default outputs when none declared (`{workspaceRoot}/dist/{projectRoot}`, `{projectRoot}/build`, `{projectRoot}/dist`, `{projectRoot}/public`); `dependsOn` string/object forms; "project level configuration will overwrite both `targetDefaults` and inferred tasks".
- https://nx.dev/docs/features/explore-graph — `nx graph`, `--focus <project>`, `--file=output.json`, `nx show project <name> --web`; task graph via `--graph` on any run command.

## Deviations / notes
- CURRICULUM lists a `nx graph --file` edge `ledger-web→api-client`; the check accepts any path from ledger-web to api-client so it survives L33 (the edge then runs through `web-data-access`).
- `^build` on `ledger-api:build` has nothing to run yet (api-contract has no `build`); it starts to matter in L33 when buildable libraries appear. Say so rather than pretend.
- Caching `ledger-api:test` means `nx test ledger-api` can print yesterday's green run; the lesson checks for backend lessons call `./mvnw` directly and are unaffected. `--skip-nx-cache` forces a real run.
- Not verified: `nx graph` in the browser (only `--file`), `nx show project --web`.

## Prof-notes lesson write-up (2026-12-12, lesson writer)
Written from scratch (lesson.md, quiz.json 5 questions, hints.json 3 levels). Carried example: adding `title="Balance under 10.00"` to the Low-balance badge in `account-card.html`.

Re-verified in a throwaway worktree of `reference@lesson-32-solution` (NX_DAEMON=false, Nx 24.0.5), all quoted in the lesson:
- `nx graph --file` at L32 solution: `api-client -> api-contract(implicit)`, `ledger-api -> api-contract(implicit)`, `ledger-web -> api-client(static)`. At L31 (nx.json + ledger-api/project.json checked out from lesson-32-start): `ledger-api` has no dependency.
- affected (`--files`): account-card.html → `["ledger-web"]` (any -t); account-card.spec.ts → `-t build` `[]` at solution, `["ledger-web"]` at start; contract → start `["api-contract","api-client","ledger-web"]` / `-t test` `["ledger-web"]`; solution adds `ledger-api`, `-t test` `["ledger-api","ledger-web"]`. libs/api-client/project.json → `["api-client","ledger-web"]`; ledger-core/pom.xml → `["ledger-api"]`; README.md → `[]`; package-lock.json `-t test` → `["ledger-api","ledger-web"]` (AllExternalDependencies).
- `nx show target inputs ledger-api:test` (Nx 24 has `nx show target [inputs|outputs]`): files include the POMs, src/main/resources, mvnw, `libs/api-contract/openapi/ledger-api.yaml`, nx.json, tsconfig.base.json, .gitignore; environment `JAVA_HOME`; external `AllExternalDependencies`. `ledger-web:build` inputs contain no `*.spec.ts`.
- `nx run-many -t build test`: cold 30.2 s `3/5 hit` (generate + web from earlier runs); warm `5/5 hit` 55 ms; after the html edit `3/5 hit (60%)` 3.8 s (ledger-web build + test ran); reverted `5/5` 54 ms; after spec comment `4/5 hit (80%)` (only ledger-web:test ran); after a contract comment `nx affected -t build test --uncommitted` `0/5 hit` 23.9 s.
- `ledger-api:test --skip-nx-cache` 29.5 s, then hit 23 ms (wall 1.08 s); another session 20.4 s; builder measured 14.4 s. Lesson says "between 14 and 30 s". Scaled table uses the back-to-back pair 29.5 s / 23 ms ≈ 1,283 → 21 min; 55 ms → 2.4 s.
- Per-task uncached durations (each alone, `--skip-nx-cache --excludeTaskDependencies`): generate 2.0 s, ledger-api:build 4.0 s, ledger-web:build 2.1 s, ledger-web:test 3.1 s, ledger-api:test 20.4 s. Figure 32.6 places them as Nx would overlap them; the axis label says so (illustrative overlap).
- Replayed log: the hit printed Maven lines with the first run's timestamps (identical to the millisecond).
- Cache location (builder had it UNVERIFIED): Nx 24.0.5 wrote to `~/.nx/<workspace id>/cache` (hash-named folders + `terminalOutputs/`); the worktree's own `.nx/` held only `workspace-data`.
- Quirk: the very first `nx show projects --affected -t test --files=…` right after `nx reset` printed `[]`; the same command again printed `["ledger-web"]` (and `--explain` agreed). Not mentioned in the lesson.

Docs re-fetched live today for quotes: affected ("Nx selects a task when your change touches one of its inputs…", "dependsOn alone doesn't make a task affected.", default base/head), cache-task-results (hash contents list, entry contents, "On a cache hit, Nx restores the cached output files and prints the stored terminal output."), inputs (`^production`, `!`, env, external deps default), project-configuration (implicitDependencies sentence, ^build sentence).

Unverified: `nx graph` in a browser and `nx show project --web` (only `--file` used). JAVA_HOME miss is the builder's observation (quoted as such).
Validator: 0 errors, 0 warnings (2,596 words). render-check: ✔ all viewports/themes/panes.
