# Ledger: a full-stack course that builds one bank

This folder is a local, self-contained course. Across <!--n:lessons-->52<!--/n--> lessons in <!--n:phases-->8<!--/n--> phases you build one application, **Ledger**, a
small bank: accounts, deposits, transfers with locking, a paged transaction history, JWT logins with ownership rules,
an OpenAPI contract that generates code for three tiers, an Express notifications service that hears about every
transfer, end-to-end tests, a single packaged jar, and a rehearsed Maven release.

The stack: Spring Boot 4.1 on Java 21 (built with Maven), Angular 22 (zoneless, signals, Vitest), Nx 24 as the
workspace tool, OpenAPI Generator, Express 5 in TypeScript, Playwright. Every lesson continues the code of the previous
one, so the last lesson leaves you with the complete, running application.

Each lesson has the same parts: the lesson text (a short opening that says where the app stands and what the lesson
adds, the course's standing map with this lesson's piece highlighted, then one idea at a time with figures, worked
examples and "Your turn" exercises with solutions, and a task), automated checks that fail when you start and pass when
your work is done, three levels of hints, a short quiz, and an answer key you can compare your work against. The first
lesson, <!--n:first-->00<!--/n-->, is reading only: it introduces the map and has nothing to build.

## Prerequisites

Everything below is already installed on this Mac; this list is what the course actually needs.

| Tool | Version used | Notes |
|---|---|---|
| Node.js | 24.22.2 (via nvm) | Homebrew's Node 23 is first on `PATH` in a fresh terminal. Angular 22 does not support Node 23, so `npm start` re-runs itself under nvm's Node 24 automatically. |
| npm | 10.9.2 | |
| JDK | OpenJDK 25.0.2 (Homebrew, `/opt/homebrew/opt/openjdk@25`) | The code targets Java 21. `/usr/bin/java` is an Oracle JDK 23; the course scripts set `JAVA_HOME` to the Homebrew JDK 25 instead. |
| Maven | 3.9.15 | The Ledger backend uses its own Maven Wrapper (`apps/ledger-api/mvnw`, also 3.9.15). The system `mvn` is only needed by the experimental `@nx/maven` plugin from lesson 36 on. |
| git | 2.39 | |
| code-server | 4.145.2 | The embedded editor (VS Code in the browser), installed in `~/.local/share/ledger-course/ide/` with the Java, Maven, Angular and ESLint extensions. |

