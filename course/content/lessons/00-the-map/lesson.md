---
id: "00"
slug: "00-the-map"
title: "The map: what you are going to build and what sits on what"
phase: 1
minutes: 50
format: 3
task: none
concepts:
  - { name: "Spring Boot — reference documentation (overview)", url: "https://docs.spring.io/spring-boot/index.html" }
  - { name: "Maven — What is Maven?", url: "https://maven.apache.org/what-is-maven.html" }
  - { name: "Angular — What is Angular?", url: "https://angular.dev/overview" }
  - { name: "Nx — Introduction", url: "https://nx.dev/getting-started/intro" }
  - { name: "OpenAPI — Getting started", url: "https://learn.openapis.org/" }
files: []
prereqs: []
figures: 10
deferred:
  - { what: "what a web server, a port, a request and a response are, in detail", where: "lesson 01" }
  - { what: "what Spring Boot does when the application starts", where: "lesson 01" }
  - { what: "how Maven fetches libraries, compiles, tests and packs (the POM, the lifecycle, the jar)", where: "lesson 02" }
  - { what: "the Spring container: how Spring creates your objects and connects them", where: "lesson 03" }
  - { what: "controllers: how an HTTP request becomes a method call", where: "lesson 04" }
  - { what: "repositories and the database (H2)", where: "lesson 09" }
  - { what: "Angular components", where: "lesson 15" }
  - { what: "the contract file (OpenAPI) and code generated from it", where: "lesson 23" }
  - { what: "the security layer: who is asking, and the token that says so", where: "lesson 28" }
  - { what: "Nx's project graph, caching and affected", where: "lesson 32" }
  - { what: "Node.js, Express and the notifications service", where: "lesson 37" }
---

Over this course you build one application: **Ledger**, a small online bank in which Alice can open an account, deposit money and send 40.00 to Bob. Nothing of it exists yet. This lesson builds nothing either; it draws the map you will carry through the other lessons, so that whenever a lesson adds a piece you can say what the piece is, what it stands on, and what will stand on it. You will meet a dozen names here (Java, the JVM, Maven, Spring, Angular, Nx, a contract). None of them needs to be understood in detail today. Each one needs a place on the map.

```diagram
{
  "type": "map",
  "view": "stack",
  "builtThrough": "00",
  "figure": "0.1",
  "caption": "The map of Ledger's server as it stands before lesson 01: only the bottom layer exists on your machine.",
  "look": "Look at the one solid box, the JVM. Every dashed box arrives in lesson 01, when a single command fetches the libraries and starts a server built from them. By the end of this lesson you will be able to say what each box is."
}
```

Figure 0.1 is the first of two standing pictures. It is read from the bottom up: each layer runs on the one below it. The second picture, which comes near the end, follows one click from Alice's browser to the database and back. Every later lesson opens with one of these two pictures and one box in crimson, and that box is the lesson.

## What Ledger does

Ledger is a bank reduced to the parts that make a bank hard. There are **accounts**, each with an owner and a balance: account 1 belongs to Alice and holds 100.00, account 2 belongs to Bob and holds 50.00. Money comes in by a deposit. Money moves by a transfer, and a transfer is the action this course keeps returning to: Alice sends 40.00 to Bob, after which Alice has 60.00 and Bob has 90.00, and nothing in between is ever visible to anyone. Every movement is written down in a history Alice can page through. People log in, and each person sees and moves only their own money. After a transfer, Alice gets a notification, and at the end of the month a statement.

That list hides the interesting problems. Two transfers from Alice's account may arrive at the same moment. The amount 40.00 must not become 39.999999 on the way. A transfer must either happen completely or not at all, even if the machine stops halfway. Someone who is not Alice must not be able to move Alice's money by typing a different account number into a request. Each of these problems gets its own lesson, and each one lives in a specific box of the map.

## Three programs, not one

