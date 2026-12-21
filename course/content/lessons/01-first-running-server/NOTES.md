# Lesson 01 — notes for the writer (answer-key side, INTUITION FIRST pilot)

**Before:** a workspace with a Maven scaffold that builds nothing useful. **After:** `./mvnw -pl ledger-app spring-boot:run` starts a real web server on port 8080 that answers `curl` with a JSON 404. The reader runs something first; HOW Maven did it is lesson 02.

## Ideas, in teaching order (three)
1. **What a web server is and what "the application" will be**: a program that waits on a port and answers HTTP requests. Ledger's server is that program. (Map: the whole server-side stack, lit up for the first time.)
2. **A Spring Boot application is one small class plus one dependency.** The class has an ordinary `main` that hands control to Spring; the dependency (`spring-boot-starter-webmvc`, a *starter*) says "this is a web application" and brings a web server (Tomcat) with it. You did not write the server; you declared that you want one.
3. **Reading what came back**: the start-up log (three lines matter) and the answer `404` — the server is alive and correctly says "nothing lives at `/` yet". An error status is an ANSWER.
Maven is named, used and explicitly parked: "Maven fetched the libraries and started the program; lesson 02 is about how."

## Exact states
**`lesson-01-start`** (the learner's `practice/` begins here) — in `apps/ledger-api/`, all GIVEN, none of it written by the learner:
- `pom.xml` (parent POM: inherits `spring-boot-starter-parent` 4.1.2, coordinates `dev.ledger:ledger-api:0.1.0-SNAPSHOT`, `<packaging>pom</packaging>`, `java.version` 21, `<modules><module>ledger-app</module></modules>`)
- `ledger-app/pom.xml` (points at the parent, `artifactId` `ledger-app`; NO dependencies yet)
- `mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties` (the Maven wrapper, pinned to 3.9.15), `.mvn/maven.config` (`--no-transfer-progress`)
- `project.json` (Nx targets; ignore until lesson 17/32)
- there is NO `src/` folder and no Java file.
**Task (the only lines the learner writes):**
1. In `ledger-app/pom.xml`, before `</project>`:
   ```xml
     <dependencies>
       <!-- Spring MVC + embedded Tomcat + JSON. No <version>: the parent's BOM manages it. -->
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-webmvc</artifactId>
       </dependency>
     </dependencies>
   ```
2. NEW `ledger-app/src/main/java/dev/ledger/LedgerApplication.java`:
   ```java
   package dev.ledger;

   import org.springframework.boot.SpringApplication;
   import org.springframework.boot.autoconfigure.SpringBootApplication;

   @SpringBootApplication
   public class LedgerApplication {

     public static void main(String[] args) {
       SpringApplication.run(LedgerApplication.class, args);
     }
   }
   ```
   (the answer key's file also carries a Javadoc naming the three things `@SpringBootApplication` stands for — do NOT teach those here; they are deferred, see the ledger.)
3. Run it, read the log, `curl` it, stop it with Ctrl+C.
**`lesson-01-solution`** = start + those two edits. Nothing else (no test, no `application.yaml`, no Boot plugin).

## Commands and REAL output (clean checkout of the tags, warm `~/.m2`; run in `apps/ledger-api`)
- Before writing anything — a good "predict, then run": `./mvnw -B -pl ledger-app spring-boot:run` at the start state →
  `[ERROR] Failed to execute goal org.springframework.boot:spring-boot-maven-plugin:4.1.2:run (default-cli) on project ledger-app: Unable to find a suitable main class, please add a 'mainClass' property`. The tool is ready; there is no program.
- With the class but WITHOUT the dependency (the mistake to show once): compilation fails, `…/LedgerApplication.java:[3,32] package org.springframework.boot does not exist` (the path and position are real; the message text after "package org." was cut in my capture — it is javac's standard "package … does not exist"; re-run before quoting verbatim) and `[13,2] cannot find symbol` for the annotation. Meaning: your code mentions Spring, but nobody has fetched Spring.
- With both: `./mvnw -pl ledger-app spring-boot:run` — the server answered **2 s** after the command was started (warm caches; the very first run downloads Maven and about 35 jars and takes longer — I did not measure a cold run, do not quote a number for it). The log, real lines:
  ```
    .   ____          _            __ _ _
   /\\ / ___'_ __ _ _(_)_ __  __ _ \ \ \ \
   …
   :: Spring Boot ::                (v4.1.2)
  … INFO 61643 --- [           main] dev.ledger.LedgerApplication             : Starting LedgerApplication using Java 25.0.2 with PID 61643 (…)
  … INFO 61643 --- [           main] dev.ledger.LedgerApplication             : No active profile set, falling back to 1 default profile: "default"
  … INFO 61643 --- [           main] o.s.boot.tomcat.TomcatWebServer          : Tomcat initialized with port 8080 (http)
  … INFO 61643 --- [           main] o.apache.catalina.core.StandardEngine    : Starting Servlet engine: [Apache Tomcat/11.0.27]
  … INFO 61643 --- [           main] b.w.c.s.WebApplicationContextInitializer : Root WebApplicationContext: initialization completed in 248 ms
  … INFO 61643 --- [           main] o.s.boot.tomcat.TomcatWebServer          : Tomcat started on port 8080 (http) with context path '/'
  … INFO 61643 --- [           main] dev.ledger.LedgerApplication             : Started LedgerApplication in 0.509 seconds (process running for 0.628)
  ```
  The three lines that matter: `Starting LedgerApplication` (your class), `Tomcat started on port 8080` (the web server you never wrote), `Started LedgerApplication in 0.509 seconds`. Before the banner Maven prints its own lines (`[INFO] --- compiler:3.15.0:compile …`, `Compiling 1 source file with javac`) — name them as "Maven compiling your one class", park the rest for lesson 02.
- In a second terminal: `curl -i localhost:8080/` →
  ```
  HTTP/1.1 404
  Content-Type: application/json
  Transfer-Encoding: chunked
  Date: Sun, 20 Dec 2026 21:32:40 GMT

  {"timestamp":"2026-12-20T21:32:40.339Z","status":404,"error":"Not Found","path":"/"}
  ```
  In a BROWSER the same address shows an HTML page titled "Whitelabel Error Page" ("This application has no explicit mapping for /error, so you are seeing this as a fallback.") — same 404, different clothing, because the browser asks for HTML and curl does not. Say this, or the reader thinks something is broken.
- Ctrl+C stops it; the port is free again.
- Port already in use (another copy running) is the error they will really hit; I did not capture its text — capture before quoting.

## Deliberately given, not explained — the deferral ledger
| Seen in lesson 01 | Say now (one plain sentence) | Explained in |
|---|---|---|
| the two `pom.xml` files | "Maven's instruction sheets; they came with the project" | 02 (what a POM says, coordinates), 49 (the parent, inheritance, the two files), 07 (modules) |
| `./mvnw` instead of `mvn` | "the project's own copy of the Maven launcher" | 49 |
| `-pl ledger-app` | "run it for the ledger-app part of the project" | 07 |
| `spring-boot:run` | "ask Maven to start the application" | 02 (goals and the lifecycle) |
| no `<version>` on the dependency | "the project's parent sheet already knows which version" | 02 (briefly), 08 (BOMs) |
| `@SpringBootApplication` | "marks the class Spring starts from" — treat like `public static void main` | 03 (the container, component scanning), 05 (auto-configuration and conditions) |
| `SpringApplication.run(...)` | "hands control to Spring" | 03 |
| the name "starter" | "one dependency that stands for a set of libraries that belong together" | 02 (where jars come from), 08 |
| Tomcat | "the web server inside your program" | 04 (how a request reaches your code) |
| `No active profile set … "default"` in the log | ignore for now | 05 |
| the JSON error body's fields | "Spring's standard error answer" | 06 |
| `project.json`, `nx.json`, `package.json` at the workspace root | "the browser side's tools; not needed yet" | 15, 17, 32 |

## Checks (3) — the start fails all three, the solution passes
`web-starter` (`dependency:tree` contains `spring-boot-starter-webmvc`, not `-web`) · `main-class` (file in `src/main/java/dev/ledger/`, package, `@SpringBootApplication`, `main`, `SpringApplication.run(LedgerApplication.class, …)`) · `server-answers` (`checks/server-answers.mjs <dir> maven`: starts `./mvnw -q -B -ntp -pl ledger-app spring-boot:run` on a FREE port — never 8080, the learner's own server may be there — waits for an HTTP answer, requires the two log lines and, at this lesson, a 404 with a JSON body whose `status` is 404; then stops the whole process group and confirms the port is free). The script is global across lessons (adds `-am` once `ledger-core` exists; accepts 401/200 for `/` later).
The task text must therefore contain: the dependency block, the class with its exact package and file path, and the run command.

## Own vs lookup
- **Own:** a server is a program waiting on a port; the application = one main class + "I want web"; where the class file must live (`src/main/java/<package as folders>`); how to tell from the log that it started and on which port; that a 404 with a body means "up, nothing here"; Ctrl+C.
- **Lookup:** the XML of a dependency block, the two import lines, the exact Maven command, every version number, the log's column format.

## With your assistant (honest moments)
1. "Ask: 'Create a minimal Spring Boot 4 application class for package dev.ledger.'" Check three things in the answer: the file path matches the package; it uses `SpringApplication.run`; it adds NOTHING else (no controller, no extra annotations, no `application.properties` you did not ask for). An assistant that pads the answer is the common failure.
2. "Paste the start-up log and ask 'did it start, and on which port?'" Then verify against the two lines yourself — the skill is knowing which lines settle it.

## For the app builder
`practice/` created from `lesson-01-start` now contains POMs and the wrapper (previously they were the learner's work). The lesson's files list: `apps/ledger-api/ledger-app/pom.xml`, `apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java`.

## Sources / unverified
Spring Boot reference pages NOT fetched in this pass (getting started; the `spring-boot:run` goal; the error JSON). All output above is from real runs on Boot 4.1.2 / Tomcat 11.0.27 / Maven 3.9.15. The writer names the book chapters modelled on (*Spring Start Here* ch. 1–2; *Head First Java* tone).

---

## Writer's notes — intuition-first pilot (2026-12-20)

**Idea list, in order.** (1) What a web server is: a program that claims a port and answers requests (post-office counter picture: street address = machine, numbered counter = port, clerk = server); `localhost`; client, request (method + path), response (status code + body); the first digit of the status code as a debugging tool; Python bridge (`python -m http.server`, FastAPI + uvicorn: server + framework). (2) What makes Ledger "a Spring Boot application": one starting class + a list of libraries; the class read in three parts, `@SpringBootApplication` under the `public static void main` rule; where the file lives (folders spell the package); the starter as a recipe kit on the shopping list; embedded server vs uvicorn-style server. (3) Running it and reading what came back: predict-then-run at the start state, the start-up log as lesson 00's start-up table happening (two lines settle it), the port-in-use trap, `curl -i` and the 404 read top to bottom, the browser's Whitelabel page (same 404, Accept header), Ctrl+C and "Couldn't connect" vs 404.

**Figures (7):** 1.1 stack map highlight `spring-boot`, builtThrough 01; 1.2 ports on one machine (request/response curves); 1.3 folder tree (accent: the new class); 1.4 what the starter brings (tree, simplified, says so); 1.5 start-up sequence (accent: `run(…)`, the one message your code sends); 1.6 curl vs browser (compare); 1.7 three states of port 8080 (panels: answer / no answer / second copy).

**Exercises:** Try-it "run it before writing anything" (real error: `Unable to find a suitable main class`); Your turn "Alice's transfer, today" (POST /api/transfers → 404 with `"path":"/api/transfers"`, captured); Your turn "Which half is missing?" (real compile errors with the starter missing); Your turn "Read an assistant's answer" (wrong folder + padded controller); Try-it "With your assistant: is it up?". Two traps: port already in use (real text captured), a 404 is not a broken server.

**What was run (scratch worktrees of reference, JDK 25.0.2, Maven 3.9.15, spare ports 8093):** start state run → `Unable to find a suitable main class, please add a 'mainClass' property`; class without dependency → `[3,32] package org.springframework.boot does not exist`, `[4,46] package org.springframework.boot.autoconfigure does not exist`, `[6,2] cannot find symbol / symbol: class SpringBootApplication`, `[10,5] cannot find symbol / symbol: variable SpringApplication`; full start log (same lines as the builder's, `Started LedgerApplication in 0.513 seconds`); `curl -i /` → 404 JSON; `Accept: text/html` → Whitelabel HTML (text quoted from the real response); `curl -v` shows `Accept: */*`; `POST /api/transfers` → 404 `"path":"/api/transfers"`; second copy on the same port → `Web server failed to start. Port 8093 was already in use.` (quoted with 8080, the learner's port); after Ctrl+C → `curl: (7) Failed to connect to localhost port 8093 after 0 ms: Couldn't connect to server` (quoted with 8080). The terminal block of the start-up log uses the builder's 8080 run (PID 61643) with the date/time/thread columns cut, said so in the text. First-request `DispatcherServlet` lines observed and parked to 04.
**Learner test:** did the task from the lesson text alone in a fresh worktree of `lesson-01-start` (edit inserted before `</project>`, class created at the given path) → `npm run check -- 01 --repo <worktree>` 3/3 ✔.
**Not run:** `python -m http.server` (the sandbox would not serve it); the lesson states only its well-known behaviour (serves the current folder on port 8000) and quotes no output.

**Books modelled on:** Spilcă, *Spring Start Here*, ch. 1 (what Spring Boot adds: starters, embedded server, "convention over configuration") and ch. 7 "Understanding Spring Boot and Spring MVC" (what a web app and a servlet container are, explained before any controller) for the order "web server → Boot app → run it"; Walls, *Spring in Action*, ch. 1 "Getting started with Spring" (initializing a Boot app and reading what it did) for "run it, then read the log"; *Head First Java* for the tone of the `public static void main` deferral.

**Deferral ledger (frontmatter, 14 entries):** POM content and coordinates, `spring-boot:run`, Maven's log half, `src/main/java`, the missing version → 02; the two POMs/parent, `./mvnw`/`.mvn` → 49; `@SpringBootApplication` internals and `SpringApplication.run`, `Root WebApplicationContext` → 03; `DispatcherServlet` and MVC → 04; profiles line → 05; error-body fields → 06; `-pl` → 07; `project.json` → 17.

**Validator / terms / render:** 0 errors, 0 warnings, 3,4xx prose words, 7 figures, quiz 5, hints 3; terms list reviewed (the `-X -H -d` flags of the one long curl command are explicitly "take it as given"); render-check ✔ (both viewports, IDE open/closed, both themes, 640/1600 columns).

**Unsure:** 3,460 words is under the brief's 3,500–6,000 expectation; I did not pad it. The section "What makes Ledger a Spring Boot application" carries both the class and the starter; if the user wants the starter to have its own heading level, promote "The list of libraries, and the starter" to `##`.

---

## Pilot fixes after the cold-reader review (2026-12-20, second pass)
- **Pictures.** The post office is gone. The web server is now "opening a numbered window of the bank branch", the port is a window number, `localhost` is "this building", the client is the customer, and request and response are the slip and the reply slip. The 404 is explained as "the window is open but no window clerk (controller) stands behind it yet". "Couldn't connect" is "window shut". A second copy is "two people trying to take the same window". The starter is "one line on head office's order form" (from the franchise-kit picture of 00). See `_shared/pictures.md`.
- **`LedgerApplication.class` as a class literal** is now handled in one sentence: Java's way of naming a class as a value, not the compiled file of lesson 00. The whole line is "start Spring Boot from this class", parked to 03.
- **Annotation vs decorator** is corrected: a decorator is a function that runs and wraps; an annotation is a passive label that other code (Spring Boot) looks for.
- **Smaller fixes:**
  - Headers are defined before first use (with the status code, as stamps on the slip).
  - The `-v` / Accept passage is cut. The browser difference is now one sentence ("a browser asks for a web page, curl does not"), and Fig 1.6's subtitles say the same in plain words.
  - "Servlet engine" is parked with `DispatcherServlet` (lesson 04).
  - Module is named once (parked to 07).
  - `[3,32]` is explained as line 3, column 32.
  - "If you have used FastAPI" replaces the assumption that the reader has.
  - Java 25 vs 21 gets one clause.
  - Fig 1.4's legend reads "what you wrote (in the POM)".
  - Fig 1.5 has a Spring Framework lane, and "create objects" goes Spring Boot → Framework.
- **Task.**
  - It now starts with where to work: `practice/`, the IDE terminal, and a `cd apps/ledger-api` step.
  - It says that Start lesson for 01 only marks the lesson started, because `practice/` is created at `lesson-01-start` and already tagged (`repo.ts` initPractice).
  - It gives `mkdir -p` as a command block.
  - Check my work is the main route, with `npm run check -- 01` from the course folder as the alternative.
- **Quiz.** Q4 is now "which box did a GET / controller add" (answer: controller). Q5 is now "after run(…), who calls your code" (answer: Spring).
- **Re-run.** Fresh worktree of `lesson-01-start`, task done from the text: 3/3 ✔. Validator 0/0. Render-check ✔.