Network access is needed for Maven Central and the npm registry (first builds, lesson 33's library generator, lesson 36's
analyzer download, lesson 42's mirror check). There is no Docker, no cloud account and no paid API.

`scripts/env.sh` is the shared environment for every course script: it puts nvm's Node 24 first on `PATH`, points
`JAVA_HOME` at JDK 25 (falling back to JDK 21 or `/usr/libexec/java_home`), and sets `CI=true` and `NX_DAEMON=false`
so test runners do not wait for input. Source it in any terminal where you run Ledger commands yourself:

```sh
source scripts/env.sh        # from this folder; from inside practice/ it is: source ../scripts/env.sh
node -v                      # v24.22.2
echo "$JAVA_HOME"            # /opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home
```

## Starting the course

```sh
npm start
```

That one command (`scripts/start.mjs`):

1. re-runs itself under Node 24 if the current Node is not supported;
2. sets `JAVA_HOME` and `PATH` the same way `scripts/env.sh` does;
3. on the first run, installs the course's npm dependencies and builds the course UI (`course/ui/dist`);
4. starts the helper server on **http://localhost:4300**, which serves the course UI and its API;
5. on the first run, creates your practice repository `practice/` as a copy of the answer key at `lesson-01-start`
   (fresh git history) and runs `npm install` in it; this takes a few minutes once;
6. starts the embedded IDE (code-server) on **http://127.0.0.1:4310**, opened on `practice/`;
7. opens the browser on lesson 01 (first run) or the dashboard (later runs).

`Ctrl+C` in that terminal stops the helper server and code-server. `npm start -- --no-open` (or `LEDGER_NO_OPEN=1`)
skips opening the browser; `LEDGER_VERBOSE=1 npm start` prints the helper server's log in the terminal.

| Port | What |
|---|---|
| 4300 | Course UI and helper server |
| 4310 | Embedded IDE (code-server) |
| 4200 | Your Angular dev server (`npx nx serve ledger-web`) |
| 8080 | Your Spring Boot API (`npx nx serve ledger-api`) |
| 3001 | Your Express notifications service (`npx nx serve notifications`, from lesson 37) |
| 14200, 18080, 13001 | The same three processes started by the Playwright tests (lesson 40) |

## A tour of the course app

The layout follows a documentation site: a slim navigation rail on the left (Course, Lessons, Settings; the keyboard
shortcuts button and the theme toggle at the bottom), a collapsible sidebar listing phases and lessons with their
status, and the main column. Dark mode is true black (`#000000`, for OLED screens) and is the default; light mode is a
full theme with the same structure. The theme toggle cycles dark, light and "match system".

**Dashboard** (`/`). Progress per phase, lessons passed, "Solved unaided" (lessons passed without revealing the
solution), a Continue button, and a Ledger architecture map whose parts light up as you build them. If `practice/`
does not exist yet, the dashboard offers "Prepare practice repo".

**Lesson page** (`/lesson/NN`). The header shows the lesson number and title, status chips, a **Highlighter** toggle
and the main **Check my work** button. The lesson text opens with a lead paragraph and the standing map (the same picture
of Ledger throughout the course, with the part this lesson teaches in crimson and the parts not built yet dashed), and
ends with three takeaways, suggested reading and a "Parked for later" list: what the lesson named without explaining,
each with a link to the lesson that comes back to it, or the note "look it up when needed" for details no lesson
drills. "Your turn" exercises have a collapsed "Show solution"; figures are numbered per lesson (Figure 17.3 is lesson
17's third figure). The quiz is at the bottom; every option has an explanation. A reading-only lesson (lesson
<!--n:first-->00<!--/n-->) has no task, checks or solution: its page shows the text and the quiz, and it counts as done
once read.

The right-hand pane has three modes, switched with pill tabs:

- **On this page**: a wide reading column with a table of contents that tracks your scroll position, plus your
  "Highlights & notes" for the lesson.
- **Build**: the build tools docked beside the lesson, in four tabs. *Task* (the task, the files to touch, each opening
  in the IDE, and "Start this lesson"), *Hints* (three levels, revealed one at a time), *Checks* (the streamed results of
  the lesson's checks, and "Compare files only"), *Solution* (the reveal flow below).
- **IDE**: code-server on `practice/` in a resizable split. The build tools open as a sheet over the editor. The
  iframe stays loaded when you switch modes, so the editor does not reload. If code-server is unavailable, the pane
  offers "Open practice/ in VS Code" for the desktop app.

**Start this lesson.** Starting lesson NN brings in what the course adds at that point: it copies the lesson's check
files (tests and check scripts, which are course-owned and always overwritten), adds any new starter files, and
3-way-merges the rare changes to files you already have (if a merge fails, your version is kept as `<file>.orig`). The
result is committed in `practice/` and tagged `lesson-NN-start`. Nothing you committed earlier is rewritten.

**Check my work.** Runs the lesson's checks in `practice/`, streaming each result, then compares your files with the
answer key at `lesson-NN-solution` without showing any solution code. Each file gets a verdict: matches the solution,
differs but the checks pass (a valid alternative), differs and a check fails, missing, or extra. Whitespace and
formatting differences are ignored; check files and generated files are not compared.

**Reveal solution.** A second, deliberate step (you confirm once per lesson). It shows your version of each file beside
the solution with a diff, and offers "Apply solution to this file", "Apply whole solution" and "Reset to lesson start".
Revealing or applying is recorded, so the dashboard can tell lessons solved unaided from the rest.

**Highlights and notes.** Select text in a lesson and a popover offers four colours (yellow, green, blue, pink),
"Add note" and "Copy". Click an existing highlight to change its colour, edit its note or remove it. `⌥H` highlights
the selection with the last colour used; the Highlighter toggle makes every selection a highlight at once. Highlights
work in prose, lists, tables and boxes, not inside figures or code blocks. They survive reloads and lesson edits;
a highlight whose text no longer exists is listed as orphaned rather than dropped. The list under On this page jumps to
each one and exports them as Markdown.

**Settings** (`/settings`, applied live and saved across restarts):

| Group | Settings |
|---|---|
| Appearance | Theme (dark, light, match system); reduce motion |
| Reading | Reading font (system sans, serif, or a dyslexia-friendly font if one is installed); reading font size; code font size; line height; reading column width; show "Your turn" solutions expanded |
| Highlights | Default colour; show or hide highlights; clear one lesson's highlights (with confirmation) |
| Embedded IDE | Open the IDE pane by default; IDE follows the course theme; IDE font size |

Sizes left at "Auto" adapt to the screen (17px text on a 14-inch MacBook, 18px on wider screens, 22px on a 27-inch
monitor). "Reset to defaults" restores everything.

**Motion.** Page changes, pane switches, sheets, dialogs and solution disclosures animate briefly (opacity and a small
movement). `prefers-reduced-motion` or Settings, Reduce motion, turns this off.

**Keyboard shortcuts** (press `?` for the list; `⌘` is `Ctrl` outside macOS):

| Keys | Action |
|---|---|
| `⌘ Enter` | Check my work |
| `⌘ ⇧ →` / `⌘ ⇧ ←` | Next / previous lesson |
| `⌘ ⇧ H` | Reveal the next hint |
| `⌥ H` | Highlight the selection with the last colour |
| `⌘ ⇧ B` | Toggle the build drawer |
| `⌘ ⇧ S` | Toggle the curriculum sidebar |
| `?` | Show the shortcut list |
| `Esc` | Close the shortcut list or the highlight popover |

Shortcuts do not reach the course app while the IDE has keyboard focus (the iframe is another origin); click the lesson
first. The pane shows a reminder when this happens.

## Working from the command line

Every learner command of the course app also exists as an npm script. Run them from this folder; the course app does
not need to be running.

```sh
npm run lesson -- init                       # create practice/ (the course app does this on its first start)
npm run lesson -- start 17                   # bring lesson 17's check files into practice/, tag lesson-17-start
npm run check -- 17                          # run lesson 17's checks against YOUR code (practice/)
npm run check -- 17 --only <checkId>         # one check (ids are in the lesson's checks.json)
npm run check -- 17 --json                   # machine-readable result
npm run compare -- 17                        # file-by-file verdicts against lesson-17-solution, no solution code shown
npm run compare -- 17 --run-checks           # run the checks first, then compare
npm run lesson -- hint 17                    # the next hint you have not seen (or: hint 17 2)
npm run lesson -- diff 17                    # the answer key's diff for the lesson (marks the solution as revealed)
npm run lesson -- apply 17 --yes             # copy the whole solution into practice/ and commit
npm run lesson -- apply 17 <file> --yes      # copy one solution file into practice/ (not committed)
npm run lesson -- apply 33 --yes --install   # ... and run npm install when the step changed package.json
npm run terms -- --lesson 01                 # every code token, flag and bold term with the line of its first use (review aid)
npm run pdf                                  # lesson PDFs in pdf/light and pdf/dark (only what changed; see pdf/README.md)
npm run pane-check                           # drag test of the Build sheet and the lesson | IDE divider (app must be running)
npm run lesson -- reset 17 --yes             # discard everything since lesson-17-start
```

`npm run lesson -- --help` lists the commands, and each one explains itself with `--help`
(`npm run lesson -- reset --help`). `apply` and `reset` change nothing without `--yes`.

`npm run lesson -- init` creates the practice repository exactly as the first `npm start` does (lesson 01's start
files, a fresh git history tagged `lesson-01-start`, `npm install`); the other commands tell you to run it when the
repository does not exist yet. All three scripts (`lesson`, `check`, `compare`) work on the same folder: `practice/`,
or the folder named by the `LEDGER_PRACTICE_DIR` environment variable when you set it.

`npm run check` runs against `practice/`, your code, whenever `practice/` exists; pass `--repo reference` to run the
same checks against the answer key. It exits 0 when every check passes and does not record progress.
`npm run compare` uses the last recorded check result (from Check my work in the course app or an earlier
`--run-checks`) and says so in its output; add `--run-checks` to run the checks on `practice/` first, so the "valid
alternative" verdict is current.

`NN` is the lesson number (`7` and `07` both work). `hint`, `diff` and `apply` are recorded in your progress exactly as
in the course app: a lesson whose solution you saw no longer counts as solved unaided. Applying a whole solution marks the
lesson "solution applied": it counts as done (Continue moves past it) but not as passed until its checks pass. Reset discards everything since
`lesson-NN-start`, including uncommitted and untracked files (ignored files such as `node_modules/` and `target/` stay).

## Repository layout

There are three git repositories in this folder.

```
sb-angular/                 the course repo: course app, lesson content, scripts, these docs
  package.json              npm start, npm run lesson, npm run check, npm run compare, ...
  scripts/                  start.mjs, env.sh, check.mjs, verify-all.sh, ref-tag.sh, push.sh, surefire-ran.mjs
  course/ui/                the course UI (Angular 22)
  course/server/            the helper server (Express 5, run with tsx)
  course/diagrams/          the diagram kit that draws every figure (JSON spec -> SVG)
  course/content/           curriculum.json and lessons/NN-slug/{lesson.md, quiz.json, hints.json, checks.json, checks/}
  course/tools/             content validator, render-check, screenshots, motion-check
  screenshots/              screenshots of the course app in both themes
  .course-state/            your progress, settings, highlights, logs (git-ignored)
  reference/                THE ANSWER KEY: a separate git repo (the Ledger Nx workspace), git-ignored here
  practice/                 YOUR REPO: a separate git repo, created on the first npm start, git-ignored here
```

- **`reference/`** holds two tags per lesson: `lesson-NN-start` (the previous lesson's solution plus this lesson's
  check files and stubs) and `lesson-NN-solution` (the completed step), for each of the <!--n:tasks-->51<!--/n--> lessons that have something to build:
  <!--n:tags-->102<!--/n--> tags in all. Lesson 43's tags are on the
  side branch `maven-lab`, which starts from `lesson-08-solution`. `lesson-<!--n:lastTask-->48<!--/n-->-solution` is the finished application;
  its own `README.md` explains how to run, test, package and release it. Read the answer key freely, but do not commit
  to it: the course app computes every lesson start and solution from it.
- **`practice/`** is where you work. The course app commits there only when you start a lesson or apply a solution
  (author "Ledger Course"); everything else is your own history.

## Running the finished application

The finished Ledger is the answer key at `lesson-<!--n:lastTask-->48<!--/n-->-solution` (or your `practice/` once lesson <!--n:lastTask-->48<!--/n--> passes). Its own
`README.md` has the full instructions; in short, from the workspace root, with `source scripts/env.sh` done first:

```sh
npx nx serve notifications     # Express on :3001
npx nx serve ledger-api        # Spring Boot on :8080, profile "dev", in-memory database
npx nx serve ledger-web        # Angular on :4200, proxies /api and /notify
```

From lesson 46 on there is a fourth program, the rates service: `npx nx serve rates-service` (Spring Boot on :8081).

Open <http://localhost:4200> and log in with a demo user. Both are seeded by the Flyway migrations
`V6__create_users.sql` and `V7__accounts_owner_user.sql` in `ledger-core`; the password is `password` for both.

| Username | Password | Owns | Roles |
|---|---|---|---|
| `alice` | `password` | account 1 (Alice, opening balance 100.00) | `USER`, `ADMIN` (sees `/api/admin/accounts`) |
| `bob` | `password` | account 2 (Bob, opening balance 50.00) | `USER` |

The packaged jar (`npx nx run ledger-api:package-prod`, lesson 41) uses the same two users, on a file database.

## Lesson order

Lesson order comes from `course/content/curriculum.json`, not from the numbers. Lessons that were added or split off
later keep the number they were given and sit where they belong in the reading order: <!--n:outOfOrder-->lesson 49 after 02, lesson 43 after 08, lesson 50 after 11, lesson 44 after 39 and lesson 51 after 46<!--/n-->.
Previous/next, the sidebar, the start deltas ("Start this lesson" applies the difference from the previous lesson *in
this order*) and "earlier lessons" all follow this order.

Minutes are each lesson's own estimate (`minutes` in its `lesson.md`). The tables and every count in this file are
generated from the curriculum by `node scripts/sync-docs.mjs`; do not edit them by hand.

<!-- lessons:start -->
**Phase 1. Backend foundations: Maven and Spring Boot core**

| # | Lesson | Min |
|---|---|---|
| 00 | The map: what you are going to build and what sits on what *(reading only: nothing to build)* | 45 |
| 01 | A running web server: your first Spring Boot application | 60 |
| 02 | What Maven did: the POM, where jars come from, the lifecycle and a jar you can run | 70 |
| 49 | The POM, properly: parents and inheritance, the wrapper, and plugins bound to phases | 75 |
| 03 | Inversion of Control: beans, the ApplicationContext and DI | 90 |
| 04 | REST controllers: exposing accounts over HTTP | 90 |
| 05 | Configuration, profiles and conditional beans | 95 |
| 06 | Validation and error handling with ProblemDetail | 85 |
| 07 | The reactor: multi-module builds and module selection | 90 |
| 08 | The dependency mechanism: scopes, transitives, conflicts and BOMs | 85 |
| 43 | Maven troubleshooting lab: reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh | 90 |

**Phase 2. Persistence: JPA, Flyway, transactions, locking and money**

| # | Lesson | Min |
|---|---|---|
| 09 | Spring Data JPA and H2 | 90 |
| 10 | Schema migrations with Flyway | 80 |
| 11 | A deposit is two writes: the journal, a transaction, @Transactional and the proxy | 75 |
| 50 | Exact money: BigDecimal, NUMERIC(19,4), money as a JSON string, and the deposit endpoint | 75 |
| 12 | Transfers | 90 |
| 13 | Locking: making transfers safe under concurrency | 95 |
| 14 | Transaction history with paging and queries | 90 |

**Phase 3. The Angular frontend**

| # | Lesson | Min |
|---|---|---|
| 15 | Standalone components and templates | 110 |
| 16 | Signals, services, DI — and events | 120 |
| 17 | HttpClient, the dev proxy, and your first project.json edit | 90 |
| 18 | Routing | 90 |
| 19 | Reactive forms: the deposit form | 90 |
| 20 | Signal Forms: the transfer form | 90 |
| 21 | httpResource and the transaction history view | 90 |
| 22 | Testing Angular: TestBed, fixtures, harnesses | 95 |

**Phase 4. OpenAPI contract-first**

| # | Lesson | Min |
|---|---|---|
| 23 | Writing the OpenAPI contract | 95 |
| 24 | Plugins and executions: generating Spring interfaces | 85 |
| 25 | Implementing the contract | 95 |
| 26 | Generating the Angular client as a cached Nx target | 95 |
| 27 | Swagger UI with springdoc and drift detection | 80 |

**Phase 5. Security: Spring Security, JWT and Angular auth**

| # | Lesson | Min |
|---|---|---|
| 28 | Spring Security fundamentals and users | 110 |
| 29 | Issuing and validating JWTs | 110 |
| 30 | Angular authentication: login, interceptor, guard | 100 |
| 31 | Authorization: ownership and method security | 110 |

**Phase 6. Nx deep-dive: tasks, caching, libraries and boundaries**

| # | Lesson | Min |
|---|---|---|
| 32 | The project graph, caching and affected | 90 |
| 33 | Libraries and generators I: ui and data-access | 100 |
| 34 | Libraries and generators II: feature libraries and the thin shell | 90 |
| 35 | Module boundaries | 85 |
| 36 | Plugins and inferred tasks (incl. the experimental @nx/maven) | 85 |

**Phase 7. Node.js, Express and microservices: the notifications service**

| # | Lesson | Min |
|---|---|---|
| 37 | A contract-first Express 5 microservice (generated TypeScript models) | 120 |
| 38 | Calling the microservice from Spring with a generated Java client, after the commit | 120 |
| 39 | Statements and a notifications panel through a second generated Angular client | 110 |
| 44 | One transfer end to end: generated models in three tiers and a correlation id | 120 |

**Phase 8. Ship it: end-to-end tests, profiles, packaging and release**

| # | Lesson | Min |
|---|---|---|
| 40 | End-to-end tests with Playwright | 110 |
| 41 | Profiles and resource filtering: one jar that serves the SPA | 120 |
| 42 | Repositories, settings.xml, and SNAPSHOT vs release | 110 |
| 45 | A shared parent POM: published, inherited, overridden, bumped | 110 |
| 46 | A second microservice: its own contract, a generated server on its side and a generated client on the caller's | 80 |
| 51 | Composing one reply from several services: the overview, parallel calls, timeouts and partial answers | 110 |
| 47 | Security across services: token relay, and every microservice checks the token itself | 120 |
| 48 | One feature through the whole workspace: a transfer memo from the contract to the browser | 120 |
<!-- lessons:end -->

The <!--n:lessons-->52<!--/n--> lessons add up to <!--n:minutes-->4,925<!--/n--> minutes, about <!--n:hours-->82<!--/n--> hours.

## Troubleshooting

**A port is already in use.** `npm start` fails with "The helper server exited" if 4300 is taken; code-server cannot start (the IDE pane
says so) if 4310 is taken. Find the process and stop it (often an earlier `npm start` in another
terminal):

```sh
lsof -nP -iTCP:4300 -sTCP:LISTEN      # likewise 4310, 4200, 8080, 3001
kill <PID>
```

`LEDGER_PORT` and `LEDGER_IDE_PORT` move the course to other ports if you need to. Lesson 40's end-to-end check refuses
to start while 14200, 18080 or 13001 is taken, and checks that it left them free afterwards.

**"Node 23 is not supported", or Angular/Nx errors in a fresh terminal.** Homebrew's Node 23 comes first on `PATH`.
`npm start` and every course check handle this themselves; your own terminals do not. Run `source scripts/env.sh` (or
`nvm use`, since `practice/.nvmrc` says 24) before `npx nx ...`. Check with `node -v`. The IDE's terminal is started
by the course with Node 24 and `JAVA_HOME` in its environment, but your shell profile may put Homebrew first again;
check `node -v` there too.

**`./mvnw` picks the wrong Java.** Without `JAVA_HOME`, the wrapper uses `/usr/bin/java` (JDK 23). It compiles Ledger,
but it is not the verified toolchain. `source scripts/env.sh` sets JDK 25.

**System `mvn` versus the wrapper.** Always build Ledger with the wrapper from `apps/ledger-api`
(`./mvnw ...`, or the Nx targets such as `npx nx test ledger-api`, which do exactly that). Running from that
directory matters: `.mvn/maven.config` and, from lesson 42, `.mvn/settings.xml` are found relative to it, and
`./mvnw -f apps/ledger-api/pom.xml` from the workspace root would not pick them up. The system `mvn` (Homebrew 3.9.15)
is used only by the `@nx/maven` analyzer (see below).

**Never `install` Ledger into `~/.m2`.** Do not run `./mvnw install` (or the `mvn-install` Nx targets) on Ledger. The
reactor resolves its own modules without it, and a stale installed `ledger-core` jar is the classic "it works on my
machine" trap taught in lessons 07 and 43. Lesson 36's check fails if a Ledger `.jar` or `.pom` exists under
`~/.m2/repository/dev/ledger`. If you installed by accident:

```sh
rm -rf ~/.m2/repository/dev/ledger
```

**`~/.m2/repository/dev/ledger` exists after lesson 42.** That is expected. Lesson 42's `deploy` passes through the
install phase, which the parent POM skips (`maven.install.skip`), but Maven's resolver still writes bookkeeping there:
for each of the four modules (`ledger-api`, `ledger-app`, `ledger-contract`, `ledger-core`) a `maven-metadata-local.xml`
(+ `.sha1`) and a `resolver-status.properties`, at module level and again under `1.1.0-SNAPSHOT/`. That is 24 small
files and no `.jar` or `.pom`, so nothing can resolve them as Ledger modules, and every lesson's checks still pass. The
folder exists on this Mac now, from building the answer key. Deleting it with the command above is safe.

**The experimental `@nx/maven` plugin (from lesson 36).** Lesson 36 registers `@nx/maven` 24.0.5, which Nx marks
experimental, with a root `pom.xml` aggregator so it can see the reactor. Two consequences remain for the rest of the
course:

- Every Nx command that computes the project graph runs the plugin's Maven analyzer with the **system** `mvn` (there is
  no wrapper at the workspace root). It adds roughly 0.5 to 2.5 seconds per command (measured with the daemon off), and the first run downloads
  the analyzer into `~/.m2/repository/dev/nx/`. On a machine without a system Maven the analyzer would presumably fail
  and take every Nx command with it; this was not tested.
- The plugin infers targets named `mvn-validate` ... `mvn-install` ... `mvn-deploy` on projects named
  `dev.ledger:ledger-app` and so on. **Do not run them.** Every inferred phase target depends on `mvn-install` of the
  upstream modules, which installs Ledger into `~/.m2` (see above). The `mvn-` prefix exists so that course commands
  such as `nx run-many -t test` never select them by accident. Use the hand-written targets (`npx nx test ledger-api`,
  `build`, `serve`, `package-prod`).

**Resetting your work.** To discard a lesson's work, use "Reset to lesson start" in the Solution tab (or
`git -C practice reset --hard lesson-NN-start && git -C practice clean -fd`). To start the whole course over:

