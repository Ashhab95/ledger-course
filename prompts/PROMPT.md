# MISSION
Autonomously build a complete, local, project-based course that teaches me full-stack web development by building ONE connected banking app. Work non-stop until everything in "Definition of done" is true. This may take 12+ hours. I am asleep and cannot answer questions. Never stop to ask me anything and never wait for approval.

The current directory (sb-angular) is the project root and is otherwise empty. The prompts/ folder holds these instructions: leave it in place and don't modify it.

# ABOUT ME
Recent CS grad (McGill). Strong CS fundamentals, OOP, Python. Some Java from school. Limited TypeScript. No Angular, Nx, Spring, or Maven experience. Don't teach programming basics. Teach concepts and the "why," with Python comparisons where helpful.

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

# WHAT TO TEACH
- Angular (modern only): the concepts from https://angular.dev/overview and its guides — standalone components, templates, signals, @if/@for, inject() and DI, routing, forms, HttpClient, testing. Mention legacy patterns only as "you'll see this in older code."
- Spring Boot 4: the concepts from https://docs.spring.io/spring-boot/index.html plus core Spring — IoC, the application context, beans, DI, bean scopes and lifecycle, auto-configuration, starters, configuration, profiles. Call out changes from Boot 3.
- Maven as a first-class topic: POM anatomy, coordinates, dependencies and scopes, transitive dependencies and conflicts (dependency:tree), lifecycle and phases, plugins and executions, the Maven Wrapper, parent POMs vs. spring-boot-starter-parent, BOMs and dependencyManagement, multi-module reactor builds, properties, profiles, repositories and settings.xml, running single modules/tests (-pl, -am, -Dtest), SNAPSHOT vs. release.
- REST API design, controllers, validation, error handling (ProblemDetail).
- OpenAPI contract-first: writing the spec, openapi-generator (Spring server interfaces via the Maven plugin, plus a TypeScript Angular client), Swagger UI via springdoc.
- Persistence: Spring Data JPA, Flyway, transactions, locking, BigDecimal money.
- Security: Spring Security with JWT, plus Angular auth (login, guards, interceptors).
- Monorepos and Nx: workspace, projects, targets, generators, libraries, module boundaries, project graph, affected, caching, codegen as a target.
- Node.js and Express.

# THE APP: "Ledger" (a simple bank)
One Nx monorepo containing:
- an Angular frontend
- a Maven multi-module Spring Boot backend with a parent POM
- a shared OpenAPI spec that generates BOTH the Spring server interfaces and the Angular client
- later, an Express notifications/statements service that the backend calls on transfers
Features grow over the course: accounts, deposits, send/receive money, transaction history, auth, notifications. Every lesson adds one step to this same app.

# COURSE DESIGN (NeetCode-style)
- Each lesson: 1–2 pages of explanation (the why, the concept, annotated code, common mistakes, links to official docs) → one implementation step in my repo → automated checks for that step → 3–5 quiz questions with explanations for every option.
- Order lessons so each needs only concepts already taught.
- The repo is an Nx workspace from lesson 1 with minimal explanation. A later phase deep-dives Nx by refactoring the app into libraries.
- Build the answer key first: the complete reference app, built lesson by lesson, with git tags lesson-NN-start and lesson-NN-solution. Lesson text is written FROM the real diffs, so instructions always match the code.
- Learner commands (also exposed in the UI): start a lesson, check, hint (2–3 progressive levels), show solution diff, reset to lesson start.

# ENVIRONMENT
- Fully local: no cloud, accounts, or paid APIs. One command (`npm start` at the root) launches everything.
- Don't require Docker or sudo. Prefer an embedded database (e.g., H2 in PostgreSQL mode) unless a better no-Docker option exists. Use the Maven Wrapper. If a tool is missing, use a user-level install (nvm, SDKMAN, npx) or a workaround, and log it.
- You create all the folders and git repos. Keep the course app, answer key (reference/), and my practice repo (practice/) as separate, non-nested git repos, or another clean layout that you justify in DECISIONS.md.
- The course app's right pane embeds a real local VS Code: evaluate code-server vs. openvscode-server, choose the more reliable option, open it on practice/ with a terminal and Java + Angular extensions installed. Fallback if embedding fails: the build panel works standalone next to my own IDE. A local helper server (Node/Express) runs checks, serves hints and diffs, manages the IDE process, and stores progress in a JSON file.
- Verify current versions of Angular, Nx, Spring Boot 4, Java, and openapi-generator from official sources, and check current Nx support for Maven (official plugin, or run-commands targets if none).