Picture a bank branch. Alice fills in a transfer slip at the counter. She hands it to a clerk behind the glass, who checks that the account exists, that Alice is who she says she is, and that there is enough money. The clerk then walks to the back room, where the ledger book is kept, and writes two lines in it: minus 40.00 for Alice, plus 40.00 for Bob. Alice never walks into the back room, and she never writes in the book herself.

A web application is split the same way, into three programs that run separately and talk to each other:

- The **frontend** is the counter and the slip: the pages Alice sees in her browser, with the forms she fills in and the balances she reads. It runs on Alice's own computer, inside her browser.
- The **backend** is the clerk: a program on a server that receives Alice's request, applies the bank's rules, and decides what happens. In Ledger it is written in Java.
- The **database** is the ledger book in the back room: a program whose only job is to store data on disk and find it again. Only the backend talks to it.

The frontend and the backend talk over the network in **HTTP**, the language browsers and web servers use: the frontend sends a request ("transfer 40.00 from account 1 to account 2") and the backend sends back a response ("done, Alice now has 60.00"). Lesson 01 shows what a request and a response look like on the wire.

```diagram
{
  "figure": "0.2",
  "type": "boxes",
  "width": 500,
  "caption": "Ledger is three programs: browsers on people's computers, one server that owns the rules, and a database that remembers.",
  "look": "Look at the arrows into the database: there is only one, and it comes from the server. No browser ever talks to the database directly.",
  "legend": [
    { "role": "frontend", "label": "frontend" },
    { "role": "backend", "label": "backend" },
    { "role": "infra", "label": "database" }
  ],
  "nodes": [
    { "id": "alice", "label": "Alice's browser", "sub": "frontend", "role": "frontend", "x": 0, "y": 10, "w": 130, "h": 44 },
    { "id": "bob", "label": "Bob's browser", "sub": "frontend", "role": "frontend", "x": 0, "y": 120, "w": 130, "h": 44 },
    { "id": "server", "label": "Ledger server", "sub": "backend: the rules", "role": "backend", "x": 190, "y": 62, "w": 135, "h": 50, "accent": true },
    { "id": "db", "label": "Database", "sub": "remembers", "role": "infra", "x": 410, "y": 62, "w": 90, "h": 50 }
  ],
  "edges": [
    { "from": "alice", "to": "server", "label": "HTTP", "dir": "both" },
    { "from": "bob", "to": "server", "label": "HTTP", "dir": "both" },
    { "from": "server", "to": "db", "label": "stores", "dir": "both" }
  ]
}
```

**But why three?** Each split answers a real problem.

The browser runs on Alice's computer, and Alice controls her computer. Anything the frontend does, Alice can change: she can open the browser's developer tools and edit the page, or skip the page entirely and send her own request. So a rule such as "you cannot send more than you have" cannot live only in the frontend. It must live somewhere Alice cannot reach, and that is the backend. The frontend may check the amount too, as a courtesy that saves Alice a round trip, but the check that counts is the server's.

There are many browsers and one bank. Alice and Bob each have their own copy of the frontend, but there must be exactly one place that decides what Alice's balance is. That is the backend, again, and behind it the database.

A running program forgets everything when it stops. The backend holds data in its memory while it runs, but a restart, a crash or a new version wipes that memory. The database writes data to disk and is built to survive exactly those events. Ledger's database (H2, lesson 09) is small, but the division of labour is the same as in a real bank.

:::trap The frontend is not where the rules live
A balance check in the transfer form is a convenience, not a protection. Anyone can send a request without the form. Every rule that protects money is enforced on the server; the form only repeats it so that Alice sees the problem before she presses Send. When a later lesson asks "where does this check go?", the answer for anything that protects money is a box on the server side of Figure 0.2.
:::

## What a Java program is, physically

The backend is a Java program. Before going further up the map it helps to know what that means on disk, because the next four layers of Figure 0.1 are all made of the same stuff.

You write Java in **source files**, one class per file. Ledger's first one, which you write in lesson 01, is called `LedgerApplication.java`.

A computer cannot run that text as it is. The Java compiler, a program called `javac`, translates each source file into a **class file** of the same name ending in .class, which holds the same class in a compact instruction format called bytecode.

