---
id: "01"
slug: "01-first-running-server"
title: "A running web server: your first Spring Boot application"
phase: 1
minutes: 60
format: 3
concepts:
  - { name: "Spring Boot — Developing your first application", url: "https://docs.spring.io/spring-boot/tutorial/first-application/index.html" }
  - { name: "Spring Boot — Starters", url: "https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.starters" }
  - { name: "MDN — An overview of HTTP", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview" }
  - { name: "MDN — HTTP response status codes", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java"
prereqs: ["00"]
figures: 7
deferred:
  - { what: "what a POM says: the project's name, its parent and what it needs (and `groupId`, `artifactId` as coordinates)", where: "lesson 02" }
  - { what: "`spring-boot:run`: how Maven is asked to start the application", where: "lesson 02" }
  - { what: "Maven's own lines before the banner (`compiler:…:compile` and the rest)", where: "lesson 02" }
  - { what: "why the code goes under `src/main/java`", where: "lesson 02" }
  - { what: "why the dependency has no version", where: "lesson 02" }
  - { what: "the two POM files, the parent and `<relativePath>`", where: "lesson 03" }
  - { what: "`./mvnw` and the `.mvn` folder: the project's own Maven launcher", where: "lesson 03" }
  - { what: "modules: why the server is split into parts, each with its own POM", where: "lesson 08" }
  - { what: "`@SpringBootApplication`: what Spring Boot does when it finds it, and what happens inside `SpringApplication.run`", where: "lesson 04" }
  - { what: "`Root WebApplicationContext` in the log: Spring's container", where: "lesson 04" }
  - { what: "\"Servlet engine\" and the `DispatcherServlet` lines logged on the first request, and what MVC means", where: "lesson 05" }
  - { what: "`No active profile set` in the log", where: "lesson 06" }
  - { what: "the fields of Spring's JSON error body", where: "lesson 07" }
  - { what: "`-pl ledger-app` in the run command", where: "lesson 08" }
  - { what: "`project.json` in the folder (Nx's file)", where: "lesson 20" }
---

After lesson 00, Ledger is a map and your copy of the project, the `practice/` folder. Its server part, `apps/ledger-api`, holds two short description files for Maven and a launcher script, and not one line of Java. By the end of this lesson the same folder holds a real web server: a program that runs on your machine, waits for requests, and answers them. It will not know anything about accounts yet, so its only answer is "there is nothing here", but it will say that correctly, in the language every browser speaks. You write two things to get there: one short Java class and one entry on a list.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "spring-boot",
  "builtThrough": "01",
  "figure": "1.1",
  "caption": "After this lesson the whole server stack of lesson 00 is real for the first time; the layer the lesson is about is Spring Boot.",
  "look": "Look at how little of the stack you write: one class in the top box. Spring Boot, in crimson, brings Spring Framework, the web server and the other libraries with it."
}
```

Figure 1.1 is lesson 00's stack again. In lesson 00 every box but the JVM was dashed. After this lesson all of them are solid, because one command will fetch the libraries, compile your class and start the result. How that command works is lesson 02. This lesson is about the thing it starts.

## What a web server is

Go back to lesson 00's bank branch and stand in the lobby. The building has a street address. Along the glass is a row of numbered windows. A window is open for business when someone sits behind it, takes in each slip pushed through, and passes back a reply slip; then waits for the next one. Nobody behind the glass walks out into the lobby looking for customers. They wait at their window.

A **web server** is the program that opens a window for business. It starts, claims a numbered window on the machine, and waits. When a message arrives, it takes it in, gets an answer, sends the answer back, and goes back to waiting. It runs until someone stops it.

The numbered window is a **port**. Your machine has one network address and about 65,000 ports, and a program that wants to receive messages claims one port number for itself; while it holds that port, no other program can, just as one window has one occupant. Ledger's server will use port 8080.

The address of your own machine, seen from your own machine, has a name: `localhost`, "this building". So `localhost:8080` means "this computer, window 8080".

```diagram
{
  "figure": "1.2",
  "type": "boxes",
  "width": 500,
  "caption": "A web server is a program that claims one port on a machine and answers whatever arrives there.",
  "look": "Look at the empty port 5432: nothing claimed it, so a request sent there would get no answer at all. An answer can only come from a port some program is holding.",
  "legend": [
    { "role": "backend", "label": "a program holding a port" },
    { "box": "dashed", "label": "a port nobody holds" }
  ],
  "groups": [ { "label": "your machine: localhost", "nodes": ["p8080", "p4300", "p5432"] } ],
  "nodes": [
    { "id": "client", "label": "curl or a browser", "sub": "the client", "role": "neutral", "x": 0, "y": 92, "w": 130, "h": 44 },
    { "id": "p8080", "label": "port 8080", "sub": "Ledger's server", "role": "backend", "x": 296, "y": 30, "w": 190, "h": 44, "accent": true },
    { "id": "p4300", "label": "port 4300", "sub": "this course's app", "role": "backend", "x": 296, "y": 100, "w": 190, "h": 44 },
    { "id": "p5432", "label": "port 5432", "sub": "nothing here", "role": "neutral", "x": 296, "y": 170, "w": 190, "h": 44, "dashed": true }
  ],
  "edges": [
    { "from": "client", "to": "p8080", "label": "request", "step": 1, "curve": 18 },
    { "from": "p8080", "to": "client", "label": "response", "style": "dashed", "step": 2, "curve": 18 }
  ]
}
```

The program that sends the message is the **client**, the customer at the window. In Ledger's finished form the client is the Angular app in Alice's browser. Today the client is either your browser or `curl`, a small command-line program that sends one request and prints whatever comes back. It comes with macOS and Linux.

The message going in is a **request**, the slip pushed through the window, and the one coming back is a **response**, the reply slip. Both are plain text in a fixed shape defined by HTTP, the language from lesson 00.

A request says which action is wanted, called the method, and which thing it is about, called the path. `GET /` means "give me whatever lives at the top address". `POST /api/transfers` means "here is something new for the transfers": that is the request Alice's Send button produces in the finished Ledger.

A response starts with a three-digit **status code**, the printed code in the corner of the reply slip that summarises the outcome. Then come a few **headers**, short labelled facts about the message, like the stamps on a slip ("contents: JSON", "sent at: …"), and then the answer itself, called the body.

The first digit of the status code is the part you must be able to read at a glance, because it tells you which side to look at when something goes wrong.

| Code | Meaning | Who should look |
|---|---|---|
| 2xx, e.g. 200 OK, 201 Created | it worked | nobody |
| 4xx, e.g. 404 Not Found, 400 Bad Request | the server understood the request and refuses it: nothing lives there, or the request is wrong | the client: check what was asked |
| 5xx, e.g. 500 Internal Server Error | the server tried and broke | the server: read its log |

You may know parts of this from Python. `python -m http.server` turns any folder into a web server on port 8000 that answers requests with the folder's files. If you have used FastAPI, you have seen the two halves of a web application: uvicorn is the server program that holds the port, and FastAPI is the framework that calls your functions when requests arrive. Ledger's server is built from the same two halves. The difference, which the next section explains, is that in Spring Boot the server lives inside your program.

:::keyidea A web server waits on a port and answers
A web server is a program that claims a port and answers each request that arrives there with a response. The response's status code says how it went: 2xx worked, 4xx the request was refused, 5xx the server broke. An error code is still an answer, and an answer proves that a server is there.
:::

## What makes Ledger "a Spring Boot application"

Lesson 00's stack put Spring Boot directly under your code. Here is what that means in files. A Spring Boot application is two things:

- **one starting class**: an ordinary Java class with an ordinary `main` method, whose only job is to hand control to Spring Boot;
- **a list of libraries** the application needs, kept in the project's `pom.xml`, which Maven reads and fetches.

That is all you write today. Everything else in Figure 1.1, from the web server to the JSON library, arrives because of one entry on that list.

### The starting class

Here is Ledger's starting class, complete. It is the first Java file of the project.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java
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

Read it as three parts. The first line names the package, and the two imports name the Spring classes the file uses; there is nothing new in that for a Java programmer. The `main` method is the usual entry point that the JVM calls first, and its one line hands control to Spring Boot. This is step 2 of the start-up table in lesson 00: your `main` does almost nothing itself, and from this line on the framework runs the program.

The argument written `LedgerApplication.class` inside that line is Java's way of naming a class as a value, so that Spring Boot knows which class to start from. It is not the compiled file from lesson 00, even though it is spelled the same. Treat the whole line as "start Spring Boot from this class"; what happens inside `run` is lesson 04.

The line above the class, `@SpringBootApplication`, is an **annotation**: a label attached to the class. It looks like a Python decorator, but it behaves differently. A decorator is a function that runs and wraps what it decorates; an annotation does nothing on its own. It sits on the class until some other code, here Spring Boot, looks for it and acts on it.

Treat `@SpringBootApplication` the way you treated `public static void main(String[] args)` on your first day of Java: the standard opening of every Spring Boot application, written exactly like this every time. Lesson 04 shows what Spring Boot does when it finds it.

Where the file lives matters, because Java and Maven both look for it in a fixed place. Maven expects your Java code under `src/main/java` inside the `ledger-app` folder.

Below that, Java's convention, which every editor, tool and reader relies on, is that the folders spell the package name. The package is `dev.ledger`, so the file goes in `src/main/java/dev/ledger/`. Lesson 02 explains why Maven chose that folder; for now it is a fact about where code goes.

```diagram
{
  "figure": "1.3",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "caption": "The server's folder after this lesson: everything was given except the one class you add, whose folders spell its package.",
  "look": "Look at the path to the crimson file: `dev` then `ledger`, the same two words as the class's first line, `package dev.ledger;`. Keep the two in step; editors flag a file whose folders disagree with its package, and this lesson's check looks for the class at exactly this path.",
  "legend": [
    { "role": "build", "label": "given: Maven's files" },
    { "role": "backend", "label": "your Java code" },
    { "role": "infra", "label": "folders" }
  ],
  "root": { "label": "apps/ledger-api", "role": "infra", "mono": true, "children": [
    { "label": "pom.xml", "role": "build", "mono": true },
    { "label": "mvnw", "role": "build", "mono": true },
    { "label": "ledger-app", "role": "infra", "mono": true, "children": [
      { "label": "pom.xml", "role": "build", "mono": true },
      { "label": "src/main/java/dev/ledger", "role": "infra", "mono": true, "children": [
        { "label": "LedgerApplication.java", "role": "backend", "mono": true, "accent": true }
      ] }
    ] }
  ] }
}
```

The other names in Figure 1.3 came with the project, and you do not need to open them today. The two `pom.xml` files are Maven's description of the project: the outer one describes the whole server, and the inner one describes its one part, `ledger-app`, which is where your code goes. Maven calls such a part a **module**; lesson 08 explains why a server is split into modules, lesson 02 reads what a POM says, and lesson 03 explains why there are two.

`mvnw` is the project's own copy of the Maven launcher, so everyone runs the same Maven version; lesson 03 opens it.

The folder also holds a `project.json`, which belongs to Nx and waits until lesson 20.

### The list of libraries, and the starter

Your class mentions two Spring classes, so Spring must be present when the class is compiled and when it runs. Something must also hold port 8080 and speak HTTP. You will not write a web server, and you will not download thirty-odd jars by hand. You add one entry to the list in `ledger-app/pom.xml`:

```xml apps/ledger-api/ledger-app/pom.xml (the new part)
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
  </dependencies>
```

A **dependency** is a library your project needs. Each one is named by two parts: who publishes it and what it is called.

Here the publisher is `org.springframework.boot`, the Spring Boot project, and the name is `spring-boot-starter-webmvc`. That is the whole of what you need from this XML today; lesson 02 explains these names and why no version number is written.

The dependency you named is not a web server. It is a **starter**: a dependency whose only purpose is to stand for a set of other libraries that belong together. Lesson 00 called Spring Boot the franchise kit; a starter is one line on head office's order form that brings a whole fitted package. You write "public counter" on the form, and what arrives is the windows, the slip handling and the reply printer, each of a kind that works with the others. `spring-boot-starter-webmvc` is that line for a web application: it brings Spring Boot itself, Spring Framework, Tomcat (the web server), Jackson (the JSON library) and the part of Spring that routes requests to your code. Lesson 02 opens the starter and finds that it contains no code of its own, only the list.

```diagram
{
  "figure": "1.4",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "One line on the list brings the whole web stack: the starter stands for a set of libraries, and some of those bring more.",
  "look": "Look at Tomcat: you never named it, yet it is the program that will hold port 8080. It came in through the starter. (Simplified: the real tree, printed in lesson 02, has 34 jars.)",
  "legend": [
    { "role": "build", "label": "what you wrote (in the POM)" },
    { "role": "backend", "label": "Spring" },
    { "role": "infra", "label": "other libraries" }
  ],
  "root": { "label": "spring-boot-starter-webmvc", "role": "build", "mono": true, "children": [
    { "label": "Spring Boot", "sub": "starts and sets up everything", "role": "backend" },
    { "label": "Spring Framework", "sub": "creates objects, routes HTTP", "role": "backend" },
    { "label": "Tomcat", "sub": "the web server: holds the port", "role": "infra", "accent": true },
    { "label": "Jackson", "sub": "Java objects ⇄ JSON", "role": "infra" },
    { "label": "logging", "sub": "prints the start-up log", "role": "infra" }
  ] }
}
```

This is where Spring Boot differs from the FastAPI picture. With FastAPI you start uvicorn, the server, and it loads your application. With Spring Boot you start your application, and the web server is one of its libraries: Tomcat runs inside your program, started by Spring Boot during `SpringApplication.run`. That is why Ledger needs no separate server installed anywhere. Spring's documentation calls this an embedded server.

:::keyidea A Spring Boot application is one class and one list
The starting class hands control to Spring Boot; the list of dependencies says what the program needs. One starter on that list, `spring-boot-starter-webmvc`, stands for the whole web stack, including the web server, which runs inside your own program.
:::

## Running it

The command that builds and starts the server runs in a terminal inside the server folder of your copy of Ledger. In the IDE's terminal, which opens in `practice/` (lesson 00, "How you work in this course"), move there once:

```bash
cd apps/ledger-api
```

Then start the server:

```bash
./mvnw -pl ledger-app spring-boot:run
```

Treat the whole line as "start Ledger's server", the way you treat `python main.py`. It asks Maven to compile your code and start the application in the `ledger-app` module. Lesson 02 explains how Maven does that, and lesson 08 what `-pl` selects. You will type this line many times, and you never need to take it apart to use it.

:::tryit Run it before writing anything
**Predict first.** At the start of this lesson the folder has the Maven files but no Java class. If you run the command now, before writing anything, what do you expect: a server with nothing in it, a Java error, or a Maven error?

**Where to look.** The last `[ERROR]` line. On our machine it read `Unable to find a suitable main class, please add a 'mainClass' property`. Maven worked: it read the description and was ready to start a program. There was no program, because no class has a `main` method yet. A build tool with nothing to build is the state you start from.
:::

When both edits are in place, the same command prints a few screens of text and then stops scrolling without returning you to the prompt. That is the server waiting at its window. The next section reads what it printed.

### Reading the start-up log as a story

The output has two halves. The top half, every line starting with `[INFO]`, is Maven at work; the one line to notice there is `Compiling 1 source file with javac`, which is Maven compiling your one class. Lesson 02 reads Maven's half. Then a large ASCII-art "Spring" banner marks the moment your program starts, and everything below it is your program talking. Here is that second half as it appeared on our machine (each line also starts with a date, a time and a process number, cut here so the lines fit):

```terminal
 :: Spring Boot ::                (v4.1.2)

INFO … dev.ledger.LedgerApplication   : Starting LedgerApplication using Java 25.0.2 with PID 61643 (…)
INFO … dev.ledger.LedgerApplication   : No active profile set, falling back to 1 default profile: "default"
INFO … o.s.boot.tomcat.TomcatWebServer : Tomcat initialized with port 8080 (http)
INFO … o.a.catalina.core.StandardEngine : Starting Servlet engine: [Apache Tomcat/11.0.27]
INFO … b.w.c.s.WebApplicationContextInitializer : Root WebApplicationContext: initialization completed in 248 ms
INFO … o.s.boot.tomcat.TomcatWebServer : Tomcat started on port 8080 (http) with context path '/'
INFO … dev.ledger.LedgerApplication   : Started LedgerApplication in 0.509 seconds (process running for 0.628)
```

Read it against lesson 00's start-up table, because it is that table happening. The middle column of each line names which part of the program is speaking, and that is how you place a line on the map.

| Log line | What happened | Layer in Figure 1.1 |
|---|---|---|
| `Starting LedgerApplication using Java 25.0.2` | the JVM loaded your class and `main` handed over to Spring Boot | the JVM, your code |
| `Tomcat initialized with port 8080` | Spring Boot found Tomcat among the libraries and set it up | Spring Boot, libraries |
| `Root WebApplicationContext: initialization completed` | Spring Framework created the program's objects | Spring Framework |
| `Tomcat started on port 8080` | the web server claimed the port and is listening | libraries (Tomcat) |
| `Started LedgerApplication in 0.509 seconds` | start-up is over; from now on the program waits | all of them |

Two lines settle almost every question about whether a start worked: `Tomcat started on port 8080`, which says which port to send requests to, and `Started LedgerApplication`, which says the program finished starting. If you see both, the server is up.

The other lines are parked. `No active profile set` belongs to lesson 06, the container behind `Root WebApplicationContext` is lesson 04, and "Servlet engine" is Tomcat's name for its own machinery, whose story is lesson 05. (Java 25 is the version installed on this machine; Ledger is built to run on Java 21 or newer.)

```diagram
{
  "figure": "1.5",
  "type": "sequence",
  "width": 520,
  "caption": "Start-up as messages in time order: Maven starts the JVM, your main hands over, and Spring Boot has the objects created and starts Tomcat inside the same program.",
  "look": "Look at message 3: your code sends exactly one message in the whole start-up. Everything after it is the framework working, which is the lesson-00 idea of a framework that calls you.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "backend", "label": "your code and Spring" },
    { "role": "infra", "label": "the JVM and libraries" }
  ],
  "actors": [
    { "id": "mvn", "label": "Maven", "role": "build" },
    { "id": "jvm", "label": "JVM", "role": "infra" },
    { "id": "app", "label": "your main", "role": "backend" },
    { "id": "boot", "label": "Spring Boot", "role": "backend" },
    { "id": "fw", "label": "Framework", "role": "backend" },
    { "id": "tc", "label": "Tomcat", "role": "infra" }
  ],
  "messages": [
    { "from": "mvn", "to": "jvm", "label": "compile, start", "step": 1 },
    { "from": "jvm", "to": "app", "label": "main(args)", "mono": true, "step": 2 },
    { "from": "app", "to": "boot", "label": "run(…)", "mono": true, "step": 3, "style": "accent" },
    { "from": "boot", "to": "fw", "label": "create objects", "step": 4 },
    { "from": "boot", "to": "tc", "label": "start on 8080", "step": 5 },
    { "from": "tc", "to": "tc", "label": "wait", "step": 6 }
  ],
  "notes": [{ "over": ["boot", "tc"], "after": 5, "text": "Started LedgerApplication" }]
}
```

:::trap A port already in use is not a broken program
The error you will really hit is starting the server a second time while the first copy still runs, often in a terminal tab you forgot. The second copy gets as far as Tomcat and then stops:

```terminal
***************************
APPLICATION FAILED TO START
***************************

