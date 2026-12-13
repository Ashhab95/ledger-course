# Lesson 36 — answer-key notes (P2)

**Outcome of the experiment the curriculum asked for:** the experimental `@nx/maven` plugin WORKS on this workspace (it discovers the modules and infers targets) — but every inferred phase target depends on `mvn-install` of the upstream modules, i.e. running one writes Ledger artefacts into `~/.m2/repository`. That contradicts the course rule from L07/L43 (a stale installed `ledger-core` masks `-pl` builds). The lesson is therefore **"add it, read what it infers, do not run the phase targets"**; the explicit `run-commands` targets stay the ones we run. Checks grade the root POM, the plugin entry, what was inferred, and that nothing was installed.

## Start delta
- EMPTY commit (`--allow-empty`). At the start state 2 of the 3 checks already pass (`explicit-target-still-wins`, `workspace-still-green` are regression guards); `plugins-shape` fails, so the lesson fails as a whole.

## Solution delta (2 files)
1. NEW root `pom.xml` — a pure aggregator: `dev.ledger:ledger-workspace:0.1.0-SNAPSHOT`, `<packaging>pom</packaging>`, `<modules><module>apps/ledger-api</module></modules>`, no `<parent>`, no dependencies. `apps/ledger-api/pom.xml` is untouched (its parent stays `spring-boot-starter-parent`; aggregation ≠ inheritance — callback to L07).
2. `npx nx add @nx/maven` (the package is already in devDependencies since lesson-01-start, D-012). Real output:
   ```
   Installing @nx/maven@24.0.5...
   Initializing @nx/maven...
    NX  Generating @nx/maven:init
   Added nx-maven-analyzer plugin to root pom.xml
   Added @nx/maven to plugins array in nx.json
   UPDATE pom.xml
   UPDATE nx.json
    NX   Package @nx/maven added successfully.
   ```
   - `pom.xml` gains `<build><plugins><plugin><groupId>dev.nx.maven</groupId><artifactId>nx-maven-plugin</artifactId><version>0.0.19</version></plugin></plugins></build>` (downloaded from Maven Central into `~/.m2/repository/dev/nx/` on the first Nx command).
   - `nx.json` `plugins` gains the plain string `"@nx/maven"`.
3. By hand: turn that string into `{ "plugin": "@nx/maven", "options": { "targetNamePrefix": "mvn-" } }`.