Bytecode is not the instruction set of your laptop's processor either. It is run by the **JVM**, the Java Virtual Machine: a program that loads class files and executes them. That is the bottom box of Figure 0.1, and it is the reason the same class file runs unchanged on a Mac, on Windows and on a Linux server.

If you come from Python, the pieces map like this. The JVM plays the part of the Python interpreter. Python also compiles your code to bytecode (the `.pyc` files you may have seen), but it does so silently when you run a script; Java makes it a separate, visible step.

Ledger will be a few dozen classes of your own. It will also use thousands of classes written by other people: a web server, a library that turns Java objects into JSON (the plain-text format in which browsers and servers usually exchange data, such as `{"amount": "40.00"}`), the code that talks to the database, and Spring itself. Those come as **jar files**. A jar is a zip archive of class files, with a little description of its contents, published under a name and a version so that anyone can download exactly that one. It is the Java counterpart of a Python wheel from PyPI.

```diagram
{
  "figure": "0.3",
  "type": "boxes",
  "width": 500,
  "caption": "A running Java program is your class files plus other people's class files, packed in jars, all loaded by one JVM.",
  "look": "Look at the crimson box: the JVM can only run what it can find, so your one class is useless until the library jars it mentions are present too.",
  "legend": [
    { "role": "backend", "label": "your code" },
    { "role": "infra", "label": "other people's code and the JVM" }
  ],
  "nodes": [
    { "id": "src", "label": "LedgerApplication.java", "sub": "source: you write it", "role": "backend", "mono": true, "x": 10, "y": 10, "w": 200, "h": 44 },
    { "id": "cls", "label": "LedgerApplication.class", "sub": "bytecode", "role": "backend", "mono": true, "x": 10, "y": 120, "w": 200, "h": 44 },
    { "id": "jars", "label": "Library jars", "sub": "web server, JSON, Spring …", "role": "infra", "x": 290, "y": 120, "w": 200, "h": 44, "accent": true },
    { "id": "jvm", "label": "The JVM", "sub": "loads the classes and runs them", "role": "infra", "x": 10, "y": 230, "w": 480, "h": 44 }
  ],
  "edges": [
    { "from": "src", "to": "cls", "label": "javac", "mono": true },
    { "from": "cls", "to": "jvm", "label": "loaded" },
    { "from": "jars", "to": "jvm", "label": "loaded" }
  ]
}
```

### Why a build tool exists

Now count the chores. Before Ledger's server can start, someone must find the right version of every jar it needs, and also every jar that those jars need in turn; for the first version of Ledger's server that is 34 jars. Someone must run `javac` on your source files with all of those jars visible to it, or the compiler cannot check that the classes you mention exist. Someone must run the tests. And someone must pack the result into a form that another machine can start. Every developer on the team must do all of this identically, or "it works on my machine" becomes the team's motto.

A **build tool** does these chores from a description of the project that you write once. Ledger's backend uses **Maven**, the standard build tool for Java.

Maven's description of the project lives in a file called `pom.xml`. It names the project and lists what the project needs, and Maven works out the rest. In Python terms, Maven is pip, the pyproject.toml file pip reads, and the packaging step, in one tool.

Notice where Maven sits in Figure 0.1: beside the stack, not in it. Maven assembles the program and starts it, but it is not part of the program. When Ledger runs for real customers, Maven is nowhere. Lesson 01 uses Maven without explaining it; lesson 02 is entirely about what it did.

## Spring: a framework that creates your objects and answers HTTP

The backend has a lot to do besides the bank's rules. It must listen to the network, read HTTP requests, turn the JSON text of a request into a Java object and turn the answer back into JSON, create the objects your program is made of and give each one the others it needs, talk to the database, make sure two writes happen together or not at all, and check who is asking. Writing all of that yourself would take years, and the bank's rules would be a small corner of it.