Description:

Web server failed to start. Port 8080 was already in use.
```

Nothing is wrong with your code. Window 8080 is taken, and the first copy is still answering at it. Find the other terminal and stop that copy with Ctrl+C. (If you cannot find it, ask your assistant how to find which process holds port 8080 on your system; it is a one-line command you will not need often enough to memorise.)
:::

## Asking it something

With the server waiting, open a second terminal (the IDE's terminal panel has a + button for that) and send it a request with `curl`. The `-i` option asks curl to print the status line and the headers as well as the body, which is what you want when you are checking a server.

```terminal
$ curl -i localhost:8080/
HTTP/1.1 404
Content-Type: application/json
Transfer-Encoding: chunked
Date: Sun, 20 Dec 2026 21:32:40 GMT

{"timestamp":"2026-12-20T21:32:40.339Z","status":404,"error":"Not Found","path":"/"}
```

Read it top to bottom. The first line is the status: 404, Not Found (`HTTP/1.1` is the version of the language, which you can ignore). The next three lines are headers; the one that matters here is `Content-Type: application/json`, which says the body is JSON, and the other two you can ignore.

After a blank line comes the body itself: a small JSON object in which Spring says, in its standard form, that nothing lives at the path you asked for. What each field is for is lesson 07's subject.

So the server is alive, it understood the request, and it answered correctly that there is nothing at `/`. In the branch picture, the window is open but nobody stands behind it to read slips yet: there is no window clerk, the controller from lesson 00's table. So every slip gets the same printed reply, "nothing here". Lesson 05 puts the first clerk behind the window. Until then every path gets this same polite 404.

:::trap A 404 is not a broken server
A 404 looks like failure, and it is the best news this lesson can give: a 404 needs a running server that received your request, read the path, and decided there was nothing there. A server that is not running cannot say 404; it cannot say anything. When something "does not work", the first question is always "did I get an answer at all?", and only then "which answer?".
:::

:::yourturn Alice's transfer, today
In lesson 00, Alice's Send button becomes the request `POST /api/transfers`. With the server from this lesson running, the request can be sent by hand. The command is long only because it carries a body; take it as given (it sends a `POST` to that path with Alice's three values as JSON), and copy it rather than type it:

```bash
curl -i -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}'
```

(a) Before running it, predict the status code. (b) Predict the value of `path` in the body. (c) Which box of lesson 00's click path (Figure 0.7) would have to exist for the answer to be different?
---
(a) 404. The server has no code for any path yet, so the method and the body do not matter. (b) `"/api/transfers"`: the error body repeats the path that was asked for. On our machine the body was `{"timestamp":"…","status":404,"error":"Not Found","path":"/api/transfers"}`. (c) The controller, the window clerk who turns an HTTP request into a method call. Lesson 05 builds the first controller (for accounts), lesson 15 the one for transfers. Until a controller claims a path, Spring answers 404 for it.
:::

### The same answer in a browser

Open `http://localhost:8080/` in a browser and you see something different: an HTML page titled **Whitelabel Error Page**, which says "This application has no explicit mapping for /error, so you are seeing this as a fallback" and, further down, "There was an unexpected error (type=Not Found, status=404)". Nothing broke. It is the same 404 in different clothes. A browser's request asks for something it can display, a web page; curl's request does not ask for any format in particular. Spring dresses the same 404 as an HTML page for the browser and as JSON for curl.

