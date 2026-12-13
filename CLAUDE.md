# CLAUDE.md — Ledger full-stack course (read me first)

This folder is an autonomously built, local, project-based course that teaches full-stack development by building
ONE bank app ("Ledger"). The full mission statement is **prompts/PROMPT.md** (never modify anything in prompts/).
State files: **PROGRESS.md** (checklist, source of truth), **DECISIONS.md** (choices + reasons), **BLOCKERS.md**.
On any start/resume: read PROGRESS.md → CLAUDE.md → DECISIONS.md, then continue from the first unchecked item.

## Learner profile
Recent McGill CS grad. Strong CS fundamentals, OOP, Python; some Java from school; limited TypeScript; **no** Angular,
Nx, Spring, or Maven. Do not teach programming basics. Teach concepts and the *why*, with Python comparisons where
they help (e.g. `pip`/`pyproject` ↔ Maven, decorators ↔ annotations, FastAPI ↔ Spring MVC, Pydantic ↔ Bean Validation).

## Operating rules (from prompts/PROMPT.md, binding for every agent)
1. PROGRESS.md is the source of truth; update it after every meaningful step.
2. Never ask the user anything. Make the most reasonable choice, log it in DECISIONS.md, keep going.
3. If something truly cannot be done, log it in BLOCKERS.md with what was tried, build the best workaround, move on.
4. Commit early and often in every repo with clear messages.
5. Use subagents for parallelizable work; each gets a self-contained brief that says "read CLAUDE.md first".
   Never let two agents write the same file.
6. Ground everything in official docs fetched live. Never guess APIs. Mark anything unverified as such.
7. **Subagent models.** Use Fable only for planning (P1), building the answer key (P2), and the course app/UI build (P3).
   Launch all other subagents with model **"opus"**: the curriculum critic, design reviewer, lesson-writing agents (P4),
   the learner test (P5), fact-checkers, validator fixes, and screenshot passes. Use model **"sonnet"** for purely
   mechanical tasks (running commands, renaming, formatting). If a cheaper model's output fails a gate twice, retry
   that task with Fable.
8. Never declare a phase done before its gate passes. Fix and re-run. Never weaken or delete tests to pass a gate.