Two kinds of ready-made code exist for this, and the difference between them matters for the rest of the course. A **library** is code you call: your code is in charge, and it calls the library when it needs something, the way your Python code calls the json module to parse a string. A **framework** is code that calls you: the framework is in charge, and it calls your code when something happens, the way FastAPI calls your function when a request for its URL arrives. You write the pieces; the framework decides when they run.

```diagram
{
  "figure": "0.4",
  "type": "compare",
  "width": 500,
  "caption": "A library waits to be called; a framework does the calling, and your code is the part it calls.",
  "look": "Look at the direction of the arrow on each side. It is the only difference, and it decides who is in charge of the program.",
  "legend": [
    { "role": "backend", "label": "your code and Spring" },
    { "role": "infra", "label": "a library" }
  ],
  "left": { "title": "A library: you call it", "spec": { "type": "boxes", "nodes": [
    { "id": "me", "label": "your code", "role": "backend", "x": 10, "y": 10, "w": 150, "h": 40 },
    { "id": "lib", "label": "JSON library", "role": "infra", "x": 10, "y": 120, "w": 150, "h": 40 } ],
    "edges": [ { "from": "me", "to": "lib", "label": "calls" } ] } },
  "right": { "title": "A framework: it calls you", "spec": { "type": "boxes", "nodes": [
    { "id": "fw", "label": "Spring", "role": "backend", "x": 10, "y": 10, "w": 150, "h": 40, "accent": true },
    { "id": "me", "label": "your code", "role": "backend", "x": 10, "y": 120, "w": 150, "h": 40 } ],
    "edges": [ { "from": "fw", "to": "me", "label": "calls" } ] } },
  "verdict": "Spring is a framework: it runs the program and calls your classes."
}
```

**Spring Framework** is a framework for Java servers, and at the level of this map it does two things. First, it creates your objects and connects them. Think of a restaurant kitchen with a manager who hires the staff: each cook says what tools they need, and the manager hands them over, so no cook builds their own stove. In Ledger, the class that moves money says "I need the thing that reads accounts", and Spring creates both and hands one to the other. The part of Spring that does this is called the container, and lesson 03 is about it. Second, Spring answers HTTP for you: it receives the request, works out which of your methods is meant, calls it, and turns what the method returns into the response. Lesson 04 is about that.

Spring Framework is a large box of parts, and for years assembling a working server from them meant pages of configuration. **Spring Boot** is the pre-assembled version. It chooses a set of libraries known to work together, gives every setting a sensible default, and puts a web server inside your program, so that the whole server starts from one ordinary `main` method. Flat-pack furniture and the same furniture delivered assembled contain the same parts; Spring Boot is the second. Ledger is "a Spring Boot application", and lesson 01 shows how little code that takes.

:::keyidea A framework calls your code
Spring Framework creates your objects, connects them, and calls your methods when requests arrive; Spring Boot assembles Spring and a web server into one program that starts from `main`. Your code is the thin layer on top that the framework calls.
:::

## The stack, read from the bottom up