# UI DESIGN
Aim for the feel of angular.dev: sleek, modern, dark-first developer-docs aesthetic. Take Playwright screenshots of angular.dev for reference on spacing, typography, and polish, but create an ORIGINAL design. Do not copy Angular's logo, name, brand assets, or exact color scheme.
- A near-black dark theme by default, with a polished light theme and a toggle.
- Crisp modern sans for text, a quality monospace font for code. Generous whitespace. A restrained gradient accent used sparingly.
- Subtle, fast transitions. Nothing gamey or cluttered.
- Layout: a resizable split pane. Left: the lesson in a readable ~70ch column with syntax-highlighted code, copy buttons, callouts, and the quiz. Right: the embedded IDE, with a toggleable build drawer (task, files to touch — clicking one opens it in the IDE — hints, "Check my work" with streamed per-check pass/fail results, solution diff).
- A collapsible curriculum sidebar with checkmarks. A top bar with breadcrumb, progress, and prev/next.
- A dashboard with phases, % complete, "Continue," and an architecture diagram of Ledger that highlights the parts I've built.
- Keyboard shortcuts for check, next, and hint.

# OPERATING RULES (autonomous mode)
1. PROGRESS.md is your source of truth. Keep a checklist of phases/tasks there and update it after every meaningful step. Whenever you start, resume, or lose context, read PROGRESS.md, CLAUDE.md, and DECISIONS.md first, then continue from the next unchecked item.
2. DECISIONS.md: whenever you'd normally ask me something, make the most reasonable choice, log the choice and the reason, and keep going.
3. BLOCKERS.md: if something truly can't be done, log it with what you tried, build the best workaround, and move on. Never halt the whole run over one blocker.
4. Commit early and often in every repo, with clear messages, so the work is recoverable.
5. Use subagents for parallelizable work. Give each one a self-contained brief telling it to read CLAUDE.md first. Never let two agents write the same file.
6. Ground everything in official docs fetched live. Never guess APIs. Mark anything you couldn't verify.
7. Subagent models: use Fable only for planning (P1), building the answer key (P2), and the course app/UI build (P3). Launch all other subagents with model "opus" — the curriculum critic, design reviewer, lesson-writing agents (P4), the learner test (P5), fact-checkers, validator fixes, and screenshot passes. Use model "sonnet" for purely mechanical tasks (running commands, renaming, formatting). If a cheaper model's output fails a gate twice, retry that task with Fable.
8. Don't declare a phase done until its gate passes. If a gate fails, fix and re-run it. Never weaken or delete tests to make a gate pass.

# PHASES AND GATES
P0 Setup & research: check the machine, verify versions, fetch the two doc sites' navigation plus the Maven, Nx, openapi-generator, and springdoc docs, and write CLAUDE.md (learner profile, rules, architecture summary, and a pointer to prompts/PROMPT.md as the full mission).
  Gate: all tools work and the versions are recorded.

P1 Plan: write CURRICULUM.md (phases → lessons, each with ID, title, concepts with doc links, exact implementation step, files touched, checks, prerequisites) and ARCHITECTURE.md. Then spawn a critic subagent to review the curriculum for ordering problems, gaps against the topic list above, lessons that are too big, and Maven/Nx/OpenAPI coverage. Apply its feedback.
  Gate: every topic in WHAT TO TEACH maps to at least one lesson.

P2 Answer key: build reference/ lesson by lesson, with tags and per-lesson checks (JUnit tagged per lesson, Angular unit tests, Playwright e2e where useful). Make `npm run check -- NN` run a single lesson's checks. Write scripts/verify-all.sh.
  Gate: for every lesson, its checks FAIL at start and PASS at solution, and all earlier lessons' checks still pass.

P3 Course app: build the UI, helper server, and embedded IDE using one real lesson. Screenshot the dashboard, a lesson with passing checks, a lesson with failing checks, the diff view, and the quiz, in dark and light at 1440px and 1024px. Then spawn a design-review subagent to compare them against the UI DESIGN section and angular.dev's level of polish. Iterate until it has no major issues. Save the final screenshots to screenshots/.
  Gate: `npm start` launches everything, and the design reviewer approves.

P4 Lessons: one parallel subagent per phase. Each reads its lessons' real diffs and checks, fetches the relevant docs, and writes the lesson content following the content schema. Run a content validator (schema, quiz validity, no placeholders or TODOs, working doc links).
  Gate: the validator passes for all lessons.

P5 Learner test: a fresh subagent that has never seen reference/ starts from lesson-01-start in a clean copy and completes every lesson using ONLY the lesson text and hints, running checks. It reports unclear steps, missing steps, contradictions with the checks, and concepts used before they're taught. In parallel, fact-checker subagents verify each phase against the official docs. Fix everything they find and re-run verify-all.sh.
  Gate: the learner completes every lesson, and the fact-checkers have no unresolved errors.

P6 Polish: write a README (prerequisites, `npm start`, how the course works, troubleshooting) and do a final full screenshot pass. Write MORNING_REPORT.md: what was built, lesson count per phase, gate results, notable decisions, open blockers, and where to start.

# DEFINITION OF DONE
All gates pass. `npm start` from a fresh terminal opens the course on lesson 1, with the IDE on the practice repo. MORNING_REPORT.md exists. Then stop.