```diagram
{
  "figure": "1.6",
  "type": "compare",
  "width": 500,
  "caption": "The same 404, asked for twice: the answer's form follows what the client asked for.",
  "look": "Look at the status on both sides: it is 404 both times. Only the body's format changed, because the browser asked for a web page.",
  "legend": [
    { "role": "neutral", "label": "client" },
    { "role": "backend", "label": "Ledger's server" }
  ],
  "left": { "title": "curl", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "curl", "sub": "asks for anything", "role": "neutral", "x": 10, "y": 10, "w": 170, "h": 44 },
    { "id": "s", "label": "404, JSON body", "role": "backend", "x": 10, "y": 130, "w": 170, "h": 40 } ],
    "edges": [ { "from": "c", "to": "s", "label": "GET /", "mono": true } ] } },
  "right": { "title": "a browser", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "browser", "sub": "asks for a web page", "role": "neutral", "x": 10, "y": 10, "w": 170, "h": 44 },
    { "id": "s", "label": "404, HTML page", "role": "backend", "x": 10, "y": 130, "w": 170, "h": 40, "accent": true } ],
    "edges": [ { "from": "c", "to": "s", "label": "GET /", "mono": true } ] } },
  "verdict": "One server, one status, two costumes."
}
```

You may also notice three new lines in the server's log the first time it answers anything, mentioning `DispatcherServlet`. That is the part of Spring that routes requests to your code getting ready, once, on first use; lesson 05 is about it.