You can now read every box of Figure 0.1. Here it is again, as it will look once Ledger is finished, with the layer you write in crimson.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "your-code",
  "figure": "0.5",
  "legend": [
    { "role": "backend", "label": "your code and Spring" },
    { "role": "infra", "label": "what it runs on" },
    { "role": "build", "label": "build tool" },
    { "box": "accent", "label": "the layer you write" }
  ],
  "caption": "Ledger's server is a stack in which your code is the top, thinnest layer and everything below it was written by someone else.",
  "look": "Look at Maven again: its arrows point into the stack (it compiles your code and downloads the libraries), but nothing in the stack points back at it. The running program never needs Maven."
}
```

Read it from the bottom:

- **The JVM** runs class files. It is already installed on your machine; the check at the end of this lesson makes sure.
- **Libraries** are other people's jars: Tomcat, which is the web server; Jackson, the JSON library; and later H2, the database, with Hibernate, which carries Java objects into it and back out (lesson 09). Maven downloads them.
- **Spring Framework** is itself a set of jars, and it is the layer that creates your objects and calls them.
- **Spring Boot** sits on Spring Framework and assembles it, the web server and the defaults into one program.
- **Your code** is Ledger: the classes that know what an account is and what a transfer must check.

When the server starts, the stack comes to life from the bottom in the same order. The table follows the start of Ledger's server, step by step. You will see these steps happen as log lines in lesson 01.

| Step | What happens | Layer |
|---|---|---|
| 1 | The JVM starts and loads your class `LedgerApplication` | the JVM |
| 2 | Your `main` method runs, and its one line hands control to Spring Boot | your code |
| 3 | Spring Boot looks at which libraries are present and decides what to set up | Spring Boot |
| 4 | Spring Framework creates the objects and connects them | Spring Framework |
| 5 | Tomcat, a library, starts listening for HTTP requests | libraries |
| 6 | The program waits. From now on, every request is a call into your code | all of them |

Step 2 is the one to remember. Your `main` does almost nothing itself; it hands over control, and from then on the framework runs the program.

## The browser side: Angular

Alice does not type HTTP requests. She clicks. The page she clicks on is itself a program, written in JavaScript, which is the one language every browser can run. When she presses Send, that program reads the form, sends the request to the backend, waits for the response and updates the balance on screen without reloading the page.

**Angular** is a framework for writing such browser programs, and it is a framework in the sense of Figure 0.4: it calls you. You write **components**, each one a piece of the screen together with its code: the list of accounts, the transfer form, the history table. Angular puts them on the page, updates them when their data changes, and calls their code when Alice clicks. Ledger's frontend is written in TypeScript, which is JavaScript with types added; it is compiled to plain JavaScript before the browser sees it. Angular arrives in lesson 15.

```diagram
{
  "figure": "0.6",
  "type": "stack",
  "width": 460,
  "caption": "The browser side is a shorter stack of the same shape: your components on Angular on the browser.",
  "look": "Look at the note beside Angular: the frontend, like the backend, has tools that build it and are not part of it when it runs.",
  "legend": [
    { "role": "frontend", "label": "the frontend" },
    { "role": "neutral", "label": "the browser" }
  ],
  "layers": [
    { "id": "comp", "label": "Your components", "sub": "transfer form · account list · history", "role": "frontend", "accent": true },
    { "id": "ng", "label": "Angular", "sub": "draws components, calls them, sends HTTP", "role": "frontend" },
    { "id": "br", "label": "The browser", "sub": "runs JavaScript", "role": "neutral" }
  ],
  "side": [
    { "layer": "ng", "text": "built by npm and Nx, beside the stack" }
  ]
}
```

The tools beside this stack play Maven's role for the frontend. **npm** fetches JavaScript packages (it is `pip` for JavaScript), and Nx, the subject of the next section, runs the builds and tests. Once the frontend is built, the browser needs neither of them.

## One folder, several projects: Nx

Ledger is not one program but several. There is the Angular frontend, the Spring backend, and later a small second backend for notifications, written in JavaScript with a framework called Express and run by Node.js, which is JavaScript outside the browser. There is also code that is shared between them. All of it lives in one folder, one git repository, because a change often touches several projects at once.

That convenience brings a problem. When you change one file, which projects must be rebuilt and retested? Building and testing everything after every change is slow, and it gets slower as the bank grows. Picture a house under renovation: after you redo the kitchen, you re-inspect the kitchen and the rooms connected to its plumbing, not the whole house.

**Nx** is the tool that does this for Ledger's folder. It knows which projects exist and which one depends on which, so it can run a build or a test for exactly the projects a change affects. It also remembers the results of earlier runs and reuses them when nothing changed. Nx calls the folder a **workspace**. You will use Nx from lesson 15 onward and study it properly in lessons 32 to 36.

```diagram
{
  "type": "map",
  "view": "workspace",
  "figure": "0.7",
  "caption": "One workspace holds the Angular app, the notifications service, the Maven project for the server, and the contract between them.",
  "look": "Look at the dashed arrows out of the contract in the middle: two of the boxes are not written by hand at all. The next section says why."
}
```

The three boxes along the top are the three applications. The Spring server is the one on the right, `apps/ledger-api`: a Maven project that lives inside the Nx workspace, with its parts hanging below it in Figure 0.7. You start in that folder in lesson 01, and you will not need the rest of the workspace until lesson 15.

## The contract: one agreed list of messages

The frontend is TypeScript and the backend is Java, and they must agree exactly on every message that crosses between them: the address of the transfer request, the names of its fields, and that the amount travels as the text "40.00" rather than as a number. If each side is written by hand, they drift. Someone renames the field *amount* to *value* on the server; the frontend still sends *amount*; nothing complains until Alice presses Send and the transfer fails.

Think of a restaurant's printed order slip. The waiter fills it in, the kitchen reads it, and because both use the same printed form, nobody writes "the usual" in free text. A **contract** is that printed form for an application: one file that lists every request the backend accepts and every response it gives, with every field and its type. Ledger's contract is written in a standard format called OpenAPI. Both sides then **generate** code from it: the Java interfaces the server must implement, and the TypeScript functions the frontend calls. Change the contract, generate again, and any side that no longer matches fails to compile, before Alice ever sees it.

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

The contract arrives in lesson 23, after you have written the backend and the frontend by hand and felt the drift yourself.

## The path of one click

The stack says what stands on what. The second standing picture says what happens when someone uses the bank. Follow one action: Alice is logged in, she types 40.00 into the transfer form, chooses Bob's account and presses Send.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "figure": "0.9",
  "legend": [
    { "role": "frontend", "label": "frontend (Angular)" },
    { "role": "backend", "label": "backend (Spring, Express)" },
    { "role": "infra", "label": "database" },
    { "box": "accent", "label": "where the rules live" }
  ],
  "caption": "One click travels down through every layer of Ledger, and the answer travels back up the same way.",
  "look": "Look at the crimson box, the service: it is the one place where the bank's rules are applied. Everything above it carries the request there; everything below it stores the result."
}
```

