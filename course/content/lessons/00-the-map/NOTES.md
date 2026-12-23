# Lesson 00 — notes for the writer (answer-key side, INTUITION FIRST pilot)

**A reading lesson.** No code changes, no `lesson-00-*` tags. Its job: put the standing map in the reader's head before anything is built, and make sure the machine is ready. Every later lesson opens by pointing at this map with its own piece highlighted.

## Ideas, in teaching order (three)
1. **What you are going to build**: Ledger, a small bank — a web page in the browser, a server that owns the money and the rules, a database that remembers, and (much later) two small helper services. One sentence each; no technology names yet beyond "browser", "server", "database".
2. **The stack — what sits on what** (the first standing figure). Bottom to top on the server side: the JVM (runs Java) → libraries (other people's jars: a web server called Tomcat, a JSON library, a database driver …) → Spring Framework (the thing that creates your objects and connects them) → Spring Boot (the thing that picks sensible libraries and settings so you write almost no setup) → **your code** (a few dozen classes). BESIDE the stack, not in it: **Maven**, the build tool — it fetches the libraries, compiles your code and packs everything; it is gone once the program runs. The same picture for the browser side, shorter: the browser → Angular (the framework) → your components; beside it: **Nx**/npm, the tools that build it. Python bridge (use once): JVM ≈ the Python interpreter, a jar ≈ a wheel, Maven ≈ pip + build in one, Spring Boot ≈ what Django or FastAPI give you.
3. **The path of one click** (the second standing figure): Alice presses "Send money" → browser → Angular component → HTTP request → controller → service → repository → database, and the answer back. Each box gets the lesson number where it is built.

## The standing map — contents (what the two figures must contain; lesson numbers are where each piece is BUILT)
**Path of a click (left → right), final application:**
| Hop | What it is, in one plain sentence | Built in lesson |
|---|---|---|
| Browser page | what Alice sees and clicks | 15 (components), 18 (pages/routes) |
| Angular form + component | collects "from, to, amount", shows the result | 19, 20 (forms), 16 (state) |
| Generated Angular client | a function per server operation, made from the contract | 29 (26 writes the contract) |
| HTTP request `POST /api/transfers` + token | the message that crosses the network; the token says who is asking | 17 (HTTP, proxy), 30 (token in the browser) |
| Security filter chain | the doorman: checks the token before anything else runs | 31, 32, 34 |
| Controller | the front counter: turns the HTTP message into a method call | 04, 25 (from the contract), 12 |
| Service | the rules: enough money? both accounts exist? all or nothing | 03 (objects wired together), 11–13 |
| Repository | the filing clerk: reads and writes rows | 11 |
| Database (H2) | where balances and the ledger lines live; migrations keep its shape | 11, 12 |
| After the money moved: notification | Ledger tells a second service; the browser shows it | 40, 41, 42, 43 |
| Account overview | Ledger asks two services and composes one answer | 46 (rates service), 51 (composition), 47 (who may call whom) |
| One change through every hop | a memo on a transfer, from contract to database to browser | 51 (planned) |
**Beside the path — the tools that build and check it (not part of the running program):**
| Tool | One plain sentence | Lessons |
|---|---|---|
| Maven | fetches libraries, compiles, tests, packs the server into one file | 01 (uses it), 02 (what it did), 49 (the POM properly), 07, 08, 43, 41, 42, 45 |
| The OpenAPI contract | one file that says exactly which messages may cross the network; code on both sides is generated from it | 26–30, 40–42, 48 |
| Nx + npm | builds and tests the browser side, knows which project depends on which | 15 onward (used), 32–36 (explained) |
| Tests | programs that check the program | every lesson's checks; 22, 40 |
**The stack (bottom → top), server side:** JVM → libraries (jars from Maven Central) → Spring Framework → Spring Boot → Ledger's code. Lessons: 01 runs the whole stack once; 02 says where the jars come from; 03 opens Spring Framework's main idea (the container); 04 onward add Ledger's code layer by layer.
The app builder has a `course/content/_shared/map.json` in progress (not mine): the two tables above are the content it should carry; lesson numbers above are checked against the answer key as of lesson 50 plus the plan for 48.

## Start / solution state
None. The learner's `practice/` repo is created from `lesson-01-start` as before; lesson 00 changes nothing in it.

## Checks (4, all about the machine; they PASS on a healthy set-up at any lesson)
`java` (prints `java -version`, requires specification version ≥ 21) · `node` (Node 24) · `maven-wrapper` (`./mvnw -v` in `apps/ledger-api` reports Apache Maven 3.9.15 — the first run downloads Maven once, which is better here than in the middle of lesson 01) · `nx` (`npx nx --version`).
Real output on this machine: `Apache Maven 3.9.15 (98b2cdbfdb5f1ac8781f537ea9acccaed7922349)` / `Maven home: ~/.m2/wrapper/dists/apache-maven-3.9.15/9925cc1d` / `Java version: 25.0.2, vendor: Homebrew, …`. `scripts/verify-all.sh` prints `lesson 00 [reading lesson: its checks pass on lesson-01-start ✔]`.
Honest scope: these checks grade the environment, not understanding. A quiz is the only test of the ideas. If the writer wants an activity: "open the running finished app" is NOT available at lesson 00 (nothing is built) — do not promise it; the map figures are the lesson.

## Contract with the course app (for the app builder; also in DECISIONS D-P2M-11)
- `curriculum.json` marks the lesson `"code": false`. Such a lesson has no `lesson-NN-start` / `lesson-NN-solution` tags.
- **Start**: nothing to bring into `practice/` (mark it started; do not look for a tag). **Check**: run its `checks.json` exactly like any lesson (cwd = `practice/`). **Compare / Reveal / Apply solution / Reset to lesson start / solution diff**: not offered (there is no solution). **Passed** = its checks pass. It counts in progress like any lesson; prev/next come from the phase array as usual (00 → 01).
- `practice/` is still initialised from `lesson-01-start` (which now contains the Maven scaffold — see lesson 01's notes).
- CLI: `npm run check -- 00` works; `scripts/verify-all.sh` skips the start/solution cycle for `"code": false` lessons and runs their checks once against `lesson-01-start`.

## Own vs lookup (INTUITION FIRST addendum)
- **Own:** the two pictures (stack; path of a click) and the one-sentence job of each box; "Maven and Nx build the program, they are not in it".
- **Lookup:** every version number, every tool flag, every lesson number.

## With your assistant (one honest moment)
"Ask your assistant: 'In this repository, where would a change to how transfers are validated go?' Then check its answer against the map: it should name the service layer on the server (not the Angular form alone, not the controller), and it should not need a new library." The point of the map is exactly to be able to judge such an answer. (Not gradable; a Your-turn at most.)

## Deferral ledger (things lesson 00 names without explaining)
Every box is named here and explained in the lesson listed in the tables above. Nothing else is promised.

## Sources
No external facts beyond tool versions (CLAUDE.md's verified toolchain table). Sequencing model for the writer to name: *Spring Start Here* ch. 1 (why a framework at all), *Maven by Example* ch. 1 (what a build tool is) — not consulted by me.

---

## Writer's notes — intuition-first pilot (2026-12-20)

**Idea list, in order.** (1) What Ledger does (accounts, deposit, the 40.00 transfer, history, login, notifications) and the hard problems hiding in it. (2) Three programs, not one: frontend / backend / database, from a bank branch (counter slip, clerk, ledger book in the back room), and "But why three?" (the browser is the user's; many browsers, one truth; memory vanishes, disks don't). (3) What a Java program physically is: source file → `javac` → class file (bytecode) → JVM; jars as zipped class files; why a build tool exists (34 jars, compile against them, test, pack, identically everywhere); Maven beside the stack. (4) Library vs framework (who calls whom); Spring Framework = creates/connects objects (kitchen manager) + answers HTTP; Spring Boot = the pre-assembled version (flat-pack vs delivered). (5) The stack read bottom-up, with a start-up trace table. (6) The browser side: Angular, components, TypeScript; npm/Nx beside that stack. (7) Nx: one workspace, several projects, re-test only what a change touches (house renovation). (8) The contract (restaurant order slip; drift vs generation). (9) The path of one click (map + hop table with lesson numbers + sequence figure), a Worked example "where does the balance rule go?" and a Your turn "which layer lied?". (10) How the course works: phases table, lesson shape, own vs look up, a Try-it with the assistant, the machine check.

**Pictures used (and kept as vocabulary for later lessons):** bank branch (counter / clerk / back-room ledger book) for frontend/backend/database; kitchen manager who hires the staff and hands out tools (Spring container — CLAUDE.md's own image, reused in 03); flat-pack vs assembled furniture (Spring Boot); house renovation (Nx affected — CLAUDE.md's image); restaurant order slip (contract); doorman / front counter / filing clerk (security / controller / repository).

**Figures (10):** 0.1 stack map, `builtThrough: "00"` (only the JVM solid); 0.2 three programs; 0.3 what a Java program is; 0.4 library vs framework (compare); 0.5 stack map, highlight `your-code`, legend overridden so the accent reads "the layer you write" (the default legend says "this lesson", wrong in a reading lesson); 0.6 browser-side stack; 0.7 workspace map; 0.8 contract drift vs generation (compare); 0.9 click-path map, highlight `service`, legend overridden ("where the rules live"); 0.10 sequence of the 40.00 transfer (one load step omitted, said so in the text).

**map.json changes (committed separately):** stack `lessons` now follow the new order (your-code 01/03/04, spring-boot 01, spring-framework 01/03, libraries 01/02, maven 01/02/49); click-path lessons per the builder's table; plainer labels for a reader on day one ("HTTP request over the network", "Security check", edges "sends", "arrives at the server", "afterwards"; notifications sub "Express · a second server"; JVM sub "runs class files · Java 25"); workspace subs "the server (Maven)", "rules and storage"; architecture view `app`/`pom` lessons include 01, 02, 49. Kit tests (map.spec, kit-features.spec, validator-format3.spec) pass: 62/62.

**Books modelled on (sequencing only, nothing quoted):** Spilcă, *Spring Start Here*, ch. 1 "Spring in the real world" (why a framework at all; the ecosystem before any code) for the Spring section; *Head First Java*, ch. 1 "Breaking the surface" (source → compiler → bytecode → JVM, told as a picture before syntax) for "What a Java program is"; Sonatype, *Maven by Example*, ch. 1 "Introducing Apache Maven" for "Why a build tool exists"; angular.dev "What is Angular?" for the Angular section's order (framework → components → tooling).

**What was run:** `npm run check -- 00 --repo <worktree of lesson-01-start>` → 4/4 pass (java, node, maven-wrapper, nx). Note for the orchestrator: the user's own `practice/` is still at the OLD lesson-01 start (no `mvnw`), so `npm run check -- 00` there fails the maven-wrapper check; practice/ needs re-seeding from the new `lesson-01-start` before the user takes the pilot.

**Facts used:** Alice 100.00 / Bob 50.00, transfer 40.00, 201 / insufficient funds (from `_shared/ledger-api-shapes.md`); 34 jars in the first runnable jar (lesson 02's measured `BOOT-INF/lib`). No other numbers.

**Deferral ledger:** every box is named and parked to the lesson that builds it (frontmatter `deferred`, 11 entries: 01, 01, 02, 03, 04, 09, 15, 23, 28, 32, 37).

**Validator / terms / render:** 0 errors, 0 warnings, 4,4xx prose words, 10 figures, quiz 5; terms list reviewed (every bold term and code token is defined in its sentence or parked); render-check ✔ at 2560×1440 and 1512×982, IDE open and closed, both themes, 640/1600 column widths (on a private server, port 4320).

**Unsure:** the lesson is long for "a map" (≈4,450 words). Nothing in it is deep, but the reader meets about fifteen names; each has one picture and a lesson number, and the two standing figures recur. If the user finds it heavy, the Nx and contract sections are the ones to shorten (both are re-taught from zero in 23 and 32).

---

## Pilot fixes after the cold-reader review (2026-12-20, second pass)

Review: `.course-state/pilot/COLD-READER.md`. Changes:
- **One picture family.** The bank branch is now the standing picture for all three lessons, written up as a mapping table in `course/content/_shared/pictures.md` for the writers of lessons 04+. Lobby counter + slips = frontend; everyone behind the glass = backend; the four people behind the glass = security (guard), controller (window clerk), service (officer), repository (archivist); ledger book = database; branch manager = Spring container; franchise kit = Spring Boot; calculator vs queue system = library vs framework; building = JVM; contractor = Maven. The kitchen-manager, flat-pack and restaurant order-slip pictures are gone. The contract is now the bank's printed slip form. The house renovation (Nx) stays as the one second picture, in one sentence.
- **Second half trimmed.** The Nx and contract sections became one short section, "Two tools you will meet later", with no figures. Old Figures 0.7 (workspace map) and 0.8 (contract drift vs generation) were moved out; their specs are below for the writers of lessons 08/18/35 (workspace) and 23 (contract). The click-path table now uses the branch roles consistently. The trap box "the frontend is not where the rules live" was cut (the Worked example proves it). Hibernate, Express and the Maven module names are gone. The phase table no longer carries lesson numbers, and one plain paragraph says that lesson numbers are labels and the sidebar order is the reading order.
- **Fixes.**
  - "Which layer lied?" now uses Alice's screen: 60.00 shown optimistically, then 100.00 after a reload.
  - Quiz Q5 is replaced with a stack question (a missing Tomcat class: the libraries layer, Maven's job).
  - The `javac` paragraph is split, and JSON is defined where it is first needed.
  - The Spring Boot paragraph now says Boot looks at which libraries are present, which prepares step 3 of the start-up table.
- **New section "How you work in this course"** (verified against README.md, `course/ui/src/app/lesson/lesson-page.ts` and `build-drawer.ts`, and `course/server/src/repo.ts` and `ide.ts`):
  - the course folder, and `practice/` as your copy of Ledger;
  - the right-pane tabs On this page / IDE / Build;
  - the terminal: Control+backtick, or the ☰ menu → Terminal → New Terminal; it opens in `practice/`;
  - "Start lesson NN" in Build → Task, which copies check files and new starter files and keeps your work;
  - Check my work, and Mark as read;
  - `npm run check -- 00` run in the course folder.
- **map.json** (`stack` view):
  - "Ledger's own classes" replaces "controllers · services · entities";
  - "creates your objects and connects them" replaces "wires";
  - "Tomcat · Jackson · later the database" replaces the list with Hibernate;
  - "runs class files" replaces "Java 25";
  - "starts the app · a web server inside · defaults" replaces the subtitle with "embedded web server";
  - the edge from your code to Spring Boot is now "runs on" (it was "started by").
  In the `workspace` view, `apps/ledger-api` is now coloured backend instead of build. Kit tests: 62/62.
- Figures: 8 (0.1–0.8). Validator 0/0. Render-check ✔.

### Figures moved out of lesson 00 (specs as they stood; renumber in the receiving lesson)
```diagram
{
  "type": "map",
  "view": "workspace",
  "figure": "0.7",
  "caption": "One workspace holds the Angular app, the notifications service, the Maven project for the server, and the contract between them.",
  "look": "Look at the dashed arrows out of the contract in the middle: two of the boxes are not written by hand at all. The next section says why."
}
```

```diagram
{
  "figure": "0.8",
  "type": "compare",
  "width": 500,
  "caption": "Written twice by hand, the two sides can disagree silently; generated from one contract, they cannot.",
  "look": "Look at the left side: the arrow between the two copies is dashed because nothing checks it. On the right that arrow is gone, replaced by two arrows out of one file.",
  "legend": [
    { "role": "frontend", "label": "frontend" },
    { "role": "backend", "label": "backend" },
    { "role": "build", "label": "the contract" },
    { "line": "dashed", "label": "unchecked, or generated" }
  ],
  "left": { "title": "Written twice by hand", "spec": { "type": "boxes", "nodes": [
    { "id": "ts", "label": "frontend: amount", "role": "frontend", "x": 10, "y": 10, "w": 150, "h": 40 },
    { "id": "java", "label": "backend: value", "role": "backend", "x": 10, "y": 130, "w": 150, "h": 40 } ],
    "edges": [ { "from": "ts", "to": "java", "label": "must match", "style": "dashed", "dir": "both" } ] } },
  "right": { "title": "Generated from one contract", "spec": { "type": "boxes", "nodes": [
    { "id": "spec", "label": "the contract", "role": "build", "x": 55, "y": 10, "w": 130, "h": 40, "accent": true },
    { "id": "ts", "label": "frontend code", "role": "frontend", "x": 0, "y": 150, "w": 105, "h": 40 },
    { "id": "java", "label": "backend code", "role": "backend", "x": 135, "y": 150, "w": 105, "h": 40 } ],
    "edges": [
      { "from": "spec", "to": "ts", "label": "generates", "style": "dashed", "labelPos": 0.65 },
      { "from": "spec", "to": "java", "label": "generates", "style": "dashed", "labelPos": 0.65 } ] } },
  "verdict": "Change one file; both sides follow or fail to compile."
}
```