## What the plugin inferred (real, lesson-36-solution)
- `npx nx show projects` (12): the eight from before plus `dev.ledger:ledger-contract`, `dev.ledger:ledger-core`, `dev.ledger:ledger-app`, `dev.ledger:ledger-workspace` (root `.`). **Names are `groupId:artifactId`**, not `ledger-app` as CURRICULUM assumed → `npx nx show project dev.ledger:ledger-app`. The POM at `apps/ledger-api` did not become a new project: it merged into the existing `ledger-api` (same root; the `project.json` name wins).
- Tags added by the plugin: `maven:dev.ledger`, `maven:jar` (modules) / `maven:pom` (ledger-api, root). ledger-api now shows `['maven:dev.ledger','maven:pom','type:api','scope:api']`.
- Graph edges: `dev.ledger:ledger-app → dev.ledger:ledger-core, dev.ledger:ledger-contract, ledger-api`; `ledger-core → ledger-api`; `ledger-contract → ledger-api` (module → its parent POM); `ledger-api → api-contract (implicit)`; the root aggregator has no edges. The plugin read `<dependency>` and `<parent>`; it did NOT discover the `<inputSpec>` path to the contract — the L32 implicit dependency is still the only bridge.
- `dev.ledger:ledger-app` has **105 targets**, all executor `@nx/maven:maven`:
  - one per lifecycle phase: `mvn-validate`, `mvn-initialize`, `mvn-generate-sources`, …, `mvn-compile`, `mvn-test-compile`, `mvn-test`, `mvn-package`, `mvn-verify`, `mvn-install`, `mvn-deploy`, plus clean/site lifecycles (`mvn-pre-clean`, `mvn-clean`, `mvn-site`, …);
  - one per plugin goal bound or available: `mvn-compiler:compile@default-compile`, `mvn-surefire:test@default-test`, `mvn-jar:jar@default-jar`, `mvn-spring-boot:repackage@repackage`, `mvn-spring-boot:run`, `mvn-enforcer:enforce@enforce-java`, `mvn-resources:copy-resources@copy-openapi-contract`, …;
  - `-ci` variants (`mvn-test-ci`, `mvn-verify-ci`, …) and one atomized target per test class (`mvn-surefire:test@default-test--dev.ledger.security.AuthFlowTest.AuthFlowTest`, …; some names are oddly derived, e.g. `…--dev.ledger.account.runs.runs` — an experimental-plugin wart, do not explain it).
  - `mvn-test` = `{ "executor": "@nx/maven:maven", "options": { "phase": "test", "goals": ["surefire:test@default-test"], "project": "dev.ledger:ledger-app" }, "cache": true, "dependsOn": [{ "target": "mvn-install", "dependencies": true, "params": "forward" }, { "target": "mvn-process-test-classes", "params": "forward" }], "outputs": ["{projectRoot}/target/surefire-reports", "{projectRoot}/target/nx-build-state.json"], "inputs": ["{projectRoot}/pom.xml", "{workspaceRoot}/apps/ledger-api/pom.xml", "{workspaceRoot}/pom.xml", { "fileset": "{projectRoot}/target/classes", "includeIgnored": true }, …, { "externalDependencies": ["maven:org.springframework.boot:spring-boot-starter", …] }] }`. Even `mvn-validate` has `dependsOn mvn-install` of its dependencies. `mvn-install` itself is `cache: false`.
- `ledger-api` after the merge: its five explicit targets are unchanged (`nx:run-commands`, cache/inputs from L32) and ~55 `mvn-*` targets sit next to them.
- Compare with the other plugin, registered since lesson 1: `ledger-web:lint` / `web-ui:lint` exist although no `project.json` mentions `lint` — `@nx/eslint/plugin` infers `eslint .` wherever it finds an ESLint config (option `targetName: "lint"` in nx.json).

## What happened when the inferred target was RUN (once, by the builder — the learner must not)
- `npx nx run dev.ledger:ledger-app:mvn-test -- -Dmaven.repo.local=<scratch> -Dmaven.repo.local.tail=$HOME/.m2/repository` → `Successfully ran target mvn-test for project dev.ledger:ledger-app and 80 tasks it depends on`, wall 28.0 s, `Tests run: 73, Failures: 0` for ledger-app (the explicit `nx test ledger-api`: 1 task, 14.4 s cold, whole reactor).
- **Side effect:** `~/.m2/repository/dev/ledger/{ledger-api,ledger-contract,ledger-core}/0.1.0-SNAPSHOT/` appeared (parent POM + two jars). The forwarded `-Dmaven.repo.local=…` did NOT redirect it (the scratch directory stayed empty) — arguments after `--` did not reach the batch runner's install steps. I deleted `~/.m2/repository/dev/ledger` afterwards. So there is no verified safe way to run the inferred phase targets on this workspace.
- Without `targetNamePrefix` (tried, then reverted): ledger-api keeps its explicit `test/validate/clean/build` (project.json replaces the inferred target of the same name) but gains `compile`, `install`, …; the three modules get targets literally named `test`, `install`, … — and then the course's own `npx nx run-many -t test --exclude=ledger-api` would start running `dev.ledger:ledger-app:test`, i.e. installing. **The prefix is what keeps the plugin harmless.** That is the lesson's GOTCHA.
- Executable detection (`node_modules/@nx/maven/dist/utils/detect-maven-executable.js`): `mvnd` > `mvnw` at the WORKSPACE root > `mvn` on PATH. The wrapper lives in `apps/ledger-api`, so the plugin uses the system `mvn` (3.9.15 here). UNVERIFIED on a machine without a system Maven: the analyzer would presumably fail and `nx` commands with it.
- Cost: every Nx command now runs the Maven analyzer when the graph is recomputed: `nx show projects` 3.5 s with the plugin (NX_DAEMON=false) vs about 1 s before. Lesson checks L32–L35 still pass with the plugin active (10–20 s each).