Each box does one job with the 40.00, and each is built in a specific lesson. Read the table with Figure 0.9 beside it.

| Hop | What it does with Alice's 40.00 | Built in lesson |
|---|---|---|
| Browser | shows the page; Alice clicks Send | (exists) |
| Angular app | the transfer form reads "from 1, to 2, 40.00" and prepares a request | 15, 16, 19, 20 |
| HTTP request | carries `POST /api/transfers` with the three values and a token saying who Alice is | 17, 26, 30 |
| Security | the doorman: checks the token before anything else runs, and turns strangers away | 28, 29, 31 |
| Controller | the front counter: turns the HTTP message into an ordinary Java method call | 04, 12, 25 |
| Service | the rules: do both accounts exist, does Alice own account 1, has she 40.00, and both changes or neither | 03, 11, 12, 13, 31 |
| Repository | the filing clerk: reads the two accounts and saves their new balances, in SQL, the database's own language | 09 |
| Database | stores the rows: Alice 60.00, Bob 90.00, and two lines of history | 09, 10 |
| Notifications | afterwards, a second small server is told "40.00 moved" and keeps it for Alice | 37, 38, 39 |

The answer then travels back up the same boxes. The service returns the result to the controller, the controller turns it into an HTTP response that says "created" and carries the new balances, and the Angular form shows Alice her 60.00. Figure 0.10 draws the same trip as a sequence of messages in time order, which is the form later lessons use when they zoom in on one hop.