```sh
# stop npm start first (Ctrl+C)
rm -rf practice
rm .course-state/progress.json     # optional: also forget passed lessons, hints and quiz scores
npm start                          # recreates practice/ from reference@lesson-01-start
```

A recreated `practice/` is at lesson 01. The course does not fast-forward it: starting lesson NN applies only the
delta from the previous lesson's solution, so to resume later in the course, start and solve (or start and "Apply
whole solution" to) each lesson in order. Applying counts as revealing.

**The IDE does not load.** The pane says why (still starting, not installed, crashed). The code-server log is
`.course-state/logs/code-server.log`. "Open practice/ in VS Code" opens the desktop editor instead; `LEDGER_NO_IDE=1
npm start` disables the embedded IDE.

**"groups/excludedGroups require TestNG, JUnit48+ or JUnit 5 … on project test classpath".** A backend check
(`./mvnw test -Dgroups=lesson-NN`) stopped in `ledger-contract`. That module has no tests and no JUnit; Surefire
normally does nothing there, but once an IDE has created `ledger-contract/target/test-classes` it starts, and the tag
filter fails the build. The fix is lesson 24's Surefire block, the first plugin in `ledger-contract/pom.xml`:
`maven-surefire-plugin` with `<configuration><skipTests>true</skipTests></configuration>`. The checks that run the
reactor with `-Dgroups` start with `scripts/surefire-guard.mjs`, which names any module missing the block and prints
it ready to paste (`node scripts/surefire-guard.mjs practice/apps/ledger-api` runs it by hand).