### Stopping it, and the difference between no answer and a "no"

Press Ctrl+C in the server's terminal. The prompt comes back, the program has ended, and port 8080 is free. Send the same request again:

```terminal
$ curl -i localhost:8080/
curl: (7) Failed to connect to localhost port 8080 after 0 ms: Couldn't connect to server
```

This is a different kind of failure from the 404, and telling the two apart is the most useful debugging habit in this lesson. The 404 was a reply slip from an open window. "Couldn't connect" means the window is shut and nobody is behind it, so there was nobody to reply. The first sends you to look at what you asked for; the second sends you to look at whether the server is running.

```diagram
{
  "figure": "1.7",
  "type": "panels",
  "width": 500,
  "caption": "Three states of port 8080, and what a client sees in each: an answer, no answer, or a server that never got the port.",
  "look": "Look at panel (b): the arrow ends at an empty port and nothing comes back. That is 'Couldn't connect', and it is a different problem from the 404 in panel (a).",
  "legend": [
    { "role": "backend", "label": "a running server" },
    { "role": "failure", "label": "what went wrong" },
    { "box": "dashed", "label": "nobody holds the port" }
  ],
  "panels": [
    { "title": "(a) running: an answer", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "curl", "role": "neutral", "x": 0, "y": 10, "w": 130, "h": 36 },
      { "id": "p", "label": "port 8080", "sub": "Ledger", "role": "backend", "x": 0, "y": 110, "w": 130, "h": 44 } ],
      "edges": [ { "from": "p", "to": "c", "label": "404 + JSON", "style": "accent" } ] } },
    { "title": "(b) stopped: no answer", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "curl", "role": "neutral", "x": 0, "y": 10, "w": 130, "h": 36 },
      { "id": "p", "label": "port 8080", "sub": "nobody", "role": "neutral", "x": 0, "y": 110, "w": 130, "h": 44, "dashed": true } ],
      "edges": [ { "from": "c", "to": "p", "label": "refused", "style": "accent" } ] } },
    { "title": "(c) a second copy", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "first copy", "sub": "holds 8080", "role": "backend", "x": 0, "y": 10, "w": 130, "h": 44 },
      { "id": "b", "label": "second copy", "sub": "failed to start", "role": "failure", "x": 0, "y": 110, "w": 130, "h": 44, "accent": true } ],
      "edges": [ { "from": "b", "to": "a", "label": "port taken", "style": "dashed" } ] } }
  ]
}
```