```diagram
{
  "figure": "0.10",
  "type": "sequence",
  "width": 520,
  "caption": "Alice's transfer as messages in time order: down to the database and back, with the rule checked once, in the service.",
  "look": "Look at message 4, the service talking to itself: it is the only step where Ledger decides anything. Every other arrow carries or stores.",
  "legend": [
    { "role": "frontend", "label": "frontend" },
    { "role": "backend", "label": "backend" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "the answer" }
  ],
  "actors": [
    { "id": "ui", "label": "Angular", "role": "frontend" },
    { "id": "sec", "label": "Security", "role": "backend" },
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "svc", "label": "Service", "role": "backend" },
    { "id": "repo", "label": "Repository", "role": "backend" },
    { "id": "db", "label": "Database", "role": "infra" }
  ],
  "messages": [
    { "from": "ui", "to": "sec", "label": "POST + token", "step": 1 },
    { "from": "sec", "to": "ctl", "label": "Alice, allowed", "step": 2 },
    { "from": "ctl", "to": "svc", "label": "transfer 40.00", "step": 3 },
    { "from": "svc", "to": "svc", "label": "enough money?", "step": 4, "style": "accent" },
    { "from": "svc", "to": "repo", "label": "save both", "step": 5 },
    { "from": "repo", "to": "db", "label": "write rows", "step": 6 },
    { "from": "svc", "to": "ctl", "label": "result", "style": "dashed" },
    { "from": "ctl", "to": "ui", "label": "created, balances", "style": "dashed", "step": 7 }
  ],
  "notes": [{ "over": ["repo", "db"], "after": 5, "text": "both rows or neither" }]
}
```

Figure 0.10 leaves out one step to stay readable: before checking "enough money?" the service asks the repository to load both accounts, which is another round trip to the database. Lesson 12 draws the full version.

:::worked Where does "you cannot send more than you have" go?
A new rule arrives: a transfer larger than the sender's balance must be refused. Which box of Figure 0.9 should enforce it?

**Solution.** Go through the boxes and ask what each one knows and what it is for.

| Box | Knows the balance? | Can Alice get around it? | Verdict |
|---|---|---|---|
| Angular form | only what was last shown on screen | yes: she can send a request without the form | a courtesy at most |
| Security | no: it knows who is asking, not about money | no | wrong job |
| Controller | no: it translates HTTP into a method call | no | wrong job |
| Service | yes: it loads the account through the repository | no | **here** |
| Database | yes | no | possible as a last line of defence, but it cannot explain itself in the bank's words |

The service is the only box that both has the facts and cannot be bypassed. That is why Figure 0.9 has it in crimson: it is where Ledger's rules live, and lesson 12 puts this exact rule there. The answer comes back to Alice as an error response that says "insufficient funds", and the form shows it.
:::

:::yourturn Which layer lied?
Alice sends 40.00 to Bob. Bob's screen shows his balance as 90.00. He reloads the page and it shows 50.00. Using Figure 0.9, (a) which box holds the true balance, (b) which box most likely showed 90.00 on its own initiative, and (c) which boxes would you look at first to find out why the money did not move?
---
(a) The database. A reload makes the frontend ask the server again, the server reads the database, and the database says 50.00. Whatever the database holds is the bank's truth.

(b) The Angular app on Bob's screen. Something in the frontend computed or assumed the new balance without the server having stored it. The browser's own picture of the data is a copy, and copies can be wrong.