## Verified toolchain (checked live on 2026-11-08; see DECISIONS.md D-001…D-005)
| Tool | Version | Notes |
|---|---|---|
| Node | **24.22.2** (nvm, LTS) | Homebrew Node 23.11 is first on PATH in fresh shells → launcher re-execs under nvm Node 24 |
| npm | 10.9.2 | |
| Java (runtime) | **OpenJDK 25.0.2** (Homebrew, `/opt/homebrew/opt/openjdk@25`) | `/usr/bin/java` is Oracle OpenJDK 23; scripts export JAVA_HOME to JDK 25 |
| Java (release target) | **21** | `<java.version>21</java.version>` in parent POM |
| Maven | 3.9.15 (system) → project uses **Maven Wrapper** | `mvn wrapper:wrapper` (maven-wrapper-plugin 3.3.4, type `only-script`) |
| Angular | **22.2.5** (`@angular/cli` 22.2.6, `@angular/build` 22.2.6) | TypeScript **>=6.0 <6.1**; zoneless + Vitest are defaults since v21; Signal Forms stable in v22 |
| Nx | **24.0.5** (`@nx/angular`, `@nx/express`, `@nx/node`, `@nx/playwright`, `@nx/vite`, `@nx/eslint`, `@nx/js`) | `@nx/maven` 24.0.5 exists but is **experimental**; infers targets from Maven phases; needs a root pom.xml |
| Spring Boot | **4.1.2** (Spring Framework 7.0.x, Spring Security 7.1.x, Spring Data 2026.0) | Boot 4 modularized starters: `spring-boot-starter-webmvc`, `-data-jpa`, `-flyway`, `-validation`, `-security`, `-security-oauth2-resource-server`, `-restclient`, `-test`, `-webmvc-test`, `-data-jpa-test`; Jackson **3** (`tools.jackson`); `@MockitoBean` replaces `@MockBean` |
| springdoc-openapi | **3.2.0** (`springdoc-openapi-starter-webmvc-ui`) | Swagger UI at `/swagger-ui.html`, spec at `/v3/api-docs` |
| openapi-generator | **7.27.0** (Maven plugin `org.openapitools:openapi-generator-maven-plugin`), CLI `@openapitools/openapi-generator-cli` 2.42.0 | `spring` generator has `useSpringBoot4`; `typescript-angular` supports `ngVersion` up to 22.x |
| Flyway / H2 | 12.4.0 / 2.4.240 (versions managed by Boot's BOM) | H2 in PostgreSQL mode: `jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH` |
| JWT | Spring Security `NimbusJwtEncoder.withSecretKey(...)` (since 7.0) + `NimbusJwtDecoder.withSecretKey(...)` | No extra JWT library |
| Express | **5.3.0** | Node ≥18; async handlers auto-forward rejections |
| Playwright | 1.65.0 | screenshots + e2e |
| Embedded IDE | **code-server 4.145.2** (VS Code 1.145.2), macOS arm64 tarball in `~/.local/share/ledger-course/ide/` | `--auth none`, own `--user-data-dir`/`--extensions-dir`; no X-Frame-Options → iframe OK. Extensions (Open VSX): redhat.java, vscjava.vscode-java-debug/-test/-maven/-dependency, angular.ng-template, dbaeumer.vscode-eslint |

## UI DESIGN (user instructions, latest wins — 2026-12-12 supersedes the 2026-11-08/09 "liquid glass, dark only" brief)
- **Follow the angular.dev docs style** (user, 2026-12-12: "for the ui, you can follow the angular.dev style, https://angular.dev/overview"). Study the live site (screenshot https://angular.dev/overview and a guide page such as https://angular.dev/guide/signals in light and dark with Playwright) and match its layout and feel: slim primary navigation rail, a collapsible secondary docs sidebar listing phases → lessons, a centred reading column with a right-hand "On this page" table of contents that tracks scroll, large confident headings, clean cards with thin borders, pill-shaped buttons and tabs, tidy code blocks with a header bar (file name, copy button), generous spacing, crisp light and dark themes with the same structure. Use its *style*, not its *brand*: no Angular logo, name, illustrations or copied assets, and our own accent colour (the notes' crimson/blue) rather than Angular's gradient. Where angular.dev and the professor-notes look differ, angular.dev governs the app chrome and layout; the notes govern the lesson content blocks (question cards, titled boxes, answers panel, takeaways).
- **No liquid glass.** Remove the glass look entirely: no `backdrop-filter`, no translucent layered panels, no specular highlights, no gradient backdrop. The UI is **flat, clean and typographic**, like well-set lecture notes: solid surfaces, hairline borders, generous whitespace, restrained colour, small radii, at most a very soft shadow on overlays (sheets, menus).
- **Both light and dark mode, properly designed, with a visible toggle** (header) and a "match system" option. Dark stays the default on first run and is **true black, built for OLED screens** (user, 2026-12-12): the page, the navigation rail, sidebars, the reading column, cards, code blocks and the IDE editor/sidebar backgrounds are all pure `#000000` so those pixels are off; panels are separated by hairline borders (`#1f1f1f`–`#2a2a2a`) and spacing, not by grey fills. The only non-black fills are small ones that carry meaning (callout tints, diagram role fills, selected/hover states, buttons), kept dark and low-area. No dark-grey page (`#0d1117`, `#121212`, …) anywhere; the screenshot pass asserts computed `rgb(0, 0, 0)` for body, rail, sidebar, main column, code blocks and the IDE panes. Text `#f5f5f7`; light is a real first-class theme (white page, ink text), not a hidden flag. The embedded IDE follows the chosen theme (Dark Modern with the OLED overrides / Light Modern). Diagrams use the kit's dual palette. Every screen must pass contrast (WCAG AA) in both themes.
- **Settings page** (route `/settings`, linked from the header; applies live, persists across restarts via the helper server in `.course-state/` with localStorage as cache): theme (light / dark / match system); reading font size; code font size; reading font (system sans / serif / the reader's choice of a dyslexia-friendly stack if available locally — never bundle proprietary fonts); line height; reading column width; reduce motion; IDE font size and whether the IDE follows the course theme; show/hide the IDE pane by default; "Your turn" solutions collapsed or expanded by default; reset to defaults. Implement as CSS custom properties on `<html>` so lessons, callouts, code blocks and diagrams all scale together; diagrams must stay legible at every setting.
- Fonts: system stacks only (`-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, …` for UI; `ui-serif, "New York", Georgia, …` as the serif reading option; `ui-monospace, "SF Mono", Menlo, …` for code).
- Motion: still smooth and restrained (transform/opacity only, 180–300 ms, `prefers-reduced-motion` and the Settings switch honoured).
- Lesson pages should feel like the professor's notes the user likes (see PROF-NOTES STYLE): large lesson number + title with a short accent rule, three question cards, coloured section headings, titled boxes with a tab on the top-left border (Key concept violet, Worked example navy, Your turn green, Common trap orange with a left bar, Answers as a dark panel), dark terminal-output blocks, numbered 01/02/03 takeaways. Original design; no Apple/Angular brand assets. Screenshots for the gate are taken in BOTH themes.

## Repository layout (see DECISIONS.md D-006)
```
sb-angular/                 ← git repo "course" (tracks everything EXCEPT reference/ and practice/)
  prompts/                  ← mission (read-only)
  CLAUDE.md PROGRESS.md DECISIONS.md BLOCKERS.md CURRICULUM.md ARCHITECTURE.md README.md MORNING_REPORT.md
  package.json              ← `npm start` launches the whole course (scripts/start.mjs)
  scripts/                  ← start.mjs, env.sh (JAVA_HOME/Node guards), verify-all.sh, check.mjs
  course/                   ← course app: Angular UI (course/ui), helper server (course/server), lesson content (course/content)
  reference/                ← ANSWER KEY: separate git repo, the Ledger Nx workspace, tags lesson-NN-start / lesson-NN-solution
  practice/                 ← LEARNER REPO: separate git repo, starts as a copy of reference @ lesson-01-start
  screenshots/              ← final Playwright screenshots
  .course-state/            ← progress.json, logs (git-ignored)
```

## Architecture summary of Ledger (the app the learner builds)
- `apps/ledger-web` — Angular 22 standalone app (zoneless, signals, Vitest). Talks to the API via dev-server proxy `/api → :8080`, `/notify → :3001`.
- `apps/ledger-api` — Maven multi-module Spring Boot 4.1 backend with parent POM: `ledger-contract` (OpenAPI-generated interfaces),
  `ledger-core` (domain, JPA entities, services, Flyway), `ledger-app` (controllers, security, main). H2 in PostgreSQL mode (in-memory for dev/test, file for prod profile). Money is `BigDecimal(19,4)`.
- `libs/api-contract` — the OpenAPI 3 spec (`ledger-api.yaml`), the single source of truth; generates Spring interfaces (Maven plugin) and the Angular client (`libs/api-client`, Nx run-commands target).
- `apps/notifications` — Express 5 service (TypeScript) the backend calls after a transfer commits; stores notifications/statements in memory.
- Features by phase: accounts → deposits → transfers → history → contract-first → auth (JWT) → Nx libraries → notifications/statements → e2e + packaging.

## Course mechanics (shared contract for all agents)
- 44 lessons in 8 phases (CURRICULUM.md v3). **Lesson ORDER comes from `course/content/curriculum.json` phase arrays, not from the number**: lesson 43 (Maven troubleshooting lab) follows 08, lesson 44 (end-to-end walkthrough) follows 39. "Previous lesson" for start deltas, prev/next navigation and verify-all's "earlier lessons" means the previous entry in that flattened order; lesson 43's tags live on a side branch from lesson-08-solution. Lessons live in `course/content/lessons/NN-slug/` with: `lesson.md` (YAML frontmatter: id, slug, title, phase, minutes,
  concepts[{name,url}], files[], prereqs[], figures; body per LESSON STYLE: "The one thing to remember" → per-concept flow (question → :::intuition → steps → ```diagram → code → :::gotcha) → "Your task" :::recipe → quiz),
  `quiz.json` (3–5 questions; EVERY option has an explanation), `hints.json` (levels 1–3, progressive), `checks.json`
  (ordered shell checks run in practice/: {id,title,cwd,cmd,timeoutSec}). `course/content/curriculum.json` orders phases/lessons (slugs are the source of truth).
- **Check-file policy:** check files are course-owned; the learner never edits them; a later `lesson-NN-start` delta may overwrite or move earlier check files (the course app overwrites check files on "start lesson" and 3-way-merges other files). Backend checks run reactor-wide from `apps/ledger-api` and end with `node $LEDGER_ROOT/scripts/surefire-ran.mjs . 1` so a `-Dgroups` filter cannot pass vacuously. Angular checks run `npx nx run-many -t test` workspace-wide. Controller tests assert JSON only. Money is a JSON string (`"100.00"`) from L11; the contract declares it `type: string, format: number`.
- **Package layout (backend):** flat feature packages `dev.ledger.{account,transaction,transfer,money,user,security,notifications,bank,admin,config,support,web}`; modules `ledger-contract` (generated), `ledger-core` (domain, persistence, services, migrations), `ledger-app` (controllers, security, main). Run the app with `./mvnw -pl ledger-app -am spring-boot:run` (the parent's pluginManagement skips the Boot plugin everywhere; `ledger-app` sets `<skip>false</skip>`; `ledger-core` also sets `spring-boot.run.skip`).
- Reference repo tags: `lesson-NN-start` = previous solution + this lesson's check files (tests) + stubs; `lesson-NN-solution` = completed step.
  Start deltas add NEW files only wherever possible (so they apply cleanly to the learner's repo).
- JUnit tests for a lesson are tagged `@Tag("lesson-NN")`; Angular specs are named `*.lesson-NN.spec.ts`; checks select them.
- `npm run check -- NN` (root) runs lesson NN's checks against reference/ (or `--repo practice`). `scripts/verify-all.sh` proves each lesson FAILS at start and PASSES at solution. `scripts/ref-tag.sh start|solution NN "msg"` commits + verifies + tags while building the answer key.
- Learner commands (CLI + UI): start lesson, check, hint (3 levels), show solution diff, apply solution, reset to lesson start.

## Environment quirks every script must handle
- `source scripts/env.sh` sets `JAVA_HOME` (JDK 25 via Homebrew, fallback `/usr/libexec/java_home`), prepends nvm Node 24 to PATH, sets `CI=true` for non-interactive test runs.
- No Docker, no sudo, no cloud. Maven Central and npm are the only network dependencies (both verified reachable).
- Ports: course UI+helper **4300**, code-server **4310**, Angular dev server 4200, Spring Boot 8080, Express 3001.

## Teaching, lesson and diagram style (copied verbatim from prompts/PROMPT.md — binding for every lesson-writing agent; P5 reviewers must flag any lesson that breaks them)

TEACHING STYLE (important): I learn best from intuitive examples. Every concept should start with a concrete, everyday analogy or mental model before any jargon (e.g., the Spring application context as a restaurant kitchen that hires and hands out the staff, dependency injection as being handed your tools instead of building them, a parent POM as a family recipe card that children inherit and tweak, Nx affected as only re-testing the rooms you renovated). Tie analogies back to the Ledger bank app wherever possible. Show the idea in a small runnable example first, then the real code. Use diagrams (see DIAGRAM STYLE) for flows like the request lifecycle, DI, the Maven lifecycle, and the project graph. Prefer "here's what happens step by step when you click Send Money" walkthroughs over abstract definitions.
LESSON STYLE — modelled on my own study notes (see ../COMP 310/LaTeX/3. Processes.tex for a sample; read it once for tone):
- Flow per concept: the question this section answers (one line) → an INTUITION box (bold one-line takeaway first, then the everyday analogy) → how it works, step by step → a diagram → annotated code → gotchas. Analogy before formalism, always.
- Scale abstract numbers to human terms (e.g., "if one method call took 1 second, an HTTP round trip to the backend would take about a week"). Check the arithmetic of every scaled analogy before it ships.
- Use a fixed, consistent set of callout boxes across the whole course, each visually distinct: KEY IDEA (the load-bearing claim; sparingly, ~3–5 per phase), INTUITION (the analogy), JARGON (defines a term from nothing, assuming zero prior vocabulary), DEFINITION, GOTCHA (easy to get wrong; the bug you'd actually hit), RECIPE (a reusable step-by-step method, e.g. "adding a new endpoint end to end"), WORKED EXAMPLE (a trace on one concrete input showing intermediate state), FROM THE DOCS (a short verbatim quote from official docs, linked).
- Diagrams: never describe a flow in prose when it can be drawn. After every diagram, one short paragraph naming the ONE thing to look at.
- Explain every new term, annotation, decorator, and CLI flag where it first appears. Never drop a symbol without saying what it means.
- One consistent naming scheme and notation for the whole course (same entity names, variable names, terms as the official docs use). If two sources name something differently, use the official docs' term and mention the other once.
- Deep detail belongs at the point of use, not in an up-front digression. When several sections are different angles on ONE thing (e.g., one Send Money request travelling Angular → HTTP → controller → service → DB), open with a stage table (stage / layer / section) so they don't read as unrelated topics.
- Each phase opens with a short refresher that links back to what came before, plus a map figure of the Ledger architecture showing where this phase fits. Link everything together.
- Prefer bullets and tables over long prose; split long paragraphs. Dense and focused beats exhaustive.
- Real output beats assertion: where useful, show actual command/test output in one compact line ("Checked: mvn dependency:tree shows ..."), not big log dumps.
- Quizzes: write the question out in full before each answer, so I can cover the answer and test myself.
- Where official docs, diagrams, or tutorials compress or contradict something (e.g., a diagram that hides a step), flag it in a GOTCHA rather than silently picking one.
- No fluff: no "in this lesson we will" intros, no logistics, no filler recaps. Start with the idea.

DIAGRAM STYLE — lots of diagrams, in the style of my COMP 310/330 TikZ figures (see the figures in ../COMP 310/LaTeX/3. Processes.tex and 5. CPU Scheduling.tex; read the TikZ source for the look):
- Every lesson has at least one diagram; any flow, lifecycle, structure, or comparison gets drawn, never only described.
- Hand-built inline SVG (or a small reusable SVG diagram component kit), NOT default-themed Mermaid. Every diagram in the course must look like part of one set.
- Look: flat and clean. Thin dark outlines (~1px), soft pale fills that encode a ROLE consistently across the whole course (e.g., pale blue = frontend/Angular, pale green = backend/Spring, pale violet = Nx/build tooling, pale grey = database/infra, pale red = errors/failure path). One strong accent colour (a crimson-like red) reserved for the single thing that matters in that figure (the new piece, the bug, the path being taught). Muted slate grey for annotations and secondary arrows. Small sans-serif labels; monospace for code identifiers. Theme-aware: define the palette as CSS variables so it works in both dark and light mode.
- Arrows are labelled with what travels along them (e.g., "POST /transfers + JWT", "returns Observable<Account>", "selects, does not call").
- Diagram types to reuse throughout: layered stacks (Angular → HTTP → controller → service → repository → DB); step-by-step snapshot panels (the same picture at t=1,2,3, e.g., the DI container wiring beans, or the Maven lifecycle advancing phase by phase); timelines/Gantt-style rows (request lifecycle, Nx task pipeline, caching hits vs misses); before/after pairs (monolith vs Nx libraries, unrefactored vs refactored); trees/graphs (POM inheritance, Nx project graph, Angular component tree, route tree); and side-by-side comparisons.
- Include a small legend whenever colour or line style carries meaning.
- Every diagram has a numbered caption (Figure N.M) whose sentence is the punchline, followed by one short paragraph starting with a bold "Look at …" that names the ONE thing to notice — often something absent (a missing arrow, a call that never happens, a box that doesn't change).
- When a diagram from official docs is worth using, redraw it in this style and keep its own labels and code exactly; if you simplify it, say what you simplified.
- Render-check every diagram (Playwright screenshot in both themes): no overlapping labels, no crossing arrows where avoidable, readable at the lesson column width.


### What the sample notes (../COMP 310/LaTeX/3. Processes.tex, 5. CPU Scheduling.tex) actually look like — observed, so writers can match them
- **Opening:** a one-paragraph "The one thing to remember" before any section, then a KEY IDEA box with a single bold sentence. A short "questions this lesson answers" list, answered at the end.
- **Voice:** direct, second person, short declaratives; bold the load-bearing phrase inside a paragraph; `\term{}`-style first mentions of a term are bold + accent-coloured; cross-links everywhere ("see §…"). Humour is dry and rare.
- **Scaled analogies** are presented as a small 3-column table (operation / really / scaled), with the punchline row called out in the sentence after the table.
- **Figures:** every figure is followed by a paragraph that starts with a bold "**Look at …**" naming one thing (often an absence). Captions are full sentences and often say what was redrawn ("Redrawn from the deck").
- **Callout boxes** have a small uppercase title tab on the top-left border; KEY IDEA and GOTCHA-class boxes use the crimson accent, INTUITION uses ink, JARGON/FROM THE DOCS use slate. Box density in the sample: ~12 KEY IDEA, 7 JARGON, 6 INTUITION per 10-figure lecture — our lessons are shorter, so aim for 1–2 KEY IDEA, 1–3 INTUITION, 1–3 JARGON, ≥1 GOTCHA per lesson.
- **Palette (from the notes' preamble, light theme):** crimson `#C8102E`, ink `#15181D`, slate `#5A6472`, pale blue `#CFE4F2`, pale green `#7DE8AC`, pale violet `#A6A6F5`, pale red `#FF8A8A`, pale grey `#D9D9D9`, box grey `#F3F4F6`, rule grey `#D0D4DA`.
  **Dark theme (from "9. … (Dark).tex"):** crimson `#FF5A6A`, ink `#E8E8E8`, slate `#A3ACB9`, pale blue `#173A52`, pale green `#164A2E`, pale violet `#2E2A66`, pale red `#5C1C24`, pale grey `#2B2E33`, box grey `#121417`, rule grey `#3A3F47`, body text `#E6E6E6`.
- **Role → fill mapping for the whole course:** pale blue = frontend/Angular · pale green = backend/Spring · pale violet = Nx/build tooling (Maven, Nx, generators) · pale grey = database/infra/files · pale red = errors/failure paths · crimson = the ONE thing being taught in that figure · slate = annotations and secondary arrows.

### The diagram kit (course/diagrams) — how lessons draw
- Lesson Markdown embeds diagrams as fenced blocks: ```` ```diagram ```` containing a JSON spec. The helper server renders the spec to inline SVG with the kit at render time (same TypeScript module powers the Angular dashboard's architecture diagram). Writers never hand-position raw SVG.
- Spec shape (validated by the P4 content validator):
  `{ "figure": "3.2", "caption": "…punchline sentence…", "look": "Look at … (one short paragraph)", "type": "boxes|stack|timeline|panels|tree|compare", "width": 520 (≤ 560: the lesson column is 540px @1440 and 497px @1024; wider figures scroll), "legend": [{"role":"frontend","label":"Angular"}], ... type-specific fields ... }`
  - `boxes`: `nodes:[{id,label,role,x,y,w,h,mono?,accent?}]`, `edges:[{from,to,label,style:"primary|muted|accent|dashed",dir:"fwd|both|none", via?}]`, `groups:[{label,nodes:[…],role?}]`, `notes:[{x,y,text}]`
  - `stack`: `layers:[{label,role,sub?}]` (top→bottom), `arrows:[{from,to,label,style}]`, `side:[{layer,text}]`
  - `timeline`: `rows:[{label,segments:[{from,to,label,role}]}]`, `ticks:[…]`, `markers:[{t,label,accent?}]`
  - `panels`: `panels:[{title,spec:<boxes|stack>}]` (snapshots t=1,2,3 or before/after)
  - `tree`: `root:{label,role,children:[…]}`, `direction:"down|right"`
  - `compare`: `left:{title,spec}`, `right:{title,spec}`, `verdict?`
- Every spec must have `figure`, `caption`, `look`; if colour or line style carries meaning it must have `legend`. At most ONE `accent` element per figure (the thing being taught).
- Rendering rules: 1px ink outlines, role fills from CSS variables (`--dk-fill-frontend` …), labels in the UI sans at 12–13px, identifiers in monospace, arrow labels on a background pill so they never collide with lines, captions as "Figure N.M — sentence", followed by the "Look at …" paragraph. Theme-aware via `[data-theme]` on `<html>` (light and dark are both user-visible).
- Render-check: a Playwright script screenshots every diagram in dark and light at the 70ch column width and fails on overflow (viewBox vs text extents) — part of the P4 validator.

## PROF-NOTES STYLE (user instruction 2026-12-12 — binding; where it conflicts with the LESSON STYLE bullets above, THIS section wins)
The user pointed at their professor's COMP 310 lecture notes (`../COMP 310/Lecture Notes/Prof-Notes-*.pdf`, four PDFs, ~330 pages) and said: "this is the style of explanation and teaching i want." Every lesson writer and P5 reviewer must read at least one full chapter of those notes before writing (e.g. `Prof-Notes-Part-Ch15-Ch16.pdf` pages 3–12, with the Read tool's `pages` parameter) and match it. What those notes do, observed:

**Shape of a chapter (= one lesson here)**
1. **Three questions** open the chapter, as three small cards (`QUESTION 1/2/3`, a 2–4 word title, then a concrete question about observable behaviour, often with real numbers: "Through a pipe it takes a little over 2 seconds; through shared memory, 0.6. Where does the pipe's time go?"). One italic line under the cards teases the answers without giving them. The reader is told to write a guess down first.
2. **One connecting paragraph** that starts from what an earlier chapter established and names the problem that makes this chapter necessary ("That isolation is the point of a process, and it is also a problem: …").
3. **Sections whose titles are claims or problems, not topic labels**: "Clone, Then Mutate", "Ending a Process Is Harder Than Starting One", "Five Algorithms, in the Order They Fail", "Every Access Now Costs Two: the TLB", "And the Table Is Enormous". Each section exists because the previous one left something broken or unanswered, and says so in its first sentence ("Now the harder question.").
4. **Answers · as of today — "What the machine told us"**: a dark panel near the end that answers the three opening questions in two or three sentences each, with one italic one-line moral underneath ("Spin when the wait is short; sleep when it is long.").
5. **Takeaways**: exactly three numbered (01, 02, 03) one-or-two-sentence statements. Then **Suggested reading** (annotated: which chapter/section and why), then **More problems** and worked **Solutions**.

**How the explanation itself reads**
- **Connected prose, not bullet lists.** Short paragraphs of plain declarative sentences that reason step by step: a need → the obvious attempt → why it falls short → the mechanism that fixes it → what that costs. Bullets appear only for genuinely parallel items (the three standard streams; the two ends of a pipe) and each bullet is a full sentence with the term in bold. Tables are for traces, comparisons and "starts at / meaning / called below" mappings. (This supersedes "prefer bullets and tables over long prose".)
- **Concrete before general.** A tiny complete program or command comes first, then its real output in a terminal block, then the explanation of why the output is what it is ("The second `printf` is the same call as the first, and it never learns that anything changed."). Every code listing is short and complete enough to run; comments sit at the right edge and say what a line means, not what it does.
- **One example carried through the chapter** (`ls | wc -l`; `counter++`), revisited as each new mechanism arrives, rather than a fresh toy per section. For us: one Ledger action per lesson (opening Alice's account, a 40.00 transfer from Alice to Bob) followed through every section.
- **Terms are introduced in bold inside the sentence that needs them**, defined by what they are in the system ("A file descriptor is simply an index into that array."). No glossary dumps. Other names for the same thing are mentioned once ("textbooks also use P and V, or down and up. They are the same operations.").
- **Analogies are short and live inside the explanation or a Key concept box** ("A semaphore is a bowl of tokens. `wait()` takes one … Every solution in this chapter is a decision about who puts tokens in which bowl, and when."), then the analogy keeps being used as working vocabulary. No separate analogy digression per concept. (The user's earlier request for an intuitive analogy per concept still holds; deliver it this way.)
- **Numbers are real and worked.** Costs, counts and timings are measured or stated as round assumptions ("The numbers are round assumptions; the ratio is the point."); a worked example tabulates them and then tells you which column to look at.
- **Honest voice.** Says when a definition is unsatisfying, when reasonable people disagree, when "our first version did exactly that" (the authors' own bug becomes the Common trap). Dry, never chatty; no exclamation marks, no "let's", no "simply/just/easy".
- **Predict, then observe.** The reader is repeatedly asked to predict before running ("Before each run, predict every copy's CPU share…"), told exactly where to look, and the notes then say what was seen ("which is what it printed when we ran it").
- **Cross-references are specific**: "You met this table in Chapter 11, where its entries pointed at files; here the same entries point at a keyboard and a screen." Never a bare "as seen earlier".

**Boxes (few kinds, each with a title that states its content)**
- **Key concept · <title>** (violet): the load-bearing rule, 2–3 sentences, often containing the analogy. ~2–4 per lesson.
- **Worked example N.M · <title>** (navy): a question, then "**Solution.**" with a trace table of intermediate state, ending with what actually happened when it was run. ~2–4 per lesson.
- **Your turn N.M · <title>** (green): an exercise placed immediately after the idea it tests, often multi-part (a)(b)(c), answerable by reasoning or by running something. A full worked solution exists for every one. ~3–6 per lesson; this is the most frequent box in the notes (174 of them vs 87 worked examples, 43 key concepts, 19 traps).
- **Common trap: <X is not Y>** (orange, left bar): the title is the misconception stated as a correction ("a zombie is not a stuck process", "a TLB miss is not a page fault", "one printf is not one write"). ~1–2 per lesson.
- **Try it on the running app** (our equivalent of the notes' "GINI asks" lab prompts): an experiment on the learner's own Ledger — what to run, what to predict first, **Where to look** — ≥1 per lesson.
- Figures: numbered, the caption is a full sentence stating what the figure shows *and why it matters*; snapshot panels "(a) at the start / (b) after close(1) / (c) after open(...)" are the dominant figure type, with the one changed arrow in the accent colour. Our "Look at …" paragraph stays.

**Lesson Markdown syntax for these (extends the existing `:::name arg` callouts; the P3 builder renders them, the validator checks them)**
- `:::questions` … `:::` — an ordered list of exactly three items `1. **Short title.** The question.`; an optional final paragraph in *italics* is the teaser line. Must be the first block of the lesson body (replaces "The one thing to remember" as the opener; the one-thing sentence moves into the first Key concept).
- `:::keyidea Title` · `:::worked Title` (auto-numbered per lesson) · `:::trap X is not Y` (`:::gotcha` remains an alias) · `:::tryit Title` (body must contain a bold `**Predict first.**` and a bold `**Where to look.**`).
- `:::yourturn Title` — the question; then a line that is exactly `---`; then the full solution (rendered as a collapsed "Show solution" disclosure — the web equivalent of "Solution on page N"). Auto-numbered per lesson.
- `:::answers` … `:::` — an ordered list of exactly three answers matching the three questions, plus an optional final italic moral line. Followed by `## Takeaways` (ordered list of exactly three) and `## Suggested reading` (annotated links to the official docs pages used).
- Still available: `:::jargon`, `:::definition`, `:::docs <url>`, `:::recipe` (the "Your task" recipe), `:::intuition` (optional now; prefer the analogy inside prose or a Key concept).
- Section headings (`##`) are claims or problems, never bare topic names ("The browser refuses, and it is right to" — not "CORS").
- Length: 1,800–2,600 prose words per lesson; Your-turn solutions do not count. Quizzes (quiz.json) and hints stay as they are.

## DIAGRAM DENSITY (user instruction 2026-12-12: "in the lessons, put as many diagrams and stuff you want with arrows and stuff")
Draw generously. A lesson should have **at least 4 figures and typically 5–8**: wherever prose describes something moving, changing, containing or depending on something else, draw it, with labelled arrows that say what travels. Favour the professor's dominant figure type — **snapshot panels** "(a) before / (b) after X / (c) after Y" where exactly one arrow or box changes per panel and is the accent — plus request/response flows across layers, who-calls-whom graphs, timelines, file/tree structures and before/after pairs. Small inline figures between two paragraphs are welcome; not every figure needs to be large. Every figure still follows DIAGRAM STYLE (role fills, one accent, legend when colour carries meaning, full-sentence caption, "Look at …" paragraph, width ≤ 520, render-checked in both themes). Never add a figure that only decorates: each one must show a mechanism the text then relies on. If the kit cannot draw something a lesson needs (e.g. curved arrows, self-loops, arrows between panels, numbered step badges on arrows), record the need in the lesson's NOTES.md and tell the orchestrator so the kit is extended rather than the figure dropped.

## ONE APP, CONNECTED (user instruction, restated 2026-12-12: "the exercises and examples … need to be connected to one another so that in the end i have a full app")
The course builds ONE application, Ledger, and every lesson's "Your task" already continues the previous lesson's code (the `lesson-NN-start/solution` chain). The same must hold for everything *inside* a lesson:
- **No disconnected toy examples.** Every code listing, Worked example, Your turn and Try-it uses Ledger's real files, classes, endpoints and data as they exist at that lesson (Alice and Bob's accounts, a deposit, the 40.00 transfer). A minimal illustration of a new idea is written as a small piece *of Ledger* (often the first slice of the very code the task then completes), never as an unrelated `Foo`/`Bar`/todo-list/counter sample.
- **Exercises feed the build.** Prefer Your turns that are steps toward the lesson's task or probes of the app the learner just built ("add the `balance` column to your template, then predict what the spec prints"; "break the proxy path and read the error"). Whatever an exercise changes either stays as part of the solution or the exercise says explicitly "revert this before you continue" with the command. After a lesson's task and checks pass, the learner's repo must equal the lesson's solution state in behaviour.
- **Each lesson says where it sits in the build**: the opening paragraph names what the app could do before this lesson and what it can do after, and the Ledger map figure (phase openers) shows the piece being added. The last lesson's result is the complete, running, packaged application.
- **Later lessons reuse earlier artefacts by name** ("the `AccountsStore` you wrote in lesson 16") instead of re-inventing them, and examples in later lessons run against the learner's own accumulated code.
Reviewers (P5) flag any example or exercise that is not part of, or runnable against, the Ledger app at that lesson.

## FIGURE AND BOX NUMBERING (2026-12-12, supersedes phase-based figure numbers)
Figures are numbered **per lesson**, like the professor's chapters: `"figure": "17.3"` = lesson 17, third figure in reading order (lesson 43 uses 43.M). Worked examples and Your turns are auto-numbered per lesson by the renderer the same way. This lets lessons gain figures without renumbering their neighbours. Cross-references name the lesson ("Figure 16.2 in lesson 16").

## CHECK AGAINST THE SOLUTION (user instruction 2026-12-12: "for answer key, make a button so that it checks my work against the solution and then also reveal solution")
The lesson page has one prominent **"Check my work"** flow backed by the answer key (the `reference/` repo at `lesson-NN-solution`), in addition to the per-lesson automated checks:
1. **Check** — runs the lesson's checks (as today) AND compares the learner's `practice/` working tree with the solution tag for the lesson's files (frontmatter `files` + everything the solution delta touches): per file a verdict — *matches the solution* / *differs but the checks pass (a valid alternative)* / *differs and a check fails* / *missing* / *extra file* — ignoring whitespace-only and formatting-only differences, never counting course-owned check files or generated files. The summary says plainly "your work passes" or what is still off, without yet showing solution code.
2. **Reveal solution** — a second, deliberate click (confirm once per lesson; remembered) shows, per file, the learner's version beside the solution with a readable diff, plus the builder's one-line reason for each solution file when available. From there: "Apply solution to this file" / "Apply whole solution" (existing behaviour) and "Reset to lesson start". Revealing is recorded in progress so the dashboard can show which lessons were solved unaided.
Also available from the CLI: `npm run compare -- NN` (same comparison, text output). Remotes: course repo `github.com/Ashhab95/ledger-course` (private), answer key `github.com/Ashhab95/ledger-course-answer-key` (private, all lesson tags); `scripts/push.sh` pushes both — agents do not push; the orchestrator does at checkpoints.

## READING LAYOUT AND TARGET SCREENS (user feedback with a screenshot, 2026-12-12: "too big of a margin, feel free to use larger area to put your writings in, and increase the font size. i will be primarily viewing it on a 27 inch monitor, or on my 14 inch macbook screen")
- **Target viewports replace 1440/1024 everywhere** (design, screenshots, render-check, review): **2560×1440** (27-inch) and **1512×982** (14-inch MacBook Pro default scaling); also sanity-check 1280×800.
- **Use the space.** No large empty gutters: the lesson column is fluid and wide — roughly 60–70% of the viewport when the IDE pane is closed (cap about 1100px of text measure so lines stay readable, with the right-hand TOC beside it), and it takes all remaining width (minus ~24–32px padding) when the IDE pane is open. Side padding is modest; the content is never a narrow strip in a wide dark field.
- **Larger type by default:** body 18px on the 27-inch target and 17px on the 14-inch (line-height ~1.6), code 15px, figure labels scale with the figure, captions 15px. All adjustable in Settings (font size, column width), and the defaults must already look right on both screens.
- **Figures fill the column and are never clipped.** Kit specs keep their coordinate width (≤ 520 units) but the SVG scales up to the column width (viewBox scaling, so labels grow too; cap the scale near 1.8× and centre beyond that). Nothing in a figure may be cut off at the column edge (the screenshot showed a timeline with its right labels cut and a scrollbar): the kit must compute the true extents including edge labels and markers, and render-check fails on any clipped or horizontally scrolling figure at the target viewports with the IDE pane open and closed.
- **Code blocks** use the full column width; long lines wrap softly with a hanging indent (or the block scrolls with a clear affordance) — comments at the right edge must not be silently cut.
- The embedded IDE pane is resizable and collapsible, remembers its width, and defaults to a width that leaves the lesson column at least ~700px on the 14-inch screen.

## NAVIGATION MOTION AND HIGHLIGHTING (user instruction 2026-12-12: "add smooth apple like animations for course lesson settings on-this-page build ide pages, whenever i click a new page … so that it pops open and closes smoothly … add a function where i can use the cursor and highlight stuff manually")
- **Page and pane transitions, Apple-like.** Every navigation animates: switching between Course (dashboard), Lessons, a lesson, and Settings; and switching the right pane between On this page / Build / IDE, opening/closing the sidebar, sheets, dialogs, the reveal flow and Your-turn solutions. Outgoing content eases out while incoming content "pops" in: opacity 0→1 with a small scale (≈0.98→1) and/or 8–12px translate, spring-like easing (`cubic-bezier(0.32, 0.72, 0, 1)` for panes and sheets, `cubic-bezier(0.2, 0.8, 0.2, 1)` for small elements), 220–320 ms in, ~160–200 ms out, with the selected pill/rail indicator sliding to its new position rather than jumping. Transform and opacity only (no layout thrash, 60 fps; use the View Transitions API via Angular's `withViewTransitions()` for route changes where supported, with a CSS fallback). The IDE iframe must not reload or flash when its pane is hidden and shown again (keep it mounted; animate its container). Scroll position is restored on back/forward. `prefers-reduced-motion` and the Settings "Reduce motion" switch turn all of it into instant or simple fades.
- **Manual highlighting.** In a lesson, the learner can select text with the cursor and highlight it: a small popover appears at the selection with highlight colours (yellow, green, blue, pink — tuned for both themes, AA-readable on true black and on white), "Add note" and "Copy"; clicking an existing highlight offers change colour / edit note / remove. A keyboard shortcut highlights the current selection with the last-used colour; a "Highlighter mode" toggle makes every selection highlight immediately. Highlights work across inline code, bold text and list items and inside callout boxes (not inside figures or code blocks in v1 unless easy), survive reloads and lesson edits as well as possible (anchor by text quote + prefix/suffix context + block position; orphaned highlights are listed, not silently dropped), are stored per lesson by the helper server under `.course-state/` (git-ignored) with localStorage as cache, and are listed in a "Highlights & notes" section of the right pane (click to jump; export as Markdown). Settings gets a "Highlights" group (default colour, show/hide, clear all for a lesson with confirmation).