:::yourturn Which half is missing?
Someone follows this lesson but writes only one of the two things. Running the command, they get (excerpt; the paths are shortened, and `[3,32]` means line 3, column 32 of the file):

```terminal
[ERROR] COMPILATION ERROR :
[ERROR] …/LedgerApplication.java:[3,32] package org.springframework.boot does not exist
[ERROR] …/LedgerApplication.java:[4,46] package org.springframework.boot.autoconfigure does not exist
[ERROR] …/LedgerApplication.java:[6,2] cannot find symbol
[ERROR]   symbol: class SpringBootApplication
```

(a) Which of the two edits did they make, and which did they skip? (b) Did the server start? (c) Which layer of Figure 1.1 is missing on their machine?
---
(a) They wrote the class and skipped the dependency. The compiler read `LedgerApplication.java` (so the class exists) and could not find the Spring packages that its `import` lines name, on lines 3 and 4. Nobody had asked Maven for Spring, so Spring was never fetched. (b) No. This is a compile error: Maven stopped before any program existed, so there was no banner and no Tomcat line. (c) Everything below your code: Spring Boot, Spring Framework and the libraries. The class mentions Spring; the list never named it. This is the most common shape of build error you will meet, and it always means "the code mentions a library that the dependency list does not provide".
:::

:::yourturn Read an assistant's answer
You ask an assistant to "create a minimal Spring Boot application class for package dev.ledger", and it answers with a file at `ledger-app/src/main/java/LedgerApplication.java` containing the same class as this lesson, plus a second class `HelloController` that answers `GET /` with the text "Hello". Name two things you would change before accepting it, and say what each would cause if you did not.
---
First, the path: the file must be in `src/main/java/dev/ledger/` because its package is `dev.ledger`. In the wrong folder the file breaks the convention every Java tool and reader relies on (your editor flags it), and the lesson's check, which looks at exactly that path, will not find it. Second, the extra controller: you asked for the minimal class, and the answer added a feature nobody asked for. With it, `GET /` would answer 200 "Hello" instead of the 404 this lesson expects, and a controller is lesson 05's piece of the map, which will be built there deliberately. An assistant that pads an answer is a common failure; the habit to build is to check what came back against what you asked for, file by file.
:::