(c) Start where the request should have gone and walk down. Did the HTTP request reach the server at all (the server's log will say)? Did security let it through? Did the service refuse it, or did it save only one of the two rows? The skill is to follow the path of Figure 0.9 and ask at each box "did the 40.00 get here?", which turns "it's broken" into a question about one layer.
:::

## How the course works

You build Ledger in 49 lessons grouped in eight phases, in the order of the table below. Each lesson adds one piece to the same application and starts from exactly where the previous one ended, so the app grows the way the map says it will. By the last lesson it is a running, tested, packaged bank.

| Phase | What Ledger can do at the end of it |
|---|---|
| 1. Backend foundations (lessons 00–08, 49, 43) | a Spring Boot server that answers HTTP with Alice's and Bob's accounts, checks its input and explains its errors |
| 2. Persistence (09–14) | accounts kept in a database; deposits, transfers and history; transfers that stay correct when two arrive at once |
| 3. The Angular frontend (15–22) | pages in the browser: the account list, the deposit and transfer forms, the history |
| 4. The contract (23–27) | one contract file from which both sides are generated, and a browsable description of the API |
| 5. Security (28–31) | logging in; each person sees and moves only their own money |
| 6. Nx (32–36) | the workspace split into libraries; only what a change affects is rebuilt and retested |
| 7. The notifications service (37–39, 44) | a second server that is told about every transfer and keeps statements; one transfer traced through every layer |
| 8. Ship it (40–42, 45–47) | browser-driven end-to-end tests, one packaged release, and a backend split into cooperating services |

Every lesson has the same shape. It opens with where Ledger stands and the map with that lesson's box in crimson. The explanation comes next, one idea at a time, each with its picture. Then **Your task** gives the exact steps that add the lesson's piece to your copy of Ledger, and a **Check my work** button runs the lesson's checks against your code and compares it with the answer key. Hints come in three levels, and the full solution is one deliberate click away when you want it.

### What you must own, and what you can look up

You will work with an AI assistant beside you, and the course is designed for that. It splits knowledge into two kinds.

**Own** the things that let you direct an assistant and judge what it gives back: what each box of the two maps is and why it exists, what sits on what, how a request and a build flow, which file or layer a change belongs in, how to read the code and the output you are shown, and how to get from an error message to the layer that caused it. The lessons teach these properly, with pictures and exercises.

**Look up** the rest: exact syntax, the options of a command, the attributes of an annotation, version numbers, the boilerplate at the top of a file. Lessons name such details, say in one sentence what they are for, and park them, often until a later lesson that needs them, and sometimes for good. Each lesson ends with a "Parked for later" list that says where each parked item is picked up. You will not memorise those details; you will ask, or look them up, when you need them.

:::tryit Check an assistant's answer against the map
**Predict first.** Ask your assistant, in this repository: "Where would a change to how transfers are validated go?" Before reading the answer, write down which box of Figure 0.9 you expect it to name.

**Where to look.** The answer should point at the service layer on the server, the box in crimson, and give a reason close to the Worked example's. It should not say "only in the Angular form", and it should not add a new library for it. If it names a different box, ask it why; judging that answer is exactly what the map is for. (Until lesson 12 the code it points at does not exist yet, so a good answer says that too.)
:::

### Is your machine ready?

Lesson 00 has no task, but it does have checks: they confirm that Java, Node.js, the Maven launcher that comes with the project, and Nx are all installed and answer. From the course folder, run:

```bash
npm run check -- 00
```

Each line ends in a tick when that tool answers. The Maven check downloads Maven itself the first time it runs, which is better done now than in the middle of lesson 01. Then mark this lesson as read and go on to lesson 01, where the dashed boxes of Figure 0.1 become solid.

## Takeaways

1. Ledger is three programs: a frontend in Alice's browser, a backend on a server that owns the rules, and a database that remembers; anything that protects money is enforced on the server.
2. The server is a stack: the JVM runs class files, libraries are other people's jars, Spring Framework creates your objects and calls them, Spring Boot assembles it all into one program, and your code is the thin top layer; Maven stands beside the stack and builds it.
3. One click travels browser → Angular → HTTP → security → controller → service → repository → database and back; every later lesson builds one of those boxes and opens by pointing at it.

## Suggested reading

- [Maven — What is Maven?](https://maven.apache.org/what-is-maven.html): two pages on what a build tool is for, in Maven's own words; read it after lesson 02 and it will read as a summary.
- [Spring Boot — reference documentation](https://docs.spring.io/spring-boot/index.html): the front page lists what Spring Boot sets up for you; skim the headings to see how much of Figure 0.5 it covers.
- [Angular — What is Angular?](https://angular.dev/overview): the frontend framework's own two-minute overview; the word "component" there is the one used in Figure 0.6.
- [Nx — Introduction](https://nx.dev/getting-started/intro): what a monorepo tool is for; the "run only what is affected" idea is the house-renovation picture.
- [OpenAPI — Getting started](https://learn.openapis.org/): what an API description is and what is generated from one; it will make sense in full by lesson 23.