## Checks
- `plugins-shape`: root POM (pom packaging, module, no parent, no deps, analyzer plugin), ledger-api POM parent unchanged, nx.json entry with `targetNamePrefix`, `@nx/eslint/plugin` still there, a project rooted at `apps/ledger-api/ledger-app` with `<prefix>test|validate|compile|package` run by `@nx/maven:maven`, ledger-api's explicit targets and L32 cache settings intact, inferred `lint`, and **`~/.m2/repository/dev/ledger` must not exist** (message tells the learner to delete it).
- `explicit-target-still-wins`: second `nx run ledger-api:validate` is a cache hit and `./mvnw validate` in `apps/ledger-api` still works.
- `workspace-still-green`: `nx run-many -t lint test --exclude=ledger-api`.
- L35's `boundaries-shape` was adapted: a project that carries a `maven:*` tag and has NO `project.json` (purely plugin-inferred, nothing for ESLint to check) is reported with ℹ and not graded; `ledger-api` (pom + project.json) is still graded.

## Docs fetched live (2026-12-12)
- https://nx.dev/docs/technologies/java/maven/introduction (raw HTML via curl; WebFetch returned an empty body): "Experimental Plugin — The @nx/maven plugin is currently experimental. Features and APIs may change."; requirements Java >= 17, Maven >= 3.6.0; `nx add @nx/maven`; "The plugin infers targets from Maven phases and plugin goals defined in your pom.xml files. By default, the target names are the Maven phase names"; "A root pom.xml at the workspace root is required so the analyzer can resolve the Maven project tree."; options table: `targetNamePrefix` (string, undefined) "Prefix all inferred Maven targets to avoid name collisions in polyglot workspaces.", `verbose` (boolean, false; also `NX_VERBOSE_LOGGING=true`); `include`/`exclude` globs on the plugin entry; "There is no per-project disable for @nx/maven. To stop inference entirely, remove @nx/maven from the plugins array"; and the sentence the lesson should end on: "You can use Maven with Nx without the plugin and still get task caching, task orchestration, and the project graph."
- https://nx.dev/docs/reference/nx-json (L32 notes): plugins are processed in order; a later plugin's same-named task wins; layering inferred → targetDefaults → project.json ("project level configuration will overwrite both `targetDefaults` and inferred tasks").
- `node_modules/@nx/maven` 24.0.5: README ("Note: The `@nx/maven` plugin is currently experimental."), `generators.json` (`init`, `ci-workflow`), `executors.json` (`maven`: "Runs Maven phases and goals via Maven executable.", `preferBatch: true`), executor schema (`phase`, `goals`, `args`).
- NOT fetched: https://nx.dev/docs/features/nx-plugins, …/tutorials/reducing-configuration-boilerplate, …/java/maven/executors (CURRICULUM links) — the writer must fetch them before quoting. `nx show project <name> --web` not run (browser).

## Deviations from CURRICULUM.md
- Project name is `dev.ledger:ledger-app`, not `ledger-app`.
- "compare `nx mvn-test ledger-app` with `nx test ledger-api`" is done by READING (`nx show project … --json`, or `--web`), not by running — see the side effect above. If the lesson wants a number, use the builder's one-off measurement (81 tasks / 28.0 s vs 1 task / 14.4 s) and say it was measured on a throwaway setup.
- The plugin entry stays in `nx.json` at the solution tag (CURRICULUM's check), so lessons 37+ run with it. If the orchestrator prefers the workspace without it, removing the plugin entry and the root `pom.xml` in a later start delta is a two-file change; the L36 check would then need a "lesson ≥ N" escape. Open issue.