:::tryit With your assistant: is it up?
**Predict first.** Start the server, copy its log from the banner down, and paste it to your assistant with the question "Did this start, and on which port?". Before reading its answer, decide yourself from the two lines this lesson named.

**Where to look.** `Tomcat started on port 8080` and `Started LedgerApplication in … seconds`. The assistant's answer should rest on the same two lines. The skill being trained is knowing which lines settle the question, so you can verify an answer instead of trusting it.
:::

## Your task

:::recipe Get Ledger's first server running
Work in your copy of Ledger, `practice/`, with the IDE tab's terminal (lesson 00, "How you work in this course"). For this first lesson, `practice/` already is the start state, so there is nothing to copy in; pressing Start lesson in the Build tab, if it is offered, only marks the lesson as started. All file paths below are relative to `practice/`.

1. Move into the server folder, where every command of this lesson runs:

   ```bash
   cd apps/ledger-api
   ```

2. Add the web starter. Open `apps/ledger-api/ledger-app/pom.xml`. Just before the last line, `</project>`, add the dependency block, so that the end of the file reads:

   ```xml apps/ledger-api/ledger-app/pom.xml (end of the file)
     <artifactId>ledger-app</artifactId>
     <name>Ledger App</name>
     <description>The runnable Spring Boot application.</description>

     <dependencies>
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-webmvc</artifactId>
       </dependency>
     </dependencies>
   </project>
   ```

   This asks for the web stack: Spring Boot, Spring Framework, Tomcat and Jackson.

