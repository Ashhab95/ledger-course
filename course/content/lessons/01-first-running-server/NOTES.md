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