**Lesson 33 adds npm packages.** The Nx library generator runs `npm install` in `practice/` and adds `ng-packagr` and
three small tools (network needed once). If you used "Apply whole solution" for lesson 33, run `npm install` in
`practice/` afterwards.

## Where state lives

All runtime state is in `.course-state/` (git-ignored); deleting a file resets only that piece.

| Path | Contents |
|---|---|
| `.course-state/progress.json` | Current lesson; per lesson: status, start and pass times, last check result, hints used, quiz score, when the solution was revealed |
| `.course-state/settings.json` | Settings page values (the browser's `localStorage` caches them) |
| `.course-state/highlights/NN.json` | Highlights and notes per lesson |
| `.course-state/logs/` | `code-server.log` |
| `~/.local/share/ledger-course/ide/` | code-server, its extensions and its user settings (outside this folder) |

## Remotes

Both are private GitHub repositories.

- Course: `github.com/Ashhab95/ledger-course` (this folder, without `reference/` and `practice/`).
- Answer key: `github.com/Ashhab95/ledger-course-answer-key` (`reference/`, with `main`, `maven-lab` and every lesson
  tag).

`scripts/push.sh` pushes both, using the GitHub CLI's stored credentials. `practice/` has no remote; add one if you want
a backup of your own work.

## For maintainers

```sh
npm test                               # course unit tests (diagram kit, helper server)
npm run validate                       # lesson content validator (course/tools/README.md)
npm run render-check                   # every figure, both themes, target screen sizes (needs the course app running)
npm run screenshots                    # screenshots/ in both themes
node scripts/sync-docs.mjs             # lesson counts and the lesson tables in README.md / ARCHITECTURE.md, from curriculum.json
npx tsx course/tools/map-preview.mjs --out <dir>   # the standing map (course/content/_shared/map.json) drawn at each step
bash scripts/verify-all.sh [--from NN] [--to NN] [--skip-earlier]   # every lesson fails at start, passes at solution
```

`CLAUDE.md`, `CURRICULUM.md`, `DECISIONS.md`, `BLOCKERS.md` and `ARCHITECTURE.md` record how the course was built and
why.