3. Create the starting class. In the terminal, create its folders:

   ```bash
   mkdir -p ledger-app/src/main/java/dev/ledger
   ```

   Then, in the editor, create the file `LedgerApplication.java` in the new `dev/ledger` folder with exactly this content:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/LedgerApplication.java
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

   This is the class the program starts from. (The answer key's copy also has a comment above the class; comments do not matter to the checks.)

4. Start the server with `./mvnw -pl ledger-app spring-boot:run`. This compiles your class and starts the server. Wait for `Tomcat started on port 8080` and `Started LedgerApplication`. The first run downloads the libraries and takes longer than later runs.

5. Ask it something. In a second terminal (the + in the terminal panel; it opens in `practice/`, which is fine for curl), run `curl -i localhost:8080/`. This sends one request; expect the status line `HTTP/1.1 404` and a JSON body that ends with the path you asked for.

6. Stop it. Press Ctrl+C in the first terminal. This ends the server and frees port 8080.

7. Check your work. Press **Check my work** at the top of the lesson. The checks confirm the starter is in the dependency list, the class is in the right place with the right content, and the server starts and answers a request. The check starts its own copy of the server on a free port and stops it afterwards, so it does not matter whether yours is running. (From a terminal, the same checks run with `npm run check -- 01` in the course folder, the folder that contains `practice/`.)
:::

## Takeaways

1. A web server is a program that claims a port and answers each request with a response; the status code's first digit tells you whether it worked (2xx), the request was refused (4xx), or the server broke (5xx), and any answer at all proves the server is running.
2. A Spring Boot application is one starting class whose `main` hands control to Spring Boot, plus a list of dependencies; one starter on that list brings the whole web stack, including Tomcat, which runs inside your own program.
3. The start-up log is the stack coming to life; `Tomcat started on port 8080` and `Started LedgerApplication` settle whether it worked, and "Couldn't connect" (nobody at the window) is a different problem from 404 (somebody there, nothing at that path).

## Suggested reading

- [Spring Boot — Developing your first application](https://docs.spring.io/spring-boot/tutorial/first-application/index.html): the reference documentation's version of this lesson; its Maven section will read more easily after lesson 02.
- [Spring Boot — Starters](https://docs.spring.io/spring-boot/reference/using/build-systems.html#using.build-systems.starters): the official definition of a starter and the full list; find `spring-boot-starter-webmvc` in the table.
- [MDN — An overview of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview): requests, responses, methods and headers, with pictures; the clearest short explanation on the web.
- [MDN — HTTP response status codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status): every status code with one paragraph each; a page to look things up in, not to read through.
