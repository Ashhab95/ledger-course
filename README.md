# Ledger: a full-stack course that builds one bank

A project-based course in <!--n:lessons-->52<!--/n--> lessons. You build one application, **Ledger**, a small bank, from an empty folder to a packaged release: Angular 22 on the front, Spring Boot 4 microservices behind it, OpenAPI contracts that generate the code between them, JWT security, and an Nx monorepo holding it all.

**Read it online: [ashhab95.github.io/ledger-course](https://ashhab95.github.io/ledger-course/)** (read-only edition: every lesson, figure and quiz, no setup).

![The course dashboard](docs/screenshots/dashboard-dark.png)

## What is in here

- **The course app** (`course/`): an Angular UI and a small Express helper server. Lessons with hand-built diagrams, quizzes, three levels of hints, text highlighting with notes, a light theme and a true-black dark theme, and an embedded VS Code pane beside the lesson.
- **Automated checks.** Each lesson has tests that fail when you start it and pass when your work is done. "Check my work" runs them and compares your files with the answer key; a second click reveals the solution as a diff.
- **The lessons** (`course/content/lessons/`): each one says what a thing is and why it exists before showing it, places it on a standing map of the whole system, then gives a task on the real app. PDFs of every lesson are in `pdf/`.
- **The answer key** (a separate repository): the finished app with a `lesson-NN-start` and `lesson-NN-solution` git tag for every lesson. A script proves each lesson's checks fail at its start tag and pass at its solution tag.

| A lesson | A figure |
|---|---|
| ![A lesson page](docs/screenshots/lesson-dark.png) | ![A figure from lesson 17](docs/screenshots/lesson-figure-dark.png) |

| Quiz, with an explanation for every option | Light theme |
|---|---|
| ![A graded quiz](docs/screenshots/quiz-light.png) | ![The dashboard in the light theme](docs/screenshots/dashboard-light.png) |

## What you build

Ledger lets users log in, open accounts, deposit, transfer money, page through their history and download statements.

| Part | Technology |
|---|---|
| Frontend | Angular 22 (standalone components, signals, zoneless, Vitest) |
| Backend | Spring Boot 4.1 on Java 21, a multi-module Maven build, JPA and Flyway, Spring Security with JWT |
| Services | an Express 5 notifications service and a second Spring service, each with its own contract |
| Contracts | OpenAPI 3, generating the Spring interfaces, the Angular client and the Java clients |
| Workspace | Nx 24 with libraries, enforced boundaries, caching and `affected` |
| Tests and release | JUnit, Vitest, Playwright end to end, one packaged jar, a shared parent POM |

The <!--n:phases-->8<!--/n--> phases, in order: backend foundations, persistence, the Angular frontend, contract-first OpenAPI, security, Nx, microservices, and shipping. [GUIDE.md](GUIDE.md) lists every lesson.

## Run it locally

Developed and tested on macOS (Apple silicon). You need:

- **Node 24** (via [nvm](https://github.com/nvm-sh/nvm): `nvm install 24`)
- **JDK 21 or newer** (`brew install openjdk@25`)
- **git**

```sh
git clone https://github.com/Ashhab95/ledger-course.git
cd ledger-course

# the answer key goes in reference/ ; the course creates your own practice/ repository from it
git clone https://github.com/Ashhab95/ledger-course-answer-key.git reference

npm start
```

`npm start` installs the dependencies, builds the course UI, creates `practice/` (your working copy of the app, starting at lesson 01), and opens **http://localhost:4300**. The first run takes a few minutes. Stop it with `Ctrl+C`.

- **Without the answer key** the lessons still open and read normally; starting a lesson, checks and solutions wait until `reference/` exists.
- **The embedded editor** is [code-server](https://github.com/coder/code-server), expected in `~/.local/share/ledger-course/ide/`. Without it the IDE pane says so and offers to open `practice/` in your desktop VS Code; everything else works.
- **Ports:** 4300 (course), 4310 (embedded editor), and 4200, 8080, 3001 and 8081 for the app you build.

From the command line:

```sh
npm run lesson -- start 05     # bring lesson 05's tests and starting files into practice/
npm run check -- 05 --repo practice
npm run lesson -- hint 05      # next hint
npm run compare -- 05          # your files against the solution
```

[GUIDE.md](GUIDE.md) has the full tour of the app, every command, where state is kept and troubleshooting. [ARCHITECTURE.md](ARCHITECTURE.md) describes how Ledger and the course app are put together.

## Repository layout

```
course/ui          the course app (Angular)
course/server      the helper server (Express): lessons, checks, comparison with the answer key
course/diagrams    the SVG diagram kit the lessons draw with
course/content     lessons, quizzes, hints, checks, the standing map
scripts/           launcher, check runner, verification, static-site export
pdf/               every lesson as a PDF, light and dark
reference/         the answer key (separate repository, not in this one)
practice/          your working copy (created on first start, not in this one)
```

## How it was built

I built this to learn the stack I worked with during an internship, using [Claude Code](https://claude.com/claude-code) as the builder: I set the goals, the teaching style and the review standards, and orchestrated agents that planned the curriculum, built the answer key, wrote and reviewed the lessons, fact-checked them against the official docs and test-ran each lesson from its own text. `CLAUDE.md`, `DECISIONS.md` and `prompts/` record how.

The read-only site is the same course app exported as static files: `scripts/deploy-pages.sh` builds it, tests it in a browser and publishes it.
